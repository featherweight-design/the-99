import { sql, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { collectionItems, collectionValueDays } from "../../db/schema";
import type { PriceHistoryResult } from "../stores/price-history";
import type { Store } from "../stores/rows";
import { valuesQueryFor } from "./value-sql";

export { holdingsQuery, type ValueRow } from "./value-sql";

/**
 * Collection value over time (design handoff `design_handoff_the99_collection_value`, Q1: a daily total per account
 * per store). Each price run, after its own transaction commits, writes every account's value for the day its
 * `price_history` write covered (`recordCollectionValues`). The reader (`value-read.ts`) draws the line from these rows
 * and replaces the newest day with the same figure computed live, so cards added today show today.
 *
 * One figure, one rule (its SQL in `value-sql.ts`): a holding's value is its copies × the price of ITS printing in ITS finish on that
 * day, from `price_history` (the newest row on or before the day). A holding resolves to a printing the way
 * `priceFor` (`src/lib/cards/price-lookup.ts`) does: its own id when the catalog knows it, else the one printing its
 * set and collector number name, else the one printing of the card in its set; a holding naming two printings is
 * silent (no figure). Basic lands are left out, as every collection count leaves them out. A printing that left a
 * store's live rows keeps its last recorded price, as the history does.
 */

/**
 * Every account the write covers: each with a collection row, and each with a value row in the store already, so one
 * that emptied its collection (or holds only basic lands) is worth 0 that day, not its last figure.
 */
function allAccounts(store: Store): SQL {
  return sql`select ci.user_id from ${collectionItems} ci
    union select d.user_id from ${collectionValueDays} d where d.store = ${store}`;
}

/** `valuesQueryFor` over one account, or (no `userId`) every account the write covers. Exported for its `.toSQL()` test. */
export function valuesQuery(store: Store, day: string, prevDay: string | null, userId?: string): SQL {
  return valuesQueryFor(store, day, prevDay, userId ?? allAccounts(store));
}

/**
 * The store's newest recorded value day before `day`, and its newest recorded value day at all. Exported for its
 * `.toSQL()` test.
 */
export function prevDayQuery(store: Store, day: string): SQL {
  return sql`select (max(d.day) filter (where d.day < ${day}::date))::text as prev_day, max(d.day)::text as newest_day
    from ${collectionValueDays} d where d.store = ${store}`;
}

/** Held for the write's transaction, so two runs of one store never interleave. Exported for its `.toSQL()` test. */
export function valueLockQuery(store: Store): SQL {
  return sql`select pg_advisory_xact_lock(hashtext(${`collection_value_days:${store}`}))`;
}

/**
 * Replaces the store's rows for `day` with every account's value that day. Two runs of one store on one day rewrite
 * the day rather than pile on; `valueLockQuery` keeps two runs of one store from interleaving their delete and insert.
 * Exported for its `.toSQL()` test.
 */
export function writeValuesQueries(store: Store, day: string, prevDay: string | null): { clear: SQL; insert: SQL } {
  return {
    clear: sql`delete from ${collectionValueDays} d where d.store = ${store} and d.day = ${day}::date`,
    insert: sql`insert into ${collectionValueDays}
        (user_id, store, day, value_cents, price_move_cents, priced_copies, copies)
      select x.user_id, ${store}, ${day}::date, x.value_cents, x.price_move_cents, x.priced_copies, x.copies
      from (${valuesQuery(store, day, prevDay)}) x`,
  };
}

export type CollectionValueResult = {
  store: Store;
  /** The day written, or null when nothing was (see `skipped`). */
  day: string | null;
  written: number;
  skipped: "no-table" | "no-history" | "no-day" | "older-day" | null;
};

/** Whether the value table exists: a price run can reach a database before its migration does. */
export async function collectionValueTableExists(): Promise<boolean> {
  const { rows } = await db.execute<{ ok: boolean }>(sql`select to_regclass('public.collection_value_days') is not null as ok`);
  return rows[0]?.ok === true;
}

/**
 * Writes every account's value for the day the run's history covered, in its own transaction, AFTER the price
 * transaction has committed: an account read here never holds up the price write, and a failure here leaves the
 * prices standing. Writes nothing when the history wrote no day, or refused an older one.
 */
export async function recordCollectionValues(store: Store, history: PriceHistoryResult | null): Promise<CollectionValueResult> {
  if (history === null) return { store, day: null, written: 0, skipped: "no-history" };
  if (history.day === null) return { store, day: null, written: 0, skipped: "no-day" };
  if (history.olderThan !== null) return { store, day: null, written: 0, skipped: "older-day" };
  if (!(await collectionValueTableExists())) return { store, day: null, written: 0, skipped: "no-table" };
  const day = history.day;
  const written = await db.transaction(async (tx): Promise<number | null> => {
    await tx.execute(valueLockQuery(store));
    // Read under the lock, so a second run of the store waits and then sees the first one's day.
    const { rows: [prev] } = await tx.execute<{ prev_day: string | null; newest_day: string | null }>(prevDayQuery(store, day));
    // Never backwards, as the history: a run finishing after a later day's run would measure that later day's move
    // from the wrong day. ISO dates compare as strings.
    if (prev?.newest_day && day < prev.newest_day) return null;
    const { clear, insert } = writeValuesQueries(store, day, prev?.prev_day ?? null);
    await tx.execute(clear);
    const { rows } = await tx.execute<{ written: number }>(
      sql`with ins as (${insert} returning 1) select count(*)::int as written from ins`,
    );
    return Number(rows[0]?.written ?? 0);
  });
  if (written === null) return { store, day: null, written: 0, skipped: "older-day" };
  return { store, day, written, skipped: null };
}

/** The run's log line for the values: what it wrote, or why it wrote nothing. */
export function describeValues(r: CollectionValueResult): string {
  switch (r.skipped) {
    case "no-table": return `Collection values (${r.store}): not written; this database has not applied its migration yet.`;
    case "no-history": return `Collection values (${r.store}): not written; the price history was not written.`;
    case "no-day": return `Collection values (${r.store}): not written; the store has no live prices.`;
    case "older-day": return `Collection values (${r.store}): not written; the live day is older than one already recorded.`;
    default: return `Collection values (${r.store}): ${r.written} accounts recorded for ${r.day}.`;
  }
}

/**
 * The run's step for the values, logged and NON-FATAL: the prices have committed, and the run's exit code stays
 * theirs. A day missed here is written by the next run's live figure for its own day, but the missed day stays empty.
 */
export async function recordCollectionValuesLogged(store: Store, history: PriceHistoryResult | null): Promise<void> {
  try {
    console.log(describeValues(await recordCollectionValues(store, history)));
  } catch (error) {
    console.error(`Collection values (${store}) were not written this run (the prices stand):`, error);
  }
}
