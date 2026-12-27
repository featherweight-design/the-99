import { describe, expect, it } from "vitest";
import { bracketSetBy, judgeStrategyCards, keptStrategyCards, strategyNeeds, type KeepLimits, type StrategyCardFacts } from "./kept";

const plain: StrategyCardFacts = { cents: 500, gameChanger: false, fastMana: false, landDenial: false, extraTurn: false };
const facts: Record<string, StrategyCardFacts> = {
  hinge: { ...plain, cents: 1200 }, mine: { ...plain, cents: 9000 }, cheap: plain, dear: { ...plain, cents: 1201 }, gone: { ...plain, cents: null },
  gc: { ...plain, gameChanger: true }, gc2: { ...plain, gameChanger: true }, gc3: { ...plain, gameChanger: true }, gc4: { ...plain, gameChanger: true }, fast: { ...plain, gameChanger: true, fastMana: true }, armageddon: { ...plain, landDenial: true }, turn: { ...plain, extraTurn: true },
};
const strategy = (cards: string[], kind: "build" | "add" = "build", hingeOracleId: string | null = null) => ({ kind, hingeOracleId, cards: cards.map((oracleId) => ({ oracleId })) });
const kept = (strategies: ReturnType<typeof strategy>[], limits: Partial<KeepLimits> = {}) =>
  [...keptStrategyCards(strategies, { mode: "cap", bracket: 3, budgetCents: null, ...limits }, (id) => id === "mine", (id) => facts[id])];

describe("keptStrategyCards", () => {
  it("buys up to $12 a card, and nothing nobody sells; a free copy costs nothing whatever its price", () => {
    expect(kept([strategy(["mine", "cheap", "dear", "gone", "unknown"])])).toEqual(["mine", "cheap"]);
  });

  it("keeps only free copies under Only cards I own", () => {
    expect(kept([strategy(["mine", "cheap"])], { mode: "owned" })).toEqual(["mine"]);
  });

  it("stops at the budget, paying for the whole deck's leading card first and an addition last", () => {
    const both = [strategy(["gc"], "add"), strategy(["cheap", "hinge"], "build", "hinge")];
    expect(kept(both, { mode: "budget", budgetCents: 1700 })).toEqual(["hinge", "cheap"]);
    expect(kept(both, { mode: "budget", budgetCents: 1300 })).toEqual(["hinge"]);
  });

  it("holds the bracket's ceilings", () => {
    const all = [strategy(["gc", "fast", "armageddon", "turn", "cheap"])];
    expect(kept(all, { bracket: 2 })).toEqual(["cheap"]);
    expect(kept(all, { bracket: 3 })).toEqual(["gc", "cheap"]);
    expect(kept(all, { bracket: 4 })).toEqual(["gc", "fast", "turn", "cheap"]);
    expect(kept(all, { bracket: 5 })).toEqual(["gc", "fast", "armageddon", "turn", "cheap"]);
  });

  it("counts the player's own cards against the limits first", () => {
    expect(kept([strategy(["cheap"])], { mode: "budget", budgetCents: 1500, first: ["hinge"] })).toEqual([]);
    expect(kept([strategy(["gc", "cheap"])], { bracket: 3, first: ["gc2", "gc3", "gc4"] })).toEqual(["cheap"]);
    // One of them that is the strategy's too is kept past a limit that would leave the strategy's own out.
    expect(kept([strategy(["dear"])], { first: ["dear"] })).toEqual(["dear"]);
  });

  it("says what keeps each other card out, the player's own limit before the bracket's", () => {
    const why = (limits: Partial<KeepLimits>) => Object.fromEntries([...judgeStrategyCards([strategy(["mine", "cheap", "dear", "gone", "armageddon", "unknown"])], { mode: "cap", bracket: 3, budgetCents: null, ...limits }, (id) => id === "mine", (id) => facts[id])]);
    expect(why({})).toEqual({ mine: null, cheap: null, dear: "price", gone: "unsold", armageddon: "bracket" });
    expect(why({ mode: "owned" })).toEqual({ mine: null, cheap: "owned", dear: "owned", gone: "owned", armageddon: "owned" });
    expect(why({ mode: "budget", budgetCents: 400 })).toMatchObject({ mine: null, cheap: "budget" });
  });
});

describe("strategyNeeds", () => {
  const needs = (cards: string[], hinge: string | null = null) => strategyNeeds(strategy(cards, "build", hinge), (id) => facts[id]);
  const filler = ["mine", "cheap", "dear", "gone", "hinge"];

  it("needs nothing when every bracket keeps most of it", () => {
    expect(needs(filler)).toBeNull();
    expect(needs([...filler, "armageddon"])).toBeNull();
    expect(needs([])).toBeNull();
  });

  it("names the lowest bracket that keeps about two thirds of it, and what the ones below leave out", () => {
    // A price never counts: what a card costs is the player's limit, not the bracket's.
    expect(needs(["dear", "gone", "gc", "gc2"])).toEqual({ bracket: 3, out: 2, past: 2, of: 4, why: "changers" });
    expect(needs(["cheap", "turn"])).toEqual({ bracket: 4, out: 1, past: 1, of: 2, why: "turns" });
    expect(needs(["cheap", "mine", "armageddon"])).toEqual({ bracket: 5, out: 1, past: 1, of: 3, why: "lands" });
  });

  it("needs the bracket that keeps the one card it leans on, however many others stay", () => {
    expect(needs([...filler, "turn"], "turn")).toEqual({ bracket: 4, out: 1, past: 1, of: 6, why: "turns" });
  });

  it("says how many are the kind left out, and how many the bracket below leaves out", () => {
    expect(needs(["gc", "gc2", "gc3", "gc4", "fast", "turn"])).toEqual({ bracket: 4, out: 5, past: 3, of: 6, why: "changers" });
  });

  it("counts only cards the catalog still has", () => {
    expect(needs(["cheap", "mine", "armageddon", "unknown", "unknown2"])).toMatchObject({ bracket: 5, of: 3 });
  });

  it("sets the highest bracket either picked strategy needs", () => {
    const set = (...s: ReturnType<typeof strategy>[]) => bracketSetBy(s, (id) => facts[id]);
    expect(set()).toBeNull();
    expect(set(strategy(filler))).toBeNull();
    expect(set(strategy(["cheap", "turn"]), strategy(["armageddon"], "add"))).toBe(5);
    expect(set(strategy(["cheap", "turn"]), strategy(["cheap"], "add"))).toBe(4);
  });
});
