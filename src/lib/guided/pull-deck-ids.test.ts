import { describe, it, expect } from "vitest";
import { PULL_DECKS_MAX, pullDeckIds } from "./pull-deck-ids";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("pullDeckIds", () => {
  it("keeps well-formed ids once each and drops the rest", () => {
    expect(pullDeckIds([id(1), id(1), "nope", 3, null, id(2)])).toEqual([id(1), id(2)]);
  });
  it("reads anything but a list as none, and caps the list", () => {
    expect(pullDeckIds("x")).toEqual([]);
    expect(pullDeckIds(undefined)).toEqual([]);
    expect(pullDeckIds(Array.from({ length: PULL_DECKS_MAX + 5 }, (_, i) => id(i)))).toHaveLength(PULL_DECKS_MAX);
  });
});
