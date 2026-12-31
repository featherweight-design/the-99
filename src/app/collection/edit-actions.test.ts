import { beforeEach, describe, expect, it, vi } from "vitest";
import { ENV_VIEW as RESOLVED } from "@/test/env-view";

// The proxy resolves each reader's switches onto a request header; with no request here, the
// action reads the environment alone, as it did before overrides. Through a stand-in object that
// reads it, so a case can pin WHICH env the action handed on by identity, never by comparing the
// environment itself.
vi.mock("../../lib/flags/request", async () => {
  const { ENV_VIEW } = await import("@/test/env-view");
  return { requestFlags: vi.fn(async () => ENV_VIEW) };
});

const ACTION = "44444444-4444-4444-4444-444444444444";
const ORACLE = "11111111-1111-1111-1111-111111111111";
const PRINTING = "22222222-2222-2222-2222-222222222222";
const TOKEN = "55555555-5555-4555-8555-555555555555";
const TOKEN_PRINTING = "66666666-6666-4666-8666-666666666666";
const FORGED = "99999999-9999-9999-9999-999999999999";
const line = { oracleId: ORACLE, setCode: "LEA", collectorNumber: "1", finish: "nonfoil", quantity: 2 };
const edited = { ...line, expected: 2 };
const deck = { deckId: "d", deckName: "Deck", oracleId: ORACLE, cardName: "Card", short: 1 };

/** A write's options. */
const optsOf = (call: unknown[]) => call[2];

const stub = vi.hoisted(() => ({
  apply: vi.fn(),
  resolve: vi.fn(),
  search: vi.fn(),
  choices: vi.fn(),
  invalidate: vi.fn(),
  warm: vi.fn(),
  warmList: vi.fn(),
  tokensExist: vi.fn(),
  tokenPrintings: vi.fn(),
  // When set, `after` queues its callbacks here instead of running them.
  deferred: null as null | (() => unknown)[],
}));

// The reward check behind the press has its own tests (`src/lib/rewards/`).
const rewards = vi.hoisted(() => ({ check: vi.fn(), trade: vi.fn(), scan: vi.fn() }));
vi.mock("../../lib/rewards/later", () => ({ checkRewardsLater: rewards.check, checkTradeRewardsLater: rewards.trade, noteScanLater: rewards.scan }));
vi.mock("../../lib/auth", () => ({ requireUserId: async () => "user_1" }));
vi.mock("../../lib/collection/write", async (actual) => ({
  ...(await actual<typeof import("../../lib/collection/write")>()),
  applyCollectionChange: stub.apply,
}));
vi.mock("../../lib/collection/catalog-read", async (actual) => ({
  ...(await actual<typeof import("../../lib/collection/catalog-read")>()),
  resolvePrintings: stub.resolve,
  searchCollectionCatalog: stub.search,
  loadPrintingChoices: stub.choices,
}));
vi.mock("../../lib/tokens/catalog-read", async (actual) => ({
  ...(await actual<typeof import("../../lib/tokens/catalog-read")>()),
  existingTokens: stub.tokensExist,
  resolveTokenPrintings: stub.tokenPrintings,
}));
vi.mock("../../lib/collection/invalidate", () => ({ invalidateCollectionReaders: stub.invalidate }));
// `after` runs its callback at once, so a test sees the warm the response would have scheduled.
vi.mock("next/server", () => ({ after: (fn: () => unknown) => (stub.deferred ? stub.deferred.push(fn) : fn()) }));
vi.mock("../../lib/recs/warm", () => ({ warmCommanderScores: stub.warm }));
vi.mock("../../lib/collection/payload", () => ({ warmCollectionList: stub.warmList }));
vi.mock("../../lib/stores/preference", () => ({ readerStoreForPage: async () => "cardkingdom" }));

import { addToCollection, editCollection, settleCollectionWrite, loadPrintingChoices, searchCollectionCards } from "./edit-actions";

const catalogHolds = (finishes = ["nonfoil", "foil"]) =>
  stub.resolve.mockResolvedValue(new Map([[`${ORACLE}|lea|1`, { scryfallId: PRINTING, finishes }]]));

