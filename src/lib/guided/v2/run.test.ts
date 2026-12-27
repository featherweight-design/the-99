import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WordsChip } from "../../words/rules";

const finish = vi.fn(async (..._a: unknown[]) => true);
const start = vi.fn(async (..._a: unknown[]) => ({ kind: "started", runId: "run", callId: "call" }));
vi.mock("../../../db", () => ({
  db: { select: () => ({ from: () => ({ where: async () => [{ oracleId: "fill1", quantity: 1, auto: true }, { oracleId: "mine", quantity: 1, auto: false }, { oracleId: "cmdr", quantity: 1, auto: false }] }) }) },
}));
const stage = vi.fn(async (..._a: unknown[]) => undefined);
vi.mock("../store", () => ({ reapGuided: vi.fn(async () => undefined), startGuided: (...a: unknown[]) => start(...a), finishGuided: (...a: unknown[]) => finish(...a), setGuidedStage: (...a: unknown[]) => stage(...a) }));
vi.mock("../inputs", () => ({
  loadGuidedDeck: async () => ({ deckName: "C", commanderIds: ["cmdr"], lines: [
    { oracleId: "cmdr", name: "Cmdr", manaCost: "{G}", typeLine: "Legendary Creature", oracleText: null, keywords: [], cmc: 1, commanderLegal: true, quantity: 1, isCommander: true, colorIdentity: ["G"] },
  ] }),
  guidedStrategies: async () => [{ key: "elves", label: "Elves", blurb: "Go wide.", backingIds: [], backing: [] }],
  commanderThemes: async (_ids: string[], _lines: unknown, keys: unknown[]) => keys.filter((k) => k === "lands-matter").map((key) => ({ key, label: LANDS.label, blurb: LANDS.blurb })),
}));
const poolLoad = vi.fn();
vi.mock("./pool-load", () => ({ loadDraftPool: (...a: unknown[]) => poolLoad(...a) }));
vi.mock("../../decks/catalog-basics", () => ({ loadCatalogBasics: async () => [{ oracleId: "forest", name: "Forest" }] }));
const liveCall = vi.fn();
vi.mock("../../model/client", () => ({ callModel: (...a: unknown[]) => liveCall(...a) }));
vi.mock("../../stores/preference", () => ({ readerStoreForPage: async () => "tcgplayer" }));
vi.mock("../../decks/revalidate-claims", () => ({ revalidateClaims: vi.fn() }));
vi.mock("../../cards/tagged-text", () => ({ resolveTaggedText: async (t: string) => ({ text: t, body: t }) }));

import type { DraftPoolCard } from "./pool";
import { beginGuidedV2, dropCodeAdded, piecesToBan, protectionAdds, rankedReply, steerRead, topUpFree, type CombosOf, type CriticCall, type DraftCall, type ReadCall } from "./run";
import { strategiesCopy } from "../../copy/strategies";

const LANDS = strategiesCopy.known["lands-matter"];

const card = (i: number, over: Partial<DraftPoolCard> = {}): DraftPoolCard => ({
  oracleId: `o${i}`, name: `Card ${i}`, manaCost: "{1}{G}", typeLine: "Creature", oracleText: null, cmc: 2, roles: [], inclusion: null,
  gameChanger: false, fastMana: false, theme: false, land: false, source: "buy", cents: 100, keep: false, inDeck: false, ...over,
});
const usage = { inputTokens: 1000, outputTokens: 500, cacheReadTokens: 0, cacheWriteTokens: 0 };
const noCombos: CombosOf = async () => [];
const noFlags = async () => new Map<string, { name: string; gameChanger: boolean; fastMana: boolean; extraTurn: boolean }>();
const readCall: ReadCall = async () => ({ ok: true, usage, value: { themes: [{ label: "Elves", key: null, cardWord: "Elf", target: 20, why: "w" }], notes: ["n"] } });
const picks = { strategyKey: "elves", bracket: 2 as const, poolMode: "cap" as const, budgetCents: null, kept: [], direction: "go wide" };

