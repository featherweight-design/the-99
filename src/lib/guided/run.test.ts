import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  deck: null as unknown,
  strategies: [] as unknown[],
  pool: { entries: [{ oracleId: "p1", name: "P1", cents: 100 }], prompt: [] as unknown[] },
  started: { kind: "started", runId: "run-1", callId: "call-1" } as Record<string, unknown>,
  report: null as unknown,
  finish: vi.fn(),
  overview: vi.fn(),
  startArgs: [] as unknown[],
  blocked: null as null | "in_flight" | "current",
  engineArgs: [] as unknown[],
  store: "manapool" as string,
  poolArgs: [] as unknown[][],
  resolveOpts: [] as unknown[],
}));

const reval = vi.hoisted(() => vi.fn());
vi.mock("../decks/revalidate-claims", () => ({ revalidateClaims: reval }));
vi.mock("../model/client", () => ({ callModel: vi.fn() }));
// The live note path asks the allowance first; paused keeps it on the lookup, so no test here reaches a database or a model.
vi.mock("../model/allowance", () => ({ readAllowance: async () => ({ paused: true }) }));
vi.mock("./inputs", () => ({
  loadGuidedDeck: async () => h.deck,
  guidedStrategies: async () => h.strategies,
  commanderThemes: async (_ids: string[], _lines: unknown, keys: string[]) => keys.filter((k) => k === "lands-matter").map((key) => ({ key, label: LANDS.label, blurb: "b" })),
  loadGuidedPool: async (...a: unknown[]) => { h.poolArgs.push(a); return { deck: { prompt: [], entries: [] }, pool: h.pool }; },
}));
vi.mock("../stores/preference", () => ({ readerStoreForPage: async () => h.store }));
vi.mock("./store", () => ({
  reapGuided: async () => 0,
  guidedStartBlocked: async () => h.blocked,
  startGuided: async (...a: unknown[]) => { h.startArgs.push(a); return h.started; },
  finishGuided: (...a: unknown[]) => { h.finish(...a); return Promise.resolve(true); },
}));
// No Overview is written for a run (Hugh, 2026-11-21): any call that would write one lands on this spy, and no test lets it.
vi.mock("../synopsis/generate", () => ({ writeSynopsisFor: (...a: unknown[]) => h.overview(...a), defaultDeps: () => ({}) }));
vi.mock("../precons/upgrade/engine", () => ({ runUpgrade: async (a: unknown) => { h.engineArgs.push(a); if (h.report instanceof Error) throw h.report; return h.report; } }));
vi.mock("../precons/upgrade/prompt", () => ({ buildUpgradePrompt: () => ({ system: "s", user: "u" }), guidedReplySchema: {} }));
vi.mock("../precons/upgrade/run", () => ({
  bracketOf: async () => 2, bracketsOf: async () => ({}), lineBrackets: async () => new Map(), lineBracketsOrNone: async () => new Map(),
  partnersOrBare: async (_f: unknown, _l: unknown, pairs: unknown[]) => pairs,
}));
vi.mock("../cards/tagged-text", () => ({
  // A tag resolves to `Name`; one with an id of "gone" degrades to its stored name as plain words, as the real resolver does.
  resolveTaggedText: async (raw: string, opts?: unknown) => {
    h.resolveOpts.push(opts);
    const text = raw.replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, (_m, id: string, name: string) => (id.endsWith("000000000009") ? name : `${name}`));
    const body = raw.replace(/\[\[[0-9a-f-]+9\|([^\]]+)\]\]/g, "$1");
    return { text, body, tagged: [] };
  },
}));
vi.mock("../precons/upgrade/swap-partners", () => ({ readSwapPartners: async () => new Map() }));
const v2 = vi.hoisted(() => ({ begin: vi.fn(), introMark: vi.fn() }));
vi.mock("./v2/run", () => ({ beginGuidedV2: (...a: unknown[]) => v2.begin(...a) }));
vi.mock("./intro-seen", () => ({ markGuidedIntroSeen: (...a: unknown[]) => v2.introMark(...a) }));

const strategiesFor = vi.hoisted(() => vi.fn());
const bracketFor = vi.hoisted(() => vi.fn(async (): Promise<number | null> => null));
vi.mock("../commander-strategies/build", () => ({ strategiesForRun: (...a: unknown[]) => strategiesFor(...a), bracketForRun: bracketFor }));

