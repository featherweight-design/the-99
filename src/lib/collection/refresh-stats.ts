import { sql } from "drizzle-orm";
import { db } from "../../db";

/**
 * A write this big moves the table's planner statistics. Under it, autovacuum's own analyze keeps up.
 */
export const BULK_WRITE_ROWS = 200;

/**
 * Refreshes `collection_items`' planner statistics right after a bulk write commits (R1).
 *
 * WHY. A new account's rows are absent from the table's statistics until autovacuum's analyze runs, minutes later.
 * Until then the planner estimates the player's collection at about one row. `ownBothPairsQuery` joins that set to
 * itself and to the whole Spellbook variant table, and on that estimate it chooses a nested loop that rescans the
 * set once per variant row: the first Collection view after an upload then ran for over a minute (62s and 69s in
 * production, 113s and 116s on staging), where the same query on the same rows runs in 174ms once analyzed.
 * Reproduced on a scratch branch: a fresh user's 3,235 rows with no analyze never finished; after
 * `analyze collection_items` the query took 174ms.
 *
 * Awaited inside the request, before the caller invalidates, so no reader rebuilds a list on the stale estimate:
 * the analyze reads a bounded sample (21ms measured on local-dev) and takes a lock that blocks no read or write. NON-FATAL, the write has
 * already committed and an unrefreshed table is only slow, never wrong.
 */
export async function refreshCollectionStats(rowsWritten: number): Promise<void> {
  if (rowsWritten < BULK_WRITE_ROWS) return;
  await analyzeCollectionItems();
}

/** The unconditional form, for an upload: a new account's file of any size starts with no statistics at all. */
export async function analyzeCollectionItems(): Promise<void> {
  try {
    await db.execute(sql`analyze collection_items`);
  } catch (error) {
    console.error("collection_items analyze failed after its write committed", error);
  }
}
