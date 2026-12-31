/**
 * What the reader's store charges for sealed precons, with the reader's alerts (docs/agents/catalog-prices-precons.md,
 * "Precon prices"). Read per request beside the cached precon payloads, never inside them: the prices move daily and an
 * alert is the reader's own, and neither moves the stamp those entries are keyed on.
 */
import { sql, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { feedAge } from "../feed/age";
import { pushKindEnabledAt } from "../push/kind-gate";
import type { Store } from "../stores/rows";
import { deckPriceKey, type PriceEdition } from "./price-key";
import type { DeckPrices, SealedPrice } from "./price-view";

type Q = Pick<typeof db, "execute">;

export type PriceRow = {
  deck_key: string; edition: PriceEdition; day: string; live: boolean; price_cents: number; quantity: number | null;
  inside_cents: number | null; url: string; checked_at: Date | string; target_cents: number | null;
};

/** Each deck and edition's newest row at `store`, whether it is of the store's newest day, and the reader's alert on it. */
export function preconPricesQuery(userId: string, store: Store, keys: readonly string[]): SQL {
  return sql`with head as (select max(day) as day, max(checked_at) as checked_at from precon_prices where store = ${store})
    select distinct on (pp.deck_key, pp.edition) pp.deck_key as deck_key, pp.edition as edition, pp.day::text as day, pp.day = hd.day as live,
      pp.price_cents as price_cents, pp.quantity as quantity, pp.inside_cents as inside_cents, pp.url as url, hd.checked_at as checked_at,
      pa.target_cents as target_cents
    from precon_prices pp
    cross join head hd
    left join precon_alerts pa on pa.user_id = ${userId} and pa.deck_key = pp.deck_key and pa.edition = pp.edition
    where pp.store = ${store} and pp.deck_key = any(${sql.param([...keys])}::text[])
    order by pp.deck_key, pp.edition, pp.day desc`;
}

/** `Dec 30`, of a store's day (no zone: the day is the store's own). */
const dayWords = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** One row as the screens draw it. For sale is the store's newest day with a count that is not 0. */
export function toSealedPrice(r: PriceRow, now: Date): SealedPrice {
  const forSale = r.live && r.quantity !== 0;
  // The cards' total is of the row's own day and says no day, so an old one is left out.
  const recent = now.getTime() - Date.parse(r.day) < 8 * 86_400_000;
  return {
    lowCents: forSale ? r.price_cents : null,
    quantity: forSale ? r.quantity : 0,
    ...(r.live && r.quantity === 0 ? { listedCents: r.price_cents } : {}),
    insideCents: recent ? r.inside_cents : null,
    url: r.url,
    checked: feedAge(new Date(r.checked_at).toISOString(), now.toISOString()),
    last: !forSale && r.quantity !== 0 ? { cents: r.price_cents, day: dayWords(r.day) } : null,
    alertCents: r.target_cents,
  };
}

/** The prices of these decks at `store`, by key and edition. A deck the store never listed is absent. */
export async function loadPreconPrices(userId: string, store: Store, keys: readonly string[], now = new Date(), q: Q = db): Promise<DeckPrices> {
  if (keys.length === 0) return {};
  const { rows } = await q.execute<PriceRow>(preconPricesQuery(userId, store, keys));
  const out: DeckPrices = {};
  for (const r of rows) (out[r.deck_key] ??= {})[r.edition] = toSealedPrice(r, now);
  return out;
}

/** The listed precon behind each key, where its list is out. */
export async function preconFilesByKey(keys: readonly string[], q: Q = db): Promise<Map<string, { fileName: string; name: string }>> {
  if (keys.length === 0) return new Map();
  const codes = [...new Set(keys.map((k) => k.slice(0, k.indexOf(":"))))];
  const { rows } = await q.execute<{ file_name: string; name: string; set_code: string }>(sql`
    select pc.file_name as file_name, pc.name as name, pc.set_code as set_code from precons pc
    where pc.twin_of is null and upper(pc.set_code) = any(${sql.param(codes)}::text[])`);
  const wanted = new Set(keys);
  return new Map(rows.flatMap((r) => {
    const key = deckPriceKey(r.set_code, r.name);
    return wanted.has(key) ? [[key, { fileName: r.file_name, name: r.name }] as const] : [];
  }));
}

/** Whether the news will also reach a device: one is set up, and its push for price drops is on. */
export async function pricePushOn(userId: string): Promise<boolean> {
  const { rows } = await db.execute<{ on: boolean }>(sql`
    select exists (select 1 from push_subscriptions ps left join user_prefs up on up.user_id = ps.user_id
      where ps.user_id = ${userId} and ${pushKindEnabledAt(sql`up`, sql`'price-drop'::text`)} is not null) as on`);
  return rows[0]?.on === true;
}