describe("topUpFree", () => {
  const card = (oracleId: string, quantity = 1, land = false) => ({ oracleId, quantity, land, role: land ? "land" : "ramp", reason: null });
  const free = (oracleId: string, over: Partial<DraftPoolCard> = {}): DraftPoolCard => ({
    oracleId, name: oracleId, manaCost: "{1}", typeLine: "Creature", oracleText: null, cmc: 1, roles: ["draw"], inclusion: 10,
    gameChanger: false, fastMana: false, theme: false, land: false, source: "spare", inDeck: false, cents: 0, keep: false, ...over,
  });

  it("tops a short draft up with the pool's free spells it did not take, best ranked first", () => {
    const pool = [free("drafted"), free("dear", { cents: 900, source: "buy" }), free("land", { land: true }), free("a"), free("b"), free("c")];
    const out = topUpFree([card("drafted"), card("forest", 6, true)], 9, pool, []);
    expect(out.map((c) => c.oracleId)).toEqual(["drafted", "forest", "a", "b"]);
    // Code's own adds carry no model reason: Ready gives them their own line by this mark.
    expect(out.slice(2).every((c) => c.by === "topUp")).toBe(true);
    expect(out[0]!.by).toBeUndefined();
  });

  it("counts a pinned stack at its deck quantity, so the gap is what the apply will really have", () => {
    const out = topUpFree([card("rats"), card("forest", 5, true)], 11, [free("a"), free("b"), free("c")], [{ oracleId: "rats", quantity: 4, auto: false }]);
    expect(out.map((c) => c.oracleId)).toEqual(["rats", "forest", "a", "b"]);
  });

  it("leaves a full draft as it is, and keeps what free cards cannot cover for the fill", () => {
    const full = [card("x"), card("forest", 9, true)];
    expect(topUpFree(full, 10, [free("a")], [])).toBe(full);
    expect(topUpFree([card("x")], 10, [free("a")], [])).toHaveLength(2);
  });
});

describe("combo breaking", () => {
  it("takes the piece shared by the most combos, ties to the lowest ranked, and skips ineligible pieces", () => {
    const combos = [["a", "b"], ["b", "c"], ["d", "e"]];
    expect(piecesToBan(combos, ["a", "b", "c", "d", "e"], () => true)).toEqual(["b", "e"]);
    expect(piecesToBan(combos, ["a", "b", "c", "d", "e"], (id) => id !== "b")).toEqual(["e", "c", "a"]);
    expect(piecesToBan([["cmd", "keep"]], ["cmd", "keep"], () => false)).toEqual([]);
  });

  it("drops only code-added pieces, moving a lost land to the largest basic row", () => {
    const row = (oracleId: string, quantity = 1, land = false, role: string | null = land ? "land" : "ramp") => ({ oracleId, quantity, land, role, reason: null });
    const draft = [row("pick"), row("topup"), row("utility", 1, true), row("island", 6, true), row("swamp", 9, true)];
    const picked = new Set(["pick"]);
    const out = dropCodeAdded(draft, [["pick", "topup"], ["pick", "utility"]], picked, new Set());
    expect(out.map((d) => d.oracleId)).toEqual(["pick", "island", "swamp"]);
    expect(out.find((d) => d.oracleId === "swamp")?.quantity).toBe(10);
    expect(dropCodeAdded(draft, [["pick", "cmd"]], picked, new Set(["cmd"]))).toBe(draft);
  });
});

