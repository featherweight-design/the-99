import { describe, expect, it } from "vitest";
import { atLeast, between, exactly, handOdds } from "./hand-odds";

describe("handOdds", () => {
  it("reads 76 / 94 / 84 / 70 for 39 lands in 99 (the handoff's fixture deck)", () => {
    expect(handOdds(39, 99)?.map((r) => [r.key, r.pct])).toEqual([
      ["opening", 76],
      ["freeMulligan", 94],
      ["turn3", 84],
      ["turn4", 70],
    ]);
  });

  it("is null under 7 cards: no hand to deal", () => {
    expect(handOdds(3, 6)).toBeNull();
    expect(handOdds(0, 0)).toBeNull();
  });

  it("is 0 everywhere for a deck with no lands, and 100 for an all-land deck's turn-3 row", () => {
    expect(handOdds(0, 40)?.map((r) => r.pct)).toEqual([0, 0, 0, 0]);
    expect(handOdds(40, 40)?.find((r) => r.key === "turn3")?.pct).toBe(100);
  });
});

describe("the hypergeometric pieces", () => {
  it("sums to 1 over every possible land count", () => {
    expect(between(0, 7, 39, 99, 7)).toBeCloseTo(1, 10);
  });

  it("matches a hand-worked case: exactly 1 land in 2 from 2 lands in 4", () => {
    // C(2,1)·C(2,1) / C(4,2) = 4/6
    expect(exactly(1, 2, 4, 2)).toBeCloseTo(4 / 6, 12);
  });

  it("caps at the land count: 4+ lands from a deck holding 3 is 0", () => {
    expect(atLeast(4, 3, 99, 11)).toBe(0);
  });
});
