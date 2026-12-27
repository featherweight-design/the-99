import { describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ rows: [] as unknown[][][] }));
vi.mock("../../db", async () => {
  const { drizzle } = await import("drizzle-orm/pg-proxy");
  return { db: drizzle(async () => ({ rows: m.rows.shift() ?? [] })) };
});
vi.mock("../decks/availability-query", () => ({ loadAvailability: async () => new Map() }));
vi.mock("../stores/preference", () => ({ readerStoreForPage: async () => "tcgplayer" }));
vi.mock("../decks/price-query", () => ({ loadPrices: async () => ({}), cheapestNow: () => 500 }));

const { offeredStrategiesQuery, pickedStrategies, bracketForRun, strategiesForRun, strategyCardsToPlace, strategyIds } = await import("./build");
import type { RunStrategy } from "./types";

const one = (id: string, kind: RunStrategy["kind"]): RunStrategy => ({ id, kind, name: id, pitch: "", wins: "", turns: "", early: "", catch: "", hingeOracleId: null, cards: [] });

describe("offeredStrategiesQuery", () => {
  it("reads a pair's own rows with the smaller id first, whichever way round it was picked", () => {
    const { sql, params } = offeredStrategiesQuery(["b", "a"], null).toSQL();
    expect(params).toEqual(["a", "b"]);
    expect(sql).toContain('"commander_strategies"."partner_oracle_id" = $2');
  });

  it("reads a lone commander's rows without any pair's", () => {
    const { sql, params } = offeredStrategiesQuery(["a"], null).toSQL();
    expect(params).toEqual(["a"]);
    expect(sql).toContain('"partner_oracle_id" is null');
  });

  it("takes a carried strategy only when it is one of these commanders' own", () => {
    const { sql, params } = offeredStrategiesQuery(["b", "a"], "x").toSQL();
    expect(params).toEqual(["a", "b", "x", "a", "b", "b", "a"]);
    expect(sql).toMatch(/"id" in \(\$3\) and \(.+"partner_oracle_id" is null\)/);
  });
});

describe("the ids a run is asked for", () => {
  it("reads none as none, and refuses a list that can't be a pick", () => {
    expect(strategyIds(undefined)).toEqual([]);
    expect(strategyIds(["a", "b"])).toEqual(["a", "b"]);
    for (const bad of ["a", ["a", "b", "c"], ["a", "a"], [1], [""], ["x".repeat(121)]]) expect(strategyIds(bad)).toBeNull();
  });

  it("puts the whole deck first, and refuses two of a kind or one it can't find", () => {
    const found = [one("add", "add"), one("deck", "build"), one("deck2", "build")];
    expect(pickedStrategies(["add", "deck"], found)?.map((s) => s.id)).toEqual(["deck", "add"]);
    expect(pickedStrategies(["deck", "deck2"], found)).toBeNull();
    expect(pickedStrategies(["gone"], found)).toBeNull();
  });

  it("refuses a strategy with the switch off, and needs no switch for none", async () => {
    const off = {} as NodeJS.ProcessEnv;
    expect(await strategiesForRun("u", ["a"], ["x"], off)).toBeNull();
    expect(await strategiesForRun("u", ["a"], [], off)).toEqual([]);
  });

  it("finds a retry's in the deck's last run, with the switch off too", async () => {
    const last = one("x", "build");
    m.rows.push([[JSON.stringify([last])]]);
    expect(await strategiesForRun("u", ["a"], ["x"], {} as NodeJS.ProcessEnv, "deck")).toEqual([last]);
  });
});

describe("bracketForRun", () => {
  it("reads the bracket the picked strategies set, and asks nothing without one", async () => {
    m.rows.push([["a", false, null, null, true]]);
    expect(await bracketForRun([{ ...one("x", "build"), cards: [{ oracleId: "a", job: "" }] }])).toBe(4);
    expect(await bracketForRun([])).toBeNull();
  });
});

describe("strategyCardsToPlace", () => {
  const picks = (over: object = {}) => ({ strategyKey: "plan", bracket: 3, poolMode: "budget", budgetCents: 1000, kept: [], strategies: ["x"], ...over }) as unknown as Parameters<typeof strategyCardsToPlace>[2];
  const on = { STRATEGY_IDEAS_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;
  /** The strategy's row in the table's own column order, then the bracket marks of the cards asked for. */
  const store = async (ids: string[], landDenial = false) => {
    const { getTableColumns } = await import("drizzle-orm");
    const { commanderStrategies } = await import("../../db/schema");
    const row: Record<string, unknown> = { ...one("x", "build"), cards: JSON.stringify(ids.map((oracleId) => ({ oracleId, job: "" }))) };
    m.rows.push([Object.keys(getTableColumns(commanderStrategies)).map((k) => row[k] ?? null)], ids.map((id) => [id, false, null, landDenial, null]));
  };

  it("places the cards the build keeps, never one in the command zone", async () => {
    await store(["cmdr", "a", "b", "c"]);
    // $5 a card, $10 to spend.
    expect(await strategyCardsToPlace("u", ["cmdr"], picks(), on)).toEqual(["a", "b"]);
  });

  it("holds a strategy that needs a bracket to that one, whatever was sent", async () => {
    await store(["a", "b"], true);
    expect(await strategyCardsToPlace("u", ["cmdr"], picks({ bracket: 3 }), on)).toEqual(["a", "b"]);
  });

  it("places none without a strategy or with the switch off", async () => {
    expect(await strategyCardsToPlace("u", ["cmdr"], picks({ strategies: [] }), on)).toEqual([]);
    expect(await strategyCardsToPlace("u", ["cmdr"], picks(), {} as NodeJS.ProcessEnv)).toEqual([]);
  });
});
