import { sql } from "drizzle-orm";
import { db } from "../../db";
import { collectionItems, decks, friendLinks, ruleZeroResultSeats, trades } from "../../db/schema";

/**
 * The reward rules' facts that turn on another person (`src/lib/rewards/`): yes or no about the reader alone, never whom.
 * - `friend`: someone they are friends with holds a card or a deck, so an empty second account earns nothing.
 * - `traded`: a trade both people confirmed. `tradedThisWeek`: the second confirm landed since `since`.
 * - `tracked`: a game tracked at a Rule 0 table they sat at, `minMinutes` long or longer, saved with a result.
 * Apart so a test can render its SQL.
 */
export function socialRewardFactsQuery(userId: string, since: Date, minMinutes: number) {
  const finished = sql`(t.proposer_user_id = ${userId} or t.recipient_user_id = ${userId}) and t.status = 'traded' and t.proposer_confirmed_at is not null and t.recipient_confirmed_at is not null`;
  return sql`
    select
      exists (
        select 1 from ${friendLinks} fl
        where fl.user_id = ${userId} and (
          exists (select 1 from ${collectionItems} ci where ci.user_id = fl.friend_user_id and ci.quantity > 0)
          or exists (select 1 from ${decks} d where d.user_id = fl.friend_user_id)
        )
      ) as friend,
      exists (select 1 from ${trades} t where ${finished}) as traded,
      exists (select 1 from ${trades} t where ${finished} and greatest(t.proposer_confirmed_at, t.recipient_confirmed_at) >= ${since.toISOString()}::timestamptz) as traded_this_week,
      exists (
        select 1 from ${ruleZeroResultSeats} rs
        where rs.user_id = ${userId} and rs.saved_at - rs.started_at >= make_interval(mins => ${minMinutes})
      ) as tracked`;
}

export type SocialRewardFacts = { friend: boolean; traded: boolean; tradedThisWeek: boolean; tracked: boolean };

export async function readSocialRewardFacts(userId: string, since: Date, minMinutes: number): Promise<SocialRewardFacts> {
  const { rows } = await db.execute<{ friend: boolean; traded: boolean; traded_this_week: boolean; tracked: boolean }>(socialRewardFactsQuery(userId, since, minMinutes));
  const r = rows[0];
  return { friend: r?.friend === true, traded: r?.traded === true, tradedThisWeek: r?.traded_this_week === true, tracked: r?.tracked === true };
}

/** Both people on a trade the reader is on, so the confirm that finishes it can credit each; none for anyone else's. */
export async function tradePeople(viewerId: string, tradeId: string): Promise<string[]> {
  const { rows } = await db.execute<{ proposer: string; recipient: string }>(sql`
    select t.proposer_user_id as proposer, t.recipient_user_id as recipient from ${trades} t
    where t.id = ${tradeId} and (t.proposer_user_id = ${viewerId} or t.recipient_user_id = ${viewerId})`);
  return rows.flatMap((r) => [r.proposer, r.recipient]);
}

/** Everyone with a saved result at a table the reader has one at: a saved game can credit each, and a table's results go with it. */
export async function tablePeople(viewerId: string, tableId: string): Promise<string[]> {
  const { rows } = await db.execute<{ user_id: string }>(sql`
    select distinct rs.user_id from ${ruleZeroResultSeats} rs
    where rs.table_id = ${tableId}
      and exists (select 1 from ${ruleZeroResultSeats} mine where mine.table_id = ${tableId} and mine.user_id = ${viewerId})`);
  return rows.map((r) => r.user_id);
}
