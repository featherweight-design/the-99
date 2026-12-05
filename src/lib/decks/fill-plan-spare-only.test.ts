import { beforeEach, describe, expect, it, vi } from "vitest";
import { envViewWith } from "@/test/env-view";

// `spareOnly` (guided build, Buy some and Budget): the owned pool drops a card whose every copy another
// deck holds, and nothing else of `pool: "sleeveable"` changes (the pool stays unmarked, buys still read).
const m = vi.hoisted(() => ({
  planFill: vi.fn(),
  loadAvailability: vi.fn(),
  topCards: vi.fn(),
}));

vi.mock("../../db", () => ({ db: {} }));
vi.mock("./suggestions-read", () => ({
  ownedColorLegalPool: vi.fn(async () => [
    { oracleId: "spare", name: "Spare", typeLine: "Artifact", oracleText: "", keywords: [], manaCost: null, layout: "normal", ownedQuantity: 1 },
    { oracleId: "taken", name: "Taken", typeLine: "Artifact", oracleText: "", keywords: [], manaCost: null, layout: "normal", ownedQuantity: 1 },
  ]),
  unownedTopCards: m.topCards,
}));
vi.mock("../edhrec/client", () => ({ getEdhrecData: vi.fn(async () => ({ data: { inclusionByName: {}, topCards: [] } })) }));
vi.mock("../staples/fill-staples", () => ({ gatherFillStaples: vi.fn(async () => []) }));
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
vi.mock("../discovery/price", () => ({ loadPrices: vi.fn(async () => new Map()) }));
vi.mock("../intake/fill-facts", () => ({ loadFillGate: vi.fn(async () => undefined), loadBudgetLeftCents: vi.fn(async () => 0) }));
vi.mock("./fill", async (importActual) => ({
  ...(await importActual<typeof import("./fill")>()),
  planFill: m.planFill,
}));

import { buildFillPlan } from "./fill-plan";

const commanders = [{ oracleId: "cmd", name: "C", colorIdentity: ["U"], manaCost: "{U}" }];
const run = (extra: { spareOnly?: boolean }) =>
  buildFillPlan("u", commanders, new Set(), { store: "manapool", selected: [], env: envViewWith({}), excludeDeckId: "deck-1", ...extra });
const poolIds = () => (m.planFill.mock.calls[0][0] as { oracleId: string }[]).map((c) => c.oracleId);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  m.planFill.mockReturnValue({ rows: [] });
  m.topCards.mockResolvedValue([]);
  m.loadAvailability.mockResolvedValue(new Map([
    ["spare", { owned: 1, free: 1, soft: 0 }],
    ["taken", { owned: 1, free: 0, soft: 0 }],
  ]));
});

describe("buildFillPlan spareOnly", () => {
  it("drops an owned card with no free copy and asks about the pool excluding this deck", async () => {
    await run({ spareOnly: true });
    expect(poolIds()).toEqual(["spare"]);
    expect(m.loadAvailability).toHaveBeenCalledWith("u", expect.objectContaining({ excludeDeckId: "deck-1", oracleIds: ["spare", "taken"] }));
    expect(m.planFill.mock.calls[0][1].pool).toBeUndefined();
  });

  it("leaves the pool whole without it", async () => {
    await run({});
    expect(poolIds()).toEqual(["spare", "taken"]);
    expect(m.loadAvailability).not.toHaveBeenCalled();
  });

  it("degrades to the whole pool when the claim read fails", async () => {
    m.loadAvailability.mockRejectedValue(new Error("down"));
    await run({ spareOnly: true });
    expect(poolIds()).toEqual(["spare", "taken"]);
  });
});
