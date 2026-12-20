import { beforeEach, describe, expect, it, vi } from "vitest";

const finish = vi.fn(async (..._a: unknown[]) => true);
const start = vi.fn(async (..._a: unknown[]) => ({ kind: "started", runId: "run", callId: "call" }));
vi.mock("../../../db", () => ({
  db: { select: () => ({ from: () => ({ where: async () => [{ oracleId: "fill1", quantity: 1, auto: true }, { oracleId: "mine", quantity: 1, auto: false }, { oracleId: "cmdr", quantity: 1, auto: false }] }) }) },
}));
vi.mock("../store", () => ({ reapGuided: vi.fn(async () => undefined), startGuided: (...a: unknown[]) => start(...a), finishGuided: (...a: unknown[]) => finish(...a) }));
vi.mock("../inputs", () => ({
  loadGuidedDeck: async () => ({ deckName: "C", commanderIds: ["cmdr"], lines: [
    { oracleId: "cmdr", name: "Cmdr", manaCost: "{G}", typeLine: "Legendary Creature", oracleText: null, keywords: [], cmc: 1, commanderLegal: true, quantity: 1, isCommander: true, colorIdentity: ["G"] },
  ] }),
  guidedStrategies: async () => [{ key: "elves", label: "Elves", blurb: "Go wide.", backingIds: [], backing: [] }],
}));
const poolLoad = vi.fn();
vi.mock("./pool-load", () => ({ loadDraftPool: (...a: unknown[]) => poolLoad(...a) }));
vi.mock("../../decks/catalog-basics", () => ({ loadCatalogBasics: async () => [{ oracleId: "forest", name: "Forest" }] }));
vi.mock("../../stores/preference", () => ({ readerStoreForPage: async () => "tcgplayer" }));
vi.mock("../../decks/revalidate-claims", () => ({ revalidateClaims: vi.fn() }));
vi.mock("../../cards/tagged-text", () => ({ resolveTaggedText: async (t: string) => ({ text: t, body: t }) }));

import type { DraftPoolCard } from "./pool";
import { beginGuidedV2, fillToBody, type CriticCall, type DraftCall } from "./run";

const card = (i: number, over: Partial<DraftPoolCard> = {}): DraftPoolCard => ({
  oracleId: `o${i}`, name: `Card ${i}`, manaCost: "{1}{G}", typeLine: "Creature", oracleText: null, cmc: 2, roles: [], inclusion: null,
  gameChanger: false, fastMana: false, theme: false, land: false, source: "buy", cents: 100, keep: false, inDeck: false, ...over,
});
const usage = { inputTokens: 1000, outputTokens: 500, cacheReadTokens: 0, cacheWriteTokens: 0 };
const picks = { strategyKey: "elves", bracket: 2 as const, poolMode: "cap" as const, budgetCents: null, kept: [], direction: "go wide" };

describe("fillToBody", () => {
  const card = (oracleId: string, quantity: number, land = false) => ({ oracleId, quantity, land, role: land ? "land" : "ramp", reason: null });

  it("tops a short draft up to the body on the basic it runs most of, so no fill card stays in the gap", () => {
    const out = fillToBody([card("x", 1), card("island", 3, true), card("swamp", 5, true)], 11, new Set(["island", "swamp"]));
    expect(out.find((c) => c.oracleId === "swamp")?.quantity).toBe(7);
    expect(out.reduce((n, c) => n + c.quantity, 0)).toBe(11);
  });

  it("never tops up a basic whose deck row stays, since the apply leaves that row as it is", () => {
    const out = fillToBody([card("x", 1), card("island", 3, true), card("swamp", 5, true)], 11, new Set(["island", "swamp"]), new Set(["swamp"]));
    expect(out.find((c) => c.oracleId === "island")?.quantity).toBe(5);
    expect(out.find((c) => c.oracleId === "swamp")?.quantity).toBe(5);
  });

  it("leaves a full draft, or one with no basic, as it is", () => {
    const full = [card("x", 1), card("swamp", 9, true)];
    expect(fillToBody(full, 10, new Set(["swamp"]))).toBe(full);
    const none = [card("x", 1)];
    expect(fillToBody(none, 10, new Set(["swamp"]))).toBe(none);
  });
});

describe("beginGuidedV2", () => {
  beforeEach(() => { finish.mockClear(); start.mockClear(); poolLoad.mockReset(); });

  it("pins the player's own cards, drafts, takes the critic's swap, builds the lands and stores the whole body", async () => {
    poolLoad.mockResolvedValue([card(1), card(2), card(3), card(4, { land: true, typeLine: "Land", manaCost: null })]);
    const draftCall: DraftCall = async () => ({ ok: true, usage, value: { cards: [{ n: 1, role: "engine", reason: "r" }, { n: 2, role: "ramp", reason: "r" }], winCons: [2], plan: ["a", "b", "c"] } });
    const criticCall: CriticCall = async () => ({ ok: true, usage, value: { swaps: [{ out: 1, in: 3, reason: "better" }] } });
    const begun = await beginGuidedV2("u", "d", picks, [], {} as NodeJS.ProcessEnv, { draftCall, criticCall });
    expect(begun.ok).toBe(true);
    if (!begun.ok) return;
    expect(poolLoad.mock.calls[0][3]).toMatchObject({ pinned: new Set(["mine"]) });
    expect(start.mock.calls[0][2]).toMatchObject({ draft: { startDeck: [{ oracleId: "fill1", quantity: 1, auto: true }, { oracleId: "mine", quantity: 1, auto: false }] } });
    const report = await begun.run();
    expect(report.applied).toEqual([{ out: "Card 1", in: "Card 3", reason: "better" }]);
    const write = finish.mock.calls[0][1] as { status: string; calls: number; draft: { oracleId: string; quantity: number }[] };
    expect(write).toMatchObject({ status: "done", calls: 2 });
    const ids = write.draft.map((d) => d.oracleId);
    expect(ids.slice(0, 2)).toEqual(["o3", "o2"]);
    expect(ids).toContain("forest");
    // The tiny pool drafts far short of the body: basics take the rest, so no fill card is left in the gap.
    expect(write.draft.reduce((n, d) => n + d.quantity, 0)).toBe(99);
    expect(finish.mock.calls[0][2]).toHaveLength(2);
  });

  it("fails the run, billing what came back, when the draft call fails; refuses an empty pool before reserving", async () => {
    poolLoad.mockResolvedValue([card(1)]);
    const begun = await beginGuidedV2("u", "d", picks, [], {} as NodeJS.ProcessEnv, { draftCall: async () => ({ ok: false, errorClass: "timeout", usage }) });
    if (!begun.ok) throw new Error("not begun");
    expect((await begun.run()).failed).toBe("timeout");
    expect(finish.mock.calls[0][1]).toEqual({ status: "failed", errorClass: "timeout" });
    poolLoad.mockResolvedValue([]);
    start.mockClear();
    expect(await beginGuidedV2("u", "d", picks, [], {} as NodeJS.ProcessEnv)).toEqual({ ok: false, reason: "noPool" });
    expect(start).not.toHaveBeenCalled();
  });
});
