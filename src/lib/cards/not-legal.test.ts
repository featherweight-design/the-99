import { describe, expect, it } from "vitest";
import { isNotLegal, notLegalFlag, notLegalSpoken } from "./not-legal";
import { deckNoticesCopy } from "../copy/notices";

describe("isNotLegal", () => {
  it("marks a banned game card", () => {
    expect(isNotLegal({ commanderLegal: false, unreleased: false, layout: "normal", typeLine: "Creature — Giant" })).toBe(true);
    expect(notLegalFlag({ commanderLegal: false, unreleased: false, layout: "normal", typeLine: "Artifact" })).toEqual({ notLegal: true });
  });

  it("never marks a legal card, and puts nothing on the payload", () => {
    expect(isNotLegal({ commanderLegal: true, unreleased: false, layout: "normal", typeLine: "Artifact" })).toBe(false);
    expect(notLegalFlag({ commanderLegal: true, unreleased: false, layout: "normal", typeLine: "Artifact" })).toEqual({});
  });

  it("never marks cardboard that is not a game card, though the catalog calls it not legal", () => {
    expect(isNotLegal({ commanderLegal: false, unreleased: false, layout: "token", typeLine: "Token Creature — Treasure" })).toBe(false);
    expect(isNotLegal({ commanderLegal: false, unreleased: false, layout: "planar", typeLine: "Plane — Dominaria" })).toBe(false);
    expect(isNotLegal({ commanderLegal: false, unreleased: false, layout: "scheme", typeLine: "Scheme" })).toBe(false);
  });
});

describe("isNotLegal before a card is out", () => {
  // Scryfall reads a previewed card `not_legal` until its street date (an announced precon's new commander), never banned.
  it("never marks a card whose set is not out yet", () => {
    expect(isNotLegal({ commanderLegal: false, unreleased: true, layout: "normal", typeLine: "Legendary Creature — Elder God Horror" })).toBe(false);
    expect(notLegalFlag({ commanderLegal: false, unreleased: true, layout: "normal", typeLine: "Legendary Creature — Elder God Horror" })).toEqual({});
  });

  it("marks it again once the release has passed and it is still not legal", () => {
    expect(isNotLegal({ commanderLegal: false, unreleased: false, layout: "normal", typeLine: "Creature — Giant" })).toBe(true);
  });

  it("marks a row read without the column, as before it existed", () => {
    expect(isNotLegal({ commanderLegal: false, unreleased: null, layout: "normal", typeLine: "Creature — Giant" })).toBe(true);
  });
});

describe("isNotLegal without a legality", () => {
  it("never marks a row read without the column (a left join that found no card)", () => {
    expect(isNotLegal({ commanderLegal: null as unknown as boolean, unreleased: false, layout: "normal", typeLine: "Artifact" })).toBe(false);
    expect(isNotLegal({ commanderLegal: undefined as unknown as boolean, unreleased: false, layout: null, typeLine: null })).toBe(false);
  });
});

describe("notLegalSpoken", () => {
  it("adds the spoken clause after a marked card's name, and nothing for a legal one", () => {
    expect(notLegalSpoken(true)).toBe(`, ${deckNoticesCopy.card.spoken}`);
    expect(notLegalSpoken(undefined)).toBe("");
  });
});