import { withoutRemoved, beginGuided, beginV2, type GuidedPicks } from "./run";
import { strategiesCopy } from "../copy/strategies";

const LANDS = strategiesCopy.known["lands-matter"];

const env = {} as NodeJS.ProcessEnv;
/** Tags are stored with an oracle uuid id; anything else is not a tag. */
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const picks: GuidedPicks = { strategyKey: "s1", bracket: 3, poolMode: "owned", budgetCents: null, kept: ["k1", "nope"] };
const deck = { deckName: "Atraxa", commanderIds: ["c"], lines: [{ oracleId: "c", name: "C", isCommander: true, quantity: 1, typeLine: "Legendary Creature — Angel", keywords: [] }, { oracleId: "k1", name: "K1", isCommander: false, quantity: 1, typeLine: "Artifact", keywords: [] }] };
const pairs = (n: number) => Array.from({ length: n }, (_, i) => ({ cutId: `c${i}`, cut: "c", addId: `a${i}`, add: "a", addCents: 1, reason: "r", cutReason: null, position: i }));
const report = (over: Record<string, unknown>) => ({ failed: null, pairs: pairs(12), drops: [], buyTotalCents: 12, calls: 1, charge: { outcome: "spent" }, ...over });

describe("beginGuided", () => {
  beforeEach(() => {
    h.deck = deck;
    h.strategies = [{ key: "s1", label: "S1", blurb: "b", backing: [{ oracleId: "x", name: "X" }] }];
    h.started = { kind: "started", runId: "run-1", callId: "call-1" };
    reval.mockReset(); h.finish.mockReset(); h.overview.mockReset(); h.startArgs.length = 0; h.engineArgs.length = 0;
    h.store = "manapool"; h.poolArgs.length = 0; h.blocked = null;
    h.pool = { entries: [{ oracleId: "p1", name: "P1", cents: 100 }], prompt: [] };
  });

  it("refuses a deck that is not the reader's, a strategy not offered, and a bad budget, before any start", async () => {
    h.deck = null;
    expect(await beginGuided("u", "d", picks, env)).toEqual({ ok: false, reason: "notFound" });
    h.deck = deck;
    expect(await beginGuided("u", "d", { ...picks, strategyKey: "zzz" }, env)).toEqual({ ok: false, reason: "notOffered" });
    expect(await beginGuided("u", "d", { ...picks, poolMode: "budget", budgetCents: 5 }, env)).toEqual({ ok: false, reason: "notOffered" });
    expect(await beginGuided("u", "d", { ...picks, poolMode: "nope" }, env)).toEqual({ ok: false, reason: "notOffered" });
    expect(h.startArgs).toHaveLength(0);
  });

  it("hands the run to guided v2 when the reader's switch is on, with the checked words; v1 otherwise", async () => {
    const v2 = vi.fn(async () => ({ ok: false as const, reason: "noPool" as const }));
    const on = { ...env, PRECON_UPGRADE_ENABLED: "true", GUIDED_V2_ENABLED: "true" } as NodeJS.ProcessEnv;
    expect(await beginGuided("u", "d", { ...picks, direction: "go wide" }, on, { v2 })).toEqual({ ok: false, reason: "noPool" });
    expect(v2).toHaveBeenCalledWith("u", "d", expect.objectContaining({ strategyKey: "s1" }), "go wide", on, expect.any(Date));
    // A shape the v1 checks refuse never reaches v2.
    expect(await beginGuided("u", "d", { ...picks, direction: "x".repeat(10_000) }, on, { v2 })).toEqual({ ok: false, reason: "notOffered" });
    expect(v2).toHaveBeenCalledTimes(1);
    v2.mockClear();
    await beginGuided("u", "d", picks, { ...env, PRECON_UPGRADE_ENABLED: "true" } as NodeJS.ProcessEnv, { v2 });
    expect(v2).not.toHaveBeenCalled();
  });

  it("refuses an empty pool without reserving credits", async () => {
    h.pool = { entries: [], prompt: [] };
    expect(await beginGuided("u", "d", picks, env)).toEqual({ ok: false, reason: "noPool" });
    expect(h.startArgs).toHaveLength(0);
  });

  describe("direction (the player's words)", () => {
    const startedDirection = () => (h.startArgs[0] as unknown[])[2] as unknown as { direction: string | null };

    it("reaches the prompt input resolved to names and is stored with its tags, once the run starts", async () => {
      const b = await beginGuided("u", "d", { ...picks, direction: `more [[${uuid(1)}|Sol Ring]] please` }, env);
      if (!b.ok) throw new Error("not started");
      await b.run();
      expect((h.engineArgs[0] as { input: { direction: string | null } }).input.direction).toBe("more Sol Ring please");
      expect(startedDirection().direction).toBe(`more [[${uuid(1)}|Sol Ring]] please`);
    });

    it("resolves tags for Commander-legal cards only, since a tag here is a requirement", async () => {
      h.resolveOpts.length = 0;
      await beginGuided("u", "d", { ...picks, direction: `[[${uuid(1)}|Sol Ring]]` }, env);
      expect(h.resolveOpts).toEqual([{ commanderLegalOnly: true }]);
    });

    it("stores the words trimmed, as the prompt sees them", async () => {
      await beginGuided("u", "d", { ...picks, direction: "  more artifacts \n" }, env);
      expect(startedDirection().direction).toBe("more artifacts");
    });

    it("is null for absent, blank and whitespace-only words, and a tag that no longer resolves becomes plain words", async () => {
      for (const direction of [undefined, null, "", "   "]) {
        h.startArgs.length = 0;
        await beginGuided("u", "d", { ...picks, direction }, env);
        expect(startedDirection().direction).toBeNull();
      }
      h.startArgs.length = 0;
      await beginGuided("u", "d", { ...picks, direction: `no [[${uuid(9)}|Old Card]]` }, env);
      expect(startedDirection().direction).toBe("no Old Card");
    });

    it("is refused before any read when it is not a string, over the cap, or carries too many tags", async () => {
      const tag = (n: number) => `[[${uuid(n)}|Card ${n}]]`;
      for (const direction of [5 as never, "x".repeat(801), [1, 2, 3, 4].map(tag).join(" ")]) {
        expect(await beginGuided("u", "d", { ...picks, direction }, env)).toEqual({ ok: false, reason: "notOffered" });
      }
      expect(h.startArgs).toHaveLength(0);
      expect(await beginGuided("u", "d", { ...picks, direction: "x".repeat(800) }, env)).toMatchObject({ ok: true });
    });
  });

  it("prices the pool at the reader's store", async () => {
    h.store = "tcgplayer";
    await beginGuided("u", "d", picks, env);
    expect(h.poolArgs[0][5]).toBe("tcgplayer");
  });

  it("passes the store's refusals through, mapping in_flight", async () => {
    h.started = { kind: "allowance" };
    expect(await beginGuided("u", "d", picks, env)).toEqual({ ok: false, reason: "allowance" });
    h.started = { kind: "in_flight" };
    expect(await beginGuided("u", "d", picks, env)).toEqual({ ok: false, reason: "inFlight" });
  });

  it("keeps only cards of this deck as kept, and hands them to the engine", async () => {
    h.report = report({});
    const b = await beginGuided("u", "d", picks, env);
    if (!b.ok) throw new Error("not started");
    expect((h.startArgs[0] as unknown[][])[2]).toMatchObject({ kept: ["k1"] });
    await b.run();
    expect([...(h.engineArgs[0] as { kept: Set<string> }).kept]).toEqual(["k1"]);
  });

  describe("a creature type the note names", () => {
    const shark = { oracleId: "s1", name: "Great White", isCommander: false, quantity: 1, typeLine: "Creature — Shark", keywords: [] };
    const other = { oracleId: "o1", name: "Plain Elf", isCommander: false, quantity: 1, typeLine: "Creature — Elf", keywords: [] };
    beforeEach(() => { h.deck = { ...deck, lines: [...deck.lines, shark, other] }; h.report = report({}); });

    it("is looked up from the typed words, reaches the pool read and the prompt input, and holds the deck's cards of the type like kept ones", async () => {
      const b = await beginGuided("u", "d", { ...picks, direction: "I want a shark deck" }, env);
      if (!b.ok) throw new Error("not started");
      expect(h.poolArgs[0][6]).toEqual(["Shark"]);
      await b.run();
      const run = h.engineArgs[0] as { kept: Set<string>; input: { themeTypes: string[]; keptNames: string[] } };
      expect([...run.kept].sort()).toEqual(["k1", "s1"]);
      expect(run.input.themeTypes).toEqual(["Shark"]);
      expect(run.input.keptNames).toContain("Great White");
      // The stored kept list stays the player's own picks.
      expect((h.startArgs[0] as unknown[][])[2]).toMatchObject({ kept: ["k1"] });
    });

    it("takes the creature types from the note call when it answers, and bills its usage with the run", async () => {
      const usage = { inputTokens: 900, outputTokens: 40, cacheReadTokens: 0, cacheWriteTokens: 0 };
      const notes = vi.fn(async () => ({ types: ["Shark"], source: "model" as const, billed: { model: "m", usage, step: "note_themes", effort: "low" as const } }));
      const b = await beginGuided("u", "d", { ...picks, direction: "something with teeth" }, env, { notes });
      if (!b.ok) throw new Error("not started");
      expect(notes).toHaveBeenCalledWith("u", "something with teeth", env, expect.any(Date));
      expect(h.poolArgs[0][6]).toEqual(["Shark"]);
      await b.run();
      const run = h.engineArgs[0] as { kept: Set<string>; input: { themeTypes: string[] } };
      expect(run.input.themeTypes).toEqual(["Shark"]);
      expect([...run.kept].sort()).toEqual(["k1", "s1"]);
      const billed = h.finish.mock.calls[0][2] as { step?: string }[];
      expect(billed.some((x) => x.step === "note_themes")).toBe(true);
    });

    it("makes no note call when a run is already pending or current on the deck", async () => {
      const notes = vi.fn(async () => ({ types: ["Shark"], source: "model" as const }));
      for (const [blocked, reason] of [["in_flight", "inFlight"], ["current", "current"]] as const) {
        h.blocked = blocked;
        expect(await beginGuided("u", "d", { ...picks, direction: "something with teeth" }, env, { notes })).toEqual({ ok: false, reason });
      }
      expect(notes).not.toHaveBeenCalled();
      expect(h.startArgs).toHaveLength(0);
    });

    it("takes the types from the sheet's read of the same words, with no note call", async () => {
      const { wordsKey } = await import("../words/read");
      const notes = vi.fn(async () => ({ types: ["Shark"], source: "model" as const }));
      const read = { wordsKey: wordsKey("something with teeth"), chips: [{ id: "theme:wolf", hard: false, label: "Wolves", rule: { kind: "theme" as const, text: "wolves", type: "Wolf" } }] };
      await beginGuided("u", "d", { ...picks, direction: "something with teeth", words: { read, removed: [] } }, env, { notes });
      expect(notes).not.toHaveBeenCalled();
      expect(h.poolArgs[0][6]).toEqual(["Wolf"]);
    });

    it("makes no note call without a note", async () => {
      const notes = vi.fn(async () => ({ types: ["Shark"], source: "model" as const }));
      await beginGuided("u", "d", picks, env, { notes });
      expect(notes).not.toHaveBeenCalled();
      expect(h.poolArgs[0][6]).toEqual([]);
    });

    it("names no type for a note without one, or no note at all", async () => {
      for (const direction of ["more card draw", undefined]) {
        h.poolArgs.length = 0;
        await beginGuided("u", "d", { ...picks, direction }, env);
        expect(h.poolArgs[0][6]).toEqual([]);
      }
    });
  });

  it("asks the engine for the game plan and stores the plan it reports (guided polish B5)", async () => {
    h.report = report({ plan: ["Early.", "Mid.", "Close."] });
    const b = await beginGuided("u", "d", picks, env);
    if (!b.ok) throw new Error("not started");
    await b.run();
    expect((h.engineArgs[0] as { input: { plan?: boolean } }).input.plan).toBe(true);
    expect(h.finish.mock.calls[0][1]).toMatchObject({ status: "done", plan: ["Early.", "Mid.", "Close."] });
  });

  it("settles a 12-pair run as spent and writes no Overview", async () => {
    h.report = report({});
    const b = await beginGuided("u", "d", picks, env);
    if (!b.ok) throw new Error("not started");
    await b.run();
    expect(h.finish.mock.calls[0][1]).toMatchObject({ status: "done", refunded: false });
    expect(h.overview).not.toHaveBeenCalled();
    expect(reval).toHaveBeenCalledWith("d", "u");
  });

  it("refuses a crafted shape instead of throwing", async () => {
    expect(await beginGuided("u", "d", null as never, env)).toEqual({ ok: false, reason: "notOffered" });
    expect(await beginGuided("u", "d", { ...picks, kept: 5 as never }, env)).toEqual({ ok: false, reason: "notOffered" });
    expect(await beginGuided("u", "d", { ...picks, kept: Array(100).fill("x") }, env)).toEqual({ ok: false, reason: "notOffered" });
    expect(h.startArgs).toHaveLength(0);
  });

  it.each(["short", "ungrounded", "bracket"] as const)("refunds a %s run and writes no Overview", async (why) => {
    h.report = report({ pairs: pairs(why === "ungrounded" ? 0 : 5), charge: { outcome: "refunded", why }, failed: why === "ungrounded" ? "ungrounded" : null });
    const b = await beginGuided("u", "d", picks, env);
    if (!b.ok) throw new Error("not started");
    await b.run();
    expect(h.overview).not.toHaveBeenCalled();
    if (why === "ungrounded") expect(h.finish.mock.calls[0][1]).toMatchObject({ status: "failed" });
    else expect(h.finish.mock.calls[0][1]).toMatchObject({ status: "done", refunded: true });
  });

  it("settles a thrown engine as failed, never leaving the row pending", async () => {
    h.report = new Error("boom");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const b = await beginGuided("u", "d", picks, env);
    if (!b.ok) throw new Error("not started");
    await b.run();
    expect(h.finish.mock.calls[0][1]).toMatchObject({ status: "failed" });
    warn.mockRestore();
  });
});

