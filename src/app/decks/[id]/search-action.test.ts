// The Add panel's search draws a row's art from `imageUri`. Card details opens the printing the player
// owns (the deck's pick where the deck holds it), so a row for an owned card must carry THAT art, not the
// catalog's one arbitrary printing per card (Hugh, 2026-10-12: Zombify showed a printing he does not own).
import { beforeEach, describe, expect, it, vi } from "vitest";

const stub = vi.hoisted(() => ({
  rows: [] as Record<string, unknown>[],
  // Answers for the next selects in the order they are awaited, ahead of `rows`.
  queue: [] as Record<string, unknown>[][],
  // Every builder call the chain sees, by method, so a test can read the statement's WHERE and ORDER BY.
  calls: [] as { method: string; args: unknown[] }[],
  chainArt: vi.fn(),
  loadAvailability: vi.fn(async (..._args: unknown[]) => new Map()),
}));

// A select chain that answers `stub.rows` wherever it ends: every builder method returns the chain,
// and awaiting it yields the rows. The `.as(...)` subquery builder returns a column-bearing stand-in.
vi.mock("../../../db", () => {
  const chain: unknown = new Proxy(() => undefined, {
    get: (_t, prop) => {
      if (prop === "then") return (resolve: (v: unknown) => void) => resolve(stub.queue.shift() ?? stub.rows);
      if (prop === "as") return () => new Proxy({}, { get: () => ({}) });
      return (...args: unknown[]) => {
        stub.calls.push({ method: String(prop), args });
        return chain;
      };
    },
    apply: () => chain,
  });
  return { db: { select: () => chain } };
});
vi.mock("../../../lib/auth", () => ({ requireUserId: async () => "user-1" }));
vi.mock("../../../lib/stores/action-store", () => ({ readerStoreForAction: async () => "cardkingdom" }));
vi.mock("../../../lib/decks/availability-query", () => ({ loadAvailability: (...args: unknown[]) => stub.loadAvailability(...args) }));
vi.mock("../../../lib/cards/chain-art", () => ({ chainArt: (...args: unknown[]) => stub.chainArt(...args) }));

const { notLegalMatch, searchCards } = await import("./search-action");
const { cards } = await import("../../../db/schema");
const { PgDialect } = await import("drizzle-orm/pg-core");

/** Whether a SQL fragment names `column` anywhere in it. */
function mentions(fragment: unknown, column: unknown): boolean {
  if (fragment === column) return true;
  if (Array.isArray(fragment)) return fragment.some((f) => mentions(f, column));
  const chunks = (fragment as { queryChunks?: unknown[] } | null)?.queryChunks;
  return Array.isArray(chunks) && chunks.some((c) => mentions(c, column));
}
/** The searchCards statement's call of `method` (its first select is the owned totals subquery, which has no ORDER BY). */
const lastCall = (method: string) => stub.calls.filter((c) => c.method === method).at(-1);

const row = (oracleId: string, ownedQty: number, imageUri: string | null) => ({
  oracleId, name: oracleId, typeLine: "Instant", ownedQty, oracleText: null, keywords: [], imageUri,
  manaCost: null, cmc: 1, flavorName: null, gameChanger: false, massLandDenial: null, extraTurn: null, commanderLegal: true,
});

beforeEach(() => {
  vi.clearAllMocks();
  stub.queue = [];
  stub.calls = [];
  stub.rows = [row("zombify", 1, "catalog-zombify.jpg"), row("unowned", 0, "catalog-unowned.jpg")];
  stub.chainArt.mockResolvedValue(new Map([["zombify", "owned-soa-36.jpg"]]));
});

describe("searchCards art", () => {
  it("draws an owned card with the printing the player owns and an unowned one with the printing it opens on", async () => {
    stub.chainArt.mockResolvedValue(new Map([["zombify", "owned-soa-36.jpg"], ["unowned", "opening-unowned.jpg"]]));
    const out = await searchCards("zom", null, false, "deck-1");
    expect(out.map((r) => r.imageUri)).toEqual(["owned-soa-36.jpg", "opening-unowned.jpg"]);
  });

  it("keeps the catalog's art for a row the chain has none for", async () => {
    const out = await searchCards("zom", null, false, "deck-1");
    expect(out.map((r) => r.imageUri)).toEqual(["owned-soa-36.jpg", "catalog-unowned.jpg"]);
  });

  it("asks the chain about every result, owned or not, in the deck's context", async () => {
    await searchCards("zom", null, false, "deck-1");
    expect(stub.chainArt).toHaveBeenCalledWith("user-1", "deck-1", ["zombify", "unowned"], "cardkingdom");
  });

  it("keeps the catalog art for every row when the chain answers nothing", async () => {
    stub.chainArt.mockResolvedValue(new Map());
    const out = await searchCards("zom", null, false);
    expect(out.map((r) => r.imageUri)).toEqual(["catalog-zombify.jpg", "catalog-unowned.jpg"]);
    expect(stub.chainArt).toHaveBeenCalledWith("user-1", null, ["zombify", "unowned"], "cardkingdom");
  });
});

// Primeval Titan is Green and banned: the dock's miss read "No Green card matches" for it. The empty state names it
// only when nothing legal matches the name, so a not-legal card sharing words with a legal one is never blamed.
describe("notLegalMatch", () => {
  it("names the not-legal card when nothing legal matches the name", async () => {
    stub.queue = [[], [{ name: "Primeval Titan" }]];
    expect(await notLegalMatch("Primeval titan")).toBe("Primeval Titan");
  });

  it("names nothing when a legal card matches too, in any colour", async () => {
    stub.queue = [[{ name: "Grave Titan" }], [{ name: "Primeval Titan" }]];
    expect(await notLegalMatch("titan")).toBeNull();
  });

  it("names nothing when no card at all matches", async () => {
    stub.queue = [[], []];
    expect(await notLegalMatch("zzz")).toBeNull();
  });

  it("asks nothing for a query too short to search", async () => {
    stub.queue = [[], [{ name: "Primeval Titan" }]];
    expect(await notLegalMatch("p")).toBeNull();
    expect(stub.queue).toHaveLength(2);
  });
});

// Banned in deck search R1: the dock lists a card not legal in Commander after every legal row, flagged, so it can
// draw it held. Opt-in: the resolution expander stays legal-only.
describe("searchCards legality", () => {
  it("lists legal cards only unless the caller opts in", async () => {
    await searchCards("prim", null, false, "deck-1");
    expect(mentions(lastCall("where")?.args, cards.commanderLegal)).toBe(true);

    await searchCards("prim", null, false, "deck-1", { includeNotLegal: true });
    expect(mentions(lastCall("where")?.args, cards.commanderLegal)).toBe(false);
  });

  it("orders legal rows first, by legality alone", async () => {
    await searchCards("prim", ["G"], true, "deck-1", { includeNotLegal: true });
    const order = lastCall("orderBy")!.args;
    expect(order).toHaveLength(1);
    expect(new PgDialect().sqlToQuery(order[0] as never).sql).toBe('"cards"."commander_legal" desc');
  });

  it("flags a not-legal row and leaves a legal one unflagged", async () => {
    stub.rows = [{ ...row("grove", 1, null), commanderLegal: true }, { ...row("titan", 1, null), commanderLegal: false }];
    const out = await searchCards("prim", ["G"], false, "deck-1", { includeNotLegal: true });
    expect(out.map((r) => r.notLegal)).toEqual([undefined, true]);
    expect("commanderLegal" in out[0]).toBe(false);
  });
});
