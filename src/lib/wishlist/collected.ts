/**
 * COLLECTED leaves the wishlist (Social R2 G5, Hugh, 2026-10-15, reversing Q9's "stays until cleared"). A line
 * whose card the collection holds as many copies of as the player wants, deck copies included, is deleted by the
 * write that got it there, in that write's own transaction, and recorded in `wishlist_collected` for the tab's
 * one-time strip. A line that names a printing counts only that printing's copies (`held.ts`). A read never deletes: it filters such a line out (`wishlist.ts`), so a line a path outside the
 * chokepoints left behind is hidden until the next collection write sweeps it.
 *
 * The chokepoints: `applyCollectionChange` (every ledger write: an upload's Add and Sync, Add cards, an edited
 * count, a precon add, a deck imported as owned, a Revert) and `replaceCollection` (an upload's Replace). A want SET
 * at or below what is held (`setWishlistQuantity`) leaves no line either, but is not recorded here: the player made
 * that change themselves, and the strip names what was collected since they last looked. Synced lines (cart on your
 * wishlist) are swept by the same statement, by their own any-printing test.
 */
import { desc, eq, sql, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { cards, wishlistCollected } from "../../db/schema";
import { heldCopies } from "./held";

type Executor = Pick<typeof db, "execute">;

/**
 * One card a write collected, as its ledger entry keeps it (`collection_history.collected`). `line` is the hand-added
 * row as it stood, in the database's own JSON; null when only a deck's line left, which the sync writes again itself
 * once the deck needs the card.
 */
export type CollectedLine = { oracleId: string; line: Record<string, unknown> | null };

/** The per-player lock the sync's writes and the collected sweep share (transaction-scoped). */
export function wishlistSyncLock(userId: string): SQL {
  return sql`select pg_advisory_xact_lock(hashtext('wishlist-sync'), hashtext(${userId}))`;
}

/**
 * Deletes every line of the player's wishlist the collection now reaches, and records each in
 * `wishlist_collected` (a card collected again re-dates its row). Run INSIDE the collection write's transaction,
 * after its rows are written, so the line leaves exactly when the copies arrive and a rolled-back write takes the
 * delete back with it. Answers each card that left with the hand line it had, for the entry to keep (`restoreCollectedIn`).
 *
 * Both sides of the wishlist (`lines.ts`), each by its own held test: a hand line by its printing, a synced line by
 * any printing (its `wishlist_synced_decks` rows leave with it, by the cascade). A card is recorded once, at the larger
 * want of the sides that left (one `on conflict` cannot touch a row twice), and a synced line that leaves while the
 * card's hand line still stands records nothing: the card is still on the list.
 *
 * It takes the wishlist sync's per-player lock first (`wishlistSyncLock`), so a sync pass and a collection write never
 * interleave: a pass that wrote first is swept here, and a pass that runs after sees this write's stamp and stands down.
 */
export async function sweepCollectedIn(tx: Executor, userId: string): Promise<CollectedLine[]> {
  await tx.execute(wishlistSyncLock(userId));
  const { rows } = await tx.execute<{ oracle_id: string; line: Record<string, unknown> | null }>(sql`
    with gone_hand as (
      delete from wishlist_items w
      where w.user_id = ${userId}
        and w.quantity <= ${heldCopies(sql`w.user_id`, sql`w.oracle_id`, sql`w.scryfall_id`)}
      returning w.oracle_id, w.quantity, to_jsonb(w) as line
    ), gone_synced as (
      delete from wishlist_synced s
      where s.user_id = ${userId}
        and s.quantity <= ${heldCopies(sql`s.user_id`, sql`s.oracle_id`, sql`null`)}
      returning s.oracle_id, s.quantity
    ), gone as (
      select gh.oracle_id, gh.quantity from gone_hand gh
      union all
      select gs.oracle_id, gs.quantity from gone_synced gs
      where not exists (
        select 1 from wishlist_items sw where sw.user_id = ${userId} and sw.oracle_id = gs.oracle_id
          and not exists (select 1 from gone_hand gh2 where gh2.oracle_id = gs.oracle_id)
      )
    ), noted as (
      insert into wishlist_collected (user_id, oracle_id, quantity)
      select ${userId}, g.oracle_id, max(g.quantity) from gone g group by g.oracle_id
      on conflict (user_id, oracle_id) do update set quantity = excluded.quantity, collected_at = now()
      returning oracle_id
    )
    select n.oracle_id, gl.line from noted n left join gone_hand gl on gl.oracle_id = n.oracle_id
  `);
  return rows.map((r) => ({ oracleId: r.oracle_id, line: r.line }));
}

/**
 * Puts back what a write collected, when that write is reverted: each hand line the collection no longer reaches, as it
 * stood, and no notice for a card that is wanted again. Run INSIDE the revert's transaction, after its rows. A card other
 * copies still cover stays collected and its notice (or the player's ✕ on it) stands, and a line the player has since
 * added by hand is kept as it is. A printing the catalog dropped meanwhile comes back as any printing, as the foreign
 * key would have left it.
 */
export async function restoreCollectedIn(tx: Executor, userId: string, collected: readonly CollectedLine[]): Promise<void> {
  if (collected.length === 0) return;
  await tx.execute(wishlistSyncLock(userId));
  const ids = sql.param(collected.map((c) => c.oracleId));
  const lines = collected.flatMap((c) => (c.line ? [c.line] : []));
  // The owner is the reverting player, never the JSON's own `user_id`. A notice goes with a line put back, or when no
  // printing covers its want any more (a deck's line, which the sync writes again itself).
  await tx.execute(sql`
    with back as (
      insert into wishlist_items (user_id, oracle_id, quantity, created_at, price_at_add_cents, price_noticed_at, price_store, scryfall_id)
      select ${userId}, l.oracle_id, l.quantity, l.created_at, l.price_at_add_cents, l.price_noticed_at, l.price_store, pr.scryfall_id
      from jsonb_populate_recordset(null::wishlist_items, ${JSON.stringify(lines)}::jsonb) l
      join cards c on c.oracle_id = l.oracle_id
      left join printings pr on pr.scryfall_id = l.scryfall_id
      where l.quantity > ${heldCopies(userId, sql`l.oracle_id`, sql`pr.scryfall_id`)}
      on conflict (user_id, oracle_id) do nothing
      returning oracle_id
    )
    delete from wishlist_collected wc
    where wc.user_id = ${userId} and wc.oracle_id = any(${ids}::uuid[])
      and (wc.oracle_id in (select b.oracle_id from back b)
        or wc.quantity > ${heldCopies(sql`wc.user_id`, sql`wc.oracle_id`, sql`null`)})
  `);
}

export type CollectedNotice = { oracleId: string; name: string; quantity: number; collectedAt: Date };

/**
 * The most notices one strip draws. Its ✕ sends back exactly what it drew, and the dismiss action refuses a longer
 * list, so the read stops here: anything past it is drawn by the next strip, once this one is dismissed.
 */
export const MAX_COLLECTED_NOTICES = 200;

/** What has left the viewer's wishlist as collected since the strip was last dismissed, newest first, at most
    `MAX_COLLECTED_NOTICES`. */
export async function loadCollectedNotices(viewerId: string): Promise<CollectedNotice[]> {
  return db
    .select({
      oracleId: wishlistCollected.oracleId,
      name: cards.name,
      quantity: wishlistCollected.quantity,
      collectedAt: wishlistCollected.collectedAt,
    })
    .from(wishlistCollected)
    .innerJoin(cards, eq(cards.oracleId, wishlistCollected.oracleId))
    .where(eq(wishlistCollected.userId, viewerId))
    .orderBy(desc(wishlistCollected.collectedAt), wishlistCollected.oracleId)
    .limit(MAX_COLLECTED_NOTICES);
}

/**
 * The strip's ✕: forgets EXACTLY the notices the strip drew, each by its card and the `collectedAt` it was read with.
 * Never "everything up to a time": a collection write that started earlier but committed later dates its notice
 * before the read, and the strip never showed it. A card collected again since the read has a later `collectedAt`,
 * so it stays for the next strip too. Compared to the millisecond, the precision a Date carries, in UTC: the column
 * is a UTC wall clock with no zone, and a raw Date parameter reaches Postgres in the server's local time, so each is
 * sent as an ISO instant and turned back into a UTC wall clock.
 */
export async function dismissCollected(viewerId: string, shown: readonly Pick<CollectedNotice, "oracleId" | "collectedAt">[]): Promise<number> {
  if (shown.length === 0) return 0;
  const drawn = sql.join(
    shown.map((n) => sql`(${n.oracleId}::uuid, (${n.collectedAt.toISOString()}::timestamptz at time zone 'UTC'))`),
    sql`, `,
  );
  const { rows } = await db.execute<{ oracle_id: string }>(sql`
    delete from wishlist_collected w
    using (values ${drawn}) as d(oracle_id, collected_at)
    where w.user_id = ${viewerId}
      and w.oracle_id = d.oracle_id
      and date_trunc('milliseconds', w.collected_at) = d.collected_at
    returning w.oracle_id
  `);
  return rows.length;
}
