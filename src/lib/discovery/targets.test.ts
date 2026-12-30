import { describe, expect, it } from "vitest";
import { MOMENTS } from "../moments/registry";
import { TARGETS, isTargetId } from "./targets";

describe("the target registry", () => {
  it("holds every moment, the one tool with no moment and the tour's targets, once each", () => {
    expect(TARGETS.slice(0, MOMENTS.length)).toEqual(MOMENTS.map((m) => m.id));
    expect(TARGETS.slice(MOMENTS.length)).toEqual([
      "friends",
      "tour:step-one",
      "tour:collection",
      "tour:commanders",
      "tour:decks",
      "tour:account",
      "tour:rules",
      "tour:banner",
      "tour:welcome",
      "tour:friends",
      "tour:install",
      "tour:collection-cards",
      "tour:collection-sets",
      "tour:collection-proxies",
      "tour:collection-history",
      "tour:collection-wishlist",
      "tour:collection-add",
      "tour:collection-update",
      "tour:deck-next",
      "tour:deck-mix",
      "tour:deck-deck",
      "tour:deck-analysis",
      "tour:deck-tuning",
      "tour:deck-games",
      "tour:friends-head",
      "tour:friends-add",
      "tour:friends-requests",
      "tour:friends-list",
      "tour:friends-pods",
      "tour:friend-decks",
      "tour:friend-wishlist",
      "tour:friend-spares",
      "tour:commanders-discover",
      "tour:commanders-choose",
    ]);
    expect(new Set(TARGETS).size).toBe(TARGETS.length);
  });

  it("knows its own ids and nothing else", () => {
    expect(isTargetId("top-off")).toBe(true);
    expect(isTargetId("tour:banner")).toBe(true);
    expect(isTargetId("tour:nope")).toBe(false);
    expect(isTargetId(undefined)).toBe(false);
  });
});
