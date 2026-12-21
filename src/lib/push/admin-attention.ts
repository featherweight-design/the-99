/**
 * The admin push (admin redesign B7, Hugh's Q1 2026-12-20): new problem reports and disputes, to the owner's account alone
 * (`MODEL_OWNER_USER_ID`), at most one an hour, grouping what arrived since the last. Its own `push_outbox` kind
 * (`ADMIN_PUSH_KIND`), outside the feed's kinds: the master push switch and a device are its only gates. It keeps the
 * overnight hold and its 09:00 slot (`slotOf` reads it as waiting on you), so a night's reports are one push in the morning.
 *
 * The row holds no words, like every outbox row. Its `batch_key` is the window it stands for, `window:<since ms>:<until ms>`:
 * `since` is the previous row's `until` (24 hours back with none), `until` the moment it was queued. Its `item_key` is the
 * window's start alone (`window:<since ms>`), so two callers racing from the same last row (two reports a second apart, or a
 * nudge and the cron) hit the unique index and only one row is written: windows never overlap, and rows merged in the
 * morning release add up. (A dispute whose transaction is still open when a window closes can fall before the next window's
 * start and go uncounted; the dispute still shows on Today.) The flush counts the window's problem reports and disputes and names the newest
 * one by the admin's masked name: counts and a name, never what a player wrote.
 *
 * Queued two ways: at once after a problem report is filed or a dispute opens (`nudgeAdminAttention`, which kicks the flush),
 * and by every cron flush (`queueAdminAttention`), which picks up what arrived inside the hour after the last push. Both refuse
 * while the last row is under an hour old, so at most one an hour.
 */
import { after } from "next/server";
import { and, desc, eq, gt, lte, sql, type SQL } from "drizzle-orm";

import { db } from "../../db";
import { flagGroupMembers, flagGroups, playerFeedback, pushOutbox, pushSubscriptions } from "../../db/schema";
import { listAccounts } from "../admin/accounts";
import { namesFor } from "../admin/names";
import { ADMIN_PUSH_KIND } from "../feed/kinds";
import { modelOwnerUserId } from "../model/allowance";
import { disputesOpenedBetween } from "../payments/admin-read";
import { money } from "../payments/admin-read-rule";
import { captureServerError } from "../sentry/capture";
import { kickPush } from "./kick";

export const ADMIN_PUSH_GAP_MS = 60 * 60 * 1000;
/** How far back the first window reaches when no admin push was ever queued. */
export const ADMIN_FIRST_WINDOW_MS = 24 * 60 * 60 * 1000;

const PREFIX = "window:";

/** The outbox `item_key` of the window starting at `since`: one row per start, whatever its end. */
export const adminItemKey = (since: Date): string => `${PREFIX}${since.getTime()}`;

/** The outbox `batch_key` of the window `(since, until]`, both in whole milliseconds. */
export const adminBatchKey = (since: Date, until: Date): string => `${PREFIX}${since.getTime()}:${until.getTime()}`;

/** The window inside an admin row's `batch_key`, or null for a key that is not one. */
export function parseAdminKey(key: string): { since: Date; until: Date } | null {
  if (!key.startsWith(PREFIX)) return null;
  const parts = key.slice(PREFIX.length).split(":");
  if (parts.length !== 2 || !parts.every((p) => /^\d{1,16}$/.test(p))) return null;
  const [since, until] = parts.map(Number);
  return since < until ? { since: new Date(since), until: new Date(until) } : null;
}

/**
 * When the next window may be queued, from the last admin row (or none): `due` false while that row is under an hour old;
 * `since` is where the next window starts. Pure, for its test.
 */
export function nextWindow(last: { batchKey: string; createdAt: Date } | null, now: Date): { due: boolean; since: Date } {
  if (!last) return { due: true, since: new Date(now.getTime() - ADMIN_FIRST_WINDOW_MS) };
  const window = parseAdminKey(last.batchKey);
  const since = window ? window.until : last.createdAt;
  return { due: now.getTime() - last.createdAt.getTime() >= ADMIN_PUSH_GAP_MS, since };
}

type Q = Pick<typeof db, "execute" | "select">;

/** The statement that queues one window for the owner, only while the owner has a device; a second window from the same start is refused. */
export function enqueueAdminQuery(ownerId: string, since: Date, now: Date): SQL {
  return sql`insert into ${pushOutbox} (user_id, kind, item_key, batch_key, payload, created_at)
    select ${ownerId}, ${ADMIN_PUSH_KIND}, ${adminItemKey(since)}, ${adminBatchKey(since, now)}, '{}'::jsonb, ${now.toISOString()}::timestamptz
    where exists (select 1 from ${pushSubscriptions} aps where aps.user_id = ${ownerId})
    on conflict (user_id, kind, item_key) do nothing
    returning id`;
}