describe("withoutRemoved", () => {
  const chip = (id: string, label: string) => ({ id, hard: true, label, rule: { kind: "style" as const, text: label } });
  it("drops the chips the player removed, by id or, for a fresh read's rephrasing, by the removed chip's label", () => {
    const server = [chip("a", "No combos, please"), chip("b2", "More dragons"), chip("c", "Budget lands")];
    const words = { read: { chips: [chip("a", "No combos, please"), chip("b", "more dragons ")] }, removed: ["b", "a"] };
    expect(withoutRemoved(server, words).map((c) => c.id)).toEqual(["c"]);
  });
  it("takes only removals from the client: a bad shape removes nothing and adds nothing", () => {
    const server = [chip("a", "No combos, please")];
    expect(withoutRemoved(server, null)).toEqual(server);
    expect(withoutRemoved(server, { read: { chips: [chip("z", "Extra")] }, removed: [7] })).toEqual(server);
  });
});

describe("beginV2 folds How it works (H4)", () => {
  const v2Picks: GuidedPicks = { strategyKey: "s1", bracket: 3, poolMode: "owned", budgetCents: null, kept: [] };
  beforeEach(() => { v2.begin.mockReset(); v2.introMark.mockReset(); h.blocked = null; });

  it("marks the intro seen once the run found a pool to draft from", async () => {
    v2.begin.mockResolvedValueOnce({ ok: true, handle: "run-1", run: async () => ({ poolSize: 240 }) });
    v2.introMark.mockResolvedValueOnce(true);
    const out = await beginV2("u1", "d1", v2Picks, "", env, new Date());
    expect(out.ok).toBe(true);
    // Not at the start: the pool loads inside the run.
    expect(v2.introMark).not.toHaveBeenCalled();
    if (out.ok) await out.run();
    expect(v2.introMark).toHaveBeenCalledWith("u1");
  });

  it("leaves the intro open when the run found nothing to draft from", async () => {
    v2.begin.mockResolvedValueOnce({ ok: true, handle: "run-1", run: async () => ({ poolSize: 0 }) });
    const out = await beginV2("u1", "d1", v2Picks, "", env, new Date());
    if (out.ok) await out.run();
    expect(v2.introMark).not.toHaveBeenCalled();
  });

  it("leaves the intro open when the start is refused", async () => {
    v2.begin.mockResolvedValueOnce({ ok: false, reason: "allowance" });
    await beginV2("u1", "d1", v2Picks, "", env, new Date());
    expect(v2.introMark).not.toHaveBeenCalled();
  });

  it("still finishes the run when the mark write fails", async () => {
    v2.begin.mockResolvedValueOnce({ ok: true, handle: "run-1", run: async () => ({ poolSize: 240 }) });
    v2.introMark.mockRejectedValueOnce(new Error("db"));
    const out = await beginV2("u1", "d1", v2Picks, "", env, new Date());
    expect(out.ok).toBe(true);
    if (out.ok) await expect(out.run()).resolves.toBeUndefined();
  });
});