beforeEach(() => {
  stub.deferred = null;
  for (const f of [stub.apply, stub.resolve, stub.search, stub.choices, stub.invalidate, stub.warm, stub.warmList, stub.tokensExist, stub.tokenPrintings]) f.mockReset();
  stub.tokensExist.mockResolvedValue(new Set([TOKEN]));
  stub.tokenPrintings.mockResolvedValue(new Map([[TOKEN_PRINTING, TOKEN]]));
  stub.resolve.mockResolvedValue(new Map());
});

describe("the edit actions", () => {
  it("refuse a malformed action id, an empty request and a malformed line before writing", async () => {
    await expect(addToCollection("nope", [line])).rejects.toThrow();
    await expect(addToCollection(ACTION, [])).rejects.toThrow();
    await expect(addToCollection(ACTION, [{ ...line, quantity: 0 }])).rejects.toThrow();
    await expect(addToCollection(ACTION, [{ ...line, finish: "shiny" }])).rejects.toThrow();
    await expect(editCollection(ACTION, [{ ...line, quantity: -1 }])).rejects.toThrow();
    await expect(editCollection(ACTION, [{ ...line, expected: 1.5 }])).rejects.toThrow();
    await expect(editCollection(ACTION, [{ ...edited, condition: "x".repeat(33) }])).rejects.toThrow();
    // No `expected` means no stale check: a sheet drawn before another tab's save would win.
    await expect(editCollection(ACTION, [line])).rejects.toThrow("bad collection row");
    expect(stub.apply).not.toHaveBeenCalled();
  });
});

