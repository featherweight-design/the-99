import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { accountTombstones, creditGrants, deckGames, modelCalls, playerFeedback, trackerGames, userPrefs } from "../../db/schema";
import { tombstoneHash } from "../account/purge";
import { resolveFlags } from "../flags/snapshot";
import { lockSenderIn } from "../invites/send";
import { readSocialRewardFacts } from "../social/reward-facts";
import { rewardCreditsEnabled } from "./flag";
import { DISCOVERIES, EARNED_UNITS, TRACKED_GAME_MIN_MINUTES, earnedKeys, rewardExternalId, weekKey, weekStart, type RewardFacts, type RewardKey } from "./rule";

/**
 * Earned credits' only writer (`rule.ts` decides what earns). Each reward is one `earned` lot of one credit in
 * `credit_grants` that never expires, idempotent on its `external_id`, so any number of checks grants it once.
 */

/** The reader's own facts, one row. A tracker game lasts a week past its save, so the check runs at the save. Apart so a test can render its SQL. */
export function ownRewardFactsQuery(userId: string, since: Date, minMinutes: number) {
  return sql`
    select
      exists (select 1 from ${userPrefs} up where up.user_id = ${userId} and up.card_scanned_at is not null) as scanned,
      exists (
        select 1 from ${trackerGames} tg
        where tg.user_id = ${userId} and tg.saved_at - tg.started_at >= make_interval(mins => ${minMinutes})
      ) as tracked,
      exists (select 1 from ${playerFeedback} fb where fb.user_id = ${userId}) as feedback,
      exists (select 1 from ${deckGames} dg where dg.user_id = ${userId} and dg.created_at >= ${since.toISOString()}::timestamp) as logged_this_week,
      (select coalesce(json_agg(distinct mc.feature), '[]'::json) from ${modelCalls} mc
        where mc.user_id = ${userId} and mc.origin = 'player' and mc.status = 'spent' and mc.units > 0) as features`;
}

async function readRewardFacts(userId: string, now: Date): Promise<RewardFacts> {
  const since = weekStart(now);
  const [own, social] = await Promise.all([
    db.execute<{ scanned: boolean; tracked: boolean; feedback: boolean; logged_this_week: boolean; features: string[] }>(ownRewardFactsQuery(userId, since, TRACKED_GAME_MIN_MINUTES)),
    readSocialRewardFacts(userId, since, TRACKED_GAME_MIN_MINUTES),
  ]);
  const r = own.rows[0];
  return {
    scanned: r?.scanned === true,
    tracked: r?.tracked === true || social.tracked,
    traded: social.traded,
    tradedThisWeek: social.tradedThisWeek,
    feedback: r?.feedback === true,
    friend: social.friend,
    features: r?.features ?? [],
    loggedThisWeek: r?.logged_this_week === true,
  };
}

/**
 * Grants everything this reader has earned and not been given, and answers what landed now. Nothing while the reader's
 * switch is off. A reader who holds every reward open to them costs one indexed read. The write takes the account's
 * lock with its tombstone read under it, as `grantWelcome` does, so a deletion never leaves a lot behind.
 */
export async function grantRewards(userId: string, now: Date = new Date()): Promise<RewardKey[]> {
  if (!rewardCreditsEnabled(await resolveFlags(userId))) return [];
  const held = await db.select({ externalId: creditGrants.externalId }).from(creditGrants)
    .where(and(eq(creditGrants.userId, userId), eq(creditGrants.source, "earned")));
  const has = new Set(held.map((h) => h.externalId));
  const owed = (key: RewardKey) => !has.has(rewardExternalId(userId, key));
  if (![...DISCOVERIES, weekKey(now)].some(owed)) return [];
  const keys = earnedKeys(await readRewardFacts(userId, now), now).filter(owed);
  if (keys.length === 0) return [];
  return db.transaction(async (tx) => {
    await lockSenderIn(tx, userId);
    const [gone] = await tx.select({ id: accountTombstones.idHash }).from(accountTombstones).where(eq(accountTombstones.idHash, tombstoneHash(userId)));
    if (gone) return [];
    const inserted = await tx.insert(creditGrants)
      .values(keys.map((key) => ({ userId, source: "earned", units: EARNED_UNITS, externalId: rewardExternalId(userId, key) })))
      .onConflictDoNothing({ target: creditGrants.externalId })
      .returning({ externalId: creditGrants.externalId });
    const landed = new Set(inserted.map((i) => i.externalId));
    return keys.filter((key) => landed.has(rewardExternalId(userId, key)));
  });
}

/**
 * Remembers that this reader has added a card from the camera, whatever the switch says, so a scan made before it turned
 * on counts. Written ONLY while the column is null, because `user_prefs` carries the `user_data_touch` stamp trigger
 * (0123), which fires on a no-op update too. Apart so a test can render its SQL.
 */
export function markCardScannedWrite(userId: string, q: Pick<typeof db, "insert"> = db) {
  return q
    .insert(userPrefs)
    .values({ userId, cardScannedAt: sql`now()` })
    .onConflictDoUpdate({ target: userPrefs.userId, set: { cardScannedAt: sql`now()` }, setWhere: isNull(userPrefs.cardScannedAt) });
}
