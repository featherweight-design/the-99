import { describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";

vi.mock("../../db", () => ({ db: { execute: vi.fn() } }));

import { db } from "../../db";

import {
  foldMarks, liveDaysQuery, markKind, readRanges, readValueBox, storeAsOfQuery, marksQuery, mergeLive, moversQuery, rangeRead, safeZone, seriesWithLive, valueDaysQuery, type ValueDay,
} from "./value-read";

const dialect = new PgDialect();
const render = (q: Parameters<PgDialect["sqlToQuery"]>[0]) => dialect.sqlToQuery(q);
const flat = (s: string) => s.replace(/\s+/g, " ");

const d = (day: string, cents: number, moveCents = 0): ValueDay => ({ day, cents, moveCents, pricedCopies: 1, copies: 1 });

describe("the live figure", () => {
  const days = [d("2026-12-17", 1000), d("2026-12-18", 1100)];

  it("replaces the recorded newest day, or follows it", () => {
    expect(mergeLive(days, d("2026-12-18", 1200)).map((p) => p.cents)).toEqual([1000, 1200]);
    expect(mergeLive(days, d("2026-12-19", 1300)).map((p) => p.day)).toEqual(["2026-12-17", "2026-12-18", "2026-12-19"]);
  });

  it("never rewrites the past when the store's day went back", () => {
    expect(mergeLive(days, d("2026-12-17", 5)).map((p) => p.cents)).toEqual([1000, 1100]);
    expect(mergeLive([], null)).toEqual([]);
  });

  it("a reader with nothing recorded and nothing priced has no series, not one $0 point", () => {
    const empty = { ...d("2026-12-18", 0), pricedCopies: 0, copies: 0 };
    expect(seriesWithLive([], empty)).toEqual([]);
    expect(seriesWithLive([], d("2026-12-18", 500))).toHaveLength(1);
    // Once recorded, an emptied collection's 0 replaces its last figure.
    expect(seriesWithLive([d("2026-12-18", 500)], empty).map((p) => p.cents)).toEqual([0]);
  });
});

describe("a range's read", () => {
  // 40 days: +10/day on price, and a card worth 500 added on day 35.
  const series: ValueDay[] = Array.from({ length: 40 }, (_, i) => {
    const day = new Date(Date.UTC(2026, 10, 10 + i)).toISOString().slice(0, 10);
    return d(day, 10000 + i * 10 + (i >= 35 ? 500 : 0), i === 0 ? 0 : 10);
  });

  it("splits the change into price moves and cards, summing to the change", () => {
    const r = rangeRead(series, "30")!;
    expect(r.to).toBe(series[39].day);
    expect(r.from).toBe(series[9].day);
    expect(r.changeCents).toBe(800);
    expect(r.split).toEqual({ prices: 300, cards: 500 });
    expect(r.pct).toBeCloseTo(800 / 10090);
  });

  it("all reaches the first day; a range the series does not reach is null", () => {
    expect(rangeRead(series, "all")!.from).toBe(series[0].day);
    expect(rangeRead(series, "90")).toBeNull();
    expect(rangeRead(series.slice(0, 1), "all")).toBeNull();
  });

  it("a start of 0 has no percentage", () => {
    expect(rangeRead([d("2026-12-17", 0), d("2026-12-18", 500)], "all")!.pct).toBeNull();
  });
});

describe("the reader's queries are their own and qualified", () => {
  it("recorded days", () => {
    const q = render(valueDaysQuery("u1", "manapool"));
    expect(flat(q.sql)).toContain(`from "collection_value_days" d where d.user_id = $1 and d.store = $2 order by d.day`);
  });

  it("the live day and the value day before it", () => {
    const q = flat(render(liveDaysQuery("tcgplayer")).sql);
    expect(q).toContain(`(select max(d.day)::text from "collection_value_days" d where d.store = $1 and d.day < l.day) as prev_day`);
    // The later of the history's day and the value day, so a run that moved no price still has its day replaced live.
    expect(q).toContain(`from (select greatest( (select max(h.day) from "price_history" h where h.store = $2), (select max(vd.day) from "collection_value_days" vd where vd.store = $3) ) as day) l`);
  });

  it("marks by day in the reader's zone", () => {
    const q = render(marksQuery("u1", "2026-11-17", "America/Cancun"));
    expect(flat(q.sql)).toContain("(ch.created_at at time zone 'UTC' at time zone $1)::date::text as day");
    // The cut-off is read in the same zone as the grouping, so the range's first local day keeps its marks.
    expect(flat(q.sql)).toContain("where ch.user_id = $2 and (ch.created_at at time zone 'UTC' at time zone $3)::date >= $4::date");
  });

  it("a tie is an add, a bad zone falls back to UTC", () => {
    expect(markKind(2, 2)).toBe("added");
    expect(markKind(1, 3)).toBe("removed");
    expect(safeZone("America/Cancun")).toBe("America/Cancun");
    expect(safeZone("Not/AZone")).toBe("UTC");
    expect(safeZone("")).toBe("UTC");
  });

  it("movers compare the same finish on both days", () => {
    const q = flat(render(moversQuery("u1", "manapool", "2026-11-17", "2026-12-17")).sql);
    expect(q).toContain("case g.finish when 'foil' then ah.price_cents_foil when 'etched' then ah.price_cents_etched else ah.price_cents end");
    // More than a dollar across the copies, as the empty line ("No card moved more than a dollar") says.
    expect(q).toContain("where a.cents is not null and b.cents is not null and abs(g.copies::bigint * (b.cents - a.cents)) > 100");
    expect(q).toContain("order by abs(g.copies::bigint * (b.cents - a.cents)) desc, c.name");
  });
});

describe("today's figure for Stats and the head", () => {
  it("reads the price history's day only, never the value table a cached page cannot see change", async () => {
    const { historyDayQuery } = await import("./value-live");
    expect(flat(render(historyDayQuery("cardkingdom")).sql))
      .toBe(`select max(h.day)::text as day from "price_history" h where h.store = $1`);
  });
});

describe("the chart's marks", () => {
  it("folds a mark after the last point onto it, and drops one before the first", () => {
    expect(foldMarks([
      { day: "2026-12-10", kind: "added" },
      { day: "2026-12-17", kind: "removed" },
      { day: "2026-12-19", kind: "added" },
    ], "2026-12-15", "2026-12-18")).toEqual([
      { day: "2026-12-17", kind: "removed" },
      { day: "2026-12-18", kind: "added" },
    ]);
  });
});

describe("Stats' card-by-card figure", () => {
  it("prices each copy at its own printing and finish, grouped by card", async () => {
    const { oracleValuesQuery } = await import("./value-sql");
    const q = flat(render(oracleValuesQuery("manapool", "2026-12-18", "u1")).sql);
    expect(q).toContain("case h.finish when 'foil' then p.c1 when 'etched' then p.c2 else p.c0 end as now_c");
    expect(q).toMatch(/and curh\.day <= \$\d+::date order by curh\.day desc limit 1/);
    expect(q).toContain("group by v.oracle_id");
  });

  it("a deck's share is its copies at the card's own average, never more than the whole", async () => {
    const { shareOf } = await import("./value-live");
    const values = new Map([["a", { cents: 4_000, priced: 2, copies: 3 }], ["b", { cents: 0, priced: 0, copies: 1 }]]);
    expect(shareOf(values, [{ id: "a", q: 1 }, { id: "b", q: 1 }])).toBe(2_000);
    expect(shareOf(values, [{ id: "a", q: 3 }])).toBe(4_000);
  });
});

describe("the box's read", () => {
  const days = (n: number, priced = 1) => Array.from({ length: n }, (_, i) => ({
    day: new Date(Date.UTC(2026, 11, 28 + i)).toISOString().slice(0, 10),
    value_cents: 1000 + i, price_move_cents: 1, priced_copies: priced, copies: 1,
  }));

  it("offers 30 days once the line reaches back 30, and All with any second day", () => {
    const series = days(31).map((r) => ({ day: r.day, cents: r.value_cents, moveCents: 1, pricedCopies: 1, copies: 1 }));
    expect(Object.keys(readRanges(series))).toEqual(["30", "all"]);
    expect(Object.keys(readRanges(series.slice(0, 2)))).toEqual(["all"]);
    expect(readRanges(series.slice(0, 1))).toEqual({});
  });

  it("dates the caption from the store's own newest as_of", () => {
    expect(flat(render(storeAsOfQuery("manapool")).sql)).toBe(`select max(m.as_of) as as_of from "printing_prices" m`);
    const q = render(storeAsOfQuery("tcgplayer"));
    expect(flat(q.sql)).toBe(`select max(m.as_of) as as_of from "printing_store_prices" m where m.store = $1`);
    expect(q.params).toEqual(["tcgplayer"]);
  });

  // A fake that answers each statement by what it reads.
  function fake(recorded: ReturnType<typeof days>, live: { priced: number } | null) {
    vi.mocked(db.execute).mockImplementation((async (q: Parameters<PgDialect["sqlToQuery"]>[0]) => {
      const text = flat(render(q).sql);
      if (text.includes("as live_day")) return { rows: [{ live_day: live ? "2026-12-31" : null, prev_day: null }] };
      if (text.includes("as as_of")) return { rows: [{ as_of: "2026-12-31T09:00:00Z" }] };
      if (text.includes("d.price_move_cents")) return { rows: recorded };
      if (text.includes("as raised")) return { rows: [] };
      if (text.includes("as from_cents")) return { rows: [] };
      return { rows: [{ user_id: "u1", value_cents: 5000, price_move_cents: 0, priced_copies: live?.priced ?? 0, copies: 1 }] };
    }) as never);
  }

  it("draws no box when nothing is priced today, whatever was recorded (V10)", async () => {
    fake(days(3), { priced: 0 });
    expect(await readValueBox("u1", "manapool", "UTC")).toBeNull();
  });

  it("reads one point and no ranges on day one, and its movers per offered range later", async () => {
    fake([], { priced: 1 });
    const one = await readValueBox("u1", "manapool", "UTC");
    expect(one?.series).toEqual([{ day: "2026-12-31", cents: 5000 }]);
    expect(one?.ranges).toEqual({});
    // Dec 28–30 recorded, the live Dec 31 after them: under 30 days, so All alone.
    fake(days(3), { priced: 1 });
    const later = await readValueBox("u1", "manapool", "UTC");
    expect(later?.series).toHaveLength(4);
    expect(Object.keys(later!.ranges)).toEqual(["all"]);
    expect(later?.ranges.all?.movers).toEqual([]);
    expect(later?.asOf).toBe("2026-12-31T09:00:00.000Z");
  });
});