describe("addToCollection", () => {
  it("remembers a scan once the save lands, and only when the sheet says the camera added a line", async () => {
    catalogHolds();
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION } });
    await addToCollection(ACTION, [line]);
    await addToCollection(ACTION, [line], undefined, "yes");
    stub.apply.mockResolvedValueOnce({ status: "missingCard", names: ["Gone"] });
    await addToCollection(ACTION, [line], undefined, true);
    expect(rewards.scan).not.toHaveBeenCalled();
    await addToCollection(ACTION, [line], undefined, true);
    expect(rewards.scan.mock.calls).toEqual([["user_1"]]);
  });

  it("adds under the client's id, taking the printing from the catalog and never from the client", async () => {
    catalogHolds();
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION } });
    expect(await addToCollection(ACTION, [{ ...line, scryfallId: FORGED }])).toEqual({ applied: { id: ACTION } });
    expect(stub.apply.mock.calls[0][1]).toEqual({
      kind: "add",
      items: [{ oracleId: ORACLE, setCode: "lea", collectorNumber: "1", finish: "nonfoil", quantity: 2, scryfallId: PRINTING, condition: null }],
    });
    expect(optsOf(stub.apply.mock.calls[0])).toEqual({ id: ACTION, placements: true });
    expect(stub.invalidate).toHaveBeenCalledWith("user_1");
    expect(stub.warm).toHaveBeenCalledWith("user_1", RESOLVED);
  });

  it("asks the write where the copies went, and says", async () => {
    catalogHolds();
    const after = { owned: 2, hard: 1, soft: 0, free: 1, claims: [{ id: "d1", name: "HD - Brago", quantity: 1, mature: true, pending: false, commander: false, since: 1 }] };
    stub.apply.mockResolvedValue({
      status: "applied",
      entry: { id: ACTION, rows: [{ oracleId: ORACLE, name: "Sol Ring" }] },
      raised: { [ORACLE]: { after, brought: 2, reservations: [] } },
    });
    const out = await addToCollection(ACTION, [line]);
    expect(optsOf(stub.apply.mock.calls[0])).toEqual({ id: ACTION, placements: true });
    expect(out).toMatchObject({ applied: { id: ACTION, placed: [{
      oracleId: ORACLE, cardName: "Sol Ring",
      went: { kind: "held", decks: [{ deckId: "d1", copies: 1, picked: false }], copies: 2, ownedBefore: 0 },
    }] } });
  });

  it("settleCollectionWrite invalidates inside the action", async () => {
    stub.deferred = [];
    await settleCollectionWrite();
    expect(stub.invalidate).toHaveBeenCalledWith("user_1");
  });

  it("rebuilds the saved list once the sheet closes, at the reader's store, after the response and never per save", async () => {
    catalogHolds();
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION } });
    await addToCollection(ACTION, [line]);
    expect(stub.warmList).not.toHaveBeenCalled();
    stub.deferred = [];
    await settleCollectionWrite();
    expect(stub.warmList).not.toHaveBeenCalled();
    for (const run of stub.deferred) await run();
    expect(stub.warmList.mock.calls).toEqual([["user_1", "cardkingdom", RESOLVED]]);
  });

  it("refuses a printing the catalog does not hold, or a finish it was never printed in", async () => {
    await expect(addToCollection(ACTION, [line])).rejects.toThrow("not a catalog printing");
    catalogHolds(["foil"]);
    await expect(addToCollection(ACTION, [line])).rejects.toThrow("not a catalog printing");
    expect(stub.apply).not.toHaveBeenCalled();
  });

  it("invalidates only after the response, so the page that called the action is not re-rendered into its reply", async () => {
    stub.deferred = [];
    catalogHolds();
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION } });
    await addToCollection(ACTION, [line]);
    expect(stub.invalidate).not.toHaveBeenCalled();
    expect(stub.warm).not.toHaveBeenCalled();
    for (const run of stub.deferred) await run();
    expect(stub.invalidate).toHaveBeenCalledWith("user_1");
    expect(stub.warm).toHaveBeenCalledWith("user_1", RESOLVED);
  });

  it("answers a retry of a committed add as the same success, and invalidates again", async () => {
    catalogHolds();
    stub.apply.mockResolvedValue({ status: "alreadyApplied", entry: { id: ACTION } });
    expect(await addToCollection(ACTION, [line])).toEqual({ applied: { id: ACTION } });
    expect(stub.invalidate).toHaveBeenCalledWith("user_1");
  });

  it("names a card the catalog dropped, and neither invalidates nor warms", async () => {
    catalogHolds();
    stub.apply.mockResolvedValue({ status: "missingCard", names: ["Gone"] });
    expect(await addToCollection(ACTION, [line])).toEqual({ missingCard: ["Gone"] });
    expect(stub.invalidate).not.toHaveBeenCalled();
    expect(stub.warm).not.toHaveBeenCalled();
  });
});

