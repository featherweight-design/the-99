import { and, eq, gt, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { db } from "../../db";
import { modelCalls } from "../../db/schema";
import { freeRulesFor, modelOwnerUserId, ownerShareMicro, readAllowance } from "../model/allowance";
import { WEEKLY_WINDOW_MS, type LedgerRow } from "../model/allowance-rule";
import { explainForAccounts, hubForAccount } from "../flags/explain";
import { readSwitchSnapshot } from "../flags/snapshot";
import { hasAllFeatures } from "../flags/resolve";
import { listAccounts, orderAccounts, type Account } from "./accounts";
import { unlistedAccount } from "./mask";
import {
  accountRows,
  accountTiles,
  creditsNow,
  featureSpend,
  featureTotal,
  feedbackAgo,
  initials,
  roleLine,
  switchGroups,
  utcMonthName,
  type AccountRow,
  type FeatureSpend,
  type SwitchGroups,
  type Tile,
} from "./account-page-rule";
import { monthOf, monthStart, shiftMonth } from "./costs-rule";
import { loadGroupHeads } from "./groups";
import { readAccountInvites, readEveryInvite } from "./invites";
import { accountInvites, invitesTile, rowInvites, type AccountInvites } from "./invites-rule";
import { accountName } from "./names";
import { readAccountFeedback, type AccountFeedback } from "./feedback";
import { HISTORY_LIMIT } from "./flags";

/**
 * The Accounts pages' reads (admin STATES A1 to A7, plan 9b). SERVER-ONLY. Every read is independent,
 * so they run in parallel; none is a transaction, so Clerk (`listAccounts`) is never called while a
 * connection is held. Spend and presses are the player's own presses (`origin = 'player'`) in this UTC
 * calendar month, refunds included, as the Costs page's per-account table counts them. Overrides and
 * memberships are read fresh, never through the 30-second memo, so a page drawn after a move shows it.
 */

/** This UTC calendar month, as the Costs page and the owner's share count it. */
function monthBounds(now: Date) {
  const month = monthOf(now);
  return { start: monthStart(month), end: monthStart(shiftMonth(month, 1)) };
}

const playerInMonth = (start: Date, end: Date) =>
  and(eq(modelCalls.origin, "player"), gte(modelCalls.createdAt, start), lt(modelCalls.createdAt, end));

/** What the longest free window can count, as `readAllowance` does: a player's own presses, the paid lots aside. Each account's own rule drops the rest. */
export function windowWhere(now: Date) {
  return and(
    eq(modelCalls.origin, "player"),
    gt(modelCalls.createdAt, new Date(now.getTime() - WEEKLY_WINDOW_MS)),
    inArray(modelCalls.status, ["reserved", "spent"]),
    isNull(modelCalls.creditGrantId),
  );
}

/** The free window's rows for every account at once. */
async function windowRows(now: Date): Promise<(LedgerRow & { userId: string })[]> {
  const rows = await db
    // `units`: the window counts credits, never rows (`allowanceFrom`).
    .select({ userId: modelCalls.userId, status: modelCalls.status, createdAt: modelCalls.createdAt, units: modelCalls.units })
    .from(modelCalls)
    .where(windowWhere(now));
  return rows as (LedgerRow & { userId: string })[];
}

/**
 * The list's order (A1): the allowance owner (`MODEL_OWNER_USER_ID`) first, then A to Z. `listAccounts`
 * puts every admin id first, which is the Switches page's order; this page names the one owner.
 */
export function inListOrder(accounts: readonly Account[], owner: string | null = modelOwnerUserId()): Account[] {
  return orderAccounts(accounts, new Set(owner ? [owner] : []));
}

/** The list draws no switch, so an unread snapshot costs it nothing: memberships are then read on their own. */
export type AccountsListData = { rows: AccountRow[]; clerk: "ok" | "down"; month: string };

/** `/admin/accounts` (A1 to A3). */
export async function loadAccountsList(now: Date = new Date()): Promise<AccountsListData> {
  const { start, end } = monthBounds(now);
  const [{ accounts: listed, clerk }, snapshot, heads, spendRows, ledger, invites] = await Promise.all([
    listAccounts(),
    readSwitchSnapshot(),
    loadGroupHeads(),
    db
      .select({ userId: modelCalls.userId, micro: sql<string>`coalesce(sum(${modelCalls.costMicroUsd}), 0)` })
      .from(modelCalls)
      .where(playerInMonth(start, end))
      .groupBy(modelCalls.userId),
    windowRows(now),
    readEveryInvite(),
  ]);
  const ownerId = modelOwnerUserId();
  const accounts = inListOrder(listed, ownerId);
  const ids = accounts.map((a) => a.id);
  const rules = await freeRulesFor(db, ids);
  return {
    rows: accountRows({
      accounts,
      groupOf: snapshot?.groupOf ?? (await readMemberships()),
      groupNames: new Map(heads.map((g) => [g.id, g.name])),
      credits: creditsNow(ids, ledger, rules, now),
      spend: new Map(spendRows.map((r) => [r.userId, Number(r.micro)])),
      // An inviter is named from the whole Clerk list, so a row names one even when the search hides it.
      invites: rowInvites({ ids, ...invites, accounts: listed, now }),
      ownerId,
    }),
    clerk,
    // The list's spend column head is the short month (`Oct`), which its 52px track holds (R3, A1).
    month: utcMonthName(now, "short"),
  };
}

export type AccountPage = {
  id: string;
  name: string;
  email: string | null;
  initials: string | null;
  /** Show is drawn for every account but the owner and the viewer, neither masked from its reader (D5). */
  canShow: boolean;
  role: string;
  tiles: Tile[];
  group: { id: string; name: string } | null;
  groups: { id: string; name: string }[];
  switches: SwitchGroups;
  /** Whether the account holds All features; null when the overrides could not be read. */
  allFeatures: boolean | null;
  features: FeatureSpend[];
  /** C8: this account's feedback as counts only (never what it wrote); null when it sent none. */
  feedback: (NonNullable<AccountFeedback> & { newestAgo: string }) | null;
  /** M2: the Invites section. */
  invites: AccountInvites;
  featureTotal: { presses: number; spent: string };
  month: string;
  clerk: "ok" | "down";
  overridesRead: boolean;
};

/**
 * Every membership, read on its own when the switch snapshot is unread, so a failed snapshot never
 * draws an account's real group as "No group". A failure here fails the page rather than guess.
 */
async function readMemberships(): Promise<Map<string, string>> {
  const { rows } = await db.execute<{ user_id: string; group_id: string }>(sql`select user_id, group_id from flag_group_members`);
  return new Map(rows.map((r) => [r.user_id, r.group_id]));
}

/** Whether a membership or an account override names this id: the existence check when the snapshot is unread. */
async function namedByRows(userId: string): Promise<boolean> {
  const { rows } = await db.execute(sql`
    select 1 from flag_group_members where user_id = ${userId}
    union all select 1 from flag_overrides where user_id = ${userId}
    limit 1`);
  return rows.length > 0;
}

/**
 * `/admin/accounts/<clerkId>` (A4 to A7). Null when the id is no account this environment knows: not
 * in the universe, and named by no membership, override or `model_calls` row.
 */
export async function loadAccountPage(userId: string, viewerId: string, now: Date = new Date()): Promise<AccountPage | null> {
  // `system` is the batch spend's sentinel (`scripts/lib/system-spend.ts`), never an account, though
  // it has `model_calls` rows; the list leaves it out too (`accounts.ts`).
  if (userId === "system") return null;
  const { start, end } = monthBounds(now);
  const [{ accounts, clerk }, snapshot, heads, allowance, featureRows, called, inviteRows, feedback] = await Promise.all([
    listAccounts(),
    readSwitchSnapshot(),
    loadGroupHeads(),
    readAllowance(userId, now),
    db
      .select({ feature: modelCalls.feature, presses: sql<string>`count(*)`, micro: sql<string>`coalesce(sum(${modelCalls.costMicroUsd}), 0)` })
      .from(modelCalls)
      .where(and(eq(modelCalls.userId, userId), playerInMonth(start, end)))
      .groupBy(modelCalls.feature),
    db.select({ one: sql<number>`1` }).from(modelCalls).where(eq(modelCalls.userId, userId)).limit(1),
    readAccountInvites(userId, HISTORY_LIMIT),
    readAccountFeedback(userId),
  ]);
  const listed: Account | undefined = accounts.find((a) => a.id === userId);
  // With the snapshot unread, a membership or an override still makes the account known: read the two
  // rows directly rather than call it a stranger.
  const named = snapshot
    ? snapshot.groupOf.has(userId) || snapshot.overrides.some((o) => o.userId === userId)
    : !listed && called.length === 0 && (await namedByRows(userId));
  if (!listed && !named && called.length === 0) return null;
  const account: Account = listed ?? unlistedAccount(userId);

  const groupNames = new Map(heads.map((g) => [g.id, g.name]));
  const groupId = (snapshot?.groupOf ?? (await readMemberships())).get(userId);
  const owner = modelOwnerUserId() === userId;
  const shareMicro = ownerShareMicro();
  const features = featureRows.map((r) => ({ feature: r.feature, presses: Number(r.presses), micro: Number(r.micro) }));
  const month = utcMonthName(now);
  const invites = accountInvites({ userId, ...inviteRows, accounts, viewerId, ownerId: modelOwnerUserId(), limit: HISTORY_LIMIT, now });
  return {
    id: userId,
    name: accountName(account),
    email: account.email,
    initials: owner ? null : initials(account),
    canShow: !owner && userId !== viewerId,
    role: roleLine(owner, allowance.limit, shareMicro, allowance.weekly),
    tiles: accountTiles({
      credits: allowance,
      owner,
      shareMicro,
      spentMicro: features.reduce((n, f) => n + f.micro, 0),
      presses: features.reduce((n, f) => n + f.presses, 0),
      hub: hubForAccount(),
      month,
    }).concat(invitesTile(invites.left, invites.waiting, invites.spent)),
    group: groupId ? { id: groupId, name: groupNames.get(groupId) ?? groupId } : null,
    groups: heads.map((g) => ({ id: g.id, name: g.name })).sort((a, b) => a.name.localeCompare(b.name, "en-US")),
    switches: switchGroups(explainForAccounts(snapshot, [userId]).get(userId)!, (id) => groupNames.get(id) ?? id),
    allFeatures: snapshot ? hasAllFeatures(snapshot, userId) : null,
    features: featureSpend(features),
    featureTotal: featureTotal(features),
    invites,
    feedback: feedback && { ...feedback, newestAgo: feedbackAgo(now.getTime(), feedback.newest) },
    month,
    clerk,
    overridesRead: snapshot !== null,
  };
}
