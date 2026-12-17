import { sql, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { priceHistory } from "../../db/schema";
import type { Store } from "../stores/rows";
import { oracleValuesQuery, valuesQueryFor, type ValueRow } from "./value-sql";

/**
 * The collection's value today, by the Value box's rule (`value-sql.ts`): the head's "worth $X" (V2) and the Stats
 * collection card (Hugh 2026-12-17: one figure on Stats, History and the head). Reads `collection_items` and the
 * catalog's `price_history` only, so the cached `/decks` page that draws Stats is kept true by the reader's stamp and
 * the catalog generation, as every other figure on it.
 */

export type ValueTotals = { valueCents: number; pricedCopies: number; copies: number };

/**
 * The store's newest history day. A run that moved no price writes no history row, but the prices on its day are then
 * the newest row's, so the figure is the same either way. Exported for its `.toSQL()` test.
 */
export function historyDayQuery(store: Store): SQL {
  return sql`select max(h.day)::text as day from ${priceHistory} h where h.store = ${store}`;
}

/** The reader's figure today, or null when the store has no history day yet (the caller's own figure then stands). */
export async function liveCollectionTotals(userId: string, store: Store): Promise<ValueTotals | null> {
  const { rows: [d] } = await db.execute<{ day: string | null }>(historyDayQuery(store));
  if (!d?.day) return null;
  const { rows } = await db.execute<ValueRow>(valuesQueryFor(store, d.day, null, userId));
  const r = rows[0];
  return r ? { valueCents: Number(r.value_cents), pricedCopies: Number(r.priced_copies), copies: Number(r.copies) } : null;
}

/** The head's "worth $X" (V2): null when nothing is priced. */
export async function liveCollectionValue(userId: string, store: Store): Promise<number | null> {
  const t = await liveCollectionTotals(userId, store);
  return t && t.pricedCopies > 0 ? t.valueCents : null;
}

export type OracleValue = { cents: number; priced: number; copies: number };

/**
 * The reader's value today card by card (`oracleValuesQuery`), keyed on oracle id, or null when the store has no history
 * day yet (the caller's own figure then stands).
 */
export async function liveOracleValues(userId: string, store: Store): Promise<Map<string, OracleValue> | null> {
  const { rows: [d] } = await db.execute<{ day: string | null }>(historyDayQuery(store));
  if (!d?.day) return null;
  const { rows } = await db.execute<{ oracle_id: string; value_cents: number; priced_copies: number; copies: number }>(
    oracleValuesQuery(store, d.day, userId),
  );
  return new Map(rows.map((r) => [r.oracle_id, { cents: Number(r.value_cents), priced: Number(r.priced_copies), copies: Number(r.copies) }]));
}

/**
 * A deck's share of the reader's value: each card's in-deck copies at that card's own average per priced copy, never
 * more copies than are priced. So a share is never more than the whole. Pure.
 */
export function shareOf(values: ReadonlyMap<string, OracleValue>, inDeck: readonly { id: string; q: number }[]): number {
  let cents = 0;
  for (const { id, q } of inDeck) {
    const v = values.get(id);
    if (!v || v.priced === 0 || q <= 0) continue;
    cents += Math.round((v.cents / v.priced) * Math.min(q, v.priced));
  }
  return cents;
}
