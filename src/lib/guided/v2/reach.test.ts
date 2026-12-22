import { describe, expect, it } from "vitest";

import type { DraftPoolCard } from "./pool";
import { playsAs, reachCounts, reaches, reachRoutes } from "./reach";

const card = (id: string, over: Partial<DraftPoolCard> = {}): DraftPoolCard => ({
  oracleId: id, name: id, manaCost: null, typeLine: "Sorcery", oracleText: null, cmc: 2, roles: [], inclusion: null, gameChanger: false,
  fastMana: false, theme: false, land: false, source: "buy", cents: 100, keep: false, inDeck: false, ...over,
});
const none = { gameChangers: 0, fastMana: 0, extraTurns: 0, combos: 0 };

describe("reaches", () => {
  it("reads High-Power from any one thing Clash does not allow, as the analysis does", () => {
    expect(reaches(4, { ...none, gameChangers: 3 })).toBe(false);
    expect(reaches(4, { ...none, gameChangers: 4 })).toBe(true);
    expect(reaches(4, { ...none, fastMana: 1, gameChangers: 1 })).toBe(true);
    expect(reaches(4, { ...none, extraTurns: 1 })).toBe(false);
    expect(reaches(4, { ...none, extraTurns: 2 })).toBe(true);
    expect(reaches(4, { ...none, combos: 1 })).toBe(true);
  });

  it("reads Clash from one game changer, and never chases the other brackets", () => {
    expect(reaches(3, none)).toBe(false);
    expect(reaches(3, { ...none, gameChangers: 1 })).toBe(true);
    expect(reaches(2, none)).toBe(true);
    expect(reaches(5, none)).toBe(true);
  });

  it("counts the deck's marks", () => {
    const counts = reachCounts([card("a", { gameChanger: true, fastMana: true }), card("b", { extraTurn: true }), card("c")], 2);
    expect(counts).toEqual({ gameChangers: 1, fastMana: 1, extraTurns: 1, combos: 2 });
  });
});

describe("reachRoutes", () => {
  it("takes the route with the fewest cards first, fast mana last", () => {
    const spare = [card("gc1", { gameChanger: true }), card("x1", { extraTurn: true }), card("piece"), card("fast", { gameChanger: true, fastMana: true })];
    const routes = reachRoutes({ target: 4, counts: { ...none, gameChangers: 3, extraTurns: 0 }, spare, poolCombos: [["held", "piece"]], held: new Set(["held"]) });
    expect(routes.map((r) => r.kind)).toEqual(["gameChangers", "combo", "fastMana"]);
    expect(routes[0].add).toEqual(["gc1"]);
    expect(routes[1].add).toEqual(["piece"]);
  });

  it("offers extra turns to a deck that holds one, and no route the pool cannot finish", () => {
    const spare = [card("x1", { extraTurn: true }), card("gc1", { gameChanger: true })];
    const routes = reachRoutes({ target: 4, counts: { ...none, extraTurns: 1 }, spare, poolCombos: [["gone", "x1"]], held: new Set() });
    expect(routes.map((r) => r.kind)).toEqual(["extraTurns"]);
  });

  it("reaches Clash with one game changer, never a fast mana card", () => {
    const spare = [card("fast", { gameChanger: true, fastMana: true }), card("gc1", { gameChanger: true })];
    expect(reachRoutes({ target: 3, counts: none, spare, poolCombos: [], held: new Set() })).toEqual([{ kind: "gameChangers", add: ["gc1"] }]);
  });
});

describe("playsAs", () => {
  it("reads the bracket the deck plays as, held to 2-4", () => {
    expect(playsAs({ gameChangers: 0, fastMana: 0, extraTurns: 0, combos: 0 })).toBe(2);
    expect(playsAs({ gameChangers: 2, fastMana: 0, extraTurns: 1, combos: 0 })).toBe(3);
    expect(playsAs({ gameChangers: 3, fastMana: 0, extraTurns: 2, combos: 0 })).toBe(4);
    expect(playsAs({ gameChangers: 9, fastMana: 0, extraTurns: 0, combos: 0 })).toBe(4);
  });
});

describe("reachRoutes, Budget's per-card cap", () => {
  it("takes a route within the cap before one with a card past it, even a longer one", () => {
    const spare = [card("dearGc", { gameChanger: true, overCap: true }), card("gc1", { gameChanger: true }), card("gc2", { gameChanger: true }), card("gc3", { gameChanger: true }), card("gc4", { gameChanger: true })];
    const routes = reachRoutes({ target: 4, counts: none, spare, poolCombos: [["a", "dearGc"]], held: new Set(["a"]) });
    expect(routes[0]).toEqual({ kind: "gameChangers", add: ["gc1", "gc2", "gc3", "gc4"] });
    expect(routes[1]).toEqual({ kind: "combo", add: ["dearGc"] });
  });
});

describe("reachRoutes, fast mana and the cap", () => {
  it("tries fast mana within the cap before a route past it", () => {
    const gcs = [1, 2, 3].map((i) => card(`gc${i}`, { gameChanger: true }));
    const spare = [card("dearGc", { gameChanger: true, overCap: true }), card("crypt", { fastMana: true })];
    const routes = reachRoutes({ target: 4, counts: { ...none, gameChangers: 3 }, spare: [...spare], poolCombos: [], held: new Set(gcs.map((c) => c.oracleId)) });
    expect(routes.map((r) => r.kind)).toEqual(["fastMana", "gameChangers"]);
  });
});
