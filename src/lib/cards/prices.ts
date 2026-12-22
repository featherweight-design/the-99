// Prices for one card's printings — the database half.
//
// Kept apart from `price-lookup.ts` for the reason `cards/price-fact.ts` and
// `decks/price-query.ts` are: the modal is a client component and imports the
// lookup, so nothing it reaches may import `db`.

import { sql } from "drizzle-orm";
import { db } from "../../db";
import { indexPriceRows, type PrintingPriceRow, type PrintingPrices } from "./price-lookup";
import { storeRows } from "../decks/price-query";
import type { Store } from "../stores/rows";

/**
 * Every printing of one oracle card, with whatever price the feed last carried.
 *
 * One statement, because the two halves must share a snapshot — the same reason
 * `price-query.ts:44-56` gives: an ingest committing between two statements would
 * leave the caller measuring rows from one snapshot against a newest from another,
 * and `priceState` reads that mismatch as `sold out` for every printing at once.
 * `left join … on true` is what keeps the newest row when nothing else matched.
 */
export async function loadPrintingPrices(oracleId: string, store: Store = "manapool"): Promise<PrintingPrices> {
  const result = await db.execute<PrintingPriceRow>(printingPricesQuery(oracleId, store));
  return indexPriceRows(result.rows as PrintingPriceRow[]);
}

/**
 * The statement, apart so a test can read it. THE STORE NAMES THE TABLE, as in `loadPrices`: Mana Pool renders the
 * text this statement had before stores, byte for byte; another store reads its own rows through `storeRows`, against
 * its own newest `as_of`, and carries `sold_out`, which `indexPriceRows` sets as the fact's `soldOut`.
 */
export function printingPricesQuery(oracleId: string, store: Store) {
  const other = store === "manapool" ? null : store;
  const newestFrom = other ? sql`printing_store_prices where store = ${other}` : sql`printing_prices`;
  const source = other ? storeRows(other) : sql`printing_prices`;
  const soldOutCol = other ? sql`,
           pp.sold_out          as sold_out` : sql``;
  return sql`
    with newest as (select max(as_of) as as_of from ${newestFrom})
    select n.as_of              as newest_as_of,
           p.scryfall_id        as scryfall_id,
           upper(p.set_code)    as set_code,
           p.collector_number   as collector_number,
           pp.price_cents       as price_cents,
           pp.price_cents_foil  as price_cents_foil,
           pp.price_cents_etched as price_cents_etched,
           pp.as_of             as as_of${soldOutCol}
      from newest n
      left join printings p on p.oracle_id = ${oracleId}
      left join ${source} pp on pp.scryfall_id = p.scryfall_id
  `;
}

/**
 * `loadPrintingPrices` for many cards, in one statement. The same columns and the same `newest` row, grouped
 * per oracle card and indexed by the same `indexPriceRows`, so each card's index is exactly the
 * one card details would build for it at the same store: the caller passes the reader's store. All of a card's printings, not only the owned ones:
 * `priceFor` names a set-only or name-only holding by counting the catalog's printings of it.
 *
 * A whole collection is `loadHeldPrintingPrices`: for the reference account (3,102 cards on staging) this reads 21,169 rows.
 */
export async function loadOwnedPrintingPrices(
  oracleIds: readonly string[],
  store: Store = "manapool",
): Promise<Map<string, PrintingPrices>> {
  if (oracleIds.length === 0) return new Map();
  return indexByCard((await db.execute<CardPriceRow>(ownedPrintingPricesQuery(oracleIds, store))).rows);
}

type CardPriceRow = PrintingPriceRow & { oracle_id: string };

function indexByCard(result: CardPriceRow[]): Map<string, PrintingPrices> {
  const byOracle = new Map<string, PrintingPriceRow[]>();
  for (const row of result) {
    const rows = byOracle.get(row.oracle_id);
    if (rows) rows.push(row);
    else byOracle.set(row.oracle_id, [row]);
  }
  return new Map([...byOracle].map(([oracleId, rows]) => [oracleId, indexPriceRows(rows)]));
}

