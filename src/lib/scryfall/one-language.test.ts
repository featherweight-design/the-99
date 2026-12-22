// One printing per card, set and number: which foreign record goes, and that removing a stored one
// moves what names it first. The SQL itself is asserted as text; it was run on a scratch Postgres in the PR.
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const H = vi.hoisted(() => ({ statements: [] as SQL[], transactions: 0, stored: 0 }));
vi.mock("../../db", () => ({
  db: {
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

import { OneLanguage, removeLanguageDuplicates } from "./one-language";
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
    for (const table of ["wishlist_items", "social_profiles", "precon_cards", "lore_pieces"]) {
      expect(statements.slice(0, -1).some((s) => s.includes(`update ${table} `))).toBe(true);
    }
    expect(statements.at(-1)).toContain("delete from printings x using pairs p where x.scryfall_id = p.duplicate");
    // Never without the English row in the table.
    for (const s of statements) expect(s).toContain("join printings e on e.scryfall_id = v.english");
  });
});