describe("beginV2 with words checks the pick before the read", () => {
  const picks = (strategyKey: string): GuidedPicks => ({ strategyKey, bracket: 3, poolMode: "owned", budgetCents: null, kept: [] });
  beforeEach(() => { v2.begin.mockReset(); v2.begin.mockResolvedValue({ ok: false, reason: "allowance" }); h.blocked = null; h.strategies = []; h.deck = { deckName: "C", commanderIds: ["cmd"], lines: [] }; });

  it("takes one of the commander's own themes with nothing offered, and leaves a read's plain theme to the start", async () => {
    for (const key of ["lands-matter", "label:Charge counters"]) {
      await beginV2("u1", "d1", picks(key), "more lands", env, new Date());
      expect(v2.begin).toHaveBeenLastCalledWith("u1", "d1", expect.objectContaining({ strategyKey: key }), [], env, expect.anything());
    }
  });

  it("hands on the strategies it finds, a whole deck standing as the pick, and refuses one it can't", async () => {
    strategiesFor.mockResolvedValueOnce([{ id: "deck", kind: "build" }]);
    await beginV2("u1", "d1", { ...picks("plan"), strategies: ["deck"] }, "more lands", env, new Date());
    expect(strategiesFor).toHaveBeenCalledWith("u1", ["cmd"], ["deck"], env, "d1");
    expect(v2.begin).toHaveBeenLastCalledWith("u1", "d1", expect.objectContaining({ strategyKey: "plan", strategies: [{ id: "deck", kind: "build" }] }), [], env, expect.anything());
    v2.begin.mockClear();
    strategiesFor.mockResolvedValueOnce(null);
    expect(await beginV2("u1", "d1", { ...picks("plan"), strategies: ["gone"] }, "", env, new Date())).toEqual({ ok: false, reason: "notOffered" });
    // The plan's key with no whole deck behind it is no pick at all.
    expect(await beginV2("u1", "d1", picks("plan"), "more lands", env, new Date())).toMatchObject({ ok: false });
    expect(v2.begin).not.toHaveBeenCalled();
  });

  it("builds at the bracket a strategy needs whatever was sent, and refuses Unlimited no strategy needs", async () => {
    strategiesFor.mockResolvedValue([{ id: "deck", kind: "build" }]);
    bracketFor.mockResolvedValueOnce(5);
    await beginV2("u1", "d1", { ...picks("plan"), bracket: 3, strategies: ["deck"] }, "", env, new Date());
    expect(v2.begin).toHaveBeenLastCalledWith("u1", "d1", expect.objectContaining({ bracket: 5 }), [], env, expect.anything());
    v2.begin.mockClear();
    // A strategy was picked, and it needs no bracket.
    expect(await beginV2("u1", "d1", { ...picks("lands-matter"), bracket: 5, strategies: ["deck"] }, "", env, new Date())).toEqual({ ok: false, reason: "notOffered" });
    expect(await beginV2("u1", "d1", { ...picks("lands-matter"), bracket: 5 }, "", env, new Date())).toEqual({ ok: false, reason: "notOffered" });
    expect(v2.begin).not.toHaveBeenCalled();
    strategiesFor.mockReset();
  });

  it("hands the selected decks on, kept to well-formed ids (Take cards from your decks?)", async () => {
    const elves = "11111111-1111-4111-8111-111111111111";
    await beginV2("u1", "d1", { ...picks("lands-matter"), pullDeckIds: [elves, "nope", elves] }, "", env, new Date());
    expect(v2.begin).toHaveBeenLastCalledWith("u1", "d1", expect.objectContaining({ pullDeckIds: [elves] }), [], env, expect.anything());
  });

  it("turns any other away", async () => {
    expect(await beginV2("u1", "d1", picks("made-up"), "more lands", env, new Date())).toEqual({ ok: false, reason: "notOffered" });
    expect(v2.begin).not.toHaveBeenCalled();
  });
});
