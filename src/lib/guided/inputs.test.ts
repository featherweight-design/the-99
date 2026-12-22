import { beforeEach, describe, expect, it, vi } from "vitest";

// loadGuidedPool's owned mode counts SPARE copies only: a card whose every copy another deck holds is
// out of the pool, and the availability read excludes the deck being built. Buy some and Budget keep the index's rows.
// Every mode prices a spare copy at $0 (held-copy rule H7); a held copy keeps its price, a second copy bought (H1).
const m = vi.hoisted(() => ({ availability: vi.fn(), readPool: vi.fn(), readTheme: vi.fn() }));

vi.mock("../../db", () => ({ db: {} }));
vi.mock("../decks/availability-query", () => ({ loadAvailability: m.availability }));
vi.mock("../decks/tuning-read", () => ({ readOwnedOracleIds: vi.fn(async () => new Set(["spare", "taken", "unowned-never"])) }));
vi.mock("../decks/price-query", () => ({ loadPrices: vi.fn(async () => new Map()), cheapestNow: () => 500 }));
vi.mock("../edhrec/support-read", () => ({ loadSupportMeta: vi.fn(async () => new Map()) }));
vi.mock("../precons/upgrade/load", () => ({ readPool: m.readPool, readGameChangers: vi.fn(async () => []), readThemeCards: m.readTheme }));
vi.mock("../precons/upgrade/inputs", () => ({
  assembleDeck: () => ({ prompt: [], entries: [] }),
  assemblePool: (rows: { oracleId: string }[], cents: Map<string, number | null>) => ({ prompt: [], entries: rows.map((r) => ({ oracleId: r.oracleId, cents: cents.get(r.oracleId) })) }),
  mergeLines: vi.fn(),
}));

import { loadSupportMeta } from "../edhrec/support-read";
import { commanderThemes, loadGuidedPool } from "./inputs";
import { strategiesCopy } from "../copy/strategies";

const LANDS = strategiesCopy.known["lands-matter"];

const deck = { deckName: "D", commanderIds: ["cmd"], lines: [] };
const row = (oracleId: string) => ({ oracleId });
const ids = (pool: { entries: { oracleId: string }[] }) => pool.entries.map((e) => e.oracleId);
const cents = (pool: { entries: { cents?: number | null }[] }) => pool.entries.map((e) => e.cents);

beforeEach(() => {
  vi.clearAllMocks();
  m.readTheme.mockResolvedValue([]);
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

  it("cap and budget modes keep every row, read claims excluding this deck, and price only a spare copy at $0", async () => {
    for (const mode of ["cap", "budget"] as const) {
      const { pool } = await loadGuidedPool("u", "deck-1", deck, 2, mode, "manapool");
      expect(ids(pool)).toEqual(["spare", "taken", "unowned"]);
      expect(cents(pool)).toEqual([0, 500, 500]);
    }
    expect(m.availability).toHaveBeenCalledWith("u", { oracleIds: ["spare", "taken", "unowned"], excludeDeckId: "deck-1" });
  });

  it("owned mode prices its spare copies at $0", async () => {
    const { pool } = await loadGuidedPool("u", "deck-1", deck, 2, "owned", "manapool");
    expect(cents(pool)).toEqual([0]);
  });

  it("cap and budget modes price every card as a buy when the claim read fails; owned mode fails with it", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    m.availability.mockRejectedValue(new Error("down"));
    const { pool } = await loadGuidedPool("u", "deck-1", deck, 2, "cap", "manapool");
    expect(cents(pool)).toEqual([500, 500, 500]);
    await expect(loadGuidedPool("u", "deck-1", deck, 2, "owned", "manapool")).rejects.toThrow("down");
  });

  it("a named theme adds the catalog's cards of that type, marks the support list's own, and owned mode still keeps spare copies only", async () => {
    const shark = (id: string) => ({ ...row(id), typeLine: "Creature — Shark", keywords: [], theme: true });
    m.readPool.mockResolvedValue([{ ...row("spare"), typeLine: "Creature — Shark", keywords: [] }, { ...row("taken"), typeLine: "Instant", keywords: [] }]);
    m.readTheme.mockResolvedValue([shark("catalog-spare"), shark("catalog-taken")]);
    m.availability.mockResolvedValue(new Map([["spare", { owned: 1, free: 1, soft: 0 }], ["catalog-spare", { owned: 1, free: 1, soft: 0 }], ["catalog-taken", { owned: 1, free: 0, soft: 0 }]]));
    const owned = await loadGuidedPool("u", "deck-1", deck, 2, "owned", "manapool", ["Shark"]);
    expect(ids(owned.pool)).toEqual(["spare", "catalog-spare"]);
    expect(m.readTheme).toHaveBeenCalledWith(["cmd"], [], [], ["Shark"], true, expect.any(Array), "u");
    const cap = await loadGuidedPool("u", "deck-1", deck, 3, "cap", "manapool", ["Shark"]);
    expect(ids(cap.pool)).toEqual(["spare", "taken", "catalog-spare", "catalog-taken"]);
    expect(m.readTheme).toHaveBeenLastCalledWith(["cmd"], [], [], ["Shark"], false, expect.any(Array), null);
  });

  it("no named theme reads no theme cards", async () => {
    await loadGuidedPool("u", "deck-1", deck, 2, "cap", "manapool");
    expect(m.readTheme).not.toHaveBeenCalled();
  });
});

describe("commanderThemes", () => {
  const lines = [{ oracleId: "cmd", isCommander: true, typeLine: "Legendary Creature — Elf Druid" }, { oracleId: "x", isCommander: false, typeLine: "Creature — Goblin" }] as never;
  beforeEach(() => vi.mocked(loadSupportMeta).mockResolvedValue(new Map([["cmd", { tags: [
    { slug: "lands-matter", label: LANDS.label, count: 14 }, { slug: "charge-counters", label: "Charge Counters", count: 5 },
  ] }]]) as never));

  it("finds the commander's own tags and its creature type, worded by us, and nothing else", async () => {
    expect(await commanderThemes(["cmd"], lines, ["charge-counters", "lands-matter", "elves", "goblins", "made-up", 7, null])).toEqual([
      { key: "charge-counters", label: "Charge Counters", blurb: "Build around Charge Counters." },
      { key: "lands-matter", label: LANDS.label, blurb: LANDS.blurb },
      { key: "elves", label: "Elves", blurb: "Play many Elves and reward each one." },
    ]);
  });

  it("reads nothing when no key was asked for", async () => {
    vi.mocked(loadSupportMeta).mockClear();
    expect(await commanderThemes(["cmd"], lines, [null, undefined])).toEqual([]);
    expect(loadSupportMeta).not.toHaveBeenCalled();
  });
});
