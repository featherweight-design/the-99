import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  run: null as Record<string, unknown> | null,
  rollup: null as null | (() => Promise<{ byDeck: Map<string, unknown> }>),
  heldOfDeck: vi.fn(async () => ({ count: 2, decks: ["Elves"] })),
  heldOfPairs: vi.fn(async () => null),
  v2: false,
  draftReady: vi.fn(async () => ({ roles: [{ role: "ramp", cards: [] }], commanderName: "Dogmeat" })),
  cachedRead: vi.fn(),
  limit: null as number | null,
  noteOk: true,
  ideas: false,
  offered: vi.fn(async (..._a: unknown[]) => ({ ideas: [], newestAsOf: null, facts: {} })),
  readWords: vi.fn(async (..._a: unknown[]) => ({ ok: false, reason: "empty", billed: null })),
  seenWrite: vi.fn(async (_u: string, _r: string) => undefined),
  introSeen: vi.fn(async (_u: string): Promise<Date | null> => null),
  introMark: vi.fn(async (_u: string) => true),
  art: vi.fn(async (_user: string, _id: string): Promise<string | null> => "https://cards.scryfall.io/art_crop/x.jpg"),
  pullDecks: vi.fn(async (_u: string, _ids: readonly string[]): Promise<{ id: string; name: string }[]> => [{ id: "d1", name: "Elves" }]),
  buyRows: [] as { deckId: string; oracleId: string; quantity: number }[],
  seen: new Map<string, unknown>(),
  priced: vi.fn((rows: { oracleId: string; quantity: number }[]) => rows),
}));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("../../lib/auth", () => ({ requireUserId: async () => "u1" }));
vi.mock("../../lib/flags/request", () => ({ requestFlags: async () => ({}) }));
vi.mock("../../lib/precons/upgrade/flag", () => ({ preconUpgradeEnabled: () => true }));
vi.mock("../../lib/guided/offer", () => ({ loadGuidedOffer: vi.fn() }));
vi.mock("../../lib/guided/run", () => ({ beginGuided: vi.fn() }));
vi.mock("../../lib/guided/held-buys", () => ({ heldBuysOf: h.heldOfPairs, heldBuysOfDeck: h.heldOfDeck }));
vi.mock("../../lib/guided/ready", () => ({ readGuidedReady: async () => ({ built: null, plan: null }) }));
vi.mock("../../lib/guided/store", () => ({ reapGuided: async () => undefined, readGuidedState: async () => h.run, markGuidedSeenWrite: h.seenWrite }));
vi.mock("../../lib/guided/intro-seen", () => ({ readGuidedIntroSeen: h.introSeen, markGuidedIntroSeen: h.introMark }));
vi.mock("../../lib/decks/revalidate-claims", () => ({ revalidateClaims: vi.fn() }));
vi.mock("../../lib/decks/shopping-rollup", () => ({
  loadShoppingRollup: () => h.rollup!(),
  readBuyRowPrices: async () => ({}),
  rollupBuyRows: (rows: { deckId: string; quantity: number }[]) => {
    h.priced(rows as never);
    const copies = rows.reduce((n, r) => n + r.quantity, 0);
    return { byDeck: new Map([[rows[0].deckId, { copies, cents: copies * 100, pricedCopies: copies }]]) };
  },
}));
vi.mock("../../lib/decks/availability-query", () => ({
  loadDeckBuyRows: async () => h.buyRows,
  // Read from this deck's vantage, or a card it holds reads as another deck's.
  loadAvailability: async (_u: string, o: { excludeDeckId?: string }) => (o.excludeDeckId ? h.seen : new Map()),
}));
vi.mock("../../lib/guided/v2/pull-ownership", () => ({ pulledCopies: (a: { pulled?: number } | undefined, pullable: ReadonlySet<string>) => (pullable.has("d1") ? a?.pulled ?? 0 : 0) }));
vi.mock("../../lib/stores/preference", () => ({ readerStoreForPage: async () => "tcgplayer" }));
vi.mock("../../lib/guided/v2/flag", () => ({ guidedV2Enabled: () => h.v2 }));
vi.mock("../../lib/commander-strategies/flag", () => ({ strategyIdeasEnabled: () => h.ideas }));
vi.mock("../../lib/commander-strategies/build", () => ({ readOfferedIdeas: h.offered }));
vi.mock("../../lib/guided/v2/ready-read", () => ({ readDraftReady: h.draftReady }));
vi.mock("../../lib/guided/v2/read-cache", () => ({ cachedCommanderRead: h.cachedRead }));
vi.mock("../../lib/guided/v2/run", () => ({ liveReadCall: () => vi.fn(), READ_MODEL: "m" }));
vi.mock("../../lib/guided/inputs", () => ({ loadCommanderArt: h.art, loadCommanderHeads: async (ids: string[]) => ids.map((id) => ({ oracleId: id, name: id, manaCost: null, typeLine: "Legendary Creature", oracleText: null })) }));
vi.mock("../../lib/words/read", async (original) => ({ ...(await original<typeof import("../../lib/words/read")>()), readWords: h.readWords }));
vi.mock("../../lib/rate/observe", () => ({ enforceHit: async () => h.limit }));
vi.mock("../../lib/guided/v2/pull-decks", () => ({ loadPullDecks: h.pullDecks }));
vi.mock("../../lib/guided/note-model", () => ({ noteCallAllowed: async () => h.noteOk }));

