import { describe, expect, it } from "vitest";

import { colourFitsRelease, withColourFits } from "./set-page";

const ON = { RELEASE_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;

describe("the set page's Deck ▾ on a release's main set (C12)", () => {
  it("reads colour fits from the release's moment until edhrecOn, on the main code, with the switch on", () => {
    expect(colourFitsRelease("NAU", ON, new Date("2027-02-05T08:00:00Z"))?.code).toBe("nau");
    expect(colourFitsRelease("nau", ON, new Date("2027-02-05T06:00:00Z"))).toBeNull();
    expect(colourFitsRelease("nau", ON, new Date("2027-02-19T00:00:00Z"))).toBeNull();
    expect(colourFitsRelease("nac", ON, new Date("2027-02-06T08:00:00Z"))).toBeNull();
    expect(colourFitsRelease("nau", {} as NodeJS.ProcessEnv, new Date("2027-02-06T08:00:00Z"))).toBeNull();
  });

  it("swaps each deck's fits for its colour fits in this set, keeping what it plays", () => {
    const fits = [{ id: "d1", name: "A", fits: ["e1"], inDeck: ["x"] }, { id: "d2", name: "B", fits: [], inDeck: [] }];
    const colour = [{ deckId: "d1", deckName: "A", commander: "C", cards: [{ oracleId: "n1" }, { oracleId: "c1" }] }] as never;
    expect(withColourFits(fits, colour, new Set(["n1"]))).toEqual([
      { id: "d1", name: "A", fits: ["n1"], inDeck: ["x"] },
      { id: "d2", name: "B", fits: [], inDeck: [] },
    ]);
  });
});