describe("editCollection", () => {
  it("edits with the counts the sheet showed, and a created row takes the catalog's printing", async () => {
    catalogHolds();
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION } });
    const rows = [{ ...line, quantity: 3, expected: 1, condition: "LP", scryfallId: FORGED }];
    expect(await editCollection(ACTION, rows, [deck, { junk: 1 }])).toEqual({ applied: { id: ACTION } });
    expect(stub.apply.mock.calls[0][1]).toEqual({
      kind: "edit",
      rows: [{ oracleId: ORACLE, setCode: "lea", collectorNumber: "1", finish: "nonfoil", quantity: 3, expected: 1, condition: "LP", scryfallId: PRINTING }],
    });
    expect(optsOf(stub.apply.mock.calls[0])).toEqual({ id: ACTION, confirmShort: [deck] });
    expect(stub.warm).toHaveBeenCalledWith("user_1", RESOLVED);
  });

  it("edits a bare import's holding, which names no set and no printing, with a null id", async () => {
    // A `Name,Qty` export stores "" for both; the catalog holds some other printing of the card.
    catalogHolds();
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION } });
    const bare = { ...line, setCode: "", collectorNumber: "", quantity: 0, expected: 2 };
    expect(await editCollection(ACTION, [bare])).toEqual({ applied: { id: ACTION } });
    expect(stub.resolve.mock.calls[0][0]).toEqual([expect.objectContaining({ setCode: "", collectorNumber: "" })]);
    expect(stub.apply.mock.calls[0][1].rows[0]).toMatchObject({ setCode: "", collectorNumber: "", scryfallId: null, condition: null });
  });

  it("refuses a bare holding in an add, which only ever names a catalog printing", async () => {
    catalogHolds();
    await expect(addToCollection(ACTION, [{ ...line, setCode: "", collectorNumber: "" }])).rejects.toThrow("not a catalog printing");
  });

  it("refuses a row it would create unless it names a catalog printing in a finish that printing has", async () => {
    await expect(editCollection(ACTION, [{ ...line, expected: 0 }])).rejects.toThrow("not a catalog printing");
    catalogHolds(["nonfoil"]);
    await expect(editCollection(ACTION, [{ ...line, finish: "foil", expected: 0 }])).rejects.toThrow("not a catalog printing");
    expect(stub.apply).not.toHaveBeenCalled();
    // Lowering a row the catalog cannot name is still allowed: it already exists.
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION } });
    await editCollection(ACTION, [{ ...line, setCode: "", collectorNumber: "", quantity: 0, expected: 2 }]);
    expect(stub.apply).toHaveBeenCalledTimes(1);
  });

  it("takes a holding of any size an import could have built, not only what one add may bring", async () => {
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION } });
    await editCollection(ACTION, [{ ...line, quantity: 0, expected: 12_000 }]);
    expect(stub.apply.mock.calls[0][1].rows[0]).toMatchObject({ quantity: 0, expected: 12_000 });
    await expect(addToCollection(ACTION, [{ ...line, quantity: 12_000 }])).rejects.toThrow();
  });

  it("passes stale, a deck warning, unchanged and a missing card back, writing nothing", async () => {
    const current = [{ ...line, setCode: "lea", quantity: 4 }];
    stub.apply.mockResolvedValueOnce({ status: "stale", current });
    expect(await editCollection(ACTION, [edited])).toEqual({ stale: current });
    stub.apply.mockResolvedValueOnce({ status: "wouldShort", decks: [deck] });
    expect(await editCollection(ACTION, [edited])).toEqual({ wouldShort: [deck] });
    stub.apply.mockResolvedValueOnce({ status: "unchanged" });
    expect(await editCollection(ACTION, [edited])).toEqual({ unchanged: true });
    stub.apply.mockResolvedValueOnce({ status: "missingCard", names: ["Gone"] });
    expect(await editCollection(ACTION, [edited])).toEqual({ missingCard: ["Gone"] });
    expect(stub.invalidate).not.toHaveBeenCalled();
    expect(stub.warm).not.toHaveBeenCalled();
  });

  it("passes a clearCondition flag through and refuses a non-boolean one", async () => {
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION } });
    await editCollection(ACTION, [{ ...edited, clearCondition: true }]);
    expect(stub.apply.mock.calls.at(-1)?.[1].rows[0]).toMatchObject({ clearCondition: true });
    await expect(editCollection(ACTION, [{ ...edited, clearCondition: "yes" }])).rejects.toThrow();
  });

  it("takes the editor's seen holdings through, an empty list included, and refuses a malformed one", async () => {
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION } });
    const seen = [{ oracleId: ORACLE, setCode: "lea", collectorNumber: "1", finish: "nonfoil", quantity: 2 }];
    await editCollection(ACTION, [edited], undefined, seen);
    expect(stub.apply.mock.calls.at(-1)?.[1]).toMatchObject({ kind: "edit", seen });
    catalogHolds();
    await editCollection(ACTION, [{ ...edited, expected: 0 }], undefined, []);
    expect(stub.apply.mock.calls.at(-1)?.[1]).toMatchObject({ seen: [] });
    await expect(editCollection(ACTION, [edited], undefined, [{ oracleId: "nope" }])).rejects.toThrow();
    await expect(editCollection(ACTION, [edited], undefined, [{ ...seen[0], quantity: undefined }])).rejects.toThrow();
    await expect(editCollection(ACTION, [edited], undefined, "x")).rejects.toThrow();
    // A card with many holdings is not a malformed request: the cap on rows is not the cap on `seen`.
    const many = Array.from({ length: 600 }, (_, i) => ({ ...seen[0], collectorNumber: String(i) }));
    await expect(editCollection(ACTION, [edited], undefined, many)).resolves.toBeTruthy();
    await expect(editCollection(ACTION, [edited], undefined, [{ ...seen[0], condition: "x".repeat(33) }])).rejects.toThrow();
    // Removing such a card names a row per holding.
    const zero = many.map((m) => ({ ...m, quantity: 0, expected: 1 }));
    await expect(editCollection(ACTION, zero, undefined, many)).resolves.toBeTruthy();
  });
});

