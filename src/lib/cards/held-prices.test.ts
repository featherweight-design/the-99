// The narrowed price read must answer for every held printing exactly as the whole read does. A wrong answer here is a
// wrong price, or a "no stock" the store never gave, on a card in the reader's collection.
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const execute = vi.hoisted(() => vi.fn());
vi.mock("../../db", () => ({ db: { execute } }));

import { priceFor } from "./price-lookup";
import { heldPrintingPricesQuery, loadHeldPrintingPrices, loadOwnedPrintingPrices, type HeldCard } from "./prices";

const dialect = new PgDialect();
const AS_OF = "2026-12-20";

/** [oracle, printing id, set, number, cents or null for a printing the feed never carried] */
const CATALOG: [string, string, string, string, number | null][] = [
  ["bolt", "bolt-lea", "LEA", "161", 40000],
  ["bolt", "bolt-2x2", "2X2", "117", 150],
  ["bolt", "bolt-sld", "SLD", "901", null],
  ["ring", "ring-c21", "C21", "263", 120],
  ["ring", "ring-ltc", "LTC", "284", 300],
  ["lone", "lone-one", "ONE", "7", 55],
];

/** Stands in for Postgres: the ids the statement was given pick the catalog's rows, by card or by printing. */
function answer(query: SQL) {
  const { sql, params } = dialect.sqlToQuery(query);
  const ids = params.find(Array.isArray) as unknown as string[];
  const byPrinting = sql.includes("held as");
  const rows = CATALOG.filter(([oracle, id]) => ids.includes(byPrinting ? id : oracle)).map(([oracle, id, set, number, cents]) => ({
    oracle_id: oracle, newest_as_of: AS_OF, scryfall_id: id, set_code: set, collector_number: number,
    price_cents: cents, price_cents_foil: null, price_cents_etched: null, as_of: cents === null ? null : AS_OF,
  }));
  return { rows };
}

type Held = { scryfallId?: string; setCode: string; collectorNumber: string };
const COLLECTION: (Omit<HeldCard, "printings"> & { printings: Held[] })[] = [
  { oracleId: "bolt", printings: [
    { scryfallId: "bolt-2x2", setCode: "2X2", collectorNumber: "117" }, { scryfallId: "bolt-sld", setCode: "SLD", collectorNumber: "901" },
  ] },
  // Two printings in the catalog, and a holding that names neither: only the whole card says it is ambiguous.
  { oracleId: "ring", printings: [{ scryfallId: "ring-c21", setCode: "C21", collectorNumber: "263" }, { setCode: "", collectorNumber: "" }] },
  // An id the catalog does not know (`match.ts` falls back to the oracle card's own): the set and number answer.
  { oracleId: "lone", printings: [{ scryfallId: "not-a-printing", setCode: "ONE", collectorNumber: "7" }] },
];

describe("loadHeldPrintingPrices", () => {
  beforeEach(() => {
    execute.mockReset();
    execute.mockImplementation(async (query: SQL) => answer(query));
  });

  it("answers for every held printing as the read of all their printings does", async () => {
    const whole = await loadOwnedPrintingPrices(COLLECTION.map((c) => c.oracleId), "manapool");
    const held = await loadHeldPrintingPrices(COLLECTION, "manapool");
    const answers = (read: typeof whole) => COLLECTION.flatMap((c) => c.printings.map((p) => priceFor(read.get(c.oracleId), p)));
    expect(answers(held)).toEqual(answers(whole));
    expect(answers(held).map((a) => a && (a.fact?.cents ?? "never carried"))).toEqual([150, "never carried", 120, null, 55]);
  });

  it("reads no other printing of a card whose holdings all name theirs, and asks once", async () => {
    const read = await loadHeldPrintingPrices([COLLECTION[0]], "manapool");
    expect(read.get("bolt")?.catalogIds.sort()).toEqual(["bolt-2x2", "bolt-sld"]);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("asks nothing for an empty collection", async () => {
    expect((await loadHeldPrintingPrices([], "manapool")).size).toBe(0);
    expect(execute).not.toHaveBeenCalled();
  });

  // Swallowed, a failed read would say the store carries none of those cards. Each read alone, so none hides another.
  it.each([
    ["the held printings", "held as", COLLECTION],
    ["the cards read whole", "owned as", [COLLECTION[1]]],
    ["the cards whose id the catalog lacks", "owned as", [COLLECTION[2]]],
  ])("rejects when the read of %s fails", async (_name, statement, cards) => {
    execute.mockImplementation(async (query: SQL) => {
      if (dialect.sqlToQuery(query).sql.includes(statement)) throw new Error("down");
      return answer(query);
    });
    await expect(loadHeldPrintingPrices(cards, "manapool")).rejects.toThrow("down");
  });

  it("reads another store's own rows against its own newest, and carries sold_out", () => {
    const { sql, params } = dialect.sqlToQuery(heldPrintingPricesQuery(["p-1"], "tcgplayer"));
    expect(sql).not.toMatch(/\bprinting_prices\b/);
    expect(sql).toMatch(/from printing_store_prices where store = \$1\)/);
    expect(sql).toContain("pp.sold_out          as sold_out");
    expect(params.filter((v) => v === "tcgplayer")).toHaveLength(2);
  });
});
