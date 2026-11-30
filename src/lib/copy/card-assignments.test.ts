import { describe, expect, it } from "vitest";
import { cardAssignmentsCopy } from "./card-assignments";

// The receipt says what the deck does with the card (counts it as a card to buy), not the claim
// model's verb for it.
describe("the receipt's buy-list copy", () => {
  const c = cardAssignmentsCopy.summary;

  it("says what stops when the cards arrive", () => {
    expect(c.sectionClearedNote).toBe(
      "These arrived, so the decks that counted them as cards to buy stop counting them.",
    );
  });

  it("never uses the billing verb", () => {
    for (const s of [c.sectionClearedNote, c.sectionStillNote]) {
      expect(s.toLowerCase()).not.toContain("billing");
    }
  });
});