describe("beginGuidedV2", () => {
  beforeEach(() => { finish.mockClear(); start.mockClear(); stage.mockClear(); poolLoad.mockReset(); });

  it("pins the player's own cards, drafts, takes the critic's swap, builds the lands and stores the whole body", async () => {
    poolLoad.mockResolvedValue([card(1), card(2), card(3), card(4, { land: true, typeLine: "Land", manaCost: null })]);
    const prompts: { system: string }[] = [];
    const draftCall: DraftCall = async (req) => { prompts.push(req); return { ok: true, usage, value: { cards: [{ n: 1, role: "engine", reason: "r" }, { n: 2, role: "ramp", reason: "r" }], winCons: [2], plan: ["a", "b", "c"] } }; };
    const criticCall: CriticCall = async () => ({ ok: true, usage, value: { swaps: [{ out: 1, in: 3, reason: "better" }] } });
    const begun = await beginGuidedV2("u", "d", picks, [], {} as NodeJS.ProcessEnv, { draftCall, criticCall, readCall, combosOf: noCombos });
    expect(begun.ok).toBe(true);
    if (!begun.ok) return;
    // The pool loads inside the run, after the row is reserved: the press hands off to the wait at once.
    expect(poolLoad).not.toHaveBeenCalled();
    expect(start.mock.calls[0][2]).toMatchObject({ draft: { startDeck: [{ oracleId: "fill1", quantity: 1, auto: true }, { oracleId: "mine", quantity: 1, auto: false }] } });
    const report = await begun.run();
    expect(poolLoad.mock.calls[0][3]).toMatchObject({ pinned: new Set(["mine"]) });
    // The shipped run is trimmed for cost (V2_TRIM): key-role sentences and no reason elsewhere, the full pool.
    expect(poolLoad.mock.calls[0][3]).not.toHaveProperty("poolMax", expect.anything());
    expect(prompts[0].system).toContain("one complete sentence, at most 25 words");
    expect(prompts[0].system).toContain('give "reason": ""');
    expect(prompts[0].system).not.toContain("at most 12 words");
    expect(report.applied).toEqual([{ out: "Card 1", in: "Card 3", reason: "better" }]);
    const write = finish.mock.calls[0][1] as { status: string; calls: number; draft: { oracleId: string; quantity: number }[] };
    expect(write).toMatchObject({ status: "done", calls: 2 });
    const ids = write.draft.map((d) => d.oracleId);
    expect(ids.slice(0, 2)).toEqual(["o3", "o2"]);
    expect(ids).toContain("forest");
    expect(write.draft.reduce((n, d) => n + d.quantity, 0)).toBe(2 + report.checked!.landsToAdd);
    // The read, the draft and the critic are all billed; the read reached the report.
    expect(finish.mock.calls[0][2]).toHaveLength(3);
    // The shipped draft runs at low effort (V2_TRIM), billed as such.
    expect(finish.mock.calls[0][2]).toContainEqual(expect.objectContaining({ step: "draft", effort: "low" }));
    expect(report.read).toEqual({ themes: [{ label: "Elves", key: null, cardWord: "Elf", target: 20, why: "w" }], notes: ["n"], notesShort: [null], wins: [], uncast: false, freeKinds: [], protect: false });
    // Guided v2 costs 3 credits, reserved with the row.
    expect(start.mock.calls[0][2]).toMatchObject({ units: 3 });
    // The wait's steps, in the run's order, each with what the step before it found.
    expect(stage.mock.calls.map((c) => c[1])).toEqual(["reading", "drafting", "checking", "lands", "saving"]);
    expect(stage.mock.calls[0][2]).toEqual({ candidates: 4, spare: 0 });
    expect(stage.mock.calls[1][2]).toEqual({ themes: ["Elves"] });
    expect(stage.mock.calls[3][2]).toEqual({ swaps: 1, combosBroken: 0 });
    // Ready's facts and themes ride the finish; the buys are marked on the stored body.
    const done = finish.mock.calls[0][1] as { facts: { criticSwaps: number; notes: string[]; combos: boolean; lands: { count: number } }; themes: unknown; draft: { oracleId: string; buy?: boolean }[] };
    expect(done.themes).toEqual([{ label: "Elves", key: null }]);
    expect(done.facts).toMatchObject({ criticSwaps: 1, notes: ["n"], combos: false });
    // No deck selected to take cards from: none stored.
    expect(done.facts).not.toHaveProperty("pullDecks");
    expect(done.facts.lands.count).toBe(report.checked!.landsToAdd);
    expect(done.draft.find((d) => d.oracleId === "o3")?.buy).toBe(true);
  });

  it("below bracket 4, takes out the lower-ranked piece of a two-card combo and fills its slot from the ranked spares", async () => {
    poolLoad.mockResolvedValue([card(1), card(2), card(3), card(4)]);
    const draftCall: DraftCall = async () => ({ ok: true, usage, value: { cards: [1, 2, 3, 4].map((n) => ({ n, role: "engine", reason: "r" })), winCons: [2], plan: null } });
    let round = 0;
    const combosOf: CombosOf = async (ids) => (round++ === 0 && ids.includes("o1") && ids.includes("o2") ? [["o1", "o2"]] : []);
    const begun = await beginGuidedV2("u", "d", picks, [], {} as NodeJS.ProcessEnv, { draftCall, readCall: async () => ({ ok: false, errorClass: "timeout" }), combosOf, models: { draft: "m", critic: null } });
    if (!begun.ok) throw new Error("not begun");
    const report = await begun.run();
    // Card 2 is a named win condition and ranked lower: the bracket outranks it.
    expect(report.checked!.picks.map((p) => p.oracleId)).toEqual(["o1", "o3", "o4"]);
    expect(report.checked!.drops).toContainEqual({ name: "Card 2", rule: "combo" });
    expect(report.combosBroken).toBe(1);
    expect(report.read).toBeNull();
  });

  it("takes a strategy's card out of a combo only when nothing else can break it", async () => {
    // o1 is the player's own Keep, o2 the strategy's: the player's stays.
    poolLoad.mockResolvedValue([card(1, { keep: true }), card(2, { keep: true, strategy: true }), card(3)]);
    const draftCall: DraftCall = async () => ({ ok: true, usage, value: { cards: [1, 2, 3].map((n) => ({ n, role: "engine", reason: "r" })), winCons: [], plan: null } });
    const kept = async (combo: string[]) => {
      const combosOf: CombosOf = async (ids) => (combo.every((id) => ids.includes(id)) ? [combo] : []);
      const begun = await beginGuidedV2("u", "d", picks, [], {} as NodeJS.ProcessEnv, { draftCall, readCall, combosOf, models: { draft: "m", critic: null } });
      if (!begun.ok) throw new Error("not begun");
      return (await begun.run()).checked!.picks.map((p) => p.oracleId).sort();
    };
    expect(await kept(["o1", "o2"])).toEqual(["o1", "o3"]);
    expect(await kept(["o2", "o3"])).toEqual(["o1", "o2"]);
  });

  it("leaves a bracket 4 deck's combos alone", async () => {
    poolLoad.mockResolvedValue([card(1), card(2)]);
    const draftCall: DraftCall = async () => ({ ok: true, usage, value: { cards: [1, 2].map((n) => ({ n, role: "engine", reason: "r" })), winCons: [], plan: null } });
    const combosOf = vi.fn<CombosOf>(async () => [["o1", "o2"]]);
    const begun = await beginGuidedV2("u", "d", { ...picks, bracket: 4 }, [], {} as NodeJS.ProcessEnv, { draftCall, readCall, combosOf, reachFlags: noFlags, models: { draft: "m", critic: null } });
    if (!begun.ok) throw new Error("not begun");
    const report = await begun.run();
    // The pool's combos for the draft, the bracket read, its read of the finished deck and the facts' look: nothing is taken
    // out, the combo reaches High-Power, and Ready says a combo stays.
    expect(combosOf).toHaveBeenCalledTimes(4);
    expect(report.checked!.picks.map((p) => p.oracleId)).toEqual(["o1", "o2"]);
    expect(report.reach).toMatchObject({ target: 4, reached: true, heldBy: null, plays: 4, comboCards: [["Card 1", "Card 2"]] });
    expect((finish.mock.calls[0][1] as { facts: { combos: boolean } }).facts.combos).toBe(true);
  });

  it("adds the pool's best route when the draft leaves a bracket 4 deck short, and says when the player's cards held it back", async () => {
    const pool = [...[1, 2, 3, 4].map((i) => card(i)), ...[5, 6, 7, 8].map((i) => card(i, { gameChanger: true }))];
    poolLoad.mockResolvedValue(pool);
    const draftCall: DraftCall = async () => ({ ok: true, usage, value: { cards: [1, 2, 3, 4].map((n) => ({ n, role: "engine", reason: "r" })), winCons: [], plan: null } });
    const begun = await beginGuidedV2("u", "d", { ...picks, bracket: 4 }, [], {} as NodeJS.ProcessEnv, { draftCall, readCall, combosOf: noCombos, reachFlags: noFlags, models: { draft: "m", critic: null } });
    if (!begun.ok) throw new Error("not begun");
    const report = await begun.run();
    expect(report.reach).toMatchObject({ target: 4, reached: true, heldBy: null });
    expect(report.reachAdded).toEqual({ kind: "gameChangers", add: ["o5", "o6", "o7", "o8"] });
    expect(report.reach).toMatchObject({ plays: 4, extraTurns: [], fastMana: [], comboCards: [] });
    expect(report.checked!.picks.map((p) => p.oracleId)).toEqual(expect.arrayContaining(["o5", "o6", "o7", "o8"]));
    expect((finish.mock.calls[0][1] as { facts: { reach: unknown } }).facts.reach).toMatchObject({ target: 4, reached: true, heldBy: null });

    // Only cards the player owns, and none of them reaches: the deck stands and the miss is the player's limit.
    finish.mockClear();
    poolLoad.mockResolvedValue([1, 2, 3, 4].map((i) => card(i, { source: "spare", cents: 0 })));
    const owned = await beginGuidedV2("u", "d", { ...picks, bracket: 4, poolMode: "owned" }, [], {} as NodeJS.ProcessEnv, { draftCall, readCall, combosOf: noCombos, reachFlags: noFlags, models: { draft: "m", critic: null } });
    if (!owned.ok) throw new Error("not begun");
    expect((await owned.run()).reach).toMatchObject({ target: 4, reached: false, heldBy: "owned" });
  });

  it("counts a commander's marks, and never reaches Clash by completing a combo", async () => {
    const draftCall: DraftCall = async () => ({ ok: true, usage, value: { cards: [1, 2].map((n) => ({ n, role: "engine", reason: "r" })), winCons: [], plan: null } });
    const run = async (bracket: 3 | 4, combosOf: CombosOf, reachFlags = noFlags) => {
      finish.mockClear();
      const begun = await beginGuidedV2("u", "d", { ...picks, bracket }, [], {} as NodeJS.ProcessEnv, { draftCall, readCall, combosOf, reachFlags, models: { draft: "m", critic: null } });
      if (!begun.ok) throw new Error("not begun");
      return begun.run();
    };
    // Clash: the one game changer in the pool completes a combo with a drafted card, so the route is refused and the miss logged.
    poolLoad.mockResolvedValue([card(1), card(2), card(3, { gameChanger: true })]);
    const comboWithGc: CombosOf = async (ids) => (ids.includes("o3") && ids.includes("o1") ? [["o1", "o3"]] : []);
    const clash = await run(3, comboWithGc);
    expect(clash.reach).toMatchObject({ target: 3, reached: false, heldBy: null });
    expect(clash.checked!.picks.map((p) => p.oracleId)).not.toContain("o3");
    // A game-changer commander reaches Clash on its own: nothing is added.
    const gcCommander = async () => new Map([["cmdr", { name: "Cmdr", gameChanger: true, fastMana: false, extraTurn: false }]]);
    const own = await run(3, noCombos, gcCommander);
    expect(own.reach).toMatchObject({ target: 3, reached: true, heldBy: null });
    expect(own.reachAdded).toBeUndefined();
    // A budget that cannot pay for any route: the miss is the budget's.
    poolLoad.mockResolvedValue([card(1), card(2), ...[3, 4, 5, 6].map((i) => card(i, { gameChanger: true, cents: 9000 }))]);
    finish.mockClear();
    const tight = await beginGuidedV2("u", "d", { ...picks, bracket: 4, poolMode: "budget", budgetCents: 5000 }, [], {} as NodeJS.ProcessEnv, { draftCall, readCall, combosOf: noCombos, reachFlags: noFlags, models: { draft: "m", critic: null } });
    if (!tight.ok) throw new Error("not begun");
    expect((await tight.run()).reach).toMatchObject({ target: 4, reached: false, heldBy: "budget" });
    // Words explain a miss when the cards they ruled out would, added to the deck, have reached the bracket, or when they named sets.
    poolLoad.mockResolvedValue([card(1), card(2)]);
    const begin = (said: WordsChip[]) => beginGuidedV2("u", "d", { ...picks, bracket: 4, poolMode: "budget", budgetCents: 50000 }, said, {} as NodeJS.ProcessEnv, { draftCall, readCall, combosOf: noCombos, reachFlags: turnFlags, models: { draft: "m", critic: null } });
    const avoid = (id: string, name: string): WordsChip => ({ id: `card:${id}`, hard: true, label: `No ${name}`, rule: { kind: "avoid", oracleId: id, name } });
    const turnFlags = async (ids: readonly string[]) => new Map(ids.filter((id) => id.startsWith("xt")).map((id) => [id, { name: id, gameChanger: false, fastMana: false, extraTurn: true }]));
    const missWith = async (said: WordsChip[]) => { const b = await begin(said); if (!b.ok) throw new Error("not begun"); return (await b.run()).reach; };
    expect(await missWith([avoid("xt1", "Time Warp"), avoid("xt2", "Temporal Mastery")])).toMatchObject({ reached: false, heldBy: "words" });
    // One extra-turn card would not make it a 4, so that word does not explain the miss.
    expect(await missWith([avoid("xt1", "Time Warp")])).toMatchObject({ reached: false, heldBy: null, plays: 2 });
    expect(await missWith([{ id: "sets:dom", hard: true, label: "Only Dominaria sets", rule: { kind: "sets", setCodes: ["dom"], name: "Dominaria" } }])).toMatchObject({ reached: false, heldBy: "words" });
  });

  it("fails the run, billing what came back, when the draft call fails; fails an empty pool with nothing billed", async () => {
    poolLoad.mockResolvedValue([card(1)]);
    const begun = await beginGuidedV2("u", "d", picks, [], {} as NodeJS.ProcessEnv, { draftCall: async () => ({ ok: false, errorClass: "timeout", usage }), readCall, combosOf: noCombos });
    if (!begun.ok) throw new Error("not begun");
    expect((await begun.run()).failed).toBe("timeout");
    expect(finish.mock.calls[0][1]).toEqual({ status: "failed", errorClass: "timeout" });
    poolLoad.mockResolvedValue([]);
    finish.mockClear();
    const empty = await beginGuidedV2("u", "d", picks, [], {} as NodeJS.ProcessEnv, { readCall, combosOf: noCombos });
    if (!empty.ok) throw new Error("not begun");
    expect((await empty.run()).failed).toBe("no_pool");
    // Failed before any call: nothing billed, so the run's credits come back (`finishGuided` refunds a failed run).
    expect(finish.mock.calls[0][1]).toEqual({ status: "failed", errorClass: "no_pool" });
    expect(finish.mock.calls[0][2]).toEqual([]);
  });
});

