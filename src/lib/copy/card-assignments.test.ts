import { describe, expect, it } from "vitest";
import { cardAssignmentsCopy } from "./card-assignments";

// The receipt says what the deck does with the card (counts it as a card to buy), not the claim
// model's verb for it.
describe("the receipt's buy-list copy", () => {
  const c = cardAssignmentsCopy.summary;

  it("says what stops when the cards arrive", () => {
    expect(c.sectionClearedNote).toBe(
      "You own these now, so they’re off your decks’ buy lists.",
    );
  });

  it("never uses the billing verb", () => {
    for (const s of [c.sectionClearedNote, c.sectionStillNote]) {
      expect(s.toLowerCase()).not.toContain("billing");
    }
  });
});
