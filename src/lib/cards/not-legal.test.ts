import { describe, expect, it } from "vitest";
import { isNotLegal, notLegalFlag, notLegalSpoken } from "./not-legal";
import { deckNoticesCopy } from "../copy/notices";

describe("isNotLegal", () => {
  it("marks a banned game card", () => {
    expect(isNotLegal({ commanderLegal: false, layout: "normal", typeLine: "Creature — Giant" })).toBe(true);
    expect(notLegalFlag({ commanderLegal: false, layout: "normal", typeLine: "Artifact" })).toEqual({ notLegal: true });
  });

  it("never marks a legal card, and puts nothing on the payload", () => {
    expect(isNotLegal({ commanderLegal: true, layout: "normal", typeLine: "Artifact" })).toBe(false);
    expect(notLegalFlag({ commanderLegal: true, layout: "normal", typeLine: "Artifact" })).toEqual({});
  });

  it("never marks cardboard that is not a game card, though the catalog calls it not legal", () => {
    expect(isNotLegal({ commanderLegal: false, layout: "token", typeLine: "Token Creature — Treasure" })).toBe(false);
    expect(isNotLegal({ commanderLegal: false, layout: "planar", typeLine: "Plane — Dominaria" })).toBe(false);
    expect(isNotLegal({ commanderLegal: false, layout: "scheme", typeLine: "Scheme" })).toBe(false);
  });
});

describe("isNotLegal without a legality", () => {
  it("never marks a row read without the column (a left join that found no card)", () => {
    expect(isNotLegal({ commanderLegal: null as unknown as boolean, layout: "normal", typeLine: "Artifact" })).toBe(false);
    expect(isNotLegal({ commanderLegal: undefined as unknown as boolean, layout: null, typeLine: null })).toBe(false);
  });
});

describe("notLegalSpoken", () => {
  it("adds the spoken clause after a marked card's name, and nothing for a legal one", () => {
    expect(notLegalSpoken(true)).toBe(`, ${deckNoticesCopy.card.spoken}`);
    expect(notLegalSpoken(undefined)).toBe("");
  });
});