describe("beginGuidedV2 themes beyond the offer", () => {
  beforeEach(() => { finish.mockClear(); start.mockClear(); stage.mockClear(); poolLoad.mockReset(); poolLoad.mockResolvedValue([card(1), card(2)]); });
  const env = {} as NodeJS.ProcessEnv;
  const models = { draft: "m", critic: null };
  const lands = { ...picks, strategyKey: "lands-matter", themes: [{ label: "Client words", key: "lands-matter" }, { label: "Elves", key: "elves" }] };
  const drafting = () => {
    const users: string[] = [];
    const draftCall: DraftCall = async (req) => { users.push(req.user); return { ok: true, usage, value: { cards: [{ n: 1, role: "engine", reason: "r" }], winCons: [], plan: null } }; };
    return { users, draftCall };
  };

  it("builds a whole-deck strategy in place of every theme, with an addition beside it, and stores both", async () => {
    // The loader keeps o1 and says why o2 is out.
    poolLoad.mockImplementation(async (...a: unknown[]) => {
      (a[3] as { onStrategyOut: (out: Map<string, string>) => void }).onStrategyOut(new Map([["o2", "price"]]));
      return [card(1, { keep: true }), card(3)];
    });
    const strategy = (id: string, kind: "build" | "add", cards: string[]) => ({ id, kind, name: `Named ${id}`, pitch: `${id} pitch.`, wins: `${id} wins.`, turns: "", early: "", catch: "", hingeOracleId: null, cards: cards.map((oracleId) => ({ oracleId, job: `job ${oracleId}` })) });
    const strategies = [strategy("deck", "build", ["o1"]), strategy("side", "add", ["o2"])];
    let user = "", critic = "";
    const draftCall: DraftCall = async (req) => { user = req.user; return { ok: true, usage, value: { cards: [{ n: 1, role: "engine", reason: "r" }], winCons: [1], plan: ["a", "b", "c"] } }; };
    const criticCall: CriticCall = async (req) => { critic = req.user; return { ok: true, usage, value: { swaps: [] } }; };
    const begun = await beginGuidedV2("u", "d", { ...picks, strategyKey: "plan", themes: [{ label: "Elves", key: "elves" }], strategies }, [], {} as NodeJS.ProcessEnv, { draftCall, criticCall, readCall, combosOf: noCombos });
    expect(begun.ok).toBe(true);
    if (!begun.ok) return;
    expect(start.mock.calls[0][2]).toMatchObject({ strategy: { key: "plan", label: "Named deck" }, strategies });
    await begun.run();
    expect(poolLoad.mock.calls[0][3]).toMatchObject({ strategies });
    expect(user).toContain("Named deck");
    expect(user).toContain("deck pitch. deck wins.");
    expect(user).toContain("- Card 1: job o1");
    expect(user).toContain("ADDED BESIDE IT: Named side.");
    expect(user).not.toContain("Elves");
    expect(critic).toContain("Named deck");
    expect(critic).toContain("Beside it: Named side.");
    expect(finish.mock.calls[0][1]).toMatchObject({ status: "done", themes: [{ label: "Named deck", key: null }] });
    // The wait counts the whole deck's cards, and again after the second look.
    expect(stage.mock.calls[0][2]).toMatchObject({ strategyCards: 1 });
    expect(stage.mock.calls[3][2]).toMatchObject({ strategyHeld: 1 });
    expect(finish.mock.calls[0][1]).toMatchObject({ facts: { strategyOut: { o2: "price" } } });
  });

  it("builds a strategy that needs Unlimited like High-Power, and says what took it past", async () => {
    const wipe = { id: "deck", kind: "build" as const, name: "Rocks", pitch: "p.", wins: "w.", turns: "", early: "", catch: "", hingeOracleId: null, cards: [{ oracleId: "o1", job: "j" }] };
    const build = async (pool: DraftPoolCard[]) => {
      finish.mockClear();
      poolLoad.mockResolvedValue(pool);
      const { users, draftCall } = drafting();
      const begun = await beginGuidedV2("u", "d", { ...picks, bracket: 5, strategyKey: "plan", strategies: [wipe] }, [], {} as NodeJS.ProcessEnv, { draftCall, readCall, combosOf: noCombos, reachFlags: noFlags, models });
      if (!begun.ok) throw new Error(begun.reason);
      await begun.run();
      return { user: users[0]!, facts: (finish.mock.calls[0][1] as { facts: { reach: Record<string, unknown> } }).facts };
    };
    const past = await build([card(1, { keep: true, strategy: true, landDenial: true }), card(3)]);
    expect(start.mock.calls[0][2]).toMatchObject({ bracketTarget: 5 });
    expect(poolLoad.mock.calls[0][3]).toMatchObject({ bracket: 4, strategyBracket: 5 });
    expect(past.user).toContain("BRACKET 4 (High-Power)");
    expect(past.user).toContain("go past this bracket on purpose");
    expect(past.facts.reach).toMatchObject({ target: 5, reached: true, heldBy: null, plays: 5, landDenial: ["Card 1"] });
    // Without them it isn't Unlimited, and Ready says so.
    const short = await build([card(1), card(3)]);
    expect(short.facts.reach).toMatchObject({ target: 5, reached: false, heldBy: "cap", plays: 2, landDenial: [] });
  });

  it("starts on the commander's own theme no card count offered, by our label, and still asks for it when the read fails", async () => {
    const { users, draftCall } = drafting();
    const begun = await beginGuidedV2("u", "d", lands, [], env, { draftCall, readCall: async () => ({ ok: false, errorClass: "timeout" }), combosOf: noCombos, models });
    if (!begun.ok) throw new Error("not begun");
    expect(start.mock.calls[0][2]).toMatchObject({ strategy: { key: "lands-matter", label: LANDS.label } });
    await begun.run();
    expect(stage.mock.calls[1][2]).toEqual({ themes: [LANDS.label, "Elves"] });
    expect(users[0]).toContain(`- ${LANDS.label}: a real share of the deck`);
    expect(users[0]).toContain("- Elves: a real share of the deck");
    expect(users[0]).not.toContain("Client words");
  });

  it("leads a retry, which sends the pick alone, with that theme before the read's", async () => {
    const { draftCall } = drafting();
    const begun = await beginGuidedV2("u", "d", { ...picks, strategyKey: "lands-matter" }, [], env, { draftCall, readCall, combosOf: noCombos, models });
    if (!begun.ok) throw new Error("not begun");
    await begun.run();
    expect(stage.mock.calls[1][2]).toEqual({ themes: [LANDS.label, "Elves"] });
  });

  it("names the run by the theme the player led with, though a later theme is the one with a key", async () => {
    const load = async () => ({ themes: [{ label: "Charge counters", key: null, cardWord: null, target: 8, why: "w" }], notes: [] });
    const led = (label: string) => ({ ...picks, strategyKey: "elves", themes: [{ label, key: null }, { label: "Elves", key: "elves" }] });
    await beginGuidedV2("u", "d", led("Charge counters"), [], env, { readCache: { load }, combosOf: noCombos, models });
    expect(start.mock.calls[0][2]).toMatchObject({ strategy: { key: "elves", label: "Charge counters" } });
    // A lead the read never named keeps the pick's own label: a label the page sends is never stored on its word.
    await beginGuidedV2("u", "d", led("Made up"), [], env, { readCache: { load }, combosOf: noCombos, models });
    expect(start.mock.calls[1][2]).toMatchObject({ strategy: { key: "elves", label: "Elves" } });
  });

  it("takes a plain theme only when the cached read names it, and makes no call to find out", async () => {
    const load = async () => ({ themes: [{ label: "Charge counters", key: null, cardWord: null, target: 8, why: "w" }], notes: [] });
    const plain = { ...picks, strategyKey: "label:Charge counters" };
    expect((await beginGuidedV2("u", "d", plain, [], env, { readCache: { load }, combosOf: noCombos, models })).ok).toBe(true);
    // Nothing cached: refused, and never read at the press.
    expect(await beginGuidedV2("u", "d", plain, [], env, { readCache: { load: async () => null }, combosOf: noCombos, models })).toEqual({ ok: false, reason: "notOffered" });
    expect(liveCall).not.toHaveBeenCalled();
    for (const strategyKey of ["label:Made up", "made-up"]) {
      expect(await beginGuidedV2("u", "d", { ...picks, strategyKey }, [], env, { readCache: { load }, combosOf: noCombos, models })).toEqual({ ok: false, reason: "notOffered" });
    }
  });
});

