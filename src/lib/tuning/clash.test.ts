import { describe, expect, it } from "vitest";

import { kindsWorkedOff, mayClash } from "./clash";

const said = (words: string) => [{ card: "Card", words }];
const kinds = (words: string) => kindsWorkedOff(said(words)).map((k) => k.kind);

describe("kindsWorkedOff", () => {
  it("reads the kind a payoff counts, in a card's text or in a reason", () => {
    expect(kinds("Whenever you cast an instant or sorcery spell, draw a card.")).toEqual(["instants and sorceries"]);
    expect(kinds("This deck runs many instants and sorceries, and each one draws.")).toEqual(["instants and sorceries"]);
    expect(kinds("Whenever you cast a noncreature spell, untap it.")).toEqual(["noncreature spells"]);
    expect(kinds("It taps for one mana for each artifact you control.")).toEqual(["artifacts"]);
  });

  it("reads none in an answer to that kind, or in what a reason calls its own card", () => {
    for (const words of ["Destroy target artifact.", "Exile target artifact or enchantment.", "Counter target noncreature spell.", "A cheap enchantment that draws a card.", "It works at instant speed."]) {
      expect(kinds(words)).toEqual([]);
    }
  });
});

describe("mayClash", () => {
  it("holds only past the cuts of that kind that may go", () => {
    const payoff = said("Whenever you cast an instant or sorcery spell, draw a card.");
    expect(mayClash(payoff, ["Instant", "Sorcery", "Instant", "Creature"])).toBe(false);
    expect(mayClash(payoff, ["Instant", "Sorcery", "Instant", "Instant"])).toBe(true);
    expect(mayClash(said("A plain creature."), ["Instant", "Instant", "Instant", "Instant"])).toBe(false);
  });
});
