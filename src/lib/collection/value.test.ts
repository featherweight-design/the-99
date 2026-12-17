import { describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";

vi.mock("../../db", () => ({ db: { execute: vi.fn(), transaction: vi.fn() } }));

import { db } from "../../db";

import {
  describeValues, holdingsQuery, prevDayQuery, recordCollectionValues, valueLockQuery, valuesQuery, writeValuesQueries,
} from "./value";

const dialect = new PgDialect();
const render = (q: Parameters<PgDialect["sqlToQuery"]>[0]) => dialect.sqlToQuery(q);
const flat = (s: string) => s.replace(/\s+/g, " ");

describe("a holding resolves to one printing, as priceFor does", () => {
  const q = flat(render(holdingsQuery()).sql);

  it("its own id when the catalog knows it, else the one printing its set and number name", () => {
    expect(q).toContain(`left join "printings" px on px.scryfall_id = ci.scryfall_id`);
    expect(q).toContain("coalesce(px.scryfall_id, case when r.n = 1 then r.sid end) as sid");
    // The fallback is asked only when the id named no catalog printing, and narrows by whatever the holding names.
    expect(q).toContain("where px.scryfall_id is null and p.oracle_id = ci.oracle_id");
    expect(q).toContain("and (ci.set_code = '' or p.set_code = ci.set_code)");
    // A number with no set names nothing, as priceFor refuses it.
    expect(q).toContain("and (ci.collector_number = '' or (ci.set_code <> '' and p.collector_number = ci.collector_number))");
  });

  it("leaves basic lands and empty rows out, and narrows to one account only when asked", () => {
    expect(q).toContain("where ci.quantity > 0 and coalesce(c.type_line, '') !~ '\\mBasic\\M'");
    expect(q).not.toContain("ci.user_id = $");
    const one = render(holdingsQuery("user_1"));
    expect(flat(render(valuesQuery("manapool", "2026-12-18", null, "user_1")).sql)).toMatch(/u as \(select \$\d+::text as user_id\)/);
    expect(flat(one.sql)).toContain("and ci.user_id = $1");
    expect(one.params).toEqual(["user_1"]);
  });
});

describe("the day's value", () => {
  it("prices each copy at its finish, from the newest history row on or before the day", () => {
    const q = flat(render(valuesQuery("tcgplayer", "2026-12-18", "2026-12-17")).sql);
    expect(q).toContain(`from "price_history" curh where curh.scryfall_id = s.sid and curh.store = $`);
    expect(q).toMatch(/and curh\.day <= \$\d+::date order by curh\.day desc limit 1/);
    expect(q).toMatch(/and prvh\.day <= \$\d+::date order by prvh\.day desc limit 1/);
    expect(q).toContain("case h.finish when 'foil' then p.c1 when 'etched' then p.c2 else p.c0 end as now_c");
    expect(q).toContain("case h.finish when 'foil' then p.p1 when 'etched' then p.p2 else p.p0 end as prev_c");
    // The price move is over the copies held now, a missing figure counting 0, so the rest of a change is cards.
    expect(q).toContain("sum(v.quantity::bigint * (coalesce(v.now_c, 0) - coalesce(v.prev_c, 0)))");
    // Every account with a collection row or a value row already gets a row: an emptied collection is worth 0, not
    // its last figure.
    expect(q).toContain(`u as (select ci.user_id from "collection_items" ci union select d.user_id from "collection_value_days" d where d.store = $`);
    expect(q).toContain("from u left join v on v.user_id = u.user_id group by u.user_id");
  });

  it("on the store's first day, the move is 0 and no previous price is read", () => {
    const q = flat(render(valuesQuery("manapool", "2026-12-17", null)).sql);
    expect(q).not.toContain("prvh");
    expect(q).toContain("sum(v.quantity::bigint * (0))");
  });

  it("the previous day and the write are qualified, and the write clears only its store's day", () => {
    expect(flat(render(prevDayQuery("manapool", "2026-12-18")).sql)).toBe(
      `select (max(d.day) filter (where d.day < $1::date))::text as prev_day, max(d.day)::text as newest_day ` +
      `from "collection_value_days" d where d.store = $2`,
    );
    const { clear, insert } = writeValuesQueries("cardkingdom", "2026-12-18", null);
    expect(flat(render(clear).sql)).toBe(`delete from "collection_value_days" d where d.store = $1 and d.day = $2::date`);
    expect(flat(render(insert).sql)).toMatch(/^insert into "collection_value_days" \(user_id, store, day, value_cents, price_move_cents, priced_copies, copies\) select x\.user_id/);
    const lock = render(valueLockQuery("cardkingdom"));
    expect(lock.params).toEqual(["collection_value_days:cardkingdom"]);
  });
});

describe("the run's step", () => {
  const history = { store: "manapool" as const, day: "2026-12-18", written: 10, olderThan: null };

  it("writes nothing when the history wrote no day, or refused an older one", async () => {
    expect((await recordCollectionValues("manapool", null)).skipped).toBe("no-history");
    expect((await recordCollectionValues("manapool", { ...history, day: null })).skipped).toBe("no-day");
    expect((await recordCollectionValues("manapool", { ...history, olderThan: "2026-12-19" })).skipped).toBe("older-day");
  });

  // The database-bound guards, against a fake that answers each statement in order.
  function fakeDb(tableExists: boolean, prev: { prev_day: string | null; newest_day: string | null }) {
    const seen: string[] = [];
    const txExecute = vi.fn(async (q: Parameters<PgDialect["sqlToQuery"]>[0]) => {
      const text = flat(render(q).sql);
      seen.push(text);
      if (text.includes("pg_advisory_xact_lock")) return { rows: [] };
      if (text.includes("as newest_day")) return { rows: [prev] };
      if (text.startsWith("with ins as")) return { rows: [{ written: 7 }] };
      return { rows: [] };
    });
    vi.mocked(db.execute).mockResolvedValue({ rows: [{ ok: tableExists }] } as never);
    vi.mocked(db.transaction).mockImplementation((async (cb: (tx: unknown) => unknown) => cb({ execute: txExecute })) as never);
    return seen;
  }

  it("before the migration, writes nothing and opens no transaction", async () => {
    fakeDb(false, { prev_day: null, newest_day: null });
    vi.mocked(db.transaction).mockClear();
    expect((await recordCollectionValues("manapool", history)).skipped).toBe("no-table");
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it("never writes a day older than the store's newest value day, read under the lock", async () => {
    const seen = fakeDb(true, { prev_day: "2026-12-17", newest_day: "2026-12-19" });
    expect(await recordCollectionValues("manapool", history)).toEqual({ store: "manapool", day: null, written: 0, skipped: "older-day" });
    expect(seen[0]).toContain("pg_advisory_xact_lock");
    expect(seen.some((q) => q.startsWith("delete"))).toBe(false);
  });

  it("rewrites its own day, measuring the move from the store's previous day", async () => {
    const seen = fakeDb(true, { prev_day: "2026-12-17", newest_day: "2026-12-18" });
    expect(await recordCollectionValues("manapool", history)).toEqual({ store: "manapool", day: "2026-12-18", written: 7, skipped: null });
    expect(seen.some((q) => q.startsWith(`delete from "collection_value_days"`))).toBe(true);
    expect(seen.at(-1)).toContain("prvh");
  });

  it("says what it wrote", () => {
    expect(describeValues({ store: "manapool", day: "2026-12-18", written: 42, skipped: null }))
      .toBe("Collection values (manapool): 42 accounts recorded for 2026-12-18.");
  });
});
