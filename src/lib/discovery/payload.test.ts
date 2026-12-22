// `/discover`'s cached payload carries the basis its rows were counted by, and a list counted by the
// classifier only because the label read failed is served and never filed under the labels key
// (admin PR 6d-2, Copilot round 5): filed, it would be served as the labels' ranking until the ceiling.
import { describe, expect, it, vi } from "vitest";

const stub = vi.hoisted(() => ({
  result: { basis: "labels", fellBack: false } as { basis: string; fellBack: boolean },
  stored: [] as unknown[],
  keys: [] as string[][],
  hidden: [] as string[],
  labels: "l1" as string | undefined,
  opts: undefined as unknown,
  loadedWith: undefined as readonly string[] | undefined,
  storeWith: undefined as string | undefined,
}));
vi.mock("../cache/page-cache", () => ({
  // The page cache as the real one behaves: the value is served, and filed only when the load says so.
  cachePageForUser: async (
    _u: string, page: string, key: string[], load: (env: unknown) => Promise<{ value: unknown; store: boolean }>, env: unknown, opts: unknown,
  ) => {
    stub.keys.push([page, ...key]);
    stub.opts = opts;
    const { value, store } = await load(env);
    if (store) stub.stored.push(value);
    return value;
  },
}));
vi.mock("../labels/generation", () => ({ labelGeneration: async () => stub.labels }));
vi.mock("../commanders/hidden", () => ({ loadHiddenIds: async () => stub.hidden }));
vi.mock("./list", () => ({
  discoveryKey: (sort: string, hiddenIds: readonly string[], store = "manapool") =>
    store === "manapool" ? ["discovery", sort, hiddenIds.join(",")] : ["discovery", sort, hiddenIds.join(","), store],
  loadDiscoveryWithIds: async (_u: string, opts: { hiddenIds?: readonly string[]; store?: string }) => {
    stub.loadedWith = opts.hiddenIds;
    stub.storeWith = opts.store;
    return { list: { items: [], sort: "fit" }, oracleIds: [], ...stub.result };
  },
}));
vi.mock("./encode", () => ({ encodeDiscovery: () => "encoded" }));

const { loadDiscoveryPayload } = await import("./payload");
const on = { LABEL_ROLE_COUNTS_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;

describe("loadDiscoveryPayload", () => {
  it("files a list counted by the basis it was asked for, with that basis on it", async () => {
    stub.stored.length = 0;
    stub.result = { basis: "labels", fellBack: false };
    expect((await loadDiscoveryPayload("u1", "fit", on)).basis).toBe("labels");
    expect(stub.stored).toHaveLength(1);
  });

  it("serves a fallback with the basis it was really counted by, and never files it", async () => {
    stub.stored.length = 0;
    stub.result = { basis: "classifier", fellBack: true };
    expect((await loadDiscoveryPayload("u1", "fit", on)).basis).toBe("classifier");
    expect(stub.stored).toHaveLength(0);
  });

  // A label build moves no catalog stamp, so without its generation in the key a saved list could outlive one.
  it("serves the list and files nothing when the label generation cannot be read", async () => {
    stub.stored.length = 0;
    stub.result = { basis: "labels", fellBack: false };
    stub.labels = undefined;
    expect((await loadDiscoveryPayload("u1", "fit", on)).encoded).toBe("encoded");
    expect(stub.stored).toHaveLength(0);
    stub.labels = "l1";
  });

  // The fields route reads this entry once per batch: unsaved, each batch would rebuild the ranking.
  it("goes back to the reader's tag when there is no stamp to save it on", async () => {
    await loadDiscoveryPayload("u1", "fit", on);
    expect(stub.opts).toEqual({ unstamped: "tag" });
  });

  // Hide follow-up D1: the hidden set is read once, before the cached call, and both keys the entry and is handed to
  // the load, so a build that read the old set is filed under the old set's key and never served after the change.
  it("keys the entry on the hidden set and hands the load that same set", async () => {
    stub.keys.length = 0;
    stub.result = { basis: "labels", fellBack: false };
    stub.hidden = ["h1"];
    await loadDiscoveryPayload("u1", "fit", on);
    expect(stub.loadedWith).toEqual(["h1"]);
    stub.hidden = [];
    await loadDiscoveryPayload("u1", "fit", on);
    expect(stub.loadedWith).toEqual([]);
    expect(stub.keys).toEqual([["discover", "discovery", "fit", "h1", "labels:l1"], ["discover", "discovery", "fit", "", "labels:l1"]]);
  });

  // Store preference: the store both keys the entry and prices the load, so one store's payload is never served to a
  // reader of another, and Mana Pool's key is the one it always was.
  it("keys the entry on the reader's store and hands the load that store", async () => {
    stub.keys.length = 0;
    stub.hidden = [];
    await loadDiscoveryPayload("u1", "fit", on);
    expect(stub.storeWith).toBe("manapool");
    await loadDiscoveryPayload("u1", "fit", on, "tcgplayer");
    expect(stub.storeWith).toBe("tcgplayer");
    expect(stub.keys).toEqual([["discover", "discovery", "fit", "", "labels:l1"], ["discover", "discovery", "fit", "", "tcgplayer", "labels:l1"]]);
  });
});
