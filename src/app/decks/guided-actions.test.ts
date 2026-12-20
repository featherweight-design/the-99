import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  run: null as Record<string, unknown> | null,
  rollup: null as null | (() => Promise<{ byDeck: Map<string, unknown> }>),
  heldOfDeck: vi.fn(async () => ({ count: 2, decks: ["Elves"] })),
  heldOfPairs: vi.fn(async () => null),
}));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("../../lib/auth", () => ({ requireUserId: async () => "u1" }));
vi.mock("../../lib/flags/request", () => ({ requestFlags: async () => ({}) }));
vi.mock("../../lib/precons/upgrade/flag", () => ({ preconUpgradeEnabled: () => true }));
vi.mock("../../lib/guided/offer", () => ({ loadGuidedOffer: vi.fn() }));
vi.mock("../../lib/guided/run", () => ({ beginGuided: vi.fn() }));
vi.mock("../../lib/guided/held-buys", () => ({ heldBuysOf: h.heldOfPairs, heldBuysOfDeck: h.heldOfDeck }));
vi.mock("../../lib/guided/ready", () => ({ readGuidedReady: async () => ({ built: null, plan: null }) }));
vi.mock("../../lib/guided/store", () => ({ reapGuided: async () => undefined, readGuidedState: async () => h.run }));
vi.mock("../../lib/decks/revalidate-claims", () => ({ revalidateClaims: vi.fn() }));
vi.mock("../../lib/decks/shopping-rollup", () => ({ loadShoppingRollup: () => h.rollup!() }));
vi.mock("../../lib/stores/preference", () => ({ readerStoreForPage: async () => "tcgplayer" }));

import { readGuidedStateAction } from "./guided-actions";

const DECK = "11111111-1111-4111-8111-111111111111";

describe("readGuidedStateAction, a draft run", () => {
  beforeEach(() => { h.heldOfDeck.mockClear(); h.heldOfPairs.mockClear(); });

  it("reads the whole deck's buys and held copies, not the pairs'", async () => {
    h.run = { id: "r", state: "done", kind: "draft", pairs: [] };
    h.rollup = async () => ({ byDeck: new Map([[DECK, { copies: 5, cents: 2300, pricedCopies: 5 }]]) });
    expect(await readGuidedStateAction(DECK)).toMatchObject({ toBuy: { copies: 5, cents: 2300 }, heldBuys: { count: 2 } });
    expect(h.heldOfDeck).toHaveBeenCalledWith("u1", DECK);
    expect(h.heldOfPairs).not.toHaveBeenCalled();
  });

  it("reads nothing to buy as zeros, and a failed roll-up as null", async () => {
    h.run = { id: "r", state: "short", kind: "draft", pairs: [] };
    h.rollup = async () => ({ byDeck: new Map() });
    expect((await readGuidedStateAction(DECK))?.toBuy).toEqual({ copies: 0, cents: 0, pricedCopies: 0 });
    h.rollup = async () => { throw new Error("down"); };
    expect((await readGuidedStateAction(DECK))?.toBuy).toBeNull();
  });

  it("leaves a swaps run on its pairs, with no roll-up", async () => {
    h.run = { id: "r", state: "done", kind: "swaps", pairs: [] };
    h.rollup = async () => { throw new Error("roll-up should not run"); };
    expect(await readGuidedStateAction(DECK)).not.toHaveProperty("toBuy");
    expect(h.heldOfPairs).toHaveBeenCalled();
  });
});
