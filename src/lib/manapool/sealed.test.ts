import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName, type Table } from "drizzle-orm";

const stub = vi.hoisted(() => ({ db: {} as Record<string, unknown> }));
vi.mock("../../db", () => ({ db: stub.db }));

import { parseSealedPayload, saveSealedPrices } from "./sealed";

const ID = "0f7f4a52-6c1e-5f0b-9a53-3a3f5f0f6a11";
const OTHER = "1f7f4a52-6c1e-5f0b-9a53-3a3f5f0f6a22";
// The feed's fields as read on 2026-12-28.
const entry = (over: Record<string, unknown> = {}) => ({
  product_type: "mtg_sealed", product_id: ID, set_code: "BLC", name: "Bloomburrow Commander Deck Family Matters",
  tcgplayer_product_id: 541180, language_id: "EN", low_price: 4285, price_market: 4131, available_quantity: 25,
  url: "https://manapool.com/sealed/blc/family-matters", ...over,
});
const payload = (...data: unknown[]) => ({ meta: { as_of: "2026-12-29T01:31:34.000Z" }, data });

describe("parseSealedPayload", () => {
  it("keeps a product's identity, prices in cents, and stock", () => {
    const feed = parseSealedPayload(payload(entry()));
    expect(feed.asOf.toISOString()).toBe("2026-12-29T01:31:34.000Z");
    expect(feed.rows).toEqual([{
      productId: ID, languageId: "EN", name: "Bloomburrow Commander Deck Family Matters", setCode: "BLC",
      tcgplayerProductId: 541180, url: "https://manapool.com/sealed/blc/family-matters",
      lowPriceCents: 4285, marketPriceCents: 4131, availableQuantity: 25,
    }]);
  });

  it("keeps a product with no market price, and each language apart", () => {
    const feed = parseSealedPayload(payload(entry({ price_market: null }), entry({ language_id: "JA" })));
    expect(feed.rows.map((r) => [r.languageId, r.marketPriceCents])).toEqual([["EN", null], ["JA", 4131]]);
    expect(feed.collapsed).toBe(0);
  });

  it("collapses a repeated product to its lowest price, in either order", () => {
    for (const lows of [[4285, 4000], [4000, 4285], [null, 4000], [4000, null]]) {
      const feed = parseSealedPayload(payload(...lows.map((low_price) => entry({ low_price }))));
      expect(feed.rows.map((r) => r.lowPriceCents)).toEqual([4000]);
      expect(feed.collapsed).toBe(1);
    }
  });

  it("skips and counts what has no usable identity or no price", () => {
    const good = [entry(), entry({ product_id: OTHER }), entry({ language_id: "JA" }), entry({ language_id: "DE" })];
    const feed = parseSealedPayload(payload(
      ...good, entry({ product_id: "nope" }), entry({ product_type: "other" }), entry({ low_price: null, price_market: null }), null,
    ));
    expect(feed.rows).toHaveLength(4);
    expect([feed.skipped, feed.unpriced]).toEqual([3, 1]);
  });

  it("refuses a feed whose shape has moved", () => {
    expect(() => parseSealedPayload({ data: [entry()] })).toThrow(/as_of/);
    expect(() => parseSealedPayload({ meta: { as_of: "2026-12-29" } })).toThrow(/not an array/);
    expect(() => parseSealedPayload(payload())).toThrow(/no usable rows/);
    expect(() => parseSealedPayload(payload(entry({ low_price: 42.85 })))).toThrow(/whole cents/);
    expect(() => parseSealedPayload(payload(entry({ price_market: "4131" })))).toThrow(/whole cents/);
    expect(() => parseSealedPayload(payload(entry(), entry({ name: null }), entry({ name: null })))).toThrow(/skipped 2/);
  });
});

describe("saveSealedPrices", () => {
  let writes: { table: string; rows: Record<string, unknown>[] }[];
  let newest: string | null;
  beforeEach(() => {
    writes = [];
    newest = null;
    const tx = {
      select: () => ({ from: async () => [{ newest }] }),
      insert: (table: Table) => ({
        values: (rows: Record<string, unknown>[]) => ({
          onConflictDoUpdate: async () => { writes.push({ table: getTableName(table), rows }); },
        }),
      }),
    };
    stub.db.transaction = (run: (t: typeof tx) => unknown) => run(tx);
  });
  const feed = () => parseSealedPayload(payload(entry()));

  it("writes the product, then its price under the feed's own UTC day", async () => {
    expect(await saveSealedPrices(feed())).toEqual({ day: "2026-12-29", written: 1, olderThan: null });
    expect(writes.map((w) => w.table)).toEqual(["manapool_sealed_products", "manapool_sealed_prices"]);
    expect(writes[1].rows[0]).toMatchObject({ productId: ID, day: "2026-12-29", lowPriceCents: 4285, availableQuantity: 25 });
  });

  it("saves the same feed again, and refuses one older than the newest saved", async () => {
    newest = "2026-12-29T01:31:34.000Z";
    expect((await saveSealedPrices(feed())).written).toBe(1);
    writes = [];
    newest = "2026-12-29T02:00:00.000Z";
    expect(await saveSealedPrices(feed())).toEqual({ day: "2026-12-29", written: 0, olderThan: "2026-12-29T02:00:00.000Z" });
    expect(writes).toEqual([]);
  });
});
