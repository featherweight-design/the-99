import { describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";

vi.mock("../../db", () => ({ db: {} }));

import { describeHistory, liveRowsQuery, writeHistoryQueries } from "./price-history";

const dialect = new PgDialect();
const render = (q: Parameters<PgDialect["sqlToQuery"]>[0]) => dialect.sqlToQuery(q);
const flat = (s: string) => s.replace(/\s+/g, " ");

describe("price history reads only the store's live rows", () => {
  it("Mana Pool: the rows at printing_prices' newest as_of", () => {
    const q = flat(render(liveRowsQuery("manapool")).sql);
    expect(q).toContain(`from "printing_prices" s where s.as_of = (select max(m.as_of) from "printing_prices" m)`);
    expect(q).toContain("where l.price_cents is not null or l.price_cents_foil is not null or l.price_cents_etched is not null");
  });

  it("another store: its own rows at its own newest as_of, never another store's", () => {
    const { sql, params } = render(liveRowsQuery("cardkingdom"));
    const q = flat(sql);
    expect(q).toContain(`from "printing_store_prices" s where s.store = $1`);
    expect(q).toContain(`(select max(m.as_of) from "printing_store_prices" m where m.store = $2)`);
    expect(params).toEqual(["cardkingdom", "cardkingdom"]);
  });
});

describe("the day's write", () => {
  it("clears the live day in this store, then writes only the printings whose figures changed", () => {
    const { clear, insert } = writeHistoryQueries("tcgplayer");
    expect(flat(render(clear).sql)).toMatch(/^delete from "price_history" h where h.store = \$1 and h.day in \(select distinct v.day from/);
    const q = flat(render(insert).sql);
    // Compared with the newest row BEFORE the day, so a same-day re-run rewrites the day rather than comparing with itself.
    expect(q).toContain("where h.scryfall_id = v.scryfall_id and h.store = $");
    expect(q).toContain("and h.day < v.day order by h.day desc limit 1");
    expect(q).toContain("where last.found is null or (last.price_cents, last.price_cents_foil, last.price_cents_etched) is distinct from (v.price_cents, v.price_cents_foil, v.price_cents_etched)");
    expect(q).toContain("on conflict (scryfall_id, store, day) do update set");
  });
});

describe("describeHistory", () => {
  it("names a database that has not migrated, a day with no change, and a day written", () => {
    expect(describeHistory(null)).toMatch(/not applied its migration/);
    expect(describeHistory({ store: "manapool", day: null, written: 0 })).toMatch(/no figure changed/);
    expect(describeHistory({ store: "manapool", day: "2026-12-17", written: 98000 })).toBe(
      "Price history (manapool): 98000 printings recorded for 2026-12-17.",
    );
  });
});
