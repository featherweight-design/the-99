// Card search's actions: the wishlist is always asked for (its switch is retired).
import { beforeEach, describe, expect, it, vi } from "vitest";

const stub = vi.hoisted(() => ({
  search: vi.fn(),
  signals: vi.fn(),
  art: vi.fn(),
}));
vi.mock("../lib/auth", () => ({ requireUserId: async () => "user_1" }));
vi.mock("../lib/card-search/search", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/card-search/search")>()),
  searchAllCards: stub.search,
  loadCardSignals: stub.signals,
}));
vi.mock("../lib/cards/chain-art", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/cards/chain-art")>()),
  chainArt: stub.art,
}));
vi.mock("../lib/stores/action-store", () => ({ readerStoreForAction: async () => "manapool" }));

const { searchAllCardsAction, cardSignalsAction } = await import("./card-search-actions");

const A = "00000000-0000-4000-8000-00000000000a";
const HIT = { oracleId: A, name: "Sol Ring", imageUri: null, flavorName: null };

beforeEach(() => {
  stub.search.mockReset().mockResolvedValue([HIT]);
  stub.art.mockReset().mockResolvedValue(new Map());
  stub.signals.mockReset().mockResolvedValue(new Map([[A, { owned: 2, decks: ["Ghalta"], wishlist: false }]]));
});

describe("searchAllCardsAction", () => {
  it("refuses a query that is not a string", async () => {
    expect(await searchAllCardsAction(42)).toEqual([]);
    expect(stub.search).not.toHaveBeenCalled();
  });

  it("lays the reader's own signals on the hits", async () => {
    expect(await searchAllCardsAction("sol")).toEqual([{ ...HIT, owned: 2, decks: ["Ghalta"], wishlist: false }]);
    expect(stub.signals).toHaveBeenCalledWith("user_1", [A], { wishlist: true });
  });

  it("draws a hit with the art card details opens on, not the catalog's one printing (chainArt)", async () => {
    stub.search.mockResolvedValue([{ ...HIT, imageUri: "oracle-default.jpg" }]);
    stub.art.mockResolvedValue(new Map([[A, "owned-printing.jpg"]]));
    const [row] = await searchAllCardsAction("sol");
    expect(row.imageUri).toBe("owned-printing.jpg");
    // No deck in context: the sheet a search opens carries no deck pick, so the chain's deck is null.
    expect(stub.art).toHaveBeenCalledWith("user_1", null, [A], "manapool");
  });

  it("keeps the catalog art for a hit the chain has none for", async () => {
    stub.search.mockResolvedValue([{ ...HIT, imageUri: "oracle-default.jpg" }]);
    expect((await searchAllCardsAction("sol"))[0].imageUri).toBe("oracle-default.jpg");
  });

  it("reads no signals when nothing matched", async () => {
    stub.search.mockResolvedValue([]);
    expect(await searchAllCardsAction("zzz")).toEqual([]);
    expect(stub.signals).not.toHaveBeenCalled();
  });
});

describe("cardSignalsAction", () => {
  it("drops anything that is not a card id, and caps the list at the recent list's length", async () => {
    const ids = Array.from({ length: 10 }, (_, i) => `00000000-0000-4000-8000-00000000000${i}`);
    await cardSignalsAction(["nope", 7, ...ids]);
    expect(stub.signals).toHaveBeenCalledWith("user_1", ids.slice(0, 8), { wishlist: true });
  });

  it("returns the signals keyed by card", async () => {
    expect(await cardSignalsAction([A])).toEqual({ [A]: { owned: 2, decks: ["Ghalta"], wishlist: false } });
  });
});
