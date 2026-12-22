// The catalog generation belongs to the KEY, which is the whole of #705.
//
// A tag cannot carry it: tags here are per reader, and the weekly refresh has no list of
// readers to drop. What these cases pin is that two catalogs cannot share a cache entry,
// and that a reader's own identity and parameters still separate entries as before.
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  keys: [] as string[][],
  tags: [] as string[][],
  stored: [] as unknown[],
  revalidate: [] as unknown[],
  texts: [] as string[],
}));
const generation = vi.hoisted(() => ({ value: "111" }));

vi.mock("next/cache", () => ({
  unstable_cache: (load: () => unknown, key: string[], opts: { tags?: string[]; revalidate?: number }) => {
    calls.keys.push(key);
    calls.texts.push(load.toString());
    calls.revalidate.push(opts?.revalidate);
    if (opts?.tags) calls.tags.push(opts.tags);
    // What the data cache would file: whatever the function RETURNS. A throw files nothing.
    return async () => {
      const value = await load();
      calls.stored.push(value);
      return value;
    };
  },
  updateTag: () => {},
}));
vi.mock("./catalog-generation", () => ({
  catalogGeneration: async () => generation.value,
}));
const deployment = vi.hoisted(() => ({ id: "dpl_a" }));
vi.mock("./deployment", () => ({
  get DEPLOYMENT_ID() {
    return deployment.id;
  },
}));

const { cacheForUser } = await import("./user-lists");

beforeEach(() => {
  calls.keys.length = 0;
  calls.tags.length = 0;
  calls.stored.length = 0;
  calls.revalidate.length = 0;
  generation.value = "111";
  deployment.id = "dpl_a";
});

const keyFor = async (userId: string, key: string[]) => {
  await cacheForUser(userId, key, async () => "payload");
  return calls.keys[calls.keys.length - 1];
};

describe("cacheForUser", () => {
  it("backstops an entry at an hour, or at the ceiling its caller names", async () => {
    await cacheForUser("u1", ["k"], async () => "p");
    await cacheForUser("u1", ["k"], async () => "p", { ceilingSeconds: 86_400 });
    expect(calls.revalidate).toEqual([3600, 86_400]);
  });

  // Admin PR 6d-2: a payload the key describes wrongly (counted by the classifier because the label
  // read failed, under a key naming labels) is served and never filed.
  it("serves a value its `store` refuses without filing it, and files one it accepts", async () => {
    const refused = { basis: "classifier", fellBack: true };
    expect(await cacheForUser("u1", ["k"], async () => refused, { store: (v) => !v.fellBack })).toBe(refused);
    expect(calls.stored).toEqual([]);
    const kept = { basis: "labels", fellBack: false };
    expect(await cacheForUser("u1", ["k"], async () => kept, { store: (v) => !v.fellBack })).toBe(kept);
    expect(calls.stored).toEqual([kept]);
  });

  it("still throws the loader's own error", async () => {
    await expect(cacheForUser("u1", ["k"], async () => { throw new Error("down"); }, { store: () => true }))
      .rejects.toThrow("down");
  });

  it("files an entry under the catalog it was built from", async () => {
    expect(await keyFor("u1", ["sets-index"])).toEqual([
      "user-lists", "u1", "dpl_a", "111", "sets-index", "localhost",
    ]);
  });

  // The point: after a refresh the old entry is not invalidated, it is never asked for.
  it("asks a different question after the catalog moves", async () => {
    const before = await keyFor("u1", ["sets-index"]);
    generation.value = "222";
    const after = await keyFor("u1", ["sets-index"]);
    expect(after).not.toEqual(before);
  });

  // A deploy retires every entry without any caller bumping a version: a build that changes
  // what a payload says would otherwise serve the previous build's shape until the hour ceiling.
  it("asks a different question after a deploy", async () => {
    const before = await keyFor("u1", ["sets-index"]);
    deployment.id = "dpl_b";
    const after = await keyFor("u1", ["sets-index"]);
    expect(after).not.toEqual(before);
  });

  // Home, /decks and the cart name their own code instead, so a release that leaves it alone keeps the entry.
  describe("filed under its code", () => {
    const filed = async (code: string | null) => {
      await cacheForUser("u1", ["page"], async () => "payload", { code });
      return calls.keys[calls.keys.length - 1];
    };

    it("asks the same question after a deploy, and another once the code moves", async () => {
      const before = await filed("code:a");
      deployment.id = "dpl_b";
      expect(await filed("code:a")).toEqual(before);
      expect(await filed("code:b")).not.toEqual(before);
    });

    it("goes back to the deployment without a fingerprint, or with the catalog unread", async () => {
      expect(await filed(null)).toContain("dpl_a");
      generation.value = "0";
      const unread = await filed("code:a");
      expect(unread).toContain("dpl_a");
      expect(unread).not.toContain("code:a");
    });

    it("hands Next a function whose text no build changes", async () => {
      await cacheForUser("u1", ["page"], async () => "one", { code: "code:a" });
      await cacheForUser("u1", ["page"], async () => "two".trim(), { code: "code:a" });
      expect(calls.texts.slice(-2)).toEqual(["user-lists", "user-lists"]);
      expect(calls.stored.slice(-2)).toEqual(["one", "two"]);
    });
  });

  // The generation is an addition, not a replacement: a reader's own writes still drop
  // their entries through the tag, which is the only thing that can act within the minute
  // the generation is cached for.
  it("keeps the per-reader tag", async () => {
    await cacheForUser("u1", ["sets-index"], async () => "payload");
    expect(calls.tags[0]).toEqual(["user-lists:u1"]);
  });

  it("leaves the tag off an entry whose key names every row it reads", async () => {
    await cacheForUser("u1", ["owned", "sets", "7"], async () => "payload", { code: "code:a", tagged: false });
    expect(calls.tags[0]).toEqual([]);
  });

  // Without a code the key does not say which catalog or build it came from, so the tag stays.
  it("keeps the tag when the entry has no code to stand on", async () => {
    await cacheForUser("u1", ["owned", "sets", "7"], async () => "payload", { code: null, tagged: false });
    expect(calls.tags[0]).toEqual(["user-lists:u1"]);
  });

  it("still separates readers and parameters", async () => {
    const mine = await keyFor("u1", ["sets-index"]);
    const theirs = await keyFor("u2", ["sets-index"]);
    const other = await keyFor("u1", ["browse-2"]);
    expect(mine).not.toEqual(theirs);
    expect(mine).not.toEqual(other);
  });
});
