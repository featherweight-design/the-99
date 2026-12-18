import { describe, expect, it } from "vitest";
import { resolveDecks } from "./set-grid-view";

const decks = [
  { id: "d1", name: "Ashen", fits: ["a"], inDeck: [] },
  { id: "d2", name: "Crystal", fits: [], inDeck: ["b"] },
  { id: "d3", name: "Giada", fits: ["c"], inDeck: [] },
];

describe("resolveDecks", () => {
  it("reads for=decks as every deck with fits, in the reader's order", () => {
    expect(resolveDecks(["*"], decks)).toEqual(["d1", "d3"]);
  });
  it("drops an id that is not one of the reader's decks", () => {
    expect(resolveDecks(["gone", "d2"], decks)).toEqual(["d2"]);
  });
  it("is empty with nothing picked", () => {
    expect(resolveDecks([], decks)).toEqual([]);
  });
});
