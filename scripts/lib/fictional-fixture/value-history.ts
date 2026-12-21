// The base stage's value history: a few months of Mana Pool prices for the printings the account holds, and the app's
// own daily value write (`recordCollectionValues`) run once per price day, so /collection/history draws its Value box
// (it draws nothing when no day is priced, V10). Prices are the live Mana Pool figure scaled by a rising factor with
// two small dips, so the line climbs and the ranges show a gain. Today is the last price day, so the box's live day
// recomputes from these rows and stays priced. Only Mana Pool, the store a reader with no choice prices in.
import { DAY, type Ctx } from "./context";

const STORE = "manapool" as const;

/** Days before today with a price change, oldest first, and the factor on the live price that day. */
export const VALUE_DAYS: readonly (readonly [number, number])[] = [
  [120, 0.78], [105, 0.8], [90, 0.84], [75, 0.83], [60, 0.88], [45, 0.9], [30, 0.93], [20, 0.92], [10, 0.96], [3, 0.98], [0, 1],
];

function isoDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export async function writeValueHistory(ctx: Ctx): Promise<void> {
  const { sql, viewer } = ctx;
  const { recordCollectionValues } = await import("../../../src/lib/collection/value");
  const now = Date.now();
  let written = 0;
  for (const [ago, factor] of VALUE_DAYS) {
    const day = isoDay(now - ago * DAY);
    await sql`insert into price_history (scryfall_id, store, day, price_cents, price_cents_foil, price_cents_etched)
      select distinct p.scryfall_id, ${STORE}, ${day}::date,
        round(pp.price_cents * ${factor}::numeric)::int, round(pp.price_cents_foil * ${factor}::numeric)::int, round(pp.price_cents_etched * ${factor}::numeric)::int
      from collection_items ci
      join printings p on p.oracle_id = ci.oracle_id and (ci.set_code = '' or p.set_code = ci.set_code)
      join printing_prices pp on pp.scryfall_id = p.scryfall_id
      where ci.user_id = ${viewer}
      on conflict (scryfall_id, store, day) do update set price_cents = excluded.price_cents,
        price_cents_foil = excluded.price_cents_foil, price_cents_etched = excluded.price_cents_etched`;
    const result = await recordCollectionValues(STORE, { store: STORE, day, written: 1, olderThan: null });
    if (result.skipped !== null) throw new Error(`recordCollectionValues skipped ${day}: ${result.skipped}`);
    written += result.written;
  }
  const [last] = (await sql`select priced_copies, value_cents from collection_value_days
    where user_id = ${viewer} and store = ${STORE} order by day desc limit 1`) as { priced_copies: number; value_cents: string }[];
  if (!last || Number(last.priced_copies) === 0) throw new Error("the value history priced no copy on its last day");
  console.log(`value history: ${VALUE_DAYS.length} ${STORE} days, ${written} account rows, ${last.priced_copies} copies priced today`);
}
