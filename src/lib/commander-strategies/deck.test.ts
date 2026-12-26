import { beforeEach, describe, expect, it, vi } from "vitest";

const rows = vi.hoisted(() => ({ next: [] as unknown[][], asked: vi.fn() }));
vi.mock("../../db", async () => {
  const { drizzle } = await import("drizzle-orm/neon-serverless");
  // Every read answers with the next queued rows; `toSQL` stays the real one.
  const real = drizzle.mock();
  return { db: new Proxy(real, { get: (t, k) => (k === "select" ? (...a: unknown[]) => answering((t.select as (...x: unknown[]) => object)(...a)) : Reflect.get(t, k)) }) };
});
function answering(query: object): unknown {
  return new Proxy(query, {
    get(target, key) {
      if (key === "then") return (done: (r: unknown) => void) => { rows.asked(); done(rows.next.shift() ?? []); };
      const value = Reflect.get(target, key) as unknown;
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        const out = (value as (...a: unknown[]) => unknown).apply(target, args);
        return key !== "toSQL" && typeof out === "object" && out !== null ? answering(out) : out;
      };
    },
  });
}

const read = vi.hoisted(() => ({ availability: vi.fn(), pair: vi.fn(), stored: vi.fn() }));
vi.mock("../decks/availability-query", () => ({ loadAvailability: read.availability }));
vi.mock("../decks/price-query", () => ({ loadPrices: async () => ({ prices: new Map(), newestAsOf: null }) }));
vi.mock("../stores/preference", () => ({ readerStoreForPage: async () => "tcgplayer" }));
vi.mock("../collection/owned-printings", () => ({ resolveOwnedPrintings: async () => new Map([["a", { imageUri: "mine.jpg" }]]) }));
vi.mock("../cards/opening-printing", () => ({ loadOpeningArt: async () => new Map([["b", "theirs.jpg"]]) }));
vi.mock("./build", () => ({ offeredStrategiesQuery: read.pair }));
vi.mock("./read", async (original) => ({ ...(await original<typeof import("./read")>()), readCommanderStrategies: read.stored }));

import { decksRunningQuery, hasDeckStrategies, printedSetsQuery, readDecksRunning, readDeckStrategies } from "./deck";

beforeEach(() => { rows.next = []; rows.asked.mockClear(); });

describe("the reader's decks a strategy is measured against", () => {
  it("reads their own decks, led by this commander alone, last edited first", () => {
    const { sql, params } = decksRunningQuery("user_1", "boss", ["a", "b"]).toSQL();
    expect(sql).toContain('"decks"."user_id" = ');
    expect(sql).toContain('"decks"."partner_oracle_id" is null');
    expect(sql).toMatch(/order by "decks"."last_edited_at" desc, "decks"."id" asc/);
    expect(params).toEqual(["a", "b", "user_1", "boss"]);
  });

  it("keeps the order, and a deck with none of the cards", async () => {
    rows.next = [[{ id: "d1", name: "One", oracleId: "a" }, { id: "d2", name: "Two", oracleId: null }, { id: "d1", name: "One", oracleId: "b" }]];
    expect(await readDecksRunning("user_1", "boss", ["a", "b"])).toEqual([{ id: "d1", name: "One", cardIds: ["a", "b"] }, { id: "d2", name: "Two", cardIds: [] }]);
  });

  it("asks nothing with no cards to look for", async () => {
    expect(await readDecksRunning("user_1", "boss", [])).toEqual([]);
    expect(rows.asked).not.toHaveBeenCalled();
  });
});

describe("Refine strategy's read", () => {
  const idea = {
    id: "i1", commanderOracleId: "boss", partnerOracleId: null, position: 1, kind: "add", role: "strategy", name: "Idea", pitch: "p", why: "w",
    turns: "t", early: "e", wins: "x", catch: "c", hingeOracleId: null, cards: [{ oracleId: "a", job: "j" }, { oracleId: "b", job: "j" }], loadedAt: new Date(0),
  };
  const facts = [["a", "A", true], ["b", "B", false]] as const;
  const spare = (free: number) => new Map([["a", { owned: 1, free }]]);

  it("counts a copy free for this deck as owned, never one another deck holds, over the reader's own art", async () => {
    const stored = { support: null, keyCards: [], ideas: [idea], cards: new Map(facts.map(([id, name, owned]) => [id, { name, imageUri: null, owned }])) };
    read.stored.mockResolvedValue(stored);
    for (const free of [1, 0]) {
      rows.next = [[{ commander: "boss", partner: null }]];
      read.availability.mockResolvedValue(spare(free));
      const { strategies } = (await readDeckStrategies("user_1", "d1"))!;
      expect(strategies.ideas[0]!.cards.map((c) => [c.oracleId, c.owned, c.imageUri])).toEqual([["a", free === 1, "mine.jpg"], ["b", false, "theirs.jpg"]]);
    }
    expect(read.availability).toHaveBeenCalledWith("user_1", { oracleIds: ["a", "b"], excludeDeckId: "d1" });
  });

  it("says which sets each card was printed in, for the deck's Set limit", async () => {
    read.stored.mockResolvedValue({ support: null, keyCards: [], ideas: [idea], cards: new Map(facts.map(([id, name, owned]) => [id, { name, imageUri: null, owned }])) });
    read.availability.mockResolvedValue(spare(1));
    rows.next = [[{ commander: "boss", partner: null }], [{ oracleId: "a", sets: ["dsk", "mh3"] }]];
    expect((await readDeckStrategies("user_1", "d1"))!.sets).toEqual({ a: ["dsk", "mh3"] });
    const { sql, params } = printedSetsQuery(["a", "b"]).toSQL();
    expect(sql).toContain('array_agg(distinct "set_code")');
    expect(sql).toContain('group by "printings"."oracle_id"');
    expect(params).toEqual(["a", "b"]);
  });

  it("reads a pair's own strategies, and no typical one", async () => {
    rows.next = [[{ commander: "boss", partner: "mate" }], facts.map(([oracleId, name, owned]) => ({ oracleId, name, imageUri: null, owned }))];
    read.pair.mockResolvedValue([idea]);
    read.availability.mockResolvedValue(spare(1));
    const { strategies } = (await readDeckStrategies("user_1", "d1"))!;
    expect(read.pair).toHaveBeenCalledWith(["boss", "mate"], null);
    expect(strategies.typical).toBeNull();
    expect(strategies.ideas.map((i) => i.name)).toEqual(["Idea"]);
  });

  it("is offered with a strategy or a typical one, and not with neither", async () => {
    read.pair.mockResolvedValue([idea]);
    expect(await hasDeckStrategies(["boss", "mate"])).toBe(true);
    read.pair.mockResolvedValue([]);
    expect(await hasDeckStrategies(["boss", "mate"])).toBe(false);
    rows.next = [[{ decks: 900, tags: [], line: "It mills." }]];
    expect(await hasDeckStrategies(["boss"])).toBe(true);
    rows.next = [[]];
    expect(await hasDeckStrategies(["boss"])).toBe(false);
  });

  it("answers null for a deck that isn't the reader's, and reads nothing else", async () => {
    rows.next = [[]];
    expect(await readDeckStrategies("user_1", "d1")).toBeNull();
    expect(rows.asked).toHaveBeenCalledTimes(1);
  });
});