describe("the sheet's reads", () => {
  it("search only for a string, and read printings only for a uuid", async () => {
    stub.search.mockResolvedValue([]);
    stub.choices.mockResolvedValue([]);
    expect(await searchCollectionCards(["sol"])).toEqual([]);
    expect(stub.search).not.toHaveBeenCalled();
    await searchCollectionCards("sol");
    expect(stub.search).toHaveBeenCalledWith("user_1", "sol");
    expect(await loadPrintingChoices("nope")).toEqual([]);
    expect(stub.choices).not.toHaveBeenCalled();
    await loadPrintingChoices(ORACLE);
    expect(stub.choices).toHaveBeenCalledWith("user_1", ORACLE, expect.anything());
  });
});

describe("ids in any case", () => {
  it("lowercases an oracle id, which is how Postgres hands it back and every map is keyed", async () => {
    const lettered = "abcdef01-1111-1111-1111-111111111111";
    stub.resolve.mockResolvedValue(new Map([[`${lettered}|lea|1`, { scryfallId: PRINTING, finishes: ["nonfoil"] }]]));
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION } });
    expect(await addToCollection(ACTION, [{ ...line, oracleId: lettered.toUpperCase() }])).toEqual({ applied: { id: ACTION } });
    expect(stub.apply.mock.calls[0][1].items[0].oracleId).toBe(lettered);
  });
});

