import { describe, expect, it } from "vitest";

import { bracketReach, reachOverRows, type ReachFacts } from "./bracket-reach";
import type { ComboEdge } from "./fill-gate";
import type { Bracket } from "./rank";

type Flags = Partial<{ gameChanger: boolean; fastMana: boolean; massLandDenial: boolean; extraTurn: boolean }>;

/** A world of cards: flags, combo edges (stored both ways, as `loadComboEdges` stores them), which
 *  are free, prices, and which searcher reaches which piece. */
function world(w: {
  flags?: Record<string, Flags>;
  combos?: { a: string; b: string; loop?: boolean; bMustCommand?: boolean }[];
  free?: string[];
  prices?: Record<string, number>;
  reaches?: Record<string, string[]>;
}): ReachFacts {
  const edges = new Map<string, ComboEdge[]>();
  for (const [i, c] of (w.combos ?? []).entries()) {
    const id = `v${i}`;
    edges.set(c.a, [...(edges.get(c.a) ?? []), { variantId: id, partner: c.b, loop: !!c.loop, partnerMustBeCommander: !!c.bMustCommand }]);
    if (!c.bMustCommand) edges.set(c.b, [...(edges.get(c.b) ?? []), { variantId: id, partner: c.a, loop: !!c.loop, partnerMustBeCommander: false }]);
  }
  const free = new Set(w.free ?? []);
  return {
    flagsOf: (id) => ({ gameChanger: false, fastMana: false, massLandDenial: false, extraTurn: false, ...w.flags?.[id] }),
    combosOf: (id) => edges.get(id) ?? [],
    searches: (id) => id in (w.reaches ?? {}),
    reaches: (s, p) => (w.reaches?.[s] ?? []).includes(p),
    free: (id) => free.has(id),
    priceOf: (id) => w.prices?.[id] ?? null,
  };
}

const reach = (target: Bracket, cards: string[], facts: ReachFacts, extra: { budgetCents?: number | null; ownedOnly?: boolean; fixedIds?: string[] } = {}) =>
  bracketReach({
    target, commanderIds: ["cmd"], fixedIds: extra.fixedIds ?? ["cmd"], cards, facts,
    budgetCents: extra.budgetCents ?? null, ownedOnly: extra.ownedOnly ?? false,
  });

