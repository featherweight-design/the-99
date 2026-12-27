import { describe, expect, it } from "vitest";

import { chargeFor, FEW_UNITS, RUN_UNITS, unitsFor, type ListOutcome } from "./charge";

const full = (target: number): ListOutcome => ({ kept: target, target, drops: [] });
const drops = (...rules: string[]) => rules.map((rule) => ({ rule })) as ListOutcome["drops"];
const over = (n: number) => drops(...Array<string>(n).fill("overCap"));

// Hugh, 2026-12-26: 1 credit for 1 to 4 swaps and 2 from 5; the swaps the player is left with set what comes back.
describe("what a run costs, by the swaps it leaves", () => {
  it("reserves 2 and keeps both for every run that leaves 5 or more, however many were asked for", () => {
    expect([RUN_UNITS, FEW_UNITS]).toEqual([2, 1]);
    expect(chargeFor({ additions: full(10), cuts: full(10) })).toEqual({ outcome: "spent" });
    expect(chargeFor({ additions: { kept: 14, target: 15, drops: [] }, cuts: full(14) })).toEqual({ outcome: "spent", short: "run" });
    expect(chargeFor({ additions: { kept: 5, target: 15, drops: over(10) }, cuts: full(5) })).toEqual({ outcome: "spent" });
  });

  it("reserves 1 for 1 to 4 swaps asked for, and 2 from 5", () => {
    expect([1, 4, 5, 15].map(unitsFor)).toEqual([1, 1, 2, 2]);
  });

  it("costs 1 when the shorter list leaves 1 to 4, whatever held it short", () => {
    expect(chargeFor({ additions: { kept: 4, target: 10, drops: over(10) }, cuts: full(4) })).toEqual({ outcome: "spent", units: FEW_UNITS });
    expect(chargeFor({ additions: full(10), cuts: { kept: 1, target: 10, drops: over(10) } })).toEqual({ outcome: "spent", units: FEW_UNITS });
    expect(chargeFor({ additions: { kept: 3, target: 5, drops: [] }, cuts: full(3) })).toEqual({ outcome: "spent", units: FEW_UNITS, short: "run" });
  });

  it("gives both back when there is nothing to apply", () => {
    expect(chargeFor({ additions: { kept: 0, target: 5, drops: over(1) }, cuts: { kept: 0, target: 0, drops: [] } })).toEqual({ outcome: "refunded", why: "ungrounded" });
    expect(chargeFor({ additions: full(5), cuts: { kept: 0, target: 5, drops: [] }, cutsFailed: true })).toEqual({ outcome: "refunded", why: "cutsFailed" });
    expect(chargeFor({ additions: full(5), cuts: { kept: 0, target: 5, drops: [] } })).toEqual({ outcome: "refunded", why: "noCuts", short: "run" });
    expect(chargeFor({ additions: full(5), cuts: { kept: 0, target: 5, drops: drops(...Array<string>(5).fill("bracketAim")) } })).toEqual({ outcome: "refunded", why: "noCuts" });
  });
});

describe("a run that finds nothing past the day's free ones", () => {
  const none: ListOutcome = { kept: 0, target: 5, drops: [] };

  it("keeps 1 of its 2 credits", () => {
    expect(chargeFor({ additions: none, cuts: none, missCosts: true })).toEqual({ outcome: "spent", units: FEW_UNITS, why: "ungrounded" });
    expect(chargeFor({ additions: full(5), cuts: none, missCosts: true })).toEqual({ outcome: "spent", units: FEW_UNITS, why: "noCuts", short: "run" });
  });

  it("never touches a failure of ours, or a run that found swaps", () => {
    expect(chargeFor({ additions: full(5), cuts: none, cutsFailed: true, missCosts: true })).toEqual({ outcome: "refunded", why: "cutsFailed" });
    expect(chargeFor({ additions: full(10), cuts: full(10), missCosts: true })).toEqual({ outcome: "spent" });
    expect(chargeFor({ additions: full(3), cuts: full(3), missCosts: true })).toEqual({ outcome: "spent", units: FEW_UNITS });
  });
});

describe("whose the gap is", () => {
  const short = (additions: ListOutcome, budgetReached = false) => {
    const c = chargeFor({ additions, cuts: full(additions.kept), budgetReached });
    return c.short ?? null;
  };

  it("is the player's when their limits' drops cover it", () => {
    expect(short({ kept: 7, target: 10, drops: drops("overCap", "overCap", "offSet", "notOwned") })).toBeNull();
    expect(short({ kept: 7, target: 10, drops: drops("bracketAim", "bracketAim", "bracketAim") })).toBeNull();
  });

  it("is the player's when every owned card that fits was used, however few lines the model wrote", () => {
    const spent = { kept: 6, target: 10, drops: drops("notOwned"), underProduced: true, poolExhausted: true };
    expect(short(spent)).toBeNull();
    expect(short({ ...spent, drops: drops("notOwned", "citation") })).toBe("run");
    expect(short({ ...spent, poolExhausted: false })).toBe("run");
  });

  it("is the run's when a drop was not a limit's, the drops do not cover it, a call under-produced, or the budget ran out", () => {
    expect(short({ kept: 8, target: 10, drops: drops("overCap", "overCap", "citation") })).toBe("run");
    expect(short({ kept: 6, target: 10, drops: over(1) })).toBe("run");
    expect(short({ kept: 9, target: 10, drops: over(8), underProduced: true })).toBe("run");
    expect(short({ kept: 8, target: 10, drops: over(4) }, true)).toBe("run");
  });

  it("is nobody's on a list that reached its target", () => {
    expect(chargeFor({ additions: { ...full(10), underProduced: true, drops: drops("citation") }, cuts: full(10), budgetReached: true })).toEqual({ outcome: "spent" });
  });
});