import { hideGuidedIntroAction, markGuidedSeenAction, readCommanderReadAction, readGuidedStateAction, readWordsAction } from "./guided-actions";
import { loadGuidedOffer } from "../../lib/guided/offer";

const DECK = "11111111-1111-4111-8111-111111111111";
const CMDR = "22222222-2222-4222-8222-222222222222";

describe("readWordsAction, a pair", () => {
  it("reads the words against both commanders' colors, and refuses a partner id of the wrong shape", async () => {
    h.readWords.mockClear();
    await readWordsAction(CMDR, "keep Rhystic Study", DECK);
    expect(h.readWords.mock.calls[0][2]).toEqual([CMDR, DECK]);
    await readWordsAction(CMDR, "keep Rhystic Study");
    expect(h.readWords.mock.calls[1][2]).toEqual([CMDR]);
    expect(await readWordsAction(CMDR, "keep Rhystic Study", "nope")).toEqual({ at: "idle" });
    expect(h.readWords).toHaveBeenCalledTimes(2);
  });
});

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

  it("leaves out of To buy the cards a deck the player selected to take from covers (Hugh, 2026-12-22)", async () => {
    h.run = { id: "r", state: "done", kind: "draft", pairs: [], facts: { pullDecks: ["d1"] } };
    h.rollup = async () => { throw new Error("the plain roll-up should not run"); };
    h.buyRows = [{ deckId: DECK, oracleId: "a", quantity: 1 }, { deckId: DECK, oracleId: "b", quantity: 1 }, { deckId: DECK, oracleId: "c", quantity: 4 }];
    // b is covered; c wants 4 and the selected deck holds 1, so 3 are still bought.
    h.seen = new Map([["b", { pulled: 1 }], ["c", { pulled: 1 }]]);
    expect((await readGuidedStateAction(DECK))?.toBuy).toEqual({ copies: 4, cents: 400, pricedCopies: 4 });
    h.seen = new Map([["a", { pulled: 1 }], ["b", { pulled: 1 }], ["c", { pulled: 4 }]]);
    expect((await readGuidedStateAction(DECK))?.toBuy).toEqual({ copies: 0, cents: 0, pricedCopies: 0 });
  });

  it("leaves a swaps run on its pairs, with no roll-up", async () => {
    h.run = { id: "r", state: "done", kind: "swaps", pairs: [] };
    h.rollup = async () => { throw new Error("roll-up should not run"); };
    expect(await readGuidedStateAction(DECK)).not.toHaveProperty("toBuy");
    expect(h.heldOfPairs).toHaveBeenCalled();
  });
});

describe("readGuidedStateAction (guided v2 Ready)", () => {
  it("reads a v2 draft run's roles and commander name beside its stored facts", async () => {
    h.run = { id: "r", state: "done", kind: "draft", pairs: [], themes: [{ label: "Equipment", key: "equipment" }] };
    h.rollup = async () => ({ byDeck: new Map() });
    expect(await readGuidedStateAction(DECK)).toMatchObject({ roles: [{ role: "ramp" }], commanderName: "Dogmeat" });
  });
});