describe("bracketReach", () => {
  it("needs nothing at 1 and 2: an empty 99 permits both", () => {
    expect(reach(1, [], world({}))).toEqual({ target: 1, kind: "fixed" });
    expect(reach(2, [], world({}))).toEqual({ target: 2, kind: "fixed" });
  });

  it("says when the fixed cards already sit above the target", () => {
    expect(reach(2, [], world({ flags: { cmd: { gameChanger: true } } }))).toEqual({ target: 2, kind: "above", permits: [3] });
  });

  it("reaches 3 with one free Game Changer, the first in the fill's order (HD - Horrors Test)", () => {
    const f = world({ flags: { agent: { gameChanger: true }, tutor: { gameChanger: true } }, free: ["agent", "tutor", "x"] });
    expect(reach(3, ["x", "tutor", "agent"], f)).toEqual({ target: 3, kind: "collection", raisers: ["tutor"] });
  });

  // Dec 14, 2026: Clash allows no two-card combo, so a combo overshoots it to High-Power.
  it("never reaches 3 with a combo, free or with a piece in the command zone", () => {
    const f = world({ combos: [{ a: "drake", b: "navigator" }], free: ["drake", "navigator"] });
    expect(reach(3, ["drake", "navigator"], f)).toMatchObject({ kind: "short" });
    const withCommander = world({ combos: [{ a: "piece", b: "cmd", bMustCommand: true }], free: ["piece"] });
    expect(reach(3, ["piece"], withCommander)).toMatchObject({ kind: "short" });
  });

  it("reaches 3 with a Game Changer that is not fast mana, and never with fast mana", () => {
    const f = world({ flags: { crypt: { gameChanger: true, fastMana: true } }, free: ["crypt"] });
    expect(reach(3, ["crypt"], f)).toMatchObject({ kind: "short" });
    expect(reach(4, ["crypt"], f)).toEqual({ target: 4, kind: "collection", raisers: ["crypt"] });
  });

  it("prefers one Game Changer over a two-card combo", () => {
    const f = world({ flags: { g: { gameChanger: true } }, combos: [{ a: "a", b: "b" }], free: ["a", "b", "g"] });
    expect(reach(3, ["a", "b", "g"], f)).toMatchObject({ kind: "collection", raisers: ["g"] });
  });

  it("never overshoots 3: a loop combo, or a combo the commander's tutor assembles, is a 4", () => {
    const loop = world({ combos: [{ a: "a", b: "b", loop: true }], free: ["a", "b"] });
    expect(reach(3, ["a", "b"], loop)).toMatchObject({ kind: "short", collectionPermits: [1, 2] });
    const assembled = world({ combos: [{ a: "a", b: "b" }], free: ["a", "b"], reaches: { cmd: ["a", "b"] } });
    expect(reach(3, ["a", "b"], assembled)).toMatchObject({ kind: "short" });
  });

  it("is short when the free copies are not there, and prices the cheapest way to buy it", () => {
    const f = world({
      flags: { rhystic: { gameChanger: true }, tomb: { gameChanger: true } },
      free: ["x"], prices: { rhystic: 3200, tomb: 1800 },
    });
    expect(reach(3, ["rhystic", "tomb", "x"], f, { budgetCents: 1500 })).toEqual({
      target: 3, kind: "short", collectionPermits: [1, 2], collectionRaisers: [],
      buy: { raisers: ["tomb"], buyCents: 1800, overBudget: true },
    });
  });

  it("buys the one missing piece of a combo the player half owns before a fast mana card costing more", () => {
    const f = world({
      flags: { g: { gameChanger: true, fastMana: true } }, combos: [{ a: "owned", b: "missing" }],
      free: ["owned"], prices: { g: 900, missing: 400 },
    });
    expect(reach(4, ["g", "owned", "missing"], f)).toMatchObject({ kind: "short", buy: { raisers: ["owned", "missing"], buyCents: 400 } });
  });

  it("offers no buying under own-only, and none when nothing is stocked", () => {
    const f = world({ flags: { g: { gameChanger: true } } });
    expect(reach(3, ["g"], f)).toMatchObject({ kind: "short", buy: null });
    expect(reach(3, ["g"], world({ flags: { g: { gameChanger: true } }, prices: { g: 100 } }), { ownedOnly: true }))
      .toMatchObject({ kind: "short", buy: null });
  });

  it("reaches 4 with four Game Changers, counting one already fixed", () => {
    const gc = { gameChanger: true };
    const f = world({ flags: { cmd: gc, g1: gc, g2: gc, g3: gc, g4: gc }, free: ["g1", "g2", "g3", "g4"] });
    expect(reach(4, ["g1", "g2", "g3", "g4"], f)).toEqual({ target: 4, kind: "collection", raisers: ["g1", "g2", "g3"] });
  });

  it("never seeds mass land denial or a turn loop to reach 4 or 5", () => {
    expect(reach(4, ["armageddon"], world({ flags: { armageddon: { massLandDenial: true } }, free: ["armageddon"] })))
      .toMatchObject({ kind: "short", buy: null });
    expect(reach(5, ["a", "b"], world({ combos: [{ a: "a", b: "b", loop: true }], free: ["a", "b"] })))
      .toMatchObject({ kind: "short" });
  });

  it("reaches 5 with four Game Changers, and with a two-card combo: each permits [4,5]", () => {
    const gc = { gameChanger: true };
    const f = world({ flags: { g1: gc, g2: gc, g3: gc, g4: gc }, free: ["g1", "g2", "g3", "g4"] });
    expect(reach(5, ["g1", "g2", "g3", "g4"], f)).toMatchObject({ kind: "collection", raisers: ["g1", "g2", "g3", "g4"] });
    const combo = world({ combos: [{ a: "a", b: "b" }], free: ["a", "b", "t"], reaches: { t: ["a", "b"] } });
    expect(reach(5, ["a", "b", "t"], combo)).toMatchObject({ kind: "collection", raisers: ["a", "b"] });
  });

  // Dec 14, 2026: what tutors reach no longer moves a bracket, so the combo alone reaches 4.
  it("reaches 4 with a combo alone, and places no tutor for it", () => {
    const f = world({ combos: [{ a: "a", b: "b" }], free: ["a", "b", "t1", "t2"], reaches: { t1: ["a"], t2: ["b"] } });
    expect(reach(4, ["a", "b", "t1", "t2"], f)).toMatchObject({ kind: "collection", raisers: ["a", "b"] });
  });

  it("lands a target-4 collection at 3 when it holds a Game Changer and nothing more", () => {
    const f = world({ flags: { g: { gameChanger: true } }, free: ["g"] });
    expect(reach(4, ["g"], f)).toEqual({
      target: 4, kind: "short", collectionPermits: [3], collectionRaisers: ["g"], buy: null,
    });
  });

  it("never chooses a set the remaining slots cannot hold", () => {
    const f = world({ combos: [{ a: "a", b: "b" }], free: ["a", "b"] });
    expect(bracketReach({ target: 4, commanderIds: ["cmd"], fixedIds: ["cmd"], cards: ["a", "b"], facts: f, budgetCents: null, ownedOnly: false, capacity: 1 }))
      .toMatchObject({ kind: "short" });
    expect(bracketReach({ target: 4, commanderIds: ["cmd"], fixedIds: ["cmd"], cards: ["a", "b"], facts: f, budgetCents: null, ownedOnly: false, capacity: 2 }))
      .toMatchObject({ kind: "collection", raisers: ["a", "b"] });
  });

  it("refuses a pair that also shares a turn-loop variant, and a Game Changer that denies lands", () => {
    const loopToo = world({ combos: [{ a: "a", b: "b" }, { a: "a", b: "b", loop: true }], free: ["a", "b", "t"], reaches: { t: ["a", "b"] } });
    expect(reach(4, ["a", "b", "t"], loopToo)).toMatchObject({ kind: "short" });
    const gc = { gameChanger: true };
    const mld = world({ flags: { g1: gc, g2: gc, g3: gc, g4: { gameChanger: true, fastMana: false, massLandDenial: true }, g5: gc }, free: ["g1", "g2", "g3", "g4", "g5"] });
    expect(reach(4, ["g1", "g2", "g3", "g4", "g5"], mld)).toEqual({ target: 4, kind: "collection", raisers: ["g1", "g2", "g3", "g5"] });
  });

  it("counts a loop whose partner must be the commander only when it is", () => {
    const f = world({ flags: { g: { gameChanger: true } }, combos: [{ a: "g", b: "card", loop: true, bMustCommand: true }], free: ["g"] });
    expect(reach(3, ["g"], f, { fixedIds: ["cmd", "card"] })).toEqual({ target: 3, kind: "collection", raisers: ["g"] });
  });

  it("needs nothing more when the fixed cards already hold a combo, and places a commander's combo pieces", () => {
    const fixedCombo = world({ combos: [{ a: "card", b: "cmd" }], free: ["t"], reaches: { t: ["card"] } });
    expect(reach(4, ["t"], fixedCombo, { fixedIds: ["cmd", "card"] })).toEqual({ target: 4, kind: "fixed" });
    const tutoringCommander = world({ combos: [{ a: "a", b: "b" }], free: ["a", "b"], reaches: { cmd: ["a", "b"] } });
    expect(reach(4, ["a", "b"], tutoringCommander)).toEqual({ target: 4, kind: "collection", raisers: ["a", "b"] });
  });

  it("buys the cheapest raiser, not the first one found", () => {
    const fast = { gameChanger: true, fastMana: true };
    const f = world({ flags: { dear: fast, cheap: fast }, prices: { dear: 1000, cheap: 100 } });
    expect(reach(4, ["dear", "cheap"], f, { budgetCents: 500 }))
      .toMatchObject({ kind: "short", buy: { raisers: ["cheap"], buyCents: 100, overBudget: false } });
  });

  it("never places a fixed card again", () => {
    const f = world({ flags: { card: { gameChanger: true } }, free: ["card"] });
    expect(reach(3, ["card"], f, { fixedIds: ["cmd", "card"] })).toEqual({ target: 3, kind: "fixed" });
  });
});

