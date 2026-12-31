import { sql } from "drizzle-orm";
import { db } from "../../db";
import { manapoolSealedPrices, manapoolSealedProducts } from "../../db/schema";
import { MANAPOOL_HEADERS } from "./client";

/**
 * Mana Pool's sealed product prices, kept daily (Hugh, 2026-12-28), ahead of price drop alerts for precons. A past
 * day's price can never be fetched again, so every Magic product in the feed is kept, not only the Commander decks.
 * No screen reads these tables; `precons/price-save.ts` makes the precon prices from them.
 */
export const MANAPOOL_SEALED_URL = "https://manapool.com/api/v1/prices/sealed";

const TIMEOUT_MS = 60_000;
const ATTEMPTS = 3;
const RETRY_MS = 5_000;
const BATCH_SIZE = 500;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The feed also names what it lists; only Magic's sealed products are kept. */
const PRODUCT_TYPE = "mtg_sealed";

export type SealedRow = {
  productId: string;
  languageId: string;
  name: string;
  setCode: string | null;
  tcgplayerProductId: number | null;
  url: string | null;
  lowPriceCents: number | null;
  marketPriceCents: number | null;
  availableQuantity: number;
};

export type SealedFeed = { asOf: Date; rows: SealedRow[]; skipped: number; unpriced: number; collapsed: number };

const cents = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
const text = (v: unknown) => (typeof v === "string" && v.length > 0 ? v : null);

/** A price the feed gives in anything but whole cents: the field has changed what it means. */
const badPrice = (v: unknown) => v !== null && v !== undefined && cents(v) === null;

/** Of two listings of one product, the one to keep: priced before unpriced, then the lower price. */
function cheaper(a: SealedRow, b: SealedRow): SealedRow {
  if (a.lowPriceCents === null) return b.lowPriceCents === null ? a : b;
  return b.lowPriceCents !== null && b.lowPriceCents < a.lowPriceCents ? b : a;
}

/**
 * One row per product and language. Throws on a payload that is not the feed we know, so a run fails where it is seen
 * rather than saving nothing in silence. An entry with no usable identity (`skipped`) or no price at all (`unpriced`) is
 * left out and counted.
 */
export function parseSealedPayload(raw: unknown): SealedFeed {
  const payload = raw as { meta?: { as_of?: unknown }; data?: unknown } | null;
  const asOf = new Date(text(payload?.meta?.as_of) ?? NaN);
  if (Number.isNaN(asOf.getTime())) throw new Error("Mana Pool sealed: meta.as_of is not a date");
  if (!Array.isArray(payload?.data)) throw new Error("Mana Pool sealed: data is not an array");

  const kept = new Map<string, SealedRow>();
  let skipped = 0;
  let unpriced = 0;
  let collapsed = 0;
  for (const entry of payload.data as unknown[]) {
    const e = (entry ?? {}) as Record<string, unknown>;
    if (badPrice(e.low_price) || badPrice(e.price_market)) {
      throw new Error(`Mana Pool sealed: a price is not whole cents: ${JSON.stringify(entry).slice(0, 300)}`);
    }
    const productId = text(e.product_id)?.toLowerCase() ?? null;
    const languageId = text(e.language_id);
    const name = text(e.name);
    const availableQuantity = cents(e.available_quantity);
    const lowPriceCents = cents(e.low_price);
    const marketPriceCents = cents(e.price_market);
    if (
      e.product_type !== PRODUCT_TYPE || productId === null || !UUID_RE.test(productId) || languageId === null
      || name === null || availableQuantity === null
    ) { skipped++; continue; }
    if (lowPriceCents === null && marketPriceCents === null) { unpriced++; continue; }
    const row: SealedRow = {
      productId, languageId, name, lowPriceCents, marketPriceCents, availableQuantity,
      setCode: text(e.set_code), tcgplayerProductId: cents(e.tcgplayer_product_id), url: text(e.url),
    };
    const key = `${productId} ${languageId}`;
    const existing = kept.get(key);
    if (existing) collapsed++;
    kept.set(key, existing ? cheaper(existing, row) : row);
  }
  if (kept.size === 0) throw new Error("Mana Pool sealed: no usable rows; the feed's shape may have moved");
  // Most of a changed feed being skipped would otherwise pass as a small day.
  if (kept.size < skipped) throw new Error(`Mana Pool sealed: kept ${kept.size} products and skipped ${skipped}; the feed's shape may have moved`);
  return { asOf, rows: [...kept.values()], skipped, unpriced, collapsed };
}

/** The live feed. The API answers with a redirect to a dated file, which `fetch` follows. */
export async function fetchManapoolSealed(): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(MANAPOOL_SEALED_URL, { headers: MANAPOOL_HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`Mana Pool sealed responded ${res.status} ${res.statusText}`);
      return await res.json();
    } catch (error) {
      // Retried whatever the cause: a day missed here is missed for good.
      if (attempt >= ATTEMPTS) throw error;
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS * attempt));
    }
  }
}

/** Whether the tables exist: a refresh can reach a database before its migration does. */
export async function sealedTablesExist(): Promise<boolean> {
  const { rows } = await db.execute<{ ok: boolean }>(sql`select to_regclass('public.manapool_sealed_products') is not null
    and to_regclass('public.manapool_sealed_prices') is not null as ok`);
  return rows[0]?.ok === true;
}

export type SealedResult = { day: string; written: number; olderThan: string | null };

/**
 * Saves the feed's day in one transaction: each product's identity as it stands, and one price row per product for
 * the feed's own UTC day (never the wall clock). A second run on one day updates
 * the products it lists and leaves the rest of that day as it was. A feed older
 * than the newest one saved writes nothing, so a stale file cannot rewrite a later price.
 */
export async function saveSealedPrices({ asOf, rows }: SealedFeed): Promise<SealedResult> {
  const day = asOf.toISOString().slice(0, 10);
  return db.transaction(async (tx) => {
    const [{ newest }] = await tx
      // ISO text, so the comparison never rests on how a driver renders a timestamp.
      .select({ newest: sql<string | null>`to_char(max(${manapoolSealedProducts.asOf}) at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')` })
      .from(manapoolSealedProducts);
    if (newest !== null && new Date(newest) > asOf) return { day, written: 0, olderThan: newest };
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const batch = rows.slice(i, i + BATCH_SIZE);
      await tx.insert(manapoolSealedProducts).values(batch.map((r) => ({
        productId: r.productId, languageId: r.languageId, name: r.name, setCode: r.setCode,
        tcgplayerProductId: r.tcgplayerProductId, url: r.url, asOf,
      }))).onConflictDoUpdate({
        target: [manapoolSealedProducts.productId, manapoolSealedProducts.languageId],
        set: {
          name: sql`excluded.name`, setCode: sql`excluded.set_code`,
          tcgplayerProductId: sql`excluded.tcgplayer_product_id`, url: sql`excluded.url`, asOf: sql`excluded.as_of`,
        },
      });
      await tx.insert(manapoolSealedPrices).values(batch.map((r) => ({
        productId: r.productId, languageId: r.languageId, day,
        lowPriceCents: r.lowPriceCents, marketPriceCents: r.marketPriceCents, availableQuantity: r.availableQuantity,
      }))).onConflictDoUpdate({
        target: [manapoolSealedPrices.productId, manapoolSealedPrices.languageId, manapoolSealedPrices.day],
        set: {
          lowPriceCents: sql`excluded.low_price_cents`, marketPriceCents: sql`excluded.market_price_cents`,
          availableQuantity: sql`excluded.available_quantity`,
        },
      });
    }
    return { day, written: rows.length, olderThan: null };
  });
}
