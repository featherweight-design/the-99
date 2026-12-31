/**
 * Saves what each precon costs at each store for a day (`precon_prices`), from the stores' sealed products. Run daily by
 * `scripts/seed-sealed-prices.ts`, each store on its own: one store failing leaves the others saved and its own last day
 * standing. docs/agents/catalog-prices-precons.md, "Precon prices".
 */
import { sql } from "drizzle-orm";
import { db } from "../../db";
import { preconPrices } from "../../db/schema";
import { loadAnnouncedDeckNames } from "../announcements/collecting-read";
import { storeRows } from "../decks/price-query";
import type { Store } from "../stores/rows";
import type { SealedOffer, SealedOffers } from "../stores/sealed";
import { deckIndex, deckPriceKey, editionOf, matchSealedDeck, type KnownDeck, type PriceEdition } from "./price-key";
import { loadUpcomingSets, RELEASED_GRACE_DAYS, utcDay } from "./upcoming";

/**
 * Every deck we have a page or a tile for: the listed precons, and the decks an announced set's post names. A set's lists can
 * arrive days after its release, so a set just out keeps its announced names until every one could be listed: a deck known by
 * neither would read as none for sale.
 */
export async function loadKnownDecks(now = new Date()): Promise<KnownDeck[]> {
  const listed = (await db.execute<{ set_code: string; name: string }>(sql`select set_code, name from precons where twin_of is null`)).rows;
  // No reader: only the sets are wanted, and the seen state of nobody is false.
  const today = utcDay(now);
  const listedIn = (code: string) => listed.filter((d) => d.set_code.toUpperCase() === code.toUpperCase()).length;
  const recent = await loadUpcomingSets("", new Date(now.getTime() - RELEASED_GRACE_DAYS * 86_400_000));
  const names = await loadAnnouncedDeckNames(recent);
  const out = new Set(recent.filter((s) => s.releasesOn <= today).map((s) => s.code.toLowerCase()));
  return [
    ...listed.map((d) => ({ setCode: d.set_code, name: d.name })),
    ...Object.entries(names).flatMap(([setCode, decks]) => (out.has(setCode) && listedIn(setCode) >= decks.length ? [] : decks).map((name) => ({ setCode, name }))),
  ];
}

export type PreconPriceRow = { deckKey: string; edition: PriceEdition; priceCents: number; marketCents: number | null; quantity: number | null; url: string };

/** Of two products for one deck, the one a buyer would be sent to: for sale before sold out, then the cheaper. */
const better = (a: PreconPriceRow, b: PreconPriceRow) => {
  if ((a.quantity !== 0) !== (b.quantity !== 0)) return a.quantity !== 0 ? a : b;
  return b.priceCents < a.priceCents ? b : a;
};

/** The offers that are a deck we know, one row per deck and edition. `byProduct` answers for a name that says less than its id. */
export function preconPriceRows(offers: readonly SealedOffer[], decks: readonly KnownDeck[], byProduct: ReadonlyMap<number, { key: string; edition: PriceEdition }> = new Map()): PreconPriceRow[] {
  const index = deckIndex(decks);
  const rows = new Map<string, PreconPriceRow>();
  for (const o of offers) {
    const m = matchSealedDeck(o.name, index, o.setCode) ?? (o.tcgplayerProductId === null ? undefined : byProduct.get(o.tcgplayerProductId));
    if (!m) continue;
    const row = { deckKey: m.key, edition: m.edition, priceCents: o.priceCents, marketCents: o.marketCents, quantity: o.quantity, url: o.url };
    const id = `${m.key}/${m.edition}`;
    const held = rows.get(id);
    rows.set(id, held ? better(held, row) : row);
  }
  return [...rows.values()];
}

/**
 * Mana Pool's newest saved day as offers, from its own tables, English only. A second feed on one day leaves the rows of what
 * it no longer lists, so only products in the newest feed (`as_of`) are for sale. Throws on none: the feed's
 * languages or links have moved.
 */
export async function manapoolOffers(): Promise<SealedOffers> {
  const { rows } = await db.execute<{ day: string; name: string; set_code: string | null; tcgplayer_product_id: number | null; low: number; market: number | null; quantity: number; url: string }>(sql`
    select mp.day::text as day, pr.name as name, pr.set_code as set_code, pr.tcgplayer_product_id as tcgplayer_product_id,
      mp.low_price_cents as low, mp.market_price_cents as market, mp.available_quantity as quantity, pr.url as url
    from manapool_sealed_prices mp
    join manapool_sealed_products pr on pr.product_id = mp.product_id and pr.language_id = mp.language_id
    where mp.day = (select max(day) from manapool_sealed_prices) and pr.as_of = (select max(as_of) from manapool_sealed_products) and mp.language_id = 'EN'
      and mp.low_price_cents > 0 and pr.url like 'https://manapool.com/%'`);
  if (rows.length === 0) throw new Error("Mana Pool sealed: no English product with a link in the newest day");
  return {
    day: rows[0].day,
    offers: rows.map((r) => ({ name: r.name, setCode: r.set_code, tcgplayerProductId: r.tcgplayer_product_id, priceCents: r.low, marketCents: r.market, quantity: r.quantity, url: r.url })),
  };
}

