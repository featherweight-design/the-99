// One printing per card, set and number: which foreign record goes, and that removing a stored one
// moves what names it first. The SQL itself is asserted as text; it was run on a scratch Postgres in the PR.
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const H = vi.hoisted(() => ({ statements: [] as SQL[], transactions: 0, stored: 0, sharing: [] as unknown[] }));
vi.mock("../../db", () => ({
  db: {
    execute: async (q: SQL) => { H.statements.push(q); return { rows: H.sharing }; },
    transaction: async (fn: (tx: unknown) => unknown) => {
      H.transactions++;
      return fn({
        execute: async (q: SQL) => {
          H.statements.push(q);
          return { rows: Array.from({ length: H.stored }, () => ({})) };
        },
      });
    },
  },
}));

import { OneLanguage, onlyForeign, removeLanguageDuplicates, storedSharingNumber } from "./one-language";
import type { PrintingRow } from "./transform-printings";

const row = (scryfallId: string, over: Partial<PrintingRow> = {}) =>
  ({ scryfallId, oracleId: "emrakul", setCode: "fra", collectorNumber: "413", ...over }) as PrintingRow;

describe("OneLanguage", () => {
  it.each([["before", ["ja", "en"]], ["after", ["en", "ja"]]])(
    "drops a foreign record that comes %s its English twin", (_when, order) => {
      const one = new OneLanguage();
      const written = order.map((lang) => one.add(row(lang), lang)).filter(Boolean);
      expect(written).toEqual([row("en")]);
      expect(one.finish()).toEqual({ keep: [], duplicates: [{ duplicate: "ja", english: "en" }] });
    });

  it("keeps a number that exists in a foreign language only", () => {
    const one = new OneLanguage();
    one.add(row("en-elsewhere", { setCode: "stx" }), "en");
    one.add(row("en-other-number", { collectorNumber: "2" }), "en");
    one.add(row("en-other-card", { oracleId: "tutor" }), "en");
    expect(one.add(row("ja"), "ja")).toBeNull();
    expect(one.finish()).toEqual({ keep: [row("ja")], duplicates: [] });
  });

  it("writes an entry that names no language straight through", () => {
    expect(new OneLanguage().add(row("p"), undefined)).toEqual(row("p"));
  });
});

describe("a stored record Scryfall has withdrawn", () => {
  const read = (...rows: [string, string][]) => {
    const one = new OneLanguage();
    for (const [id, lang] of rows) one.add(row(id), lang);
    one.finish();
    return one;
  };

  it("is a candidate when the bulk holds the English record of its number and no longer holds it", () => {
    expect(read(["en", "en"]).withdrawn([row("ja"), row("en")]))
      .toEqual([{ duplicate: "ja", english: "en", setCode: "fra" }]);
  });

  it("is no candidate when the bulk has no English record of its number", () => {
    // A short read, or a number that exists in one foreign language only.
    expect(read().withdrawn([row("ja"), row("en")])).toEqual([]);
    expect(read(["ja", "ja"]).withdrawn([row("ja"), row("old-ja")])).toEqual([]);
  });

  it("is never a row of another number, set or card, nor one the bulk still holds", () => {
    const stored = [row("a", { collectorNumber: "414" }), row("b", { setCode: "tmt" }), row("c", { oracleId: "tutor" }), row("en-2"), row("ja")];
    // Two English records of one number are Scryfall's to settle, and a foreign one in the bulk is already paired.
    expect(read(["en", "en"], ["en-2", "en"], ["ja", "ja"]).withdrawn(stored)).toEqual([]);
  });

  it("is looked for only among rows that share card, set and number with another", async () => {
    H.statements = []; H.sharing = [row("ja")];
    expect(await storedSharingNumber()).toEqual([row("ja")]);
    const text = new PgDialect().sqlToQuery(H.statements[0]).sql.replace(/\s+/g, " ");
    expect(text).toContain("q.oracle_id = p.oracle_id and q.set_code = p.set_code and q.collector_number = p.collector_number and q.scryfall_id <> p.scryfall_id");
  });
});

