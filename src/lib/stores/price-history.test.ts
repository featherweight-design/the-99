import { describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";

vi.mock("../../db", () => ({ db: {} }));

import { daysQuery, describeHistory, liveRowsQuery, recordPriceHistory, writeHistoryQueries } from "./price-history";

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
  it("clears only the live printings' rows for the live day, then writes only the printings whose figures changed", () => {
    const { clear, insert } = writeHistoryQueries("tcgplayer");
    const c = flat(render(clear).sql);
    expect(c).toMatch(/^delete from "price_history" h using \(/);
    // A printing that left the live rows between two runs on one day keeps the row the first run wrote.
    expect(c).toMatch(/where h.store = \$\d+ and h.scryfall_id = v.scryfall_id and h.day = v.day$/);
    const q = flat(render(insert).sql);
    // Compared with the newest row BEFORE the day, so a same-day re-run rewrites the day rather than comparing with itself.
    expect(q).toContain("where h.scryfall_id = v.scryfall_id and h.store = $");
    expect(q).toContain("and h.day < v.day order by h.day desc limit 1");
    expect(q).toContain("where last.found is null or (last.price_cents, last.price_cents_foil, last.price_cents_etched) is distinct from (v.price_cents, v.price_cents_foil, v.price_cents_etched)");
    // `clear` has removed the day's live rows first, so no conflict clause is needed or wanted.
    expect(q).not.toContain("on conflict");
  });
});

describe("the day guard", () => {
  it("reads the live day and the store's newest recorded day", () => {
    const q = flat(render(daysQuery("manapool")).sql);
    expect(q).toContain("select (select max(l.day)::text from (");
    expect(q).toContain(`(select max(h.day)::text from "price_history" h where h.store = $`);
  });

  function txAnswering(days: { live_day: string | null; newest_day: string | null }) {
    const calls: string[] = [];
    const tx = {
      execute: async (q: Parameters<PgDialect["sqlToQuery"]>[0]) => {
        const text = flat(render(q).sql);
        calls.push(text.slice(0, 30));
        if (text.startsWith("select (select max(l.day)")) return { rows: [days] };
        if (text.startsWith("with ins as")) return { rows: [{ written: 3 }] };
        return { rows: [] };
      },
    };
    return { tx: tx as never, calls };
  }

  it("writes nothing when the live day is older than a day already recorded (a stale feed)", async () => {
    const { tx, calls } = txAnswering({ live_day: "2026-12-15", newest_day: "2026-12-16" });
    const r = await recordPriceHistory(tx, "manapool");
    expect(r).toEqual({ store: "manapool", day: "2026-12-15", written: 0, olderThan: "2026-12-16" });
    expect(calls).toHaveLength(1);
  });

  it("rewrites the same day, and writes a newer one", async () => {
    for (const newest of ["2026-12-16", "2026-12-15", null]) {
      const { tx, calls } = txAnswering({ live_day: "2026-12-16", newest_day: newest });
      const r = await recordPriceHistory(tx, "manapool");
      expect(r).toEqual({ store: "manapool", day: "2026-12-16", written: 3, olderThan: null });
      expect(calls).toHaveLength(3);
    }
  });
});

describe("describeHistory", () => {
  it("names a database that has not migrated, a day with no change, and a day written", () => {
    expect(describeHistory(null)).toMatch(/not applied its migration/);
    expect(describeHistory({ store: "manapool", day: "2026-12-17", written: 0, olderThan: null })).toMatch(/no figure changed/);
    expect(describeHistory({ store: "manapool", day: null, written: 0, olderThan: null })).toMatch(/no live prices/);
    expect(describeHistory({ store: "manapool", day: "2026-12-15", written: 0, olderThan: "2026-12-16" })).toMatch(/older than 2026-12-16/);
    expect(describeHistory({ store: "manapool", day: "2026-12-17", written: 98000, olderThan: null })).toBe(
      "Price history (manapool): 98000 printings recorded for 2026-12-17.",
    );
  });
});