/** Problem reports filed in `(since, until]`: how many, and the newest one's account (null when filed signed out) and group. */
async function problemsBetween(since: Date, until: Date, q: Q): Promise<{ count: number; newest: { userId: string | null; group: string | null } | null }> {
  const window = and(eq(playerFeedback.kind, "problem"), gt(playerFeedback.createdAt, since), lte(playerFeedback.createdAt, until));
  const [[counted], [newest]] = await Promise.all([
    q.select({ n: sql<number>`count(*)::int` }).from(playerFeedback).where(window),
    q
      .select({ userId: playerFeedback.userId, group: flagGroups.name })
      .from(playerFeedback)
      .leftJoin(flagGroupMembers, eq(flagGroupMembers.userId, playerFeedback.userId))
      .leftJoin(flagGroups, eq(flagGroups.id, flagGroupMembers.groupId))
      .where(window)
      .orderBy(desc(playerFeedback.createdAt))
      .limit(1),
  ]);
  return { count: counted?.n ?? 0, newest: newest ?? null };
}

/**
 * Queue the next window when one is due and something arrived in it. True when a row was written. No owner configured, no
 * device, nothing new, or the last push under an hour ago: nothing.
 */
export async function queueAdminAttention(now: Date, q: Q = db): Promise<boolean> {
  const ownerId = modelOwnerUserId();
  if (!ownerId) return false;
  const [last] = await q
    .select({ batchKey: pushOutbox.batchKey, createdAt: pushOutbox.createdAt })
    .from(pushOutbox)
    .where(and(eq(pushOutbox.userId, ownerId), eq(pushOutbox.kind, ADMIN_PUSH_KIND)))
    .orderBy(desc(pushOutbox.createdAt))
    .limit(1);
  const { due, since } = nextWindow(last ?? null, now);
  if (!due || since.getTime() >= now.getTime()) return false;
  const [problems, disputes] = await Promise.all([problemsBetween(since, now, q), disputesOpenedBetween(since, now)]);
  if (problems.count === 0 && disputes.count === 0) return false;
  const { rows } = await q.execute<{ id: string }>(enqueueAdminQuery(ownerId, since, now));
  return rows.length > 0;
}

/**
 * After a problem report is filed or a dispute opens: queue the window and kick the owner's flush, once the response is sent.
 * Never throws and never delays the caller; a failure is reported and the next cron flush tries again.
 */
export function nudgeAdminAttention(): void {
  const ownerId = modelOwnerUserId();
  if (!ownerId) return;
  try {
    after(async () => {
      try {
        if (await queueAdminAttention(new Date())) kickPush(ownerId);
      } catch (error) {
        captureServerError("admin-push", error);
      }
    });
  } catch {
    // silent-catch: expected: outside a request (a script, a test) `after()` cannot be scheduled; the cron flush queues it.
  }
}

/** What the flush says for one window: counts, and the newest arrival named by the admin's masked name (never what was written). */
export type AdminAttention = {
  problems: number;
  disputes: number;
  /** Who the body names: the newest dispute when the window holds one (buying is paused), else the newest report (its masked name or null signed out, and group). */
  newest: { kind: "problem"; name: string | null; group: string | null } | { kind: "dispute"; amount: string | null; name: string | null } | null;
};

/** The flush's read for one admin row's window: null when nothing in it stands any more (the row is dropped). */
export async function readAdminAttention(since: Date, until: Date, q: Q = db): Promise<AdminAttention | null> {
  const [problems, disputes] = await Promise.all([problemsBetween(since, until, q), disputesOpenedBetween(since, until)]);
  if (problems.count === 0 && disputes.count === 0) return null;
  // Any dispute is named over the reports, however much newer they are: buying is paused until it is answered.
  const disputeNewest = disputes.count > 0 ? disputes.newest : null;
  const ids = [problems.newest?.userId, disputeNewest?.userId].filter((id): id is string => typeof id === "string");
  const names = ids.length === 0 ? {} : namesFor(ids, (await listAccounts()).accounts);
  const name = (id: string | null | undefined) => (id ? (names[id] ?? null) : null);
  const newest: AdminAttention["newest"] =
    disputeNewest !== null
      ? {
          kind: "dispute",
          amount: disputeNewest.amountCents !== null ? money(disputeNewest.amountCents, disputeNewest.currency ?? "usd") : null,
          name: name(disputeNewest.userId),
        }
      : problems.newest
        ? { kind: "problem", name: name(problems.newest.userId), group: problems.newest.userId ? problems.newest.group : null }
        : null;
  return { problems: problems.count, disputes: disputes.count, newest };
}
