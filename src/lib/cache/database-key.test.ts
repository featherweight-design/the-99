// Staging and production share one Vercel data cache, and both report `VERCEL_ENV=production`. What is pinned here is
// that no entry read from the database can be filed under a key both sites would ask for.
import { afterEach, describe, expect, it, vi } from "vitest";

const keys = vi.hoisted(() => [] as string[][]);

vi.mock("next/cache", () => ({
  unstable_cache: (_load: () => unknown, key: string[]) => {
    keys.push(key);
    return async () => "stored";
  },
  updateTag: () => {},
}));
// The stand-in cache never runs a loader, so nothing here reads a database.
vi.mock("../../db", () => ({ db: {} }));
vi.mock("next/og", () => ({ ImageResponse: class {} }));

const at = (host: string) => vi.stubEnv("DATABASE_URL", `postgres://user:secret@${host}/neondb?sslmode=require`);

/** Every key the shared wrappers build, from modules loaded afresh: the generations keep their wrapper once made. */
async function keysAt(host: string): Promise<string[][]> {
  at(host);
  vi.resetModules();
  keys.length = 0;
  const { catalogGeneration } = await import("./catalog-generation");
  const { indexGeneration } = await import("./index-generation");
  const { cacheForUser } = await import("./user-lists");
  const { cachedWhen } = await import("./stored-when");
  const { servePreview } = await import("../og/serve");
  await catalogGeneration();
  await indexGeneration();
  await cacheForUser("u1", ["sets-index"], async () => "payload");
  await cachedWhen(["public-card"], async () => "card", () => true, 60);
  await servePreview({ key: ["invite-hand"], revalidate: 60, label: "hand", draw: async () => { throw new Error("never drawn"); } });
  return [...keys];
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("databaseKey", () => {
  it("is the host alone, never the credentials", async () => {
    const { databaseKey } = await import("./database-key");
    at("ep-one.neon.tech");
    expect(databaseKey()).toBe("ep-one.neon.tech");
    vi.stubEnv("DATABASE_URL", "not a url");
    expect(databaseKey()).toBe("unknown");
  });

  it("separates two databases in every key the shared wrappers build", async () => {
    const one = await keysAt("ep-one.neon.tech");
    const two = await keysAt("ep-two.neon.tech");
    expect(new Set(one.map((k) => k[0]))).toEqual(new Set(["catalog-generation", "index-generation", "user-lists", "public-card", "invite-hand"]));
    expect(two.map((k) => k[0])).toEqual(one.map((k) => k[0]));
    for (const [i, key] of one.entries()) {
      expect(key).toContain("ep-one.neon.tech");
      expect(two[i]).not.toEqual(key);
    }
  });
});