describe("rankedReply", () => {
  it("lists the held picks in order, then the draft's spares it did not hold, then the utility lands", () => {
    const pool = [card(1), card(2), card(3), card(4, { land: true })];
    const checked = {
      picks: [
        { oracleId: "o2", name: "Card 2", role: "ramp", reason: "a", cents: 0, land: false, protected: true },
        { oracleId: "o4", name: "Card 4", role: "utility", reason: "", cents: 0, land: true, protected: false },
      ],
      landsToAdd: 30, short: 0, drops: [], spentCents: 0, plan: null, reveals: 0,
    };
    const draft = { cards: [{ n: 1, role: "engine", reason: "x" }, { n: 2, role: "ramp", reason: "a" }, { n: 3, role: "draw", reason: "y" }], winCons: [1], plan: null };
    expect(rankedReply(checked, draft, pool)).toEqual({
      cards: [{ n: 2, role: "ramp", reason: "a" }, { n: 1, role: "engine", reason: "x" }, { n: 3, role: "draw", reason: "y" }, { n: 4, role: "utility", reason: "" }],
      winCons: [2],
      plan: null,
    });
    // A card the critic took out is no spare, and the last round lists none.
    expect(rankedReply(checked, draft, pool, { removed: new Set(["o1"]) }).cards.map((c) => c.n)).toEqual([2, 3, 4]);
    expect(rankedReply(checked, draft, pool, { spares: false }).cards.map((c) => c.n)).toEqual([2, 4]);
  });
});

