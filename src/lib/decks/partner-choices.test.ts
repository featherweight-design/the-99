// The New deck screen's partner list: the player's own first, then the ones to buy, each only where the two cards pair.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ mine: vi.fn(), sources: vi.fn(), prices: vi.fn(), rows: [] as unknown[][], printings: vi.fn(), capture: vi.fn(), claims: vi.fn() }));
vi.mock("../../db", () => {
  const chain = (): unknown => {
    const c: Record<string, unknown> = {};
    for (const k of ["from", "innerJoin", "where", "groupBy", "orderBy"]) c[k] = () => c;
    c.then = (ok: (v: unknown) => unknown) => ok(m.rows.shift());
    return c;
  };
  return { db: { select: chain, selectDistinctOn: chain } };
});
vi.mock("../sentry/capture", () => ({ captureServerError: m.capture }));
vi.mock("../stores/preference", () => ({ readerStoreForPage: async () => "manapool" }));
vi.mock("../commander-change/partner-add", () => ({ partnerSources: m.sources }));
vi.mock("./availability-query", () => ({ loadAvailability: m.claims }));
vi.mock("../collection/owned-printings", () => ({ resolveOwnedPrintings: m.printings }));
vi.mock("./price-query", () => ({ loadPrices: m.prices }));
vi.mock("./read", async (importOriginal) => ({ ...(await importOriginal<typeof import("./read")>()), listOwnedLegalCommanders: m.mine }));

const { loadPartnerChoices } = await import("./partner-choices");

const TYMNA = { oracleId: "tymna", name: "Tymna the Weaver", typeLine: "Legendary Creature", oracleText: "Partner" };
const card = (oracleId: string, oracleText = "Partner", colorIdentity = ["G"]) => ({ oracleId, name: oracleId, colorIdentity, imageUri: null, oracleText, typeLine: "Legendary Creature" });
const source = (id: string, deckCount: number) => ({ ids: ["tymna", id], deckCount, hasPairRow: deckCount > 0 });

beforeEach(() => {
  m.mine.mockReset().mockResolvedValue([{ ...card("thrasios"), poolCount: 9 }, { ...card("sai", "Flying"), poolCount: 1 }]);
  m.sources.mockReset().mockResolvedValue([source("thrasios", 900), source("tana", 5), source("kraum", 400), source("odd", 9)]);
  m.prices.mockReset().mockResolvedValue({ prices: new Map([["kraum", { cents: 120 }]]), newestAsOf: null });
  m.claims.mockReset().mockResolvedValue(new Map());
  m.rows = [[{ identity: ["G"], n: 3 }, { identity: ["U"], n: 4 }, { identity: [], n: 2 }], [card("tana"), card("kraum", "Partner", ["U"]), card("odd", "Flying")]];
});

describe("loadPartnerChoices", () => {
  it("reads nothing for a commander that cannot pair", async () => {
    expect(await loadPartnerChoices("u", { ...TYMNA, oracleText: "Lifelink" })).toBeNull();
    expect(m.mine).not.toHaveBeenCalled();
  });

  it("splits the player's own from the ones to buy, the most played pair first", async () => {
    const out = (await loadPartnerChoices("u", TYMNA))!;
    expect(out.yours.map((c) => c.oracleId)).toEqual(["thrasios"]);
    // `odd` has a pair row but no Partner of its own: `createDeck` would refuse it.
    expect(out.toBuy.map((c) => [c.oracleId, c.poolCount])).toEqual([["kraum", 6], ["tana", 5]]);
    expect(out.toBuy[0].price).toEqual({ cents: 120 });
    expect(out.toBuy[1].price).toBeNull();
  });

  it("carries the claims of a partner other decks hold every copy of, and only those", async () => {
    const claim = { owned: 1, hard: 1, soft: 0, free: 0, claims: [] };
    m.claims.mockResolvedValue(new Map([["thrasios", claim]]));
    expect((await loadPartnerChoices("u", TYMNA))!.yours[0].held).toBe(claim);
    expect(m.claims).toHaveBeenCalledWith("u", { oracleIds: ["thrasios"] });
  });

  it("draws no mark for a spare copy, or when the claims cannot be read", async () => {
    const rows = [...m.rows];
    m.claims.mockResolvedValue(new Map([["thrasios", { owned: 2, hard: 1, soft: 0, free: 1, claims: [] }]]));
    expect((await loadPartnerChoices("u", TYMNA))!.yours[0].held).toBeNull();
    m.rows = rows;
    m.claims.mockRejectedValue(new Error("down"));
    expect((await loadPartnerChoices("u", TYMNA))!.yours.map((c) => [c.oracleId, c.held])).toEqual([["thrasios", null]]);
    expect(m.capture).toHaveBeenCalledWith("deck.partner-claims", expect.any(Error));
  });

  it("keeps the partners when the prices cannot be read", async () => {
    m.prices.mockRejectedValue(new Error("down"));
    const out = (await loadPartnerChoices("u", TYMNA))!;
    expect(out.toBuy.map((c) => c.price)).toEqual([null, null]);
    expect(m.capture).toHaveBeenCalledWith("deck.partner-prices", expect.any(Error));
  });

  it("offers a commander that chooses a Background the Backgrounds, the player's own in their printing", async () => {
    const bg = (id: string, ci: string[]) => ({ ...card(id, "", ci), typeLine: "Legendary Enchantment — Background" });
    m.sources.mockResolvedValue([source("cultist", 0), source("raised", 0)]);
    m.printings.mockResolvedValue(new Map([["cultist", { printedName: null, imageUri: "mine.jpg" }]]));
    m.rows = [[{ identity: ["B"], n: 3 }, { identity: [], n: 2 }], [bg("cultist", ["B"])], [bg("raised", ["G"])]];
    const out = (await loadPartnerChoices("u", { ...TYMNA, oracleText: "Choose a Background (You can have a Background as a second commander.)" }))!;
    expect(out.ability).toEqual({ kind: "chooseBackground" });
    expect(out.yours.map((c) => [c.oracleId, c.imageUri, c.poolCount])).toEqual([["cultist", "mine.jpg", 4]]);
    expect(out.toBuy.map((c) => c.oracleId)).toEqual(["raised"]);
  });
});
