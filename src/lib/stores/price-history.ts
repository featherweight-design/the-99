import { sql, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { priceHistory, printingPrices, printingStorePrices } from "../../db/schema";
import type { Store } from "./rows";

/**
 * The daily price history (`price_history`, see its note in `src/db/schema.ts`). Each price run calls
 * `recordPriceHistory` inside its own transaction, after its upserts, so the history moves with the prices or not at
 * all. Nothing reads it yet: it is written ahead of any reader because a day not written can never be fetched again.
 */

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type PriceHistoryResult = {
  store: Store;
  /** The live day the run wrote, or null when the store has no live row. */
  day: string | null;
  written: number;
  /** Set when nothing was written because the live day is older than this, the store's newest recorded day. */
  olderThan: string | null;
};

/** Whether the history table exists: a price run can reach a database before its migration does. */
export async function priceHistoryTableExists(): Promise<boolean> {
  const { rows } = await db.execute<{ ok: boolean }>(sql`select to_regclass('public.price_history') is not null as ok`);
  return rows[0]?.ok === true;
}

/**
 * The store's live rows, as `(scryfall_id, day, price_cents, price_cents_foil, price_cents_etched)`: the rows at the
 * store's newest `as_of`, the same liveness rule every price read keeps. A row with no figure at all is left out.
 * Exported for its `.toSQL()` test.
 */
export function liveRowsQuery(store: Store): SQL {
  const live = store === "manapool"
    ? sql`select s.scryfall_id, s.as_of, s.price_cents, s.price_cents_foil, s.price_cents_etched
        from ${printingPrices} s
        where s.as_of = (select max(m.as_of) from ${printingPrices} m)`
    : sql`select s.scryfall_id, s.as_of, s.price_cents, s.price_cents_foil, s.price_cents_etched
        from ${printingStorePrices} s
        where s.store = ${store}
          and s.as_of = (select max(m.as_of) from ${printingStorePrices} m where m.store = ${store})`;
  return sql`select l.scryfall_id, l.as_of::date as day, l.price_cents, l.price_cents_foil, l.price_cents_etched
    from (${live}) l
    where l.price_cents is not null or l.price_cents_foil is not null or l.price_cents_etched is not null`;
}

/**
 * The store's live day, and its newest recorded day. Mana Pool's upsert has no never-backwards guard, so a stale feed
 * can move its live day back; the write refuses a day older than one already recorded rather than rewrite the past
 * from a later fetch. Exported for its `.toSQL()` test.
 */
export function daysQuery(store: Store): SQL {
  return sql`select (select max(l.day)::text from (${liveRowsQuery(store)}) l) as live_day,
    (select max(h.day)::text from ${priceHistory} h where h.store = ${store}) as newest_day`;
}

/**
 * Replaces the live printings' history rows for the live day: each live printing's row for that day is deleted
 * first, then a row is written for each live printing whose figures differ from its newest row BEFORE that day (or
 * that has none). So a second run on the same day rewrites that day rather than piling on, and a price that went
 * back to yesterday's leaves no row. Only LIVE printings' rows are cleared: a printing that sold out between two
 * runs on one day keeps the row the first run wrote, since its last price stands. Exported for its `.toSQL()` test.
 */
export function writeHistoryQueries(store: Store): { clear: SQL; insert: SQL } {
  const live = liveRowsQuery(store);
  const clear = sql`delete from ${priceHistory} h
    using (${live}) v
    where h.store = ${store} and h.scryfall_id = v.scryfall_id and h.day = v.day`;
  const insert = sql`insert into ${priceHistory}
      (scryfall_id, store, day, price_cents, price_cents_foil, price_cents_etched)
    select v.scryfall_id, ${store}, v.day, v.price_cents, v.price_cents_foil, v.price_cents_etched
    from (${live}) v
    left join lateral (
      select true as found, h.price_cents, h.price_cents_foil, h.price_cents_etched
      from ${priceHistory} h
      where h.scryfall_id = v.scryfall_id and h.store = ${store} and h.day < v.day
      order by h.day desc
      limit 1
    ) last on true
    where last.found is null
      or (last.price_cents, last.price_cents_foil, last.price_cents_etched)
        is distinct from (v.price_cents, v.price_cents_foil, v.price_cents_etched)
    on conflict (scryfall_id, store, day) do update set
      price_cents = excluded.price_cents,
      price_cents_foil = excluded.price_cents_foil,
      price_cents_etched = excluded.price_cents_etched`;
  return { clear, insert };
}

/** Writes the store's history for its live day, in the caller's transaction. Returns the rows written. */
export async function recordPriceHistory(tx: Tx, store: Store): Promise<PriceHistoryResult> {
  const { rows: [days] } = await tx.execute<{ live_day: string | null; newest_day: string | null }>(daysQuery(store));
  const liveDay = days?.live_day ?? null;
  const newestDay = days?.newest_day ?? null;
  if (liveDay === null) return { store, day: null, written: 0, olderThan: null };
  // ISO dates compare as strings.
  if (newestDay !== null && liveDay < newestDay) return { store, day: liveDay, written: 0, olderThan: newestDay };
  const { clear, insert } = writeHistoryQueries(store);
  await tx.execute(clear);
  // Counted in the statement: the first run writes every live printing, and returning ~100k rows to count them is waste.
  const { rows } = await tx.execute<{ written: number; day: string | null }>(
    sql`with ins as (${insert} returning day) select count(*)::int as written, max(day)::text as day from ins`,
  );
  return { store, day: liveDay, written: Number(rows[0]?.written ?? 0), olderThan: null };
}

/** The run's log line for the history: what it wrote, or why it wrote nothing. */
export function describeHistory(history: PriceHistoryResult | null): string {
  if (!history) return "Price history not written: this database has not applied its migration yet.";
  if (history.olderThan) {
    return `Price history (${history.store}): not written; the live day ${history.day} is older than ${history.olderThan}, already recorded.`;
  }
  if (history.day === null) return `Price history (${history.store}): not written; the store has no live prices.`;
  if (history.written === 0) return `Price history (${history.store}): no figure changed on ${history.day} since the last day recorded.`;
  return `Price history (${history.store}): ${history.written} printings recorded for ${history.day}.`;
}
