import { describe, expect, it, vi } from "vitest";

vi.mock("../../db", async () => {
  const { drizzle } = await import("drizzle-orm/pg-proxy");
  return { db: drizzle(async () => ({ rows: [] })) };
});

const { offeredStrategiesQuery, pickedStrategies, strategiesForRun, strategyIds } = await import("./build");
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
});
