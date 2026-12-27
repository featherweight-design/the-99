import { adminCopy, feedbackAdminCopy, flagCopy } from "../copy/admin";
import { relativeTime } from "./feedback-rule";
import { WEEKLY_FREE_CREDITS, allowanceFrom, freeCount, type FreeRule, type LedgerRow } from "../model/allowance-rule";
import type { AccountSwitches } from "../flags/explain";
import { FLAGS, type SwitchName } from "../flags/registry";
import type { Account } from "./accounts";
import { capMicro, usd } from "./costs-rule";
import { maskInitials } from "./mask";
import type { RowInvites } from "./invites-rule";
import { accountName } from "./names";
import { sourceText } from "./flag-page-rule";

/**
 * The Accounts pages as arithmetic (admin STATES A1 to A7, plan 9b). Pure: the loader
 * (`account-page.ts`) reads, this decides what is drawn. Months are UTC calendar months, as on Costs.
 */
const copy = adminCopy.accounts;
const lower = (s: string) => s.toLocaleLowerCase("en-US");

/**
 * A7 (Admin R3, D10, D14): a masked name holding the query, case-insensitively. Nothing else reaches the client to
 * match on: no email, no id. An empty query keeps every account.
 */
export function matchesAccount(a: Pick<Account, "name">, query: string): boolean {
  const q = lower(query.trim());
  return !q || lower(a.name).includes(q);
}

/** The avatar's letters, from the masked name (D4); null for an account with no name, which is marked, not lettered. */
export function initials(a: Pick<Account, "name" | "named">): string | null {
  return maskInitials(a.name, a.named);
}

/** A time of day in UTC, 12-hour (`2:20 PM`): the admin's times are UTC (`Times are UTC.`). */
export function utcClock(at: Date): string {
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(at);
}

/** A month's name, read in UTC (`October`). */
export function utcMonthName(at: Date, month: "long" | "short" = "long"): string {
  return new Intl.DateTimeFormat("en-US", { month, timeZone: "UTC" }).format(at);
}

/** The free allowance's count for every account, from the ledger rows and each account's own rule. A weekly credit still waiting for the welcome credits counts as left: this list reads no lots. */
export function creditsNow(
  ids: readonly string[],
  rows: readonly (LedgerRow & { userId: string })[],
  rules: ReadonlyMap<string, FreeRule>,
  now: Date,
): Map<string, { left: number; limit: number }> {
  return new Map(
    ids.map((id) => {
      const a = allowanceFrom(rows.filter((r) => r.userId === id), now, rules.get(id)?.limit, rules.get(id)?.windowMs);
      return [id, { left: freeCount(a), limit: a.limit }];
    }),
  );
}

export type AccountRow = {
  id: string;
  /** The masked name, which is also what the search matches (D14). */
  name: string;
  email: string | null;
  /** The allowance owner's row: tagged `owner`, and marked with the diamond rather than lettered (D4). */
  owner: boolean;
  initials: string | null;
  group: { id: string; name: string } | null;
  credits: string;
  spend: string;
  /** M1: what the account has left and waiting, and who invited it. */
  invites: RowInvites;
};

/** A1: one row per account, in the universe's order (owner first, then A to Z). */
export function accountRows(input: {
  accounts: readonly Account[];
  groupOf: ReadonlyMap<string, string>;
  groupNames: ReadonlyMap<string, string>;
  credits: ReadonlyMap<string, { left: number; limit: number }>;
  spend: ReadonlyMap<string, number>;
  invites: ReadonlyMap<string, RowInvites>;
  ownerId: string | null;
}): AccountRow[] {
  return input.accounts.map((a) => {
    const groupId = input.groupOf.get(a.id);
    const groupName = groupId ? input.groupNames.get(groupId) : undefined;
    const c = input.credits.get(a.id);
    return {
      id: a.id,
      name: accountName(a),
      email: a.email,
      owner: a.id === input.ownerId,
      initials: a.id === input.ownerId ? null : initials(a),
      // A membership whose group's name did not load (a failed or racing read) keeps the id as its name.
      group: groupId ? { id: groupId, name: groupName ?? groupId } : null,
      credits: c ? copy.creditsRow(c.left, c.limit) : "",
      spend: usd(input.spend.get(a.id) ?? 0),
      invites: input.invites.get(a.id) ?? { left: 0, waiting: 0, invitedBy: { kind: "founder" } },
    };
  });
}

/** A4's role line, from the account's ACTUAL daily limit and, for the owner, the share the allowance enforces. */
export function roleLine(owner: boolean, limit: number, shareMicro: number, weekly = false): string {
  // A weekly allowance reads 0 while it waits for the welcome credits; the line names what the account gets.
  return owner ? copy.role.owner(limit, capMicro(shareMicro)) : copy.role.other(weekly ? WEEKLY_FREE_CREDITS : limit, weekly);
}