/** Mana Pool names TCGplayer's id for each product it has ever listed: how a deck TCGplayer words its own way is known. */
export async function manapoolProductIds(decks: readonly KnownDeck[]): Promise<Map<number, { key: string; edition: PriceEdition }>> {
  const { rows } = await db.execute<{ name: string; set_code: string; id: number }>(sql`
    select name, set_code, tcgplayer_product_id as id from manapool_sealed_products
    where tcgplayer_product_id is not null and set_code is not null and language_id = 'EN'`);
  const index = deckIndex(decks);
  return new Map(rows.flatMap((r) => {
    const m = matchSealedDeck(r.name, index, r.set_code);
    return m ? [[r.id, m] as const] : [];
  }));
}

/**
 * What each listed deck's own cards cost at `store`, by deck and edition: each at the box's printing in its finish, or at
 * the card's cheapest printing, any finish, where the store has none of that. A deck with a card the store has none of at all, basic
 * lands aside (they count as nothing), has no figure: a total with a hole in it reads as a bargain. TCGplayer gives no stock,
 * so its every price counts.
 */
export async function insideCents(store: Store): Promise<Map<string, number>> {
  const live = store === "manapool"
    ? sql`select scryfall_id, price_cents, price_cents_foil, price_cents_etched from printing_prices where as_of = (select max(as_of) from printing_prices)`
    : sql`select scryfall_id, price_cents, price_cents_foil, price_cents_etched from ${storeRows(store)} rows
        where not sold_out and as_of = (select max(as_of) from printing_store_prices where store = ${store})`;
  const { rows } = await db.execute<{ name: string; set_code: string; cents: string | number }>(sql`
    with live as materialized (${live}),
    wanted as (select distinct oracle_id from precon_cards),
    cheapest as (
      select pr.oracle_id as oracle_id, min(least(lv.price_cents, lv.price_cents_foil, lv.price_cents_etched)) as cents
      from live lv join printings pr on pr.scryfall_id = lv.scryfall_id join wanted w on w.oracle_id = pr.oracle_id
      group by pr.oracle_id)
    select p.name as name, p.set_code as set_code,
      sum((pc.quantity - pc.foil_quantity) * coalesce(lv.price_cents, ch.cents, 0)
        + pc.foil_quantity * coalesce(lv.price_cents_foil, ch.cents, 0)) as cents
    from precons p
    join precon_cards pc on pc.file_name = p.file_name
    join cards k on k.oracle_id = pc.oracle_id
    left join live lv on lv.scryfall_id = pc.scryfall_id
    left join cheapest ch on ch.oracle_id = pc.oracle_id
    where p.unmapped_count = 0
    group by p.file_name, p.name, p.set_code
    having bool_and(ch.cents is not null or k.type_line like 'Basic%')`);
  return new Map(rows.map((r) => [`${deckPriceKey(r.set_code, r.name)}/${editionOf(r.name)}`, Number(r.cents)]));
}

export async function preconPriceTablesExist(): Promise<boolean> {
  const { rows } = await db.execute<{ ok: boolean }>(sql`select to_regclass('public.precon_prices') is not null and to_regclass('public.precon_alerts') is not null as ok`);
  return rows[0]?.ok === true;
}

export type PreconPriceResult = { day: string; written: number; olderThan: string | null };

/**
 * One store's day, in one transaction. A day older than the store's newest writes nothing; a second run on one day replaces
 * it. A day with under half the decks of the one before is refused: a deck missing from the newest day reads as none for
 * sale, so a feed that lost its shape would empty every page. A day past tomorrow is refused too: every real day after it
 * would read as older. The lock keeps two runs of one store from interleaving.
 */
export async function savePreconPrices(store: Store, day: string, rows: readonly PreconPriceRow[], inside: ReadonlyMap<string, number>, checkedAt = new Date()): Promise<PreconPriceResult> {
  if (day > utcDay(new Date(checkedAt.getTime() + 86_400_000))) throw new Error(`${store}: its day, ${day}, has not come yet`);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`precon_prices:${store}`}))`);
    const { rows: [last] } = await tx.execute<{ day: string | null; decks: number }>(sql`
      select max(pp.day)::text as day, count(*) filter (where pp.day = (select max(day) from precon_prices where store = ${store} and day < ${day}::date))::int as decks
      from precon_prices pp where pp.store = ${store}`);
    if (last.day !== null && last.day > day) return { day, written: 0, olderThan: last.day };
    if (rows.length === 0 || rows.length * 2 < last.decks) throw new Error(`${store}: ${rows.length} precons priced, ${last.decks} the day before; the feed's names may have moved`);
    await tx.execute(sql`delete from precon_prices where store = ${store} and day = ${day}::date`);
    await tx.insert(preconPrices).values(rows.map((r) => ({
      deckKey: r.deckKey, edition: r.edition, store, day, priceCents: r.priceCents, marketCents: r.marketCents, quantity: r.quantity,
      insideCents: inside.get(`${r.deckKey}/${r.edition}`) ?? null, url: r.url, checkedAt,
    })));
    return { day, written: rows.length, olderThan: null };
  });
}
