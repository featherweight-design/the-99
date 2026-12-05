import { beforeEach, describe, expect, it, vi } from "vitest";

// loadGuidedPool's owned mode counts SPARE copies only: a card whose every copy another deck holds is
// out of the pool, and the availability read excludes the deck being built. Buy some and Budget keep the index's rows.
const m = vi.hoisted(() => ({ availability: vi.fn(), readPool: vi.fn() }));

vi.mock("../../db", () => ({ db: {} }));
vi.mock("../decks/availability-query", () => ({ loadAvailability: m.availability }));
vi.mock("../decks/tuning-read", () => ({ readOwnedOracleIds: vi.fn(async () => new Set(["spare", "taken", "unowned-never"])) }));
vi.mock("../decks/price-query", () => ({ loadPrices: vi.fn(async () => new Map()), cheapestNow: () => null }));
vi.mock("../edhrec/support-read", () => ({ loadSupportMeta: vi.fn(async () => new Map()) }));
vi.mock("../precons/upgrade/load", () => ({ readPool: m.readPool, readGameChangers: vi.fn(async () => []) }));
vi.mock("../precons/upgrade/inputs", () => ({
  assembleDeck: () => ({ prompt: [], entries: [] }),
  assemblePool: (rows: { oracleId: string }[]) => ({ prompt: [], entries: rows.map((r) => ({ oracleId: r.oracleId })) }),
  mergeLines: vi.fn(),
}));

import { loadGuidedPool } from "./inputs";

const deck = { deckName: "D", commanderIds: ["cmd"], lines: [] };
const row = (oracleId: string) => ({ oracleId });
const ids = (pool: { entries: { oracleId: string }[] }) => pool.entries.map((e) => e.oracleId);

beforeEach(() => {
  vi.clearAllMocks();
  m.readPool.mockResolvedValue([row("spare"), row("taken"), row("unowned")]);
  m.availability.mockResolvedValue(new Map([
    ["spare", { owned: 1, free: 1, soft: 0 }],
    ["taken", { owned: 2, free: 0, soft: 0 }],
  ]));
});

describe("loadGuidedPool", () => {
  it("owned mode keeps cards with a spare copy and reads claims excluding this deck", async () => {
    const { pool } = await loadGuidedPool("u", "deck-1", deck, 2, "owned", "manapool");
    expect(ids(pool)).toEqual(["spare"]);
    expect(m.availability).toHaveBeenCalledWith("u", { oracleIds: ["spare", "taken", "unowned"], excludeDeckId: "deck-1" });
  });

  it("cap and budget modes keep every row and read no claims", async () => {
    for (const mode of ["cap", "budget"] as const) {
      const { pool } = await loadGuidedPool("u", "deck-1", deck, 2, mode, "manapool");
      expect(ids(pool)).toEqual(["spare", "taken", "unowned"]);
    }
    expect(m.availability).not.toHaveBeenCalled();
  });
});
