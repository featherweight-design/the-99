/**
 * Which ledger entry a side's trade confirm stands on, and the two writes that move it: the confirm itself
 * (`trade-confirm.ts`) and a revert pressed in Collection history (`collection/write.ts`, `followTradeRevert`). Apart
 * from `trade-confirm.ts`, which writes the collection, so the collection write can import it without a cycle.
 */
import { sql, type SQL } from "drizzle-orm";
import type { db } from "../../db";
import { collectionHistory, trades } from "../../db/schema";

/** Records the write that landed. A rescind that wins the race after the claim still settles, so the collection change keeps its ledger link for Undo. */
export function settleQuery(viewerId: string, tradeId: string, now: Date, wrote: boolean, claimId: string, replaceClaim = false): SQL {
  // The reader's own claim gives way when asked (a claim that never wrote names no entry); the friend's never does.
  const kept = (column: SQL, side: SQL) => (replaceClaim ? sql`case when ${side} = ${viewerId} then null else ${column} end` : column);
  const at = sql`${now.toISOString()}::timestamptz`;
  return sql`update ${trades} str set
      proposer_confirmed_at = case when str.proposer_user_id = ${viewerId} then ${at} else str.proposer_confirmed_at end,
      recipient_confirmed_at = case when str.recipient_user_id = ${viewerId} then ${at} else str.recipient_confirmed_at end,
      proposer_confirm_history_id = case when str.proposer_user_id = ${viewerId} and not ${wrote} then null else coalesce(${kept(sql`str.proposer_confirm_history_id`, sql`str.proposer_user_id`)}, case when str.proposer_user_id = ${viewerId} then ${claimId}::uuid end) end,
      recipient_confirm_history_id = case when str.recipient_user_id = ${viewerId} and not ${wrote} then null else coalesce(${kept(sql`str.recipient_confirm_history_id`, sql`str.recipient_user_id`)}, case when str.recipient_user_id = ${viewerId} then ${claimId}::uuid end) end
    where str.id = ${tradeId} and str.status in ('accepted', 'traded', 'rescinded')
      and ((str.proposer_user_id = ${viewerId} and str.proposer_marked_at is not null and str.proposer_confirmed_at is null)
        or (str.recipient_user_id = ${viewerId} and str.recipient_marked_at is not null and str.recipient_confirmed_at is null))
    returning str.id`;
}

/** Takes back the confirm that stands on one of `entryIds`: the side reads as marked traded with its collection still to update. */
export function unsettleQuery(viewerId: string, entryIds: readonly string[]): SQL {
  const ids = sql.param([...entryIds]);
  const mine = sql`(utr.proposer_user_id = ${viewerId} and utr.proposer_confirm_history_id = any(${ids}::uuid[]))`;
  const theirs = sql`(utr.recipient_user_id = ${viewerId} and utr.recipient_confirm_history_id = any(${ids}::uuid[]))`;
  return sql`update ${trades} utr set
      proposer_confirmed_at = case when ${mine} then null else utr.proposer_confirmed_at end,
      proposer_confirm_history_id = case when ${mine} then null else utr.proposer_confirm_history_id end,
      recipient_confirmed_at = case when ${theirs} then null else utr.recipient_confirmed_at end,
      recipient_confirm_history_id = case when ${theirs} then null else utr.recipient_confirm_history_id end
    where ${mine} or ${theirs}`;
}

/**
 * The trade a chain of reverts goes back to, and how many reverts lie between: `entryId`'s own source at depth 0, the
 * entry it reverts at depth 1, and so on, with every entry's id. No row when the chain's first entry is not a trade's.
 */
export function revertedTradeQuery(viewerId: string, entryId: string): SQL {
  return sql`with recursive chain as (
      select rch.id, rch.reverts_id, rch.source, 0 as depth from ${collectionHistory} rch
        where rch.id = ${entryId}::uuid and rch.user_id = ${viewerId}
      union all
      select nch.id, nch.reverts_id, nch.source, chain.depth + 1 from ${collectionHistory} nch
        join chain on nch.id = chain.reverts_id where nch.user_id = ${viewerId})
    select substring(chain.source from 7) as trade_id, chain.depth as depth,
        (select array_agg(ach.id::text) from chain ach) as ids from chain
      where chain.reverts_id is null and chain.source like 'trade:%'`;
}

/**
 * Keeps a trade in step with a revert in the ledger, in the revert's own transaction. Reverting the entry a confirm
 * stands on takes the confirm back, so the trade offers Update collection again. Reverting THAT revert puts the copies
 * back, so the trade reads as updated again and stands on the new entry, unless the player has already updated it another way
 * (`settleQuery` writes only an unconfirmed side).
 */
export async function followTradeRevert(
  tx: Pick<typeof db, "execute">, viewerId: string, revert: { id: string; entryId: string }, now = new Date(),
): Promise<void> {
  const [from] = (await tx.execute<{ trade_id: string; depth: number; ids: string[] }>(revertedTradeQuery(viewerId, revert.entryId))).rows;
  if (!from) return;
  // An even depth is the trade's write standing (the entry itself, or a revert undone); an odd one is that write undone.
  // Matched on the chain's own ids, so a later confirm, which is another entry, is never taken back with it.
  await tx.execute(Number(from.depth) % 2 === 0
    ? unsettleQuery(viewerId, from.ids)
    : settleQuery(viewerId, from.trade_id, now, true, revert.id, true));
}