describe("onlyForeign", () => {
  const asked: string[][] = [];
  const answer = (lang: (id: string) => string | undefined, status = 200) => vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const ids = (JSON.parse(init.body as string) as { identifiers: { id: string }[] }).identifiers.map((i) => i.id);
    asked.push(ids);
    // An id Scryfall does not know comes back in `not_found`, never in `data`.
    const data = ids.flatMap((id) => { const l = lang(id); return l ? [{ id, lang: l }] : []; });
    return new Response(JSON.stringify({ data }), { status });
  });
  beforeEach(() => { asked.length = 0; });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  const pair = (duplicate: string) => ({ duplicate, english: `${duplicate}-en` });

  it("keeps the pairs Scryfall calls foreign, not a reissued English record nor an unknown id", async () => {
    answer((id) => ({ ja: "ja", reissued: "en" })[id]);
    expect(await onlyForeign([pair("ja"), pair("reissued"), pair("gone")])).toEqual([pair("ja")]);
  });

  it("asks nothing when there is nothing to ask about, and 75 at a time otherwise", async () => {
    answer(() => "ja");
    expect(await onlyForeign([])).toEqual([]);
    expect(asked).toEqual([]);
    const pairs = Array.from({ length: 80 }, (_, i) => pair(`ja-${i}`));
    expect(await onlyForeign(pairs)).toEqual(pairs);
    expect(asked.map((ids) => ids.length)).toEqual([75, 5]);
  });

  it("removes nothing on an answer that failed, and does not throw", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    answer(() => "ja", 503);
    expect(await onlyForeign([pair("ja")])).toEqual([]);
    expect(log).toHaveBeenCalledOnce();
  });

  it("keeps the answers it had when a later request fails, and stops asking", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    let calls = 0;
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      if (++calls > 1) throw new Error("socket closed");
      const { identifiers } = JSON.parse(init.body as string) as { identifiers: { id: string }[] };
      return new Response(JSON.stringify({ data: identifiers.map(({ id }) => ({ id, lang: "ja" })) }));
    });
    const pairs = Array.from({ length: 160 }, (_, i) => pair(`ja-${i}`));
    expect(await onlyForeign(pairs)).toEqual(pairs.slice(0, 75));
    expect(calls).toBe(2);
  });
});

describe("removeLanguageDuplicates", () => {
  beforeEach(() => { H.statements = []; H.transactions = 0; H.stored = 0; });
  const text = () => H.statements.map((s) => new PgDialect().sqlToQuery(s).sql.replace(/\s+/g, " "));

  it("asks the database nothing when the bulk paired nothing", async () => {
    expect(await removeLanguageDuplicates([])).toBe(0);
    expect(H.transactions).toBe(0);
  });

  it("moves every reference to the English printing before the delete, in one transaction", async () => {
    H.stored = 1;
    expect(await removeLanguageDuplicates([{ duplicate: "ja", english: "en" }])).toBe(1);
    expect(H.transactions).toBe(1);
    const statements = text();
    const moves = [
      ["collection_items", "scryfall_id"], ["trade_cards", "scryfall_id"], ["wishlist_items", "scryfall_id"],
      ["social_profiles", "commander_printing_id"], ["lore_pieces", "scryfall_id"],
    ];
    for (const [table, column] of moves) {
      const move = statements.slice(0, -1).find((s) => s.includes(`update ${table} `));
      expect(move).toContain(`set ${column} = p.english`);
      expect(move).toContain(`where t.${column} = p.duplicate`);
    }
    // A baseline read off the other printing would announce a price drop that never happened.
    expect(statements.find((s) => s.includes("update wishlist_items"))).toContain("price_at_add_cents = null, price_noticed_at = null");
    expect(statements[0]).toContain("for update of d");
    // The tables with no foreign key are healed on every run, whether or not the duplicate is still stored.
    for (const table of ["collection_items", "trade_cards", "lore_pieces"]) {
      expect(statements.find((s) => s.includes(`update ${table} `))).not.toContain("d.scryfall_id = v.duplicate");
    }
    expect(statements.at(-1)).toContain("join printings d on d.scryfall_id = v.duplicate");
    expect(statements.at(-1)).toContain("delete from printings t using p where t.scryfall_id = p.duplicate");
    // Never without the English row in the table.
    for (const s of statements) expect(s).toContain("join printings e on e.scryfall_id = v.english");
  });
});
