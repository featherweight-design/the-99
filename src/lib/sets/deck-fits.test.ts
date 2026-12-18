import { describe, expect, it } from "vitest";
import { foldFits } from "./deck-fits";

describe("foldFits", () => {
  it("folds rows into one entry per deck, fits and in-deck apart, keeping a deck with neither", () => {
    expect(foldFits([
      { deck_id: "d1", deck_name: "Ashen", oracle_id: "a", in_deck: false },
      { deck_id: "d1", deck_name: "Ashen", oracle_id: "b", in_deck: true },
      { deck_id: "d1", deck_name: "Ashen", oracle_id: "c", in_deck: false },
      { deck_id: "d2", deck_name: "Crystal", oracle_id: null, in_deck: null },
    ])).toEqual([
      { id: "d1", name: "Ashen", fits: ["a", "c"], inDeck: ["b"] },
      { id: "d2", name: "Crystal", fits: [], inDeck: [] },
    ]);
  });
});
