import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { preconPricesQuery, toSealedPrice, type PriceRow } from "./price-read";

const NOW = new Date("2026-12-31T15:00:00Z");
const row = (over: Partial<PriceRow> = {}): PriceRow => ({ deck_key: "MSC:doomprevails", edition: "regular", day: "2026-12-31", live: true, price_cents: 7938, quantity: 6, inside_cents: 9023, url: "https://manapool.com/x", checked_at: "2026-12-31T10:00:00Z", target_cents: null, ...over });

describe("toSealedPrice", () => {
  it("is for sale on the store's newest day, with a count or, at TCGplayer, without one", () => {
    expect(toSealedPrice(row(), NOW)).toMatchObject({ lowCents: 7938, quantity: 6, insideCents: 9023, last: null, alertCents: null });
    expect(toSealedPrice(row({ quantity: null }), NOW)).toMatchObject({ lowCents: 7938, quantity: null });
  });
  it("gives the last price and its day once the store no longer lists it", () => {
    expect(toSealedPrice(row({ live: false, day: "2026-12-30" }), NOW)).toMatchObject({ lowCents: null, last: { cents: 7938, day: "Dec 30" } });
  });
  it("gives the store's own price for a deck it lists and has none of", () => {
    const p = toSealedPrice(row({ quantity: 0, price_cents: 4999 }), NOW);
    expect(p).toMatchObject({ lowCents: null, listedCents: 4999, last: null });
  });  it("says nothing undated of an old row: no price of the store's own, no total for the cards", () => {
    expect(toSealedPrice(row({ live: false, day: "2026-12-30" }), NOW).insideCents).toBe(9023);
    expect(toSealedPrice(row({ live: false, day: "2026-10-30" }), NOW)).toMatchObject({ insideCents: null, last: { day: "Oct 30" } });
    const p = toSealedPrice(row({ live: false, quantity: 0, day: "2026-10-30" }), NOW);
    expect(p.listedCents).toBeUndefined();
    expect(p).toMatchObject({ lowCents: null, last: null });
  });
});

describe("preconPricesQuery", () => {
  it("takes each edition's newest row at the store, live only on the store's own newest day", () => {
    const { sql, params } = new PgDialect().sqlToQuery(preconPricesQuery("u1", "tcgplayer", ["MSC:doomprevails"]));
    expect(sql).toContain("pp.day = hd.day as live");
    expect(sql).toContain("order by pp.deck_key, pp.edition, pp.day desc");
    expect(params).toEqual(["tcgplayer", "u1", "tcgplayer", ["MSC:doomprevails"]]);
  });
});
