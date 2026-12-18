import { describe, expect, it } from "vitest";
import { isNotLegal, notLegalFlag } from "./not-legal";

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
