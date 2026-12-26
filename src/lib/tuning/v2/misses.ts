import { and, eq, gt, sql } from "drizzle-orm";

import { db } from "../../../db";
import { deckSuggestionRuns, modelCalls } from "../../../db/schema";
import { ALLOWANCE_WINDOW_MS } from "../../model/allowance-rule";
import { captureServerWarning } from "../../sentry/capture";
import { reportSurvived } from "../../sentry/survived";

/**
 * Suggested changes runs that found nothing to apply ("misses"), per player over the last day (Hugh, 2026-12-26: "we want
 * to protect the system"). A miss gives both credits back and still costs us a run, so a player can repeat a poor request
 * at our cost. Nobody is stopped: past `FREE_MISSES`, a miss keeps `FEW_UNITS`, which is about what it costs. A run that
 * finds swaps, and one that failed on our side, are never misses.
 */
export const FREE_MISSES = 3;
/** The misses in a day at which the owner is told (Sentry, `tuning.misses`). Who it was is on the admin Costs page. */
export const ALERT_MISSES = 5;

/** Whether the next miss keeps a credit. */
export const missCosts = (returned: number) => returned >= FREE_MISSES;

/** The player's misses given back whole in the last day. Off the ledger, so a deleted deck, which takes its runs with it, takes none of these. */
export async function readReturnedMisses(userId: string, now: Date): Promise<number> {
  const [row] = await db.select({ runs: sql<number>`count(*)::int` }).from(modelCalls).where(and(
    eq(modelCalls.userId, userId), eq(modelCalls.feature, "suggested_changes_v2"), eq(modelCalls.refundReason, "nothing_valid"),
    gt(modelCalls.createdAt, new Date(now.getTime() - ALLOWANCE_WINDOW_MS)),
  )).limit(1);
  return row?.runs ?? 0;
}

/** The player's misses that kept a credit in the last day. */
async function readChargedMisses(userId: string, now: Date): Promise<number> {
  const charge = sql`${deckSuggestionRuns.validationReport} -> 'v2' -> 'charge'`;
  const [row] = await db.select({ runs: sql<number>`count(*)::int` }).from(deckSuggestionRuns).where(and(
    eq(deckSuggestionRuns.userId, userId), gt(deckSuggestionRuns.createdAt, new Date(now.getTime() - ALLOWANCE_WINDOW_MS)),
    sql`${charge} ->> 'outcome' = 'spent'`, sql`${charge} ->> 'why' is not null`,
  )).limit(1);
  return row?.runs ?? 0;
}

/** The player's misses in the last day, both kinds. */
async function readMisses(userId: string, now: Date): Promise<{ returned: number; total: number }> {
  const [returned, charged] = await Promise.all([readReturnedMisses(userId, now), readChargedMisses(userId, now)]);
  return { returned, total: returned + charged };
}

/** What the form says before a press: every miss in the last day, once the next one would keep a credit; else null. */
export async function readMissWarning(userId: string, now: Date): Promise<number | null> {
  const { returned, total } = await readMisses(userId, now);
  return missCosts(returned) ? total : null;
}

/** After a miss settles: tells the owner once the player has had `ALERT_MISSES` or more in a day. Never who, and never throws. */
export async function noteMiss(userId: string, now: Date): Promise<void> {
  try {
    if ((await readMisses(userId, now)).total >= ALERT_MISSES) {
      captureServerWarning("tuning.misses", `One player had ${ALERT_MISSES} or more Suggested changes runs find nothing in a day`);
    }
  } catch (error) {
    reportSurvived("tuning.misses.read", error);
  }
}
