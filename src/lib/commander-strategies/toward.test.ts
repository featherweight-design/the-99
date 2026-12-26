import { describe, expect, it } from "vitest";
import { strategyIdeasCopy } from "../copy/strategy-ideas";
import type { DeckStrategies } from "./deck";
import { splitToward, towardOf, TYPICAL, type TowardLimits } from "./toward";

const asOf = new Date("2026-12-26T00:00:00Z");
const card = (id: string, cents: number | null, over: object = {}) => ({
  oracleId: id, name: id.toUpperCase(), imageUri: null, owned: false, availability: null,
  price: cents === null ? null : { cents, foilCents: null, etchedCents: null, asOf }, ...over,
});
const held = { availability: { owned: 1, free: 0 } };
const data = {
  newestAsOf: asOf, leads: ["boss"], sets: { cheap: ["dsk"], dear: ["dsk", "mh3"], spare: ["lea"] },
  strategies: {
    typical: { name: null, decks: 900, line: "It mills.", themes: [], cards: [card("cheap", 100, { inclusionPct: 61 }), card("dear", 2_000, { inclusionPct: null })] },
    ideas: [
      { id: "i1", kind: "add", name: "Idea", pitch: "p", cards: [card("cheap", 100), card("dear", 2_000), card("spare", 2_000, { owned: true }), card("held", 100, held), card("unpriced", null)].map((c) => ({ ...c, job: `job of ${c.oracleId}` })) },
      { id: "empty", kind: "build", name: "Empty", pitch: "p", cards: [] },
    ],
  },
} as unknown as DeckStrategies;
const free: TowardLimits = { capCents: null, sets: [], ownedOnly: false };

describe("towardOf", () => {
  it("reads a less obvious strategy with each card's job as why it comes in, and its sets", () => {
    const t = towardOf(data, "i1")!;
    expect(t).toMatchObject({ id: "i1", name: "Idea", kind: "add", line: "p", newestAsOf: asOf });
    expect(t.cards.slice(0, 2).map((c) => [c.why, c.sets])).toEqual([["job of cheap", ["dsk"]], ["job of dear", ["dsk", "mh3"]]]);
    expect(t.cards.at(-1)!.sets).toEqual([]);
  });

  it("reads the typical strategy, by how many decks run each card", () => {
    const t = towardOf(data, TYPICAL)!;
    expect(t).toMatchObject({ kind: null, name: strategyIdeasCopy.typical });
    expect(t.cards.map((c) => c.why)).toEqual([strategyIdeasCopy.toward.typicalWhy(61), strategyIdeasCopy.toward.typicalWhy(null)]);
  });

  it("is null for an id the deck has none of, and for a strategy with no cards", () => {
    expect(towardOf(data, "other")).toBeNull();
    expect(towardOf(data, "empty")).toBeNull();
    expect(towardOf({ ...data, strategies: { ...data.strategies, typical: null } }, TYPICAL)).toBeNull();
  });
});

describe("splitToward", () => {
  const ids = (limits: Partial<TowardLimits>, inDeck: string[] = []) => {
    const s = splitToward(towardOf(data, "i1")!, new Set(inDeck), { ...free, ...limits });
    return Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.map((c) => c.oracleId)]));
  };

  it("brings in every missing card, and none the deck has", () => {
    expect(ids({}, ["cheap"])).toEqual({ has: ["cheap"], missing: ["dear", "spare", "held", "unpriced"], out: [], coming: ["dear", "spare", "held", "unpriced"] });
  });

  it("leaves out a card over the cap, never a spare copy or one with no price", () => {
    expect(ids({ capCents: 1_000 }).out).toEqual(["dear"]);
    expect(ids({ capCents: 2_000 }).out).toEqual([]);
  });

  it("holds every card to the sets, a spare copy included", () => {
    expect(ids({ sets: ["MH3"] }).coming).toEqual(["dear"]);
  });

  it("brings in spare copies alone with Only cards I own, and another deck's when the player includes them", () => {
    expect(ids({ ownedOnly: true }).coming).toEqual(["spare"]);
    expect(ids({ ownedOnly: true, otherDecks: true }).coming).toEqual(["spare", "held"]);
  });
});

describe("what the form says of the limits", () => {
  it("names one or two cards, counts more, and says when nothing is left", () => {
    const { limits } = strategyIdeasCopy.toward;
    expect(limits(["A"], 3)).toBe("These limits leave out A, so we’ll suggest 2 swaps.");
    expect(limits(["A", "B"], 3)).toBe("These limits leave out A and B, so we’ll suggest 1 swap.");
    expect(limits(["A", "B", "C"], 5)).toBe("These limits leave out 3 of the 5 cards, so we’ll suggest 2 swaps.");
    expect(limits(["A", "B", "C"], 3)).toBe("These limits leave out all 3 cards, so there’s nothing to swap in.");
  });
});