describe("reachOverRows: what the finished deck lands in, and what is left to buy", () => {
  const over = (target: Bracket, rowIds: string[], cards: string[], facts: ReachFacts) =>
    reachOverRows({ target, commanderIds: ["cmd"], rowIds, cards, facts });

  it("never counts a card the fill already bought: a $120 set with $20 of it in the deck leaves $100", () => {
    const facts = world({
      flags: { g0: { gameChanger: true }, g1: { gameChanger: true }, g2: { gameChanger: true }, g3: { gameChanger: true } },
      free: ["g0"], prices: { g1: 1_000, g2: 1_000, g3: 10_000 },
    });
    expect(over(4, ["g0", "g1", "g2", "x"], ["g0", "g1", "g2", "g3"], facts)).toEqual({ permits: [3], buyCents: 10_000 });
  });

  it("takes the cheaper route the fill opened: one combo piece bought leaves the $1 other, not the $10 fast mana card", () => {
    // Before the fill the reach prefers one card to buy (the fast mana card) over two (the combo).
    const facts = world({ flags: { gc: { gameChanger: true, fastMana: true } }, combos: [{ a: "p1", b: "p2" }], prices: { gc: 1_000, p1: 100, p2: 100 } });
    expect(reach(4, ["gc", "p1", "p2"], facts)).toMatchObject({ kind: "short", buy: { raisers: ["gc"], buyCents: 1_000 } });
    expect(over(4, ["p1", "x"], ["gc", "p1", "p2"], facts)).toEqual({ permits: [1, 2], buyCents: 100 });
  });

  it("drops a set the fill made invalid: a tutor that finds both halves carries the combo past 3", () => {
    const facts = world({
      flags: { gc: { gameChanger: true } }, combos: [{ a: "p1", b: "p2" }],
      prices: { gc: 1_000, p1: 100, p2: 100 }, reaches: { tutor: ["p1", "p2"] },
    });
    // A combo is High-Power whatever the tutor finds, so only the Game Changer reaches 3.
    expect(over(3, ["tutor", "x"], ["gc", "p1", "p2"], facts)).toEqual({ permits: [1, 2], buyCents: 1_000 });
  });

  it("reads reached, with nothing to buy, when the rows already hit the target", () => {
    const facts = world({ flags: { gc: { gameChanger: true } }, prices: { gc: 1_000 } });
    expect(over(3, ["gc"], ["gc"], facts)).toEqual({ permits: [3], buyCents: null });
  });

  it("offers a claimed copy the player owns, priced like any buy", () => {
    // Owned but not free: the collection half cannot take it, the buying half can.
    const facts = world({ flags: { gc: { gameChanger: true } }, prices: { gc: 2_500 } });
    expect(over(3, ["x"], ["gc"], facts)).toEqual({ permits: [1, 2], buyCents: 2_500 });
  });
});
