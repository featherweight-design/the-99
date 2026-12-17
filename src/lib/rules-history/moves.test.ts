import { describe, expect, it, vi } from "vitest";

vi.mock("../../db", () => ({ db: {} }));

import { movedDecks, rangeOf } from "./moves";

const row = (id: string, from: number[], to: number[] | null, name = id) => ({ id, name, art: null, from, to });

describe("the rules page's moved decks", () => {
  it("lists only decks whose range moved, by name", () => {
    expect(movedDecks([
      row("b", [4], [4, 5], "Zur"),
      row("a", [3], [3], "Atraxa"),
      row("c", [2], [3], "Krenko"),
    ]).map((d) => [d.name, d.from, d.to])).toEqual([
      ["Krenko", [2], [3]],
      ["Zur", [4], [4, 5]],
    ]);
  });

  it("leaves out a deck the re-read never reached", () => {
    expect(movedDecks([row("a", [3], null)])).toEqual([]);
  });

  it("reads a range in order and refuses a shape no writer makes", () => {
    expect(rangeOf([5, 4])).toEqual([4, 5]);
    expect(rangeOf([])).toBeNull();
    expect(rangeOf([0])).toBeNull();
    expect(rangeOf([3, 3])).toBeNull();
    expect(rangeOf([1, 2, 3])).toBeNull();
  });
});
