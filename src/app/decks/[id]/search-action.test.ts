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

/** Whether a SQL fragment names `column` anywhere in it. */
function mentions(fragment: unknown, column: unknown): boolean {
  if (fragment === column) return true;
  if (Array.isArray(fragment)) return fragment.some((f) => mentions(f, column));
  const chunks = (fragment as { queryChunks?: unknown[] } | null)?.queryChunks;
  return Array.isArray(chunks) && chunks.some((c) => mentions(c, column));
}
/** The value `cards.commander_legal` is compared to in a WHERE: the bound param beside the column in `eq(...)`. */
function legalValue(fragment: unknown): unknown {
  if (Array.isArray(fragment)) return fragment.map(legalValue).find((v) => v !== undefined);
  const chunks = (fragment as { queryChunks?: unknown[] } | null)?.queryChunks;
  if (!Array.isArray(chunks)) return undefined;
  if (chunks.includes(cards.commanderLegal)) {
    return (chunks.find((c) => typeof (c as { value?: unknown } | null)?.value === "boolean") as { value: boolean } | undefined)?.value;
  }
  return chunks.map(legalValue).find((v) => v !== undefined);
}


const row = (oracleId: string, ownedQty: number, imageUri: string | null) => ({
  oracleId, name: oracleId, typeLine: "Instant", ownedQty, oracleText: null, keywords: [], imageUri,
  manaCost: null, cmc: 1, flavorName: null, gameChanger: false, massLandDenial: null, extraTurn: null,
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
    stub.queue = [[], [{ name: "Primeval Titan", inIdentity: true }]];
    expect(await notLegalMatch("Primeval titan", ["G"])).toEqual({ name: "Primeval Titan", inIdentity: true });
  });

  it("names nothing when a legal card matches too, in any colour", async () => {
    stub.queue = [[{ name: "Grave Titan", inIdentity: false }], [{ name: "Primeval Titan", inIdentity: true }]];
    expect(await notLegalMatch("titan", ["G"])).toBeNull();
  });

  it("names nothing when no card at all matches", async () => {
    stub.queue = [[], []];
    expect(await notLegalMatch("zzz", ["G"])).toBeNull();
  });

  it("prefers a card in the commander's colours, then the best name match", async () => {
    stub.queue = [[], [{ name: "Primeval Titan", inIdentity: true }]];
    await notLegalMatch("titan", ["G"]);
    const orders = stub.calls.filter((c) => c.method === "orderBy");
    expect(orders).toHaveLength(2);
    for (const order of orders) {
      expect(order.args).toHaveLength(3);
      expect(mentions(order.args[0], cards.colorIdentity)).toBe(true);
      expect(order.args[2]).toBe(cards.name);
    }
  });

  it("asks nothing for a query too short to search", async () => {
    stub.queue = [[], [{ name: "Primeval Titan", inIdentity: true }]];
    expect(await notLegalMatch("p", ["G"])).toBeNull();
    expect(stub.queue).toHaveLength(2);
  });
});

// Banned in deck search R1: the dock lists a card not legal in Commander after every legal row, flagged, so it can
// draw it held. Opt-in: the resolution expander stays legal-only. Its own short read, never a share of the legal 20.
describe("searchCards legality", () => {
  /** The value each `commander_legal = $` condition in the statements' WHERE compares to, in the order they ran. */
  const legalities = () =>
    stub.calls
      .filter((c) => c.method === "where" && mentions(c.args, cards.commanderLegal))
      .map((c) => legalValue(c.args));

  it("reads legal cards only unless the caller opts in", async () => {
    await searchCards("prim", null, false, "deck-1");
    expect(legalities()).toEqual([true]);
  });

  it("reads the not-legal cards with their own read beside the legal page", async () => {
    await searchCards("prim", ["G"], true, "deck-1", { includeNotLegal: true });
    expect(legalities()).toEqual([true, false]);
    expect(stub.calls.filter((c) => c.method === "limit").map((c) => c.args[0])).toEqual([20, 5]);
    // The not-legal read ranks by name match, so the card typed is never the one cut; the legal page keeps no order.
    const orders = stub.calls.filter((c) => c.method === "orderBy");
    expect(orders).toHaveLength(1);
    expect(orders[0].args[1]).toBe(cards.name);
  });

  it("lists the not-legal rows after the legal ones, flagged, and the legal ones unflagged", async () => {
    stub.queue = [[row("grove", 1, null)], [row("titan", 1, null)]];
    const out = await searchCards("prim", ["G"], false, "deck-1", { includeNotLegal: true });
    expect(out.map((r) => [r.oracleId, r.notLegal])).toEqual([["grove", undefined], ["titan", true]]);
  });
});
