import { describe, expect, it } from "vitest";

import { clashCap, kindsWorkedOff, mayClash } from "./clash";

const said = (words: string) => [{ card: "Card", words }];
const kinds = (words: string) => kindsWorkedOff(said(words)).map((k) => k.kind);

describe("kindsWorkedOff", () => {
  it("reads the kind a payoff counts, in a card's text or in a reason", () => {
    expect(kinds("Whenever you cast an instant or sorcery spell, draw a card.")).toEqual(["instants and sorceries"]);
    expect(kinds("This deck runs many instants and sorceries, and each one draws.")).toEqual(["instants and sorceries"]);
    expect(kinds("Put a +1/+1 counter on it whenever you cast an instant or sorcery spell.")).toEqual(["instants and sorceries"]);
    expect(kinds("Exile the top card of your library whenever you cast an instant.")).toEqual(["instants and sorceries"]);
    expect(kinds("It gets a +1/+1 counter for each artifact you control.")).toEqual(["artifacts"]);
    expect(kinds("Whenever another enchantment you control enters, draw a card.")).toEqual(["enchantments"]);
    expect(kinds("Instant and sorcery spells you cast cost {1} less.")).toEqual(["instants and sorceries"]);
    expect(kinds("It taps for one mana for each artifact you control.")).toEqual(["artifacts"]);
  });

  it("reads none in an answer to that kind, or in what a reason calls its own card", () => {
    for (const words of ["Destroy target artifact.", "Exile target artifact or enchantment.", "Counter target noncreature spell.", "A cheap enchantment that draws a card.", "It works at instant speed.",
      "It drains each opponent at instant speed.", "It deals 1 damage for each opponent at instant speed.", "A cheap answer to artifacts and enchantments.",
      "Each opponent sacrifices an artifact.", "Whenever you attack, destroy target artifact.", "Whenever an opponent casts an instant spell, draw a card.",
      "It deals 1 damage for each artifact target opponent controls."]) {
      expect(kinds(words)).toEqual([]);
    }
  });
});

describe("mayClash", () => {
  it("holds only past the cuts of that kind that may go", () => {
    const payoff = said("Whenever you cast an instant or sorcery spell, draw a card.");
    expect(mayClash(payoff, ["Instant", "Sorcery", "Instant", "Creature"])).toBe(false);
    expect(mayClash(payoff, ["Instant", "Sorcery", "Instant", "Instant"])).toBe(true);
    expect([clashCap(4), clashCap(9), clashCap(30)]).toEqual([3, 3, 10]);
    expect(mayClash(said("A plain creature."), ["Instant", "Instant", "Instant", "Instant"])).toBe(false);
  });
});