describe("token lines", () => {
  const tokenEdit = { tokenOracleId: TOKEN, quantity: 0, expected: 2 };

  it("an edit carries token lines on the same write as the card rows, after checking the token exists", async () => {
    catalogHolds();
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION } });
    await editCollection(ACTION, [edited], undefined, undefined, undefined, [{ ...tokenEdit, printings: [{ tokenPrintingId: TOKEN_PRINTING, quantity: 0 }] }]);
    expect(stub.apply.mock.calls[0][1]).toMatchObject({
      kind: "edit",
      tokenRows: [{ tokenOracleId: TOKEN, quantity: 0, expected: 2, printings: [{ tokenPrintingId: TOKEN_PRINTING, quantity: 0 }] }],
    });
  });

  it("an edit of tokens alone sends no card rows, and an add of tokens alone no card lines", async () => {
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION } });
    await editCollection(ACTION, [], undefined, undefined, undefined, [tokenEdit]);
    expect(stub.apply.mock.calls[0][1]).toMatchObject({ kind: "edit", rows: [] });
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION, rows: [] } });
    await addToCollection(ACTION, [], [{ tokenOracleId: TOKEN, quantity: 1 }]);
    expect(stub.apply.mock.calls[1][1]).toMatchObject({ kind: "add", items: [], tokenRows: [{ tokenOracleId: TOKEN, quantity: 1 }] });
  });

  it("an add's token foil copies ride the token line, and never outnumber the copies it adds", async () => {
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION, rows: [] } });
    await addToCollection(ACTION, [], [{ tokenOracleId: TOKEN, quantity: 3, foil: 2 }]);
    expect(stub.apply.mock.calls[0][1]).toMatchObject({ kind: "add", tokenRows: [{ tokenOracleId: TOKEN, quantity: 3, foil: 2 }] });
    await expect(addToCollection(ACTION, [], [{ tokenOracleId: TOKEN, quantity: 1, foil: 2 }])).rejects.toThrow("bad token line");
  });

  it("an add's scanned printing rides the token line, and never names more copies than it adds", async () => {
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION, rows: [] } });
    const printings = [{ tokenPrintingId: TOKEN_PRINTING, quantity: 1 }];
    await addToCollection(ACTION, [], [{ tokenOracleId: TOKEN, quantity: 1, printings }]);
    expect(stub.apply.mock.calls[0][1]).toMatchObject({ kind: "add", tokenRows: [{ tokenOracleId: TOKEN, quantity: 1, printings }] });
    await expect(addToCollection(ACTION, [], [{ tokenOracleId: TOKEN, quantity: 1, foil: 1, printings }])).rejects.toThrow("bad token line");
    await expect(addToCollection(ACTION, [], [{ tokenOracleId: TOKEN, quantity: 3, printings: [...printings, ...printings] }])).rejects.toThrow("bad token line");
  });

  it("an add keeps a scanned token's copies, foil included, when its printing is no longer that token's", async () => {
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION, rows: [] } });
    stub.tokenPrintings.mockResolvedValue(new Map([[TOKEN_PRINTING, FORGED]]));
    await addToCollection(ACTION, [], [{ tokenOracleId: TOKEN, quantity: 2, printings: [{ tokenPrintingId: TOKEN_PRINTING, quantity: 1 }, { tokenPrintingId: TOKEN_PRINTING, finish: "foil", quantity: 1 }] }]);
    expect(stub.apply.mock.calls[0][1]).toMatchObject({ tokenRows: [{ tokenOracleId: TOKEN, quantity: 2, foil: 1, printings: [] }] });
  });

  it("refuses a malformed line, a token the catalog lacks, a printing of another token, a repeat, and an edit with no expected", async () => {
    await expect(editCollection(ACTION, [], undefined, undefined, undefined, [{ tokenOracleId: TOKEN, quantity: 0 }])).rejects.toThrow("bad token line");
    await expect(editCollection(ACTION, [], undefined, undefined, undefined, [{ ...tokenEdit, quantity: -1 }])).rejects.toThrow("bad token line");
    await expect(editCollection(ACTION, [], undefined, undefined, undefined, [tokenEdit, tokenEdit])).rejects.toThrow("bad token line");
    await expect(addToCollection(ACTION, [], [{ tokenOracleId: TOKEN, quantity: 0 }])).rejects.toThrow("bad token line");
    await expect(editCollection(ACTION, [], undefined, undefined, undefined, [])).rejects.toThrow("bad token lines");
    stub.tokensExist.mockResolvedValue(new Set());
    await expect(editCollection(ACTION, [], undefined, undefined, undefined, [tokenEdit])).rejects.toThrow("not a catalog token");
    stub.tokensExist.mockResolvedValue(new Set([TOKEN]));
    stub.tokenPrintings.mockResolvedValue(new Map([[TOKEN_PRINTING, FORGED]]));
    await expect(editCollection(ACTION, [], undefined, undefined, undefined, [{ ...tokenEdit, printings: [{ tokenPrintingId: TOKEN_PRINTING, quantity: 1 }] }])).rejects.toThrow("not a printing of that token");
    expect(stub.apply).not.toHaveBeenCalled();
  });

  it("a stale token total comes back as stale with the tokens' current totals", async () => {
    stub.apply.mockResolvedValue({ status: "stale", current: [], tokens: [{ tokenOracleId: TOKEN, current: 3 }] });
    expect(await editCollection(ACTION, [], undefined, undefined, undefined, [tokenEdit])).toEqual({ stale: [], tokens: [{ tokenOracleId: TOKEN, current: 3 }] });
  });

  it("an applied token edit invalidates the readers like any collection write", async () => {
    stub.apply.mockResolvedValue({ status: "applied", entry: { id: ACTION } });
    await editCollection(ACTION, [], undefined, undefined, undefined, [tokenEdit]);
    expect(stub.invalidate).toHaveBeenCalledWith("user_1");
  });
});
