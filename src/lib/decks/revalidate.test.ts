import { describe, expect, it } from "vitest";

import { claimSurfaces, deckSurfaces } from "./revalidate";

// `revalidatePath` clears a path for EVERY reader, so a page readers share must never be named here.
describe("deckSurfaces", () => {
  it("names the deck's own page and no page readers share", () => {
    expect(deckSurfaces("deck-1")).toEqual(["/decks/deck-1"]);
  });
});

describe("claimSurfaces", () => {
  it("adds the deck's own review page, where the pull offers are drawn", () => {
    expect(claimSurfaces("deck-1")).toEqual(["/decks/deck-1", "/decks/deck-1/changes"]);
  });
});
