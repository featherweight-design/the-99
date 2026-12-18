import { describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ loadSetDeckFits: vi.fn(), loadReleaseColourFits: vi.fn(), loadSetGrid: vi.fn() }));
vi.mock("../sets/deck-fits", () => ({ loadSetDeckFits: m.loadSetDeckFits }));
vi.mock("./fits", () => ({ loadReleaseColourFits: m.loadReleaseColourFits }));
vi.mock("../sets/read", () => ({ loadSetGrid: m.loadSetGrid }));

import { colourFitsRelease, loadSetPageDeckFits, withColourFits } from "./set-page";
import { RELEASES } from "./records";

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

describe("loadSetPageDeckFits", () => {
  it("keeps the EDHREC rule without a release, and reads the colour fits among this set's cards with one", async () => {
    m.loadSetDeckFits.mockResolvedValue([{ id: "d1", name: "A", fits: ["e1"], inDeck: [] }]);
    expect(await loadSetPageDeckFits("u1", "nau", null, "manapool")).toEqual([{ id: "d1", name: "A", fits: ["e1"], inDeck: [] }]);
    expect(m.loadReleaseColourFits).not.toHaveBeenCalled();
    m.loadReleaseColourFits.mockResolvedValue([{ deckId: "d1", cards: [{ oracleId: "n1" }, { oracleId: "c1" }] }]);
    m.loadSetGrid.mockResolvedValue({ printings: [{ oracleId: "n1" }] });
    expect(await loadSetPageDeckFits("u1", "nau", RELEASES[0], "manapool")).toEqual([{ id: "d1", name: "A", fits: ["n1"], inDeck: [] }]);
    expect(m.loadReleaseColourFits).toHaveBeenCalledWith("u1", ["nau", "nac"], expect.anything());
    expect(m.loadSetGrid).toHaveBeenCalledWith("u1", "nau", "manapool");
  });
});

describe("the set page's door to the release (C19)", () => {
  it("links either of the release's codes to its page once out, with the switch on", async () => {
    const { setPageRelease } = await import("./set-page");
    const on = { RELEASE_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;
    expect(setPageRelease("NAC", on, new Date("2027-02-05T08:00:00Z"))).toEqual({ href: "/release/nau" });
    expect(setPageRelease("nau", on, new Date("2027-02-05T06:00:00Z"))).toBeNull();
    expect(setPageRelease("nau", {} as NodeJS.ProcessEnv, new Date("2027-03-01T00:00:00Z"))).toBeNull();
    expect(setPageRelease("sos", on, new Date("2027-03-01T00:00:00Z"))).toBeNull();
  });
});
