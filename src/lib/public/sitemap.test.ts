import { beforeEach, describe, expect, it, vi } from "vitest";

// A query stand-in: each builder method returns the chain and awaiting it answers by the columns asked for. The real db stays
// in place, so a query's SQL can be rendered, until a test turns `fake.on`.
const fake = vi.hoisted(() => {
  const state = { on: false, reads: 0, counts: [] as number[], rows: [] as unknown[] };
  const chain = (columns: Record<string, unknown>): unknown => {
    const p: unknown = new Proxy({}, {
      get: (_t, prop) => prop === "then"
        ? (res: (v: unknown) => unknown) => { state.reads++; return Promise.resolve("n" in columns ? [{ n: state.counts.shift() }] : state.rows).then(res); }
        : () => p,
    });
    return p;
  };
  return { state, chain };
});
vi.mock("../../db", async (orig) => {
  const real = (await orig<typeof import("../../db")>()).db;
  return { db: { select: (c: Parameters<typeof real.select>[0] & object) => (fake.state.on ? fake.chain(c) : real.select(c)) } };
});
const generation = vi.hoisted(() => vi.fn(async () => "1000"));
const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock("../cache/catalog-generation", () => ({ catalogGeneration: generation }));
vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => Promise<unknown>, key: string[]) => async () => {
    const k = key.join("|");
    if (!store.has(k)) store.set(k, await fn());
    return store.get(k);
  },
}));

import { parseSitemapFile, partsFor, readSitemapParts, readSitemapPaths, SITEMAP_PAGE, sitemapFile, sitemapIndexXml, sitemapQuery, sitemapXml } from "./sitemap";

const SOL_RING = { oracleId: "6ad8011d-3471-4369-9d68-b264cc027487", name: "Sol Ring" };

beforeEach(() => {
  Object.assign(fake.state, { on: false, reads: 0, counts: [], rows: [] });
  store.clear();
  generation.mockResolvedValue("1000");
});

describe("the sitemap's parts", () => {
  it("reads back the file names it writes, and refuses anything else", () => {
    for (const part of [{ kind: "site", page: 1 }, { kind: "cards", page: 1 }, { kind: "commanders", page: 12 }] as const) {
      expect(parseSitemapFile(sitemapFile(part))).toEqual(part);
    }
    for (const file of ["cards-0.xml", "cards-01.xml", "cards.xml", "cards-1", "cards-1.xml.gz", "decks-1.xml", "cards-1000.xml", "cards--1.xml", ""]) {
      expect(parseSitemapFile(file), file).toBeNull();
    }
  });

  it("covers every address and adds no empty part", () => {
    expect(partsFor("cards", 0)).toEqual([]);
    expect(partsFor("cards", SITEMAP_PAGE)).toHaveLength(1);
    expect(partsFor("cards", SITEMAP_PAGE + 1).map((p) => p.page)).toEqual([1, 2]);
  });

  it("pages by oracle id, and lists only commanders with a page of their own", () => {
    const cards = sitemapQuery("cards", 3).toSQL();
    expect(cards.sql).toMatch(/from "cards" order by "cards"\."oracle_id" asc limit \$1 offset \$2$/);
    expect(cards.params).toEqual([SITEMAP_PAGE, SITEMAP_PAGE * 2]);
    expect(sitemapQuery("commanders", 1).toSQL().sql).toMatch(/inner join "commander_support" on "commander_support"\."commander_oracle_id" = "cards"\."oracle_id"/);
  });
});

describe("the cached reads", () => {
  beforeEach(() => Object.assign(fake.state, { on: true, counts: [3, SITEMAP_PAGE + 1], rows: [SOL_RING] }));

  it("lists the home page, then commanders, then cards", async () => {
    expect((await readSitemapParts()).map(sitemapFile)).toEqual(["site-1.xml", "commanders-1.xml", "cards-1.xml", "cards-2.xml"]);
  });

  it("gives each kind its own address", async () => {
    expect(await readSitemapPaths({ kind: "site", page: 1 })).toEqual(["/"]);
    expect(await readSitemapPaths({ kind: "commanders", page: 1 })).toEqual(["/commander/sol-ring-6ad8011d3471"]);
    expect(await readSitemapPaths({ kind: "cards", page: 1 })).toEqual(["/card/sol-ring-6ad8011d3471"]);
  });

  it("reads the database once per part until the catalog moves, and never for a page past the end", async () => {
    await readSitemapPaths({ kind: "cards", page: 1 });
    const { reads } = fake.state;
    await readSitemapPaths({ kind: "cards", page: 1 });
    expect(await readSitemapPaths({ kind: "cards", page: 9 })).toBeNull();
    expect(fake.state.reads).toBe(reads);
    generation.mockResolvedValue("2000");
    fake.state.counts = [3, 5];
    await readSitemapPaths({ kind: "cards", page: 1 });
    expect(fake.state.reads).toBeGreaterThan(reads);
  });
});

describe("the sitemap's XML", () => {
  it("writes full addresses", () => {
    expect(sitemapIndexXml("https://the-99.dev", [{ kind: "commanders", page: 1 }])).toContain("<sitemap><loc>https://the-99.dev/sitemaps/commanders-1.xml</loc></sitemap>");
    expect(sitemapXml("https://the-99.dev", ["/card/sol-ring-6ad8011d3471"])).toContain("<url><loc>https://the-99.dev/card/sol-ring-6ad8011d3471</loc></url>");
  });
});
