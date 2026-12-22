import { AsyncLocalStorage } from "node:async_hooks";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { recordSoftFailure } from "../cache/soft-failure";

// Next puts this on `globalThis` on the server and soft-failure.ts reads it from there; these tests run outside Next.
(globalThis as { AsyncLocalStorage?: typeof AsyncLocalStorage }).AsyncLocalStorage ??= AsyncLocalStorage;

// `cacheForCollection` stood in by what `unstable_cache` does: store what a load returns, store nothing
// for a throw. The catalog generation that a price refresh moves is part of the real key.
const store = new Map<string, unknown>();
let generation = "g1";
const envs: (NodeJS.ProcessEnv | undefined)[] = [];
vi.mock("../cache/collection-cache", () => ({
  cacheForCollection: async (userId: string, list: string, key: string[], load: () => Promise<unknown>, env?: NodeJS.ProcessEnv) => {
    envs.push(env);
    const k = [userId, generation, list, ...key].join("|");
    if (store.has(k)) return store.get(k);
    const value = await load();
    store.set(k, value);
    return value;
  },
}));
const loadBrowseCards = vi.fn();
const markComboPartners = vi.fn(async (..._args: unknown[]) => {});
vi.mock("./browse-read", () => ({
  loadBrowseCards: (...args: unknown[]) => loadBrowseCards(...args),
  markComboPartners: (...args: unknown[]) => markComboPartners(...args),
}));
const pairs = (pairCount: number, rows: unknown[] = []) => ({ rows, pairCount });

const { loadCollectionList, warmCollectionList } = await import("./payload");

beforeEach(() => {
  store.clear();
  envs.length = 0;
  generation = "g1";
  loadBrowseCards.mockReset();
  markComboPartners.mockReset();
});