export type Tile = { key: "credits" | "spent" | "presses" | "hub" | "invites"; label: string; figure: string; sub: string | null };

/** A4, A6, A7: Credits now, Spent in ‹Month›, Presses and Tuning hub. */
export function accountTiles(input: {
  credits: { used: number; limit: number; reopensAt: Date | null; weekly?: boolean };
  owner: boolean;
  shareMicro: number;
  spentMicro: number;
  presses: number;
  hub: { drawn: boolean; tools: number };
  month: string;
}): Tile[] {
  const left = freeCount(input.credits);
  // A7: the reset time only once nothing is left. `reopensAt` is set exactly then (`allowanceFrom`), and
  // says when the next credit comes back; out of credits is the rule's to decide, never a count here.
  const { reopensAt, weekly, limit } = input.credits;
  // A weekly credit comes back on another day, so it names the day; its limit is 0 while it waits for the welcome credits.
  const day = (at: Date) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(at);
  const reset = weekly && limit === 0 ? copy.afterWelcome : reopensAt ? (weekly ? copy.resetOn(day(reopensAt)) : copy.resetAt(utcClock(reopensAt))) : null;
  const share = input.owner && input.shareMicro > 0 ? copy.ownerShare(Math.round((input.spentMicro / input.shareMicro) * 100), capMicro(input.shareMicro)) : null;
  return [
    { key: "credits", label: copy.tiles.credits, figure: copy.creditsLeft(left, input.credits.limit), sub: reset },
    { key: "spent", label: copy.tiles.spent(input.month), figure: usd(input.spentMicro), sub: share },
    { key: "presses", label: copy.tiles.presses, figure: String(input.presses), sub: null },
  ];
}

export type SwitchLine = { name: SwitchName; label: string; on: boolean; source: string; kill: boolean };
export type SwitchGroups = { override: SwitchLine[]; rule: SwitchLine[]; envOn: string[]; envOff: string[]; total: number };

const byLabel = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, "en-US");

/**
 * A4, A5: every switch in three groups. Set by an override when an account, group or app-wide override
 * decides it; off by a rule when the env var's kill or an off parent does; from the environment for the
 * rest, as two lists of names, on and off.
 */
export function switchGroups(switches: AccountSwitches, groupName: (id: string) => string): SwitchGroups {
  const lines = FLAGS.map(({ name }) => {
    const v = switches[name];
    const line: SwitchLine = { name, label: flagCopy[name].label, on: v.on, source: sourceText(v.source, groupName), kill: v.source.kind === "kill" };
    return { line, kind: v.source.kind };
  }).sort((a, b) => byLabel(a.line, b.line));
  const of = (...kinds: string[]) => lines.filter((l) => kinds.includes(l.kind)).map((l) => l.line);
  const env = of("env");
  return {
    override: of("account", "all", "group", "app"),
    rule: of("kill", "parent"),
    envOn: env.filter((l) => l.on).map((l) => l.label),
    envOff: env.filter((l) => !l.on).map((l) => l.label),
    total: lines.length,
  };
}

export type FeatureSpend = { feature: string; name: string; presses: number; spent: string };

/** Spend by feature's `Total` foot: every press this month and what they cost. */
export function featureTotal(rows: readonly { presses: number; micro: number }[]): { presses: number; spent: string } {
  return { presses: rows.reduce((n, r) => n + r.presses, 0), spent: usd(rows.reduce((n, r) => n + r.micro, 0)) };
}

/** A4's spend by feature, most spent first; A6 when empty. */
export function featureSpend(rows: readonly { feature: string; presses: number; micro: number }[]): FeatureSpend[] {
  const name = (f: string) => adminCopy.costs.featureNames[f] ?? f;
  return [...rows]
    .sort((a, b) => b.micro - a.micro || name(a.feature).localeCompare(name(b.feature), "en-US"))
    .map((r) => ({ feature: r.feature, name: name(r.feature), presses: r.presses, spent: usd(r.micro) }));
}

/** C8's *newest* figure, in Feedback's own words for an age (`2h ago`, `yesterday`, `Dec 19`). */
export function feedbackAgo(nowMs: number, iso: string): string {
  const t = relativeTime(nowMs, Date.parse(iso));
  const ago = feedbackAdminCopy.ago;
  switch (t.kind) {
    case "minutes":
      return ago.minutes(t.n);
    case "hours":
      return ago.hours(t.n);
    case "yesterday":
      return ago.yesterday;
    case "date":
      return ago.date(t.month, t.day);
  }
}
