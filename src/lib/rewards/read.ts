import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { creditGrants, modelCalls, userPrefs } from "../../db/schema";
import { rewardCreditsEnabled } from "./flag";
import { DISCOVERIES, rewardExternalId, toolsTried, weekKey, type RewardsState } from "./rule";

type Writer = Pick<typeof db, "insert">;

/** The list's facts in one row: the lots earned, the tools tried so far and whether Home's list was hidden. Apart so a test can render its SQL. */
export function rewardsStateQuery(userId: string) {
  return sql`
    select
      (select coalesce(json_agg(cg.external_id), '[]'::json) from ${creditGrants} cg
        where cg.user_id = ${userId} and cg.source = 'earned') as earned,
      (select coalesce(json_agg(distinct mc.feature), '[]'::json) from ${modelCalls} mc
        where mc.user_id = ${userId} and mc.origin = 'player' and mc.status = 'spent' and mc.units > 0) as features,
      exists (select 1 from ${userPrefs} up where up.user_id = ${userId} and up.rewards_hidden_at is not null) as hidden`;
}

/**
 * What Earn free credits draws (Home and /credits), or null while the reader's switch is off. Read from the lots, so a row
 * is ticked once its credit is really there. Per request and outside every cached payload: a lot moves no data stamp.
 */
export async function readRewardsState(userId: string, env: NodeJS.ProcessEnv, now: Date = new Date()): Promise<{ state: RewardsState; hidden: boolean } | null> {
  if (!rewardCreditsEnabled(env)) return null;
  const { rows } = await db.execute<{ earned: string[]; features: string[]; hidden: boolean }>(rewardsStateQuery(userId));
  const row = rows[0];
  const has = new Set(row?.earned ?? []);
  return {
    state: {
      done: DISCOVERIES.filter((d) => has.has(rewardExternalId(userId, d))),
      toolsTried: toolsTried(row?.features ?? []),
      weekDone: has.has(rewardExternalId(userId, weekKey(now))),
    },
    hidden: row?.hidden === true,
  };
}

/** Hides Home's list for this account. Written ONLY while null: `user_prefs`' stamp trigger fires on a no-op update too. Apart so a test can render its SQL. */
export function hideRewardsWrite(userId: string, q: Writer = db) {
  return q
    .insert(userPrefs)
    .values({ userId, rewardsHiddenAt: sql`now()` })
    .onConflictDoUpdate({ target: userPrefs.userId, set: { rewardsHiddenAt: sql`now()` }, setWhere: isNull(userPrefs.rewardsHiddenAt) });
}

/**
 * The earned credits this player has not been told about, claimed as they are read: one update, so two tabs never name
 * the same credit twice. `earned` is how many of the six they hold now.
 */
export async function claimLanded(userId: string): Promise<{ keys: string[]; earned: number }> {
  const claimed = await db.update(creditGrants).set({ announcedAt: sql`now()` })
    .where(and(eq(creditGrants.userId, userId), eq(creditGrants.source, "earned"), isNull(creditGrants.announcedAt)))
    .returning({ externalId: creditGrants.externalId });
  if (claimed.length === 0) return { keys: [], earned: 0 };
  const held = await db.select({ externalId: creditGrants.externalId }).from(creditGrants)
    .where(and(eq(creditGrants.userId, userId), eq(creditGrants.source, "earned")));
  const has = new Set(held.map((h) => h.externalId));
  return { keys: claimed.flatMap((c) => (c.externalId ? [c.externalId] : [])), earned: DISCOVERIES.filter((d) => has.has(rewardExternalId(userId, d))).length };
}