describe("loadCollectionList", () => {
  it("serves a list whose price read failed, says so, and stores nothing", async () => {
    loadBrowseCards.mockResolvedValueOnce({ cards: [{ oracleId: "a" }], pricesFailed: true, comboPairs: pairs(4) });
    expect(await loadCollectionList("u")).toEqual({ cards: [{ oracleId: "a" }], pricesFailed: true, comboPairCount: 4 });
    loadBrowseCards.mockResolvedValueOnce({ cards: [{ oracleId: "a", price: 80, imageUri: null }], pricesFailed: false, comboPairs: pairs(7) });
    // A filed list comes back as the wire reads it: availability is the page's to join, so null here.
    expect(await loadCollectionList("u")).toEqual({ cards: [{ oracleId: "a", price: 80, imageUri: null, availability: null }], pricesFailed: false, comboPairCount: 7 });
    expect(loadBrowseCards).toHaveBeenCalledTimes(2);
  });

  // The quiet reads (bracket facts behind the quick chips' bits, combo partners behind the pair count) swallow a
  // failure and record it. A list built on one is served and not stored, or the gap would be cached for the day.
  it("serves a list built on a soft-failed read, and stores nothing", async () => {
    loadBrowseCards.mockImplementationOnce(async () => {
      recordSoftFailure();
      return { cards: [{ oracleId: "a" }], pricesFailed: false, comboPairs: pairs(0) };
    });
    expect(await loadCollectionList("u")).toEqual({ cards: [{ oracleId: "a" }], pricesFailed: false, comboPairCount: 0 });
    expect(store.size).toBe(0);
    loadBrowseCards.mockResolvedValueOnce({ cards: [{ oracleId: "a", price: 80 }], pricesFailed: false, comboPairs: pairs(3) });
    await loadCollectionList("u");
    await loadCollectionList("u");
    expect(loadBrowseCards).toHaveBeenCalledTimes(2);
    expect(store.size).toBe(1);
  });

  // Store preference: the store prices the read and keys the entry.
  it("reads and files a list per store", async () => {
    loadBrowseCards.mockResolvedValue({ cards: [{ oracleId: "a", price: 80 }], pricesFailed: false, comboPairs: pairs(0) });
    await loadCollectionList("u");
    await loadCollectionList("u", "manapool");
    await loadCollectionList("u", "tcgplayer");
    expect(loadBrowseCards).toHaveBeenCalledTimes(2);
    expect(loadBrowseCards.mock.calls.map((c) => c[2])).toEqual(["manapool", "tcgplayer"]);
    expect([...store.keys()]).toEqual(["u|g1|collection|manapool", "u|g1|collection|tcgplayer"]);
  });

  // What this pins is that the list is cached and that its key is the generation the cache layer
  // hands it. That the real key carries `catalogGeneration()` is pinned in `user-lists.test.ts`, and
  // that a price refresh moves it in `seed-prices.test.ts`.
  it("caches a priced list, and misses once the catalog generation moves", async () => {
    loadBrowseCards.mockResolvedValue({ cards: [{ oracleId: "a", price: 80 }], pricesFailed: false, comboPairs: pairs(0) });
    await loadCollectionList("u");
    await loadCollectionList("u");
    expect(loadBrowseCards).toHaveBeenCalledTimes(1);
    generation = "g2";
    await loadCollectionList("u");
    expect(loadBrowseCards).toHaveBeenCalledTimes(2);
  });

  it("logs a line only when the loader ran", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    loadBrowseCards.mockResolvedValue({ cards: [{ oracleId: "a", price: 80 }], pricesFailed: false, comboPairs: pairs(0) });
    await loadCollectionList("u");
    await loadCollectionList("u");
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toMatch(/^\[collection\] list rebuilt \d+ms source=visit pool=\S+>\S+/);
    log.mockRestore();
  });

  // The data cache refuses a JSON entry over 2 MB, so what it is handed is the packed string, and the
  // list a reader gets back is the one the loader built (each card, as the wire reads it back, with the
  // availability the page joins in later still null).
  it("files the list packed, and hands back exactly what the loader built", async () => {
    const built = [{ oracleId: "a", name: "Æther Vial", printedName: null, imageUri: null, price: 80 }];
    const back = built.map((c) => ({ ...c, availability: null }));
    loadBrowseCards.mockResolvedValue({ cards: built, pricesFailed: false, comboPairs: pairs(0) });
    expect((await loadCollectionList("u")).cards).toEqual(back);
    const filed = [...store.values()];
    expect(filed).toHaveLength(1);
    expect(typeof (filed[0] as { packed: unknown }).packed).toBe("string");
    expect((await loadCollectionList("u")).cards).toEqual(back);
  });

  // "You own both" turns on the reader's decks, so it is drawn on every visit from the saved pairs and never saved: a
  // deck write must not need to retire the list. A warm has no reader to draw it for.
  it("draws the combo marks on each visit, from the saved pairs, and saves none", async () => {
    const rows = [{ variant_id: "v1", popularity: 1, present_id: "a", missing_id: "z", missing_name: "Zed" }];
    loadBrowseCards.mockResolvedValue({ cards: [{ oracleId: "a", price: 80 }], pricesFailed: false, comboPairs: pairs(1, rows) });
    const env = { LIST_CACHE_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;
    await warmCollectionList("u", "manapool", env);
    // `after()` cannot read the request, so the warm hands on the switches its action took.
    expect(envs).toEqual([env]);
    expect(markComboPartners).not.toHaveBeenCalled();
    markComboPartners.mockImplementationOnce(async (...args: unknown[]) => { (args[1] as { comboPartner?: unknown }[])[0].comboPartner = { name: "Zed" }; });
    expect((await loadCollectionList("u")).cards[0].comboPartner).toEqual({ name: "Zed" });
    expect((await loadCollectionList("u")).cards[0].comboPartner).toBeUndefined();
    expect(markComboPartners.mock.calls.map((c) => [c[0], c[2]])).toEqual([["u", rows], ["u", rows]]);
    expect(loadBrowseCards).toHaveBeenCalledTimes(1);
  });

  it("rethrows any other failure", async () => {
    loadBrowseCards.mockRejectedValueOnce(new Error("db down"));
    await expect(loadCollectionList("u")).rejects.toThrow("db down");
  });
});