/** The statement, apart so a test can read it. The store names the table exactly as `printingPricesQuery` has it. */
export function ownedPrintingPricesQuery(oracleIds: readonly string[], store: Store) {
  const other = store === "manapool" ? null : store;
  const newestFrom = other ? sql`printing_store_prices where store = ${other}` : sql`printing_prices`;
  const source = other ? storeRows(other) : sql`printing_prices`;
  const soldOutCol = other ? sql`,
           pp.sold_out          as sold_out` : sql``;
  return sql`
    with newest as (select max(as_of) as as_of from ${newestFrom}),
         owned as (select distinct unnest(${sql.param([...oracleIds])}::uuid[]) as oracle_id)
    select o.oracle_id          as oracle_id,
           n.as_of              as newest_as_of,
           p.scryfall_id        as scryfall_id,
           upper(p.set_code)    as set_code,
           p.collector_number   as collector_number,
           pp.price_cents       as price_cents,
           pp.price_cents_foil  as price_cents_foil,
           pp.price_cents_etched as price_cents_etched,
           pp.as_of             as as_of${soldOutCol}
      from newest n
      cross join owned o
      left join printings p on p.oracle_id = o.oracle_id
      left join ${source} pp on pp.scryfall_id = p.scryfall_id
  `;
}

/** A card of one reader's collection, and the printings of it they hold. */
export type HeldCard = { oracleId: string; printings: readonly { scryfallId?: string }[] };

/**
 * The prices of the printings one reader HOLDS, for `/collection`'s list and its Price sort: every held printing's
 * `priceFor` answer is the one `loadOwnedPrintingPrices` gives, from a sixth of the rows (3,606 against 21,169 for the
 * reference account), since an owned card's other printings are never asked about.
 *
 * It takes the cards rather than the user: the caller passes the collection snapshot it already read, so a card added
 * between two reads can never ship without its price.
 *
 * A HOLDING WITH NO ID IS NAMED BY COUNTING the card's printings (`priceFor`), so a card with one is read whole. So is a
 * card holding an id the catalog does not know under it: the first read finds no row for it, and a second asks for those.
 *
 * The index holds only what was read, so it answers for the held printings alone, never "the cheapest of this card".
 */
export async function loadHeldPrintingPrices(cards: readonly HeldCard[], store: Store): Promise<Map<string, PrintingPrices>> {
  const named = cards.filter((c) => c.printings.length > 0 && c.printings.every((p) => p.scryfallId));
  const exact = new Set(named);
  const [held, whole] = await Promise.all([
    loadPrintingsById(named.flatMap((c) => c.printings.map((p) => p.scryfallId as string)), store),
    loadOwnedPrintingPrices(cards.filter((c) => !exact.has(c)).map((c) => c.oracleId), store),
  ]);
  const unknown = named.filter((c) => {
    const known = held.get(c.oracleId)?.catalogIds;
    return !known || !c.printings.every((p) => known.includes(p.scryfallId as string));
  });
  // Later entries win, so a card read whole replaces the part of it the first read found.
  return new Map([...held, ...whole, ...await loadOwnedPrintingPrices(unknown.map((c) => c.oracleId), store)]);
}

async function loadPrintingsById(scryfallIds: readonly string[], store: Store): Promise<Map<string, PrintingPrices>> {
  if (scryfallIds.length === 0) return new Map();
  return indexByCard((await db.execute<CardPriceRow>(heldPrintingPricesQuery(scryfallIds, store))).rows);
}

/** `ownedPrintingPricesQuery` for printings named by id: the same columns, and no row for an id the catalog lacks. */
export function heldPrintingPricesQuery(scryfallIds: readonly string[], store: Store) {
  const other = store === "manapool" ? null : store;
  const newestFrom = other ? sql`printing_store_prices where store = ${other}` : sql`printing_prices`;
  const source = other ? storeRows(other) : sql`printing_prices`;
  const soldOutCol = other ? sql`,
           pp.sold_out          as sold_out` : sql``;
  return sql`
    with newest as (select max(as_of) as as_of from ${newestFrom}),
         held as (select distinct unnest(${sql.param([...scryfallIds])}::uuid[]) as scryfall_id)
    select p.oracle_id          as oracle_id,
           n.as_of              as newest_as_of,
           p.scryfall_id        as scryfall_id,
           upper(p.set_code)    as set_code,
           p.collector_number   as collector_number,
           pp.price_cents       as price_cents,
           pp.price_cents_foil  as price_cents_foil,
           pp.price_cents_etched as price_cents_etched,
           pp.as_of             as as_of${soldOutCol}
      from newest n
      cross join held h
      join printings p on p.scryfall_id = h.scryfall_id
      left join ${source} pp on pp.scryfall_id = p.scryfall_id
  `;
}
