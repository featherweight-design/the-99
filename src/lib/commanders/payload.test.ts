// `/commanders`' saved list: what it is keyed on, and what is served without being filed.
import { beforeEach, describe, expect, it, vi } from "vitest";

const stub = vi.hoisted(() => ({
  rankings: {} as { labelFallback?: true; degraded?: boolean },
  stored: [] as unknown[],
  keys: [] as string[][],
  opts: undefined as unknown,
  loadedWith: undefined as readonly string[] | undefined,
  labels: "l1" as string | undefined,
}));
vi.mock("../cache/page-cache", () => ({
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
vi.mock("./hidden", () => ({ loadHiddenIds: async () => ["h2", "h1"] }));
vi.mock("./rankings", () => ({
  commanderRankingsKey: (hiddenIds: readonly string[]) => ["commander-rankings", hiddenIds.join(",")],
  loadCommanderRankings: async (_u: string, _env: unknown, hiddenIds?: readonly string[]) => {
    stub.loadedWith = hiddenIds;
    return stub.rankings;
  },
}));

const { loadRankingsPayload } = await import("./payload");
const env = {} as unknown as NodeJS.ProcessEnv;

describe("loadRankingsPayload", () => {
  beforeEach(() => {
    stub.rankings = { degraded: false };
    stub.stored.length = 0;
    stub.keys.length = 0;
    stub.labels = "l1";
  });

  // Hide follow-up D1: the entry is keyed on the hidden set read before the cached call, and the loader drops that
  // same set rather than reading it again, so a build can only be filed under the set it was built from.
  it("keys the ranking on the hidden set and the label generation, and hands the loader that same set", async () => {
    expect(await loadRankingsPayload("u1", env)).toEqual({ degraded: false });
    expect(stub.keys).toEqual([["commanders", "commander-rankings", "h2,h1", "labels:l1"]]);
    expect(stub.loadedWith).toEqual(["h2", "h1"]);
    expect(stub.stored).toHaveLength(1);
  });

  it("serves a ranking that fell back to the classifier, and never files it", async () => {
    stub.rankings = { labelFallback: true };
    expect(await loadRankingsPayload("u1", env)).toEqual({ labelFallback: true });
    expect(stub.stored).toHaveLength(0);
  });

  // Its recompute saves the scores, which moves the stamp, so an entry filed under the old one could never be read.
  it("serves a degraded ranking, and never files it", async () => {
    stub.rankings = { degraded: true };
    expect(await loadRankingsPayload("u1", env)).toEqual({ degraded: true });
    expect(stub.stored).toHaveLength(0);
  });

  it("serves the list and files nothing when the label generation cannot be read", async () => {
    stub.labels = undefined;
    expect(await loadRankingsPayload("u1", env)).toEqual({ degraded: false });
    expect(stub.stored).toHaveLength(0);
  });

  it("goes back to the reader's tag when there is no stamp to save it on", async () => {
    await loadRankingsPayload("u1", env);
    expect(stub.opts).toEqual({ unstamped: "tag" });
  });
});
