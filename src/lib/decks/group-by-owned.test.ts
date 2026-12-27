import { describe, expect, it } from "vitest";

import { recommendationsCopy } from "../copy/recommendations";
import { isDeckGrouping, isRunGrouping } from "../copy/deck-sort";
import type { DeckClaim } from "./availability";
import { groupByOwned, splitOwned } from "./group-by-owned";
import type { DeckDetailCard } from "./grouping";

const words = recommendationsCopy.shopping;
const claim = (id: string, name: string): DeckClaim => ({
  id, name, quantity: 1, mature: true, pending: false, commander: false, senior: true,
});
const card = (name: string, over: Partial<DeckDetailCard> = {}): DeckDetailCard => ({
  oracleId: name, name, typeLine: "Creature", cardTypeGroup: "Creatures", role: "other", cmc: 1, owned: true, quantity: 1,
  auto: false, printedName: null, printedSetCode: null, printedCollectorNumber: null, ...over,
});
const heldBy = (name: string, ...claims: DeckClaim[]) =>
  card(name, { availability: { owned: 1, hard: claims.length, soft: 0, free: -1, claims } });
const byName = (a: DeckDetailCard, b: DeckDetailCard) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
const nazgul = card("Nazgûl", { quantity: 9, availability: { owned: 5, hard: 0, soft: 0, free: -4, claims: [] } });
const drawn = (cards: DeckDetailCard[]) =>
  groupByOwned(cards, byName).map((s) => [s.key, s.cards.map((c) => `${c.name} ${c.quantity}`)]);

describe("groupByOwned", () => {
  it("reads Owned, Spoken for by deck with the most first, Not owned, then Proxies", () => {
    const elves = claim("d1", "Elves");
    const lands = claim("d2", "Lands");
    expect(drawn([
      card("Proxy", { owned: false, proxied: true }), card("Buy", { owned: false }), heldBy("Both", elves, lands),
      heldBy("L1", lands), heldBy("E1", elves), heldBy("E2", elves), card("Sol Ring"),
    ])).toEqual([
      ["owned", ["Sol Ring 1"]],
      ["spoken-for:d1", ["E1 1", "E2 1"]],
      ["spoken-for:d2", ["L1 1"]],
      ["spoken-for:many", ["Both 1"]],
      ["missing", ["Buy 1"]],
      ["proxy", ["Proxy 1"]],
    ]);
  });

  it("says which deck holds a Spoken for group, and across how many when several do", () => {
    const elves = claim("d1", "Elves");
    const sections = groupByOwned([heldBy("A", elves), heldBy("B", elves, claim("d2", "Lands"))], byName);
    expect(sections.map((s) => s.clause?.(1))).toEqual([
      words.spokenForInClause("1", "Elves"),
      words.spokenForAcrossClause("1", 2),
    ]);
  });

  it("keeps basic lands in Owned, and draws no empty group", () => {
    expect(drawn([card("Forest", { typeLine: "Basic Land — Forest", owned: false, quantity: 12 })])).toEqual([["owned", ["Forest 12"]]]);
    expect(drawn([])).toEqual([]);
  });

  it("splits a partly owned stack between Owned and Not owned", () => {
    expect(drawn([nazgul])).toEqual([["owned", ["Nazgûl 5"]], ["missing", ["Nazgûl 4"]]]);
  });
});

describe("splitOwned", () => {
  it("draws every copy once, each row carrying the deck's count and no short mark on the copies in hand", () => {
    const rows = splitOwned(nazgul);
    expect(rows.reduce((n, c) => n + c.quantity, 0)).toBe(9);
    expect(rows.map((c) => [c.owned, c.stack, c.availability])).toEqual([[true, 9, null], [false, 9, null]]);
  });

  it("splits three ways when another deck holds some of the copies", () => {
    const rats = card("Rats", { quantity: 6, availability: { owned: 4, hard: 1, soft: 0, free: -3, claims: [claim("d1", "Elves")] } });
    expect(splitOwned(rats).map((c) => [c.owned, c.quantity, c.availability?.free ?? null])).toEqual([[true, 3, null], [true, 1, -1], [false, 2, null]]);
  });

  it("leaves whole a card with nothing missing, a single copy and a proxied stack", () => {
    for (const c of [card("Rats", { quantity: 6 }), heldBy("Mystic", claim("d1", "Elves")), { ...nazgul, proxied: true }]) {
      expect(splitOwned(c)).toEqual([c]);
    }
  });
});

describe("the stored grouping", () => {
  it("is the deck page's to read, never Suggested changes' or Review changes'", () => {
    expect(isDeckGrouping("owned")).toBe(true);
    expect(isRunGrouping("owned")).toBe(false);
  });
});