describe("steerRead", () => {
  const read = { themes: [{ label: "Elves", key: "elves", cardWord: "Elf", target: 20, why: "w" }, { label: "Tokens", key: null, cardWord: null, target: 0, why: "t" }], notes: [] };
  it("keeps the themes the player left, in their order, and asks for an offer they added by name", () => {
    const out = steerRead(read, [{ label: "Landfall", key: "landfall" }, { label: "Elves", key: "elves" }]);
    expect(out.themes.map((t) => t.label)).toEqual(["Landfall", "Elves"]);
    expect(out.themes[0]).toMatchObject({ cardWord: null, target: 0 });
    expect(out.themes[1]).toBe(read.themes[0]);
  });

  it("finds the read's plain theme by name for a keyed one, so its card word and count still count", () => {
    expect(steerRead(read, [{ label: "tokens", key: "tokens" }]).themes[0]).toBe(read.themes[1]);
  });
});

describe("protection the read asks for (Hugh, 2026-12-22)", () => {
  const prot = (i: number, over: Partial<DraftPoolCard> = {}) => card(i, { oracleText: "Equipped creature has hexproof and haste.", ...over });
  const checkedOf = (ids: string[]) => ({ picks: ids.map((id) => ({ oracleId: id, name: id, role: "engine", reason: "", cents: 0, land: false, protected: false })) }) as never;
  const read = { themes: [], notes: [], protect: true } as never;

  it("adds free copies first, then cheap buys by price, up to the read's target, never past the buy limit or in Only cards I own", () => {
    const pool = [prot(1), prot(2, { cents: 0, source: "spare" }), prot(3, { cents: 400 }), prot(4, { cents: 200 }), prot(5, { cents: 900 }), card(6)];
    expect(protectionAdds(read, checkedOf(["o1"]), pool, { mode: "budget", banned: new Set() })).toEqual(["o2", "o4", "o3"]);
    expect(protectionAdds(read, checkedOf(["o1"]), pool, { mode: "owned", banned: new Set() })).toEqual(["o2"]);
    expect(protectionAdds({ themes: [], notes: [] } as never, checkedOf([]), pool, { mode: "budget", banned: new Set() })).toEqual([]);
    // Never a game changer: it would take a bracket slot the draft spent on its plan.
    expect(protectionAdds(read, checkedOf(["o1"]), [prot(7, { cents: 0, source: "spare", gameChanger: true })], { mode: "budget", banned: new Set() })).toEqual([]);
  });

  it("tops up with what the read still finds short before the rest of the pool", () => {
    const free = (id: string, text: string | null = null): DraftPoolCard => ({ ...card(0, { source: "spare", cents: 0, oracleText: text }), oracleId: id, name: id });
    const pool = [free("elf1"), free("elf2"), free("greaves", "Equipped creature has shroud and haste.")];
    const out = topUpFree([], 1, pool, [], new Set(), (c) => (c.oracleText ?? "").includes("shroud"));
    expect(out.map((c) => c.oracleId)).toEqual(["greaves"]);
    // Only as many as the gap; past it the pool's rank.
    const two = topUpFree([], 2, [free("elf1"), free("boots", "hexproof"), free("greaves", "shroud")], [], new Set(), (c) => /shroud|hexproof/.test(c.oracleText ?? ""), 1);
    expect(two.map((c) => c.oracleId)).toEqual(["boots", "elf1"]);
  });
});

