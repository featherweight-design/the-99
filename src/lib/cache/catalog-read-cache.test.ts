import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
let outside = false;
vi.mock("next/cache", () => ({
  unstable_cache: (read: () => Promise<string>, key: string[]) => async () => {
    if (outside) throw new Error("Invariant: incrementalCache missing");
    const at = key.join("|");
    if (!store.has(at)) store.set(at, JSON.stringify(await read()));
    return JSON.parse(store.get(at)!) as string;
  },
}));

const { cacheForCatalog } = await import("./catalog-read-cache");

beforeEach(() => {
  store.clear();
  outside = false;
});

describe("cacheForCatalog", () => {
  it("answers a second server from the stored entry, and reads again when the generation moves", async () => {
    const load = vi.fn(async () => [{ fileName: "a", ids: ["1", "2"] }]);
    expect(await cacheForCatalog("g1", "x", load)).toEqual([{ fileName: "a", ids: ["1", "2"] }]);
    expect(await cacheForCatalog("g1", "x", load)).toEqual([{ fileName: "a", ids: ["1", "2"] }]);
    expect(load).toHaveBeenCalledTimes(1);
    await cacheForCatalog("g2", "x", load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("stores nothing while the catalog's stamp is unreadable, alone or beside the labels'", async () => {
    const load = vi.fn(async () => 1);
    await cacheForCatalog("0", "x", load);
    await cacheForCatalog("0|l1", "x", load);
    expect(load).toHaveBeenCalledTimes(2);
    expect(store.size).toBe(0);
  });

  it("throws a failed read once, without storing it or running it again", async () => {
    const load = vi.fn(async () => { throw new Error("down"); });
    await expect(cacheForCatalog("g1", "x", load)).rejects.toThrow("down");
    expect(load).toHaveBeenCalledTimes(1);
    expect(store.size).toBe(0);
  });

  it("reads directly outside a request, where the cache raises", async () => {
    outside = true;
    const load = vi.fn(async () => 7);
    expect(await cacheForCatalog("g1", "x", load)).toBe(7);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
