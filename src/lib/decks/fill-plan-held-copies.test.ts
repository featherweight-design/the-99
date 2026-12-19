import { beforeEach, describe, expect, it, vi } from "vitest";
import { envViewWith } from "@/test/env-view";

// The held-copy rule (`docs/agents/held-copies.md`) on every fill: the owned pool drops a card whose every copy
// another deck holds (H1), and nothing else of `pool: "sleeveable"` changes (the pool stays unmarked, buys still
// read). The card comes back only as a buy, and only when a new copy costs $12 or less (H2).
const m = vi.hoisted(() => ({
  planFill: vi.fn(),
  loadAvailability: vi.fn(),
  topCards: vi.fn(),
  staples: vi.fn(),
  loadPrices: vi.fn(),
}));

vi.mock("../../db", () => ({ db: {} }));
vi.mock("./suggestions-read", () => ({
  ownedColorLegalPool: vi.fn(async () => [
    { oracleId: "spare", name: "Spare", typeLine: "Artifact", oracleText: "", keywords: [], manaCost: null, layout: "normal", ownedQuantity: 1 },
    { oracleId: "taken", name: "Taken", typeLine: "Artifact", oracleText: "", keywords: [], manaCost: null, layout: "normal", ownedQuantity: 1 },
    { oracleId: "tithe", name: "Tithe", typeLine: "Enchantment", oracleText: "", keywords: [], manaCost: null, layout: "normal", ownedQuantity: 1 },
  ]),
  unownedTopCards: m.topCards,
}));
vi.mock("../edhrec/client", () => ({ getEdhrecData: vi.fn(async () => ({ data: { inclusionByName: {}, topCards: [] } })) }));
vi.mock("../staples/fill-staples", () => ({ gatherFillStaples: m.staples }));
vi.mock("./catalog-basics", () => ({ loadCatalogBasics: vi.fn(async () => []) }));
vi.mock("../../app/commanders/[slug]/synergy-read", () => ({ readSynergyCards: vi.fn(async () => []) }));
vi.mock("../profile/load", () => ({ loadSkeletonForCommanders: vi.fn(async () => ({ skeleton: null })) }));
vi.mock("./wincon", () => ({ loadWinconSets: async () => [] }));
vi.mock("../edhrec/build-support", async (importActual) => {
  const actual = await importActual<typeof import("../edhrec/build-support")>();
  return { ...actual, readBuild: (args: Parameters<typeof actual.readBuild>[0]) => actual.readBuild(args, vi.fn(async () => null)) };
});
vi.mock("../labels/read", () => ({ readLabelRoleSets: vi.fn(async () => new Map()) }));
vi.mock("./availability-query", () => ({ loadAvailability: m.loadAvailability }));
vi.mock("../discovery/price", () => ({ loadPrices: m.loadPrices }));
vi.mock("../intake/fill-facts", () => ({ loadFillGate: vi.fn(async () => undefined), loadBudgetLeftCents: vi.fn(async () => 0) }));
vi.mock("./fill", async (importActual) => ({
  ...(await importActual<typeof import("./fill")>()),
  planFill: m.planFill,
}));

import { buildFillPlan } from "./fill-plan";

const commanders = [{ oracleId: "cmd", name: "C", colorIdentity: ["U"], manaCost: "{U}" }];
const run = (extra: { failClosed?: boolean } = {}) =>
  buildFillPlan("u", commanders, new Set(), { store: "manapool", selected: [], env: envViewWith({}), excludeDeckId: "deck-1", ...extra });
const ids = (rows: { oracleId: string }[]) => rows.map((c) => c.oracleId);
const poolIds = () => ids(m.planFill.mock.calls[0][0] as { oracleId: string }[]);
const stapleIds = () => ids(m.planFill.mock.calls[0][1].staples as { oracleId: string }[]);
const card = (oracleId: string, owned = false) => ({
  oracleId, name: oracleId, typeLine: "Artifact", oracleText: "", keywords: [], manaCost: null, layout: "normal",
  owned, ownedQuantity: owned ? 1 : 0, inclusionPct: null,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  m.planFill.mockReturnValue({ rows: [] });
  m.topCards.mockResolvedValue([]);
  m.staples.mockResolvedValue([]);
  m.loadPrices.mockResolvedValue(new Map([
    ["taken", { liveCents: 150 }], ["tithe", { liveCents: 5200 }], ["fresh", { liveCents: 5200 }],
  ]));
  m.loadAvailability.mockResolvedValue(new Map([
    ["spare", { owned: 1, free: 1, soft: 0 }],
    ["taken", { owned: 1, free: 0, soft: 0 }],
    ["tithe", { owned: 1, free: 0, soft: 0 }],
  ]));
});

describe("buildFillPlan held copies (H1)", () => {
  it("drops an owned card with no free copy on a plain fill, asking about the pool excluding this deck", async () => {
    await run();
    expect(poolIds()).toEqual(["spare"]);
    expect(m.loadAvailability).toHaveBeenCalledWith("u", expect.objectContaining({ excludeDeckId: "deck-1", oracleIds: ["spare", "taken", "tithe"] }));
    expect(m.planFill.mock.calls[0][1].pool).toBeUndefined();
  });

  it("degrades to the whole pool when the claim read fails", async () => {
    m.loadAvailability.mockRejectedValue(new Error("down"));
    await run();
    expect(poolIds()).toEqual(["spare", "taken", "tithe"]);
  });

  it("fails closed under own-only when the claim read fails", async () => {
    m.loadAvailability.mockRejectedValue(new Error("down"));
    await expect(run({ failClosed: true })).rejects.toThrow("down");
  });
});

describe("buildFillPlan held copies come back as buys under the ceiling (H2)", () => {
  it("asks for the top cards without the held ones, so they return as unowned", async () => {
    await run();
    expect([...m.topCards.mock.calls[0][2]]).toEqual(["spare"]);
  });

  it("offers a held top card at or under $12 as a buy and leaves out one over it", async () => {
    m.topCards.mockResolvedValue([card("taken"), card("tithe")]);
    await run();
    const candidates = m.planFill.mock.calls[0][0] as { oracleId: string; owned: boolean }[];
    expect(ids(candidates)).toEqual(["spare", "taken"]);
    expect(candidates.find((c) => c.oracleId === "taken")?.owned).toBe(false);
    expect(m.loadPrices).toHaveBeenCalledWith(["taken", "tithe"], "manapool");
  });

  it("never holds a card nobody owns to the ceiling", async () => {
    m.topCards.mockResolvedValue([card("fresh")]);
    await run();
    expect(poolIds()).toEqual(["spare", "fresh"]);
    expect(m.loadPrices).not.toHaveBeenCalled();
  });

  it("leaves out an unpriced held card, and every held card when the price read fails", async () => {
    m.topCards.mockResolvedValue([card("taken"), card("fresh")]);
    m.loadPrices.mockResolvedValue(new Map());
    await run();
    expect(poolIds()).toEqual(["spare", "fresh"]);
    m.planFill.mockClear();
    m.loadPrices.mockRejectedValue(new Error("down"));
    await run();
    expect(poolIds()).toEqual(["spare", "fresh"]);
  });

  it("holds a held staple read from the catalog to the same ceiling", async () => {
    m.staples.mockResolvedValue([card("spare", true), card("taken"), card("tithe"), card("fresh")]);
    await run();
    expect(stapleIds()).toEqual(["spare", "taken", "fresh"]);
  });
});