describe("the decks selected to take cards from (Hugh, 2026-12-22)", () => {
  it("price the pool and ride the stored facts, so Ready's To buy leaves their copies out", async () => {
    finish.mockClear(); poolLoad.mockReset();
    poolLoad.mockResolvedValue([card(1), card(2), card(3)]);
    const draftCall: DraftCall = async () => ({ ok: true, usage, value: { cards: [{ n: 1, role: "engine", reason: "r" }], winCons: [], plan: ["a", "b", "c"] } });
    const begun = await beginGuidedV2("u", "d", { ...picks, pullDeckIds: ["d-elves"] }, [], {} as NodeJS.ProcessEnv, { draftCall, readCall, combosOf: noCombos, models: { draft: "m", critic: null } });
    if (!begun.ok) throw new Error("refused");
    await begun.run();
    expect(poolLoad.mock.calls[0][3]).toMatchObject({ pullDecks: ["d-elves"] });
    expect((finish.mock.calls[0][1] as { facts: { pullDecks?: string[] } }).facts.pullDecks).toEqual(["d-elves"]);
  });
});

describe("Budget's per-card cap and protection, through the run (Hugh, 2026-12-22)", () => {
  it("adds the free protection the read asks for, and only code's bracket route takes a card past the cap", async () => {
    finish.mockClear(); poolLoad.mockReset();
    const hexproof = "Equipped creature has hexproof and haste.";
    // The draft takes the plain card and the route-only game changer; the cap drops the game changer, then the route adds it back.
    poolLoad.mockResolvedValue([card(1), card(2, { source: "spare", cents: 0, oracleText: hexproof }), ...[3, 4, 5, 6].map((i) => card(i, { gameChanger: true, cents: 9000, overCap: true }))]);
    const protectRead: ReadCall = async () => ({ ok: true, usage, value: { themes: [], notes: ["n"], protect: true } });
    const draftCall: DraftCall = async () => ({ ok: true, usage, value: { cards: [{ n: 1, role: "engine", reason: "r" }, { n: 3, role: "engine", reason: "r" }], winCons: [], plan: ["a", "b", "c"] } });
    const begun = await beginGuidedV2("u", "d", { ...picks, bracket: 4, poolMode: "budget", budgetCents: 100000 }, [], {} as NodeJS.ProcessEnv, { draftCall, readCall: protectRead, combosOf: noCombos, reachFlags: noFlags, models: { draft: "m", critic: null } });
    if (!begun.ok) throw new Error("not begun");
    const report = await begun.run();
    expect(poolLoad.mock.calls[0][3]).toMatchObject({ cardCapCents: 15000 });
    expect(report.protectionAdded).toBe(1);
    expect(report.reachAdded?.kind).toBe("gameChangers");
    const ids = (finish.mock.calls[0][1] as { draft: { oracleId: string }[] }).draft.map((d) => d.oracleId);
    expect(ids).toEqual(expect.arrayContaining(["o1", "o2", "o3", "o4", "o5", "o6"]));
  });
});