describe("readCommanderReadAction", () => {
  it("is null with the v2 switch off or a bad id, and failed when no read comes back", async () => {
    h.v2 = false;
    expect(await readCommanderReadAction(CMDR, null)).toBeNull();
    h.v2 = true;
    expect(await readCommanderReadAction("nope", null)).toBeNull();
    vi.mocked(loadGuidedOffer).mockResolvedValue({ strategies: [{ key: "equipment", label: "Equipment" }] } as never);
    h.cachedRead.mockResolvedValueOnce(null);
    // A read that could not be made still carries How it works' facts: the sheet is v2 either way.
    expect(await readCommanderReadAction(CMDR, null)).toEqual({ at: "failed", intro: { seen: false, art: "https://cards.scryfall.io/art_crop/x.jpg" }, pullDecks: [{ id: "d1", name: "Elves" }] });
    h.cachedRead.mockRejectedValueOnce(new Error("timeout"));
    expect(await readCommanderReadAction(CMDR, null)).toEqual({ at: "failed", pullDecks: [{ id: "d1", name: "Elves" }] });
  });

  it("lets a read that is not cached call only past the note gate and the daily count", async () => {
    h.v2 = true;
    vi.mocked(loadGuidedOffer).mockResolvedValue({ strategies: [] } as never);
    h.cachedRead.mockResolvedValueOnce(null);
    await readCommanderReadAction(CMDR, null);
    const opts = h.cachedRead.mock.calls.at(-1)?.[4] as { mayCall: () => Promise<boolean> };
    h.limit = 5;
    expect(await opts.mayCall()).toBe(false);
    h.limit = null;
    expect(await opts.mayCall()).toBe(true);
    h.noteOk = false;
    expect(await opts.mayCall()).toBe(false);
    h.noteOk = true;
  });

  it("answers the read, offering the commander's strategies as keys", async () => {
    h.v2 = true;
    vi.mocked(loadGuidedOffer).mockResolvedValue({ strategies: [{ key: "equipment", label: "Equipment" }] } as never);
    const read = { themes: [{ label: "Equipment", key: "equipment", cardWord: "Equipment", target: 12, why: "" }], notes: [] };
    h.cachedRead.mockResolvedValueOnce({ read, billed: null, cached: true });
    expect(await readCommanderReadAction(CMDR, null)).toEqual({ at: "read", read, intro: { seen: false, art: "https://cards.scryfall.io/art_crop/x.jpg" }, pullDecks: [{ id: "d1", name: "Elves" }] });
    // The art is the reader's own printing (Hugh, 2026-12-21), so the read names the player.
    expect(h.art).toHaveBeenCalledWith("u1", CMDR);
    expect(h.cachedRead.mock.calls.at(-1)?.[1]).toEqual([{ key: "equipment", label: "Equipment" }]);
  });

  it("carries the commander's strategies behind their switch, whether or not the read came back", async () => {
    h.v2 = true;
    vi.mocked(loadGuidedOffer).mockResolvedValue({ strategies: [] } as never);
    h.cachedRead.mockResolvedValue(null);
    expect(await readCommanderReadAction(CMDR, null, "carried")).not.toHaveProperty("offered");
    expect(h.offered).not.toHaveBeenCalled();
    h.ideas = true;
    expect(await readCommanderReadAction(CMDR, null, "carried")).toMatchObject({ at: "failed", offered: { ideas: [] } });
    expect(h.offered).toHaveBeenCalledWith("u1", [CMDR], "carried");
    h.offered.mockRejectedValueOnce(new Error("db"));
    expect(await readCommanderReadAction(CMDR, null)).not.toHaveProperty("offered");
    h.ideas = false;
    h.cachedRead.mockReset();
  });

  it("carries How it works' facts with the read: seen once marked, and open without art when either side read fails (H4, A1)", async () => {
    h.v2 = true;
    vi.mocked(loadGuidedOffer).mockResolvedValue({ strategies: [{ key: "equipment", label: "Equipment" }] } as never);
    const read = { themes: [{ label: "Equipment", key: "equipment", cardWord: "Equipment", target: 12, why: "" }], notes: [] };
    h.cachedRead.mockResolvedValueOnce({ read, billed: null, cached: true });
    h.introSeen.mockResolvedValueOnce(new Date());
    expect(await readCommanderReadAction(CMDR, null)).toMatchObject({ at: "read", intro: { seen: true } });
    h.cachedRead.mockResolvedValueOnce({ read, billed: null, cached: true });
    h.introSeen.mockRejectedValueOnce(new Error("db"));
    h.art.mockRejectedValueOnce(new Error("db"));
    expect(await readCommanderReadAction(CMDR, null)).toEqual({ at: "read", read, intro: { seen: false, art: null }, pullDecks: [{ id: "d1", name: "Elves" }] });
  });
});

describe("markGuidedSeenAction and hideGuidedIntroAction (addendum-guided-wait G3, H4)", () => {
  it("marks only a run id that is a uuid, and swallows a failed write (the result shows once more)", async () => {
    h.seenWrite.mockClear();
    await markGuidedSeenAction("nope");
    expect(h.seenWrite).not.toHaveBeenCalled();
    await markGuidedSeenAction(CMDR);
    expect(h.seenWrite).toHaveBeenCalledWith("u1", CMDR);
    h.seenWrite.mockRejectedValueOnce(new Error("db"));
    await expect(markGuidedSeenAction(CMDR)).resolves.toBeUndefined();
  });

  it("answers ok when the mark is written or was already there, and not ok when the write throws", async () => {
    h.introMark.mockResolvedValueOnce(true);
    expect(await hideGuidedIntroAction()).toEqual({ ok: true });
    h.introMark.mockResolvedValueOnce(false);
    expect(await hideGuidedIntroAction()).toEqual({ ok: true });
    h.introMark.mockRejectedValueOnce(new Error("db"));
    expect(await hideGuidedIntroAction()).toEqual({ ok: false });
  });
});
