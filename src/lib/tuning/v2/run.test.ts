import { beforeEach, describe, expect, it, vi } from "vitest";

import { buildPlayGroup } from "../../profile/play";
import type { EvidencePack } from "../evidence";
import { STUB_ADDITIONS } from "../stub";
import { toFocus } from "../../strategy/focus-pick";

// Suggested changes v2's run (plan 2026-10-27, PR 3), from the press to the settle, with the database stood in for and
// the model replaced by the staged stub: the engine, the validator and the stub's own lines are the real ones.
const s = vi.hoisted(() => ({
  inputs: null as unknown,
  last: [] as unknown[],
  nothing: [] as unknown[],
  start: { kind: "started", runId: "run_1", callId: "call_1" } as Record<string, unknown>,
  started: [] as unknown[][],
  events: [] as string[],
  persisted: [] as unknown[][],
  returned: 0,
  noted: [] as unknown[],
  failed: [] as unknown[][],
  failInsert: false,
  goneRun: false,
  failResolve: false,
  reaped: 0,
  streamed: 0,
  lookFacts: false,
  // Each stub call's stage, in order, and a stand-in the test may put in place of the staged stub's answer.
  calls: [] as string[],
  asks: [] as number[],
  custom: null as null | ((req: { stage: string; ask: number }) => { deltas: AsyncIterable<string>; outcome: Promise<{ ok: true }> }),
  // A catalog read naming `slowName` waits on this gate; `reads` lists every read's names.
  slowName: null as string | null,
  gate: null as Promise<void> | null,
  reads: [] as string[][],
  lines: [] as { addOracleId: string | null; cutOracleId: string | null; evidence: { kind: string; value: string }[] }[],
  runStrategy: null as unknown,
  addCards: new Map<string, unknown>(),
  // Focus candidates by the limits they were read under, and what the run handed the prompt.
  focusLoad: null as null | ((limits: { ownedOnly: boolean }) => unknown[]),
  ownedShortlist: undefined as unknown[] | undefined,
  // Whether each loader reports its list complete (every card that qualifies), and what the run told the pack.
  ownedComplete: true,
  offIndex: [] as { oracleId: string; name: string; typeLine: string }[],
  offIndexComplete: true,
  byJob: [] as { oracleId: string; name: string; typeLine: string; does: string[] }[],
  byJobFails: false,
  byJobKeys: null as null | { requested: readonly string[] },
  offIndexArgs: null as null | { exclude?: ReadonlySet<string>; max?: number },
  focusComplete: true,
  packArgs: null as null | { ownedCandidates?: unknown[]; ownedCandidatesComplete?: boolean; ownedOffIndex?: unknown[]; ownedOffIndexComplete?: boolean },
  focusPacked: null as null | unknown[],
  // New cards for your decks: what the run asked the new-set read, and what it answers (a throw fails soft).
  newSetArgs: null as null | { request: string; ownedOnly?: { userId: string } | null },
  newSetFails: false,
  // The deck's Maybeboard, and whether the read of it, or of its cards, fails.
  maybe: [] as string[],
  maybeFails: null as null | "box" | "cards",
  /** The Maybeboard cards on the pack the model is sent. */
  maybePacked: undefined as undefined | string[],
  // The card-facts read (prompt v17): what it was asked, whether it fails, and the swap the bracket stand-in was handed.
  factsAsked: null as null | string,
  factsFail: false,
  factsLock: null as null | string,
  pairs: [] as string[],
  soloCut: null as string | null,
  overview: null as unknown,
  /** The deck's strategies, as `readDeckStrategies` answers. */
  strategies: null as unknown,
}));

vi.mock("../stub", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../stub")>();
  return {
    ...actual,
    stagedStubOutcome: (env: Record<string, string | undefined>, names: { adds: readonly string[]; cuts: readonly string[] }) => {
      const real = actual.stagedStubOutcome(env, names);
      if (!real) return null;
      return (req: { stage: string; ask: number }) => {
        s.calls.push(req.stage);
        return (s.custom ?? real)(req as never);
      };
    },
  };
});
vi.mock("../../strategy/candidates", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../strategy/candidates")>()),
  readFocusCandidates: async (args: { limits: { ownedOnly: boolean } }) => ({ cards: s.focusLoad?.(args.limits) ?? [], complete: s.focusComplete }),
}));
vi.mock("../owned-candidates", () => ({
  readOwnedCandidates: async () => ({ cards: s.ownedShortlist ?? [], complete: s.ownedComplete }),
  readOwnedOffIndex: async (a: { exclude?: ReadonlySet<string>; max?: number }) => { s.offIndexArgs = a; return { cards: s.offIndex, complete: s.offIndexComplete }; },
}));
vi.mock("../owned-by-job", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../owned-by-job")>()),
  readOwnedByJob: async (a: { keys: { requested: readonly string[] } }) => { s.byJobKeys = a.keys; if (s.byJobFails) throw new Error("the owned read failed"); return { cards: s.byJob, complete: true }; },
}));
vi.mock("../../decks/maybe", () => ({
  readMaybe: async () => { if (s.maybeFails === "box") throw new Error("the box read failed"); return s.maybe.map((oracleId) => ({ oracleId })); },
}));
vi.mock("../maybe-evidence", () => ({
  readMaybeEvidence: async (a: { maybeIds: readonly string[] }) => {
    if (s.maybeFails === "cards") throw new Error("the cards read failed");
    return a.maybeIds.map((oracleId) => ({ oracleId, name: oracleId, typeLine: "Instant" }));
  },
}));
vi.mock("../../strategy/run", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../strategy/run")>();
  return {
    ...actual,
    focusPack: (...a: Parameters<typeof actual.focusPack>) => { s.focusPacked = [...(a[1] ?? [])]; return actual.focusPack(...a); },
    loadRunStrategy: async () => s.runStrategy,
    loadTopStrategies: async () => [],
    loadAddCards: async (ids: string[]) => new Map(ids.flatMap((id) => (s.addCards.has(id) ? [[id, s.addCards.get(id)]] : []))),
  };
});

vi.mock("../../../db", () => ({
  db: { select: () => ({ from: () => ({ where: () => ({ orderBy: () => ({ limit: async (n: number) => (n === 1 ? s.last : s.nothing) }) }) }) }) },
}));
vi.mock("../../decks/tuning-read", () => ({
  tuningInputs: async () => s.inputs,
  profileOfHead: async () => ({
    cards: pack.cards.map((c) => ({ oracleId: c.oracleId })), skeleton: { staples: [], condition: null, roleBasis: null },
    commanderOracleIds: ["cmd"], colours: { identity: ["G"] },
  }),
  readOwnedOracleIds: async () => new Set<string>(),
  readTuningContext: async () => ({ overview: s.overview, universal: [] }),
  suggestedRunsOfDeck: () => undefined,
  withBracketAfter: async (_h: unknown, _p: unknown, _d: unknown, lines: { addOracleId: string | null; cutOracleId: string | null }[]) =>
    lines.map((l) => {
      if (l.addOracleId && l.cutOracleId) s.pairs.push(`${l.cutOracleId}+${l.addOracleId}`);
      // `s.soloCut`: the deck's one Game Changer, below the bracket kept at unless something comes in for it.
      const alone = l.addOracleId === null && l.cutOracleId !== null && l.cutOracleId === s.soloCut;
      return { ...l, bracketAfter: l.addOracleId === "gc" ? [3, 4] : alone ? [1, 2] : null };
    }),
}));
vi.mock("../../commander-strategies/deck", () => ({ readDeckStrategies: async () => s.strategies }));
vi.mock("../../intake/fill-facts", () => ({
  loadBracketGateFacts: async (ids: string[]) => ({
    flagsOf: () => ({ gameChanger: ids[0] === STUB_ADDITIONS[1], massLandDenial: false, extraTurn: false }),
    combosOf: () => [], searches: () => false, reaches: () => false,
  }),
}));
vi.mock("../../decks/deck-combos", () => ({ readDeckCombos: async () => null }));
vi.mock("../../model/client", () => ({ streamModel: () => { s.streamed += 1; throw new Error("the stub answers here"); } }));
vi.mock("../reap-runs", () => ({ reapReaderRuns: async () => { s.reaped += 1; } }));
vi.mock("../answer", () => ({
  readResolvedRows: async ({ names }: { names: string[] }) => {
    s.reads.push(names);
    if (s.slowName !== null && names.includes(s.slowName)) await s.gate;
    if (s.failResolve) throw new Error("catalog read failed");
    return names.map((name) => ({
      name, oracleId: name, colorIdentity: [], commanderLegal: true, priceCents: null, printedInSelectedSets: true, owned: false,
    }));
  },
}));
// No facts, so no second look, unless a test asks for one.
vi.mock("../second-look-read", () => ({
  readLookCards: async (ids: string[]) => s.lookFacts ? new Map(ids.map((id) => [id, { name: id, manaCost: null, typeLine: "Creature", text: null }])) : null,
}));
vi.mock("./misses", async (importOriginal) => ({
  missCosts: (await importOriginal<typeof import("./misses")>()).missCosts,
  readReturnedMisses: async () => s.returned,
  noteMiss: async (userId: string) => { s.noted.push(userId); },
}));
vi.mock("./new-set-pack", () => ({
  readNewSetPack: async (a: NonNullable<typeof s.newSetArgs>) => {
    s.newSetArgs = a;
    if (s.newSetFails) throw new Error("the new-set read failed");
    return null;
  },
}));
vi.mock("./card-facts-read", () => ({ 
  readCardFacts: async (p: EvidencePack, a: { request: string }) => {
    s.factsAsked = a.request;
    s.maybePacked = p.maybe?.map((c) => c.oracleId);
    if (s.factsFail) throw new Error("the card-facts read failed");
    // A lock put on by the read shows the engine was handed ITS pack: the validator then drops that cut.
    return { ...p, cards: p.cards.map((c) => (c.oracleId === s.factsLock ? { ...c, locked: true } : c)) };
  },
}));
vi.mock("../../sentry/capture", () => ({ captureServerError: () => undefined }));
vi.mock("../evidence", () => ({
  buildEvidencePack: (a: NonNullable<typeof s.packArgs>) => { s.packArgs = a; return structuredClone(pack); },
}));
vi.mock("../run-store", () => ({
  startRun: async (...args: unknown[]) => { s.started.push(args); return s.start; },
  insertV2Line: async (_run: string, line: { addOracleId: string | null; cutOracleId: string | null }) => {
    if (s.failInsert) throw new Error("the write failed");
    if (s.goneRun) return false;
    s.lines.push(line as never);
    s.events.push(`line ${line.addOracleId ? `add ${line.addOracleId}` : `cut ${line.cutOracleId}`}`);
    return true;
  },
  markV2Progress: async (_run: string, key: string, side: string, value: boolean) => { s.events.push(`${key} ${side} ${value}`); },
  runIsPending: async () => !s.goneRun,
  dropV2Maybe: async () => { s.events.push("maybe dropped"); },
  markV2CutAsk: async (_run: string, ask: number) => { s.events.push(`cutAsk ${ask}`); },
  persistV2: async (...args: unknown[]) => { s.persisted.push(args); return true; },
  failV2Run: async (...args: unknown[]) => { s.failed.push(args); return true; },
}));

import { listFingerprint } from "../../profile/fingerprint";
import { deckTotal, ownedOffIndexRoom, parseV2Wire, startTuningV2, V2_DECK_TOTAL, type V2Wire } from "./run";
import { requestHash } from "./request-hash";

const body = Array.from({ length: 98 }, (_, i) => `Card ${i + 1}`);
const pack: EvidencePack = {
  commanders: [{ oracleId: "cmd", name: "Commander" }],
  colorIdentity: ["G"],
  cards: [
    { oracleId: "cmd", name: "Commander", typeLine: "Legendary Creature", roles: [], quantity: 1, owned: true, commander: true },
    ...body.map((name) => ({ oracleId: name, name, typeLine: "Creature", roles: [], quantity: 1, owned: true, commander: false })),
  ],
  targets: { roles: [], thin: false },
  staples: [],
  play: buildPlayGroup([]),
  intent: null,
  notes: null,
  year: 2026,
  limits: { capCents: null, sets: [], ownedOnly: false },
} as unknown as EvidencePack;

const head = {
  deckId: "deck_1", userId: "user_1", commanderOracleId: "cmd", partnerOracleId: null, declaredBracket: null,
  cards: [...body, "Basic"].map((oracleId) => ({ oracleId, quantity: 1 })),
};
const inputs = (over: Record<string, unknown> = {}) => ({
  head, games: [], intent: null, declared: null, fingerprint: "fp", readVersion: 3, locked: [], allLocked: null,
  limits: { capCents: null, sets: [], ownedOnly: false }, focus: null, ...over,
});
const wire = (over: Partial<V2Wire> = {}): V2Wire => ({ requestedCount: 3, request: undefined, bracket: null, confirmed: false, ...over });
const STUB = { TUNING_V2_STUB_DELAY_MS: "1" } as unknown as NodeJS.ProcessEnv;
const start = (over: Partial<Parameters<typeof startTuningV2>[0]> = {}) =>
  startTuningV2({ deckId: "deck_1", userId: "user_1", env: STUB, wire: wire(), request: "", ...over });

beforeEach(() => {
  s.maybe = [];
  s.maybeFails = null;
  s.maybePacked = undefined;
  s.factsAsked = null;
  s.factsFail = false;
  s.factsLock = null;
  s.pairs = [];
  s.soloCut = null;
  s.inputs = inputs();
  s.overview = null;
  s.strategies = null;
  s.last = [];
  s.nothing = [];
  s.start = { kind: "started", runId: "run_1", callId: "call_1" };
  s.started = [];
  s.events = [];
  s.persisted = [];
  s.returned = 0;
  s.noted = [];
  s.failed = [];
  s.failInsert = false;
  s.goneRun = false;
  s.failResolve = false;
  s.reaped = 0;
  s.streamed = 0;
  s.lookFacts = false;
  s.calls = [];
  s.asks = [];
  s.custom = null;
  s.slowName = null;
  s.gate = null;
  s.reads = [];
  s.lines = [];
  s.runStrategy = null;
  s.addCards = new Map();
  s.focusLoad = null;
  s.ownedShortlist = undefined;
  s.ownedComplete = true;
  s.offIndex = [];
  s.offIndexComplete = true;
  s.offIndexArgs = null;
  s.byJob = [];
  s.byJobKeys = null;
  s.byJobFails = false;
  s.focusComplete = true;
  s.packArgs = null;
  s.focusPacked = null;
  s.newSetArgs = null;
  s.newSetFails = false;
});

/** One staged call's answer: these lines, each after its own wait, then the close. */
function answer(cards: { card: string; waitMs?: number }[]) {
  let done!: () => void;
  const outcome = new Promise<{ ok: true }>((res) => { done = () => res({ ok: true }); });
  const deltas = (async function* () {
    try {
      yield `{"lines":[`;
      for (let i = 0; i < cards.length; i++) {
        if (cards[i].waitMs) await new Promise((res) => setTimeout(res, cards[i].waitMs));
        yield `${i > 0 ? "," : ""}${JSON.stringify({
          card: cards[i].card, rationale: `${cards[i].card} is a staged line.`, rationaleShort: "A staged line",
          evidence: [{ kind: "decklist", value: "A staged citation" }],
        })}`;
      }
      yield "]}";
    } finally {
      done();
    }
  })();
  return { deltas, outcome };
}

describe("parseV2Wire", () => {
  it("reads a count, a request and a bracket choice off the closed sets, and nothing else", () => {
    expect(parseV2Wire({ requestedCount: 15, request: "ramp", bracket: { choice: "up", target: 4 }, confirmed: true }))
      .toEqual({ requestedCount: 15, request: "ramp", bracket: { choice: "up", target: 4 }, confirmed: true });
    expect(parseV2Wire({ requestedCount: 5, bracket: null })).toEqual({ requestedCount: 5, request: undefined, bracket: null, confirmed: false });
    for (const bad of [
      { requestedCount: 0 }, { requestedCount: 16 }, { requestedCount: 5.5 }, { requestedCount: 5, request: null },
      { requestedCount: 5, bracket: { choice: "keep", target: 0 } }, { requestedCount: 5, bracket: { choice: "Keep", target: 3 } },
      { requestedCount: 5, bracket: "keep" },
      // A range's bottom rides on Keep only, as an integer no higher than its top.
      { requestedCount: 5, bracket: { choice: "up", target: 5, low: 4 } }, { requestedCount: 5, bracket: { choice: "keep", target: 4, low: 5 } },
      { requestedCount: 5, bracket: { choice: "keep", target: 5, low: 0 } },
    ]) expect(parseV2Wire(bad)).toBeNull();
    expect(parseV2Wire({ requestedCount: 5, bracket: { choice: "keep", target: 5, low: 4 } })?.bracket).toEqual({ choice: "keep", target: 5, low: 4 });
  });
});

describe("a run aimed at a strategy (handoff item 15)", () => {
  const on = { ...STUB, STRATEGY_IDEAS_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;
  const card = (id: string, cents = 100) => ({
    oracleId: id, name: id, imageUri: null, owned: false, availability: null, job: `${id} does its job.`,
    price: { cents, foilCents: null, etchedCents: null, asOf: new Date("2026-12-26T00:00:00Z") },
  });
  const given = (...cards: ReturnType<typeof card>[]) => ({
    newestAsOf: new Date("2026-12-26T00:00:00Z"), sets: {}, leads: ["cmd"],
    strategies: { typical: null, ideas: [{ id: "i1", kind: "add", name: "Sagas", pitch: "Sagas come back.", cards }] },
  });
  const aim = (over: Partial<V2Wire> = {}): V2Wire => ({ toward: "i1", request: undefined, bracket: null, confirmed: false, ...over });
  const press = (over: Partial<Parameters<typeof startTuningV2>[0]> = {}) => start({ env: on, wire: aim(), ...over });
  const run = async () => { const r = await press(); if (r.kind !== "started") throw new Error(r.kind); await r.work(() => {}); };

  beforeEach(() => { s.strategies = given(card("Card 1"), card("New A"), card("New B", 5_000), card("New C")); });

  it("reads a strategy in the count's place, and never both", () => {
    expect(parseV2Wire({ toward: "i1", request: "x" })).toEqual({ toward: "i1", request: "x", bracket: null, confirmed: false });
    for (const bad of [{ toward: "" }, { toward: 5 }, { toward: "x".repeat(201) }, { toward: "i1", requestedCount: 5 }]) expect(parseV2Wire(bad)).toBeNull();
  });

  it("is refused before a credit is reserved: switch off, a strategy the deck has none of, or nothing left to bring in", async () => {
    expect(await press({ env: STUB })).toMatchObject({ kind: "refused" });
    expect(await press({ wire: aim({ toward: "other" }) })).toMatchObject({ kind: "refused" });
    s.strategies = given(card("Card 1"));
    expect(await press()).toMatchObject({ kind: "refused" });
    s.strategies = given(card("New B", 5_000));
    s.inputs = inputs({ limits: { capCents: 1_000, sets: [], ownedOnly: false } });
    expect(await press()).toMatchObject({ kind: "refused" });
    expect(s.started).toEqual([]);
  });

  it("counts the missing cards the limits allow, and stores which strategy and which cards", async () => {
    s.inputs = inputs({ limits: { capCents: 1_000, sets: [], ownedOnly: false } });
    s.maybe = ["New A", "Elsewhere"];
    await press();
    const v2 = (s.started[0]![4] as { v2: { requestedCount: number; report: { v2: Record<string, unknown> } } }).v2;
    expect(v2.requestedCount).toBe(2);
    expect(v2.report.v2).toMatchObject({
      toward: { id: "i1", name: "Sagas", kind: "add", cards: ["New A", "New C"] }, maybeIds: ["New A"],
      requestHash: requestHash({ toward: ["i1", "New A", "New C"], count: 2, text: "", bracketChoice: "none", bracketTarget: 0 }),
    });
  });

  it("raises a bracket below the one the strategy needs", async () => {
    const strategies = given(card("New A"));
    s.strategies = { ...strategies, strategies: { ...strategies.strategies, ideas: strategies.strategies.ideas.map((i) => ({ ...i, needs: { bracket: 5, out: 1, past: 1, of: 1, why: "lands" } })) } } as typeof s.strategies;
    await press({ wire: aim({ bracket: { choice: "keep", target: 3 } }) });
    expect(s.started[0]![4]).toMatchObject({ v2: { bracket: { choice: "up", target: 5 } } });
  });

  it("gives the credits back, and counts no miss, when the bracket leaves out every card before the model is asked", async () => {
    s.strategies = given(card("gc"));
    s.returned = 9;
    const r = await press({ wire: aim({ bracket: { choice: "keep", target: 2 } }) });
    if (r.kind !== "started") throw new Error(r.kind);
    await r.work(() => {});
    expect(s.calls).toEqual([]);
    expect(s.noted).toEqual([]);
    expect(s.persisted[0]![2]).toMatchObject({ v2: { charge: { outcome: "refunded" } } });
  });

  it("brings in exactly those cards with one cut each, reading no Maybeboard", async () => {
    s.maybe = ["New A"];
    s.custom = ({ ask }) => { s.asks.push(ask); return answer(body.slice(0, ask + 1).map((c) => ({ card: c }))); };
    await run();
    expect(s.failed).toEqual([]);
    expect(s.lines.flatMap((l) => l.addOracleId ?? [])).toEqual(["New A", "New B", "New C"]);
    const cuts = s.lines.flatMap((l) => l.cutOracleId ?? []);
    // Card 1 is the strategy's own, so it stays.
    expect(cuts).not.toContain("Card 1");
    expect(cuts).toHaveLength(3);
    expect(s.calls[0]).toBe("cuts");
    expect(s.asks[0]).toBe(3);
    expect(s.maybePacked).toBeUndefined();
  });
});

describe("deckTotal", () => {
  it("counts every copy and each commander that is not also a row, as the profile does", () => {
    expect(deckTotal({ commanderOracleId: "a", partnerOracleId: null, cards: [{ oracleId: "x", quantity: 98 }, { oracleId: "y", quantity: 1 }] })).toBe(V2_DECK_TOTAL);
    expect(deckTotal({ commanderOracleId: "a", partnerOracleId: "b", cards: [{ oracleId: "x", quantity: 98 }] })).toBe(100);
    expect(deckTotal({ commanderOracleId: "a", partnerOracleId: null, cards: [{ oracleId: "a", quantity: 1 }, { oracleId: "x", quantity: 98 }] })).toBe(99);
  });
});

describe("startTuningV2's refusals, all before a credit is reserved", () => {
  it("refuses a deck that is not at size (spec §3)", async () => {
    s.inputs = inputs({ head: { ...head, cards: head.cards.slice(1) } });
    expect(await start()).toMatchObject({ kind: "refused" });
    expect(s.started).toEqual([]);
  });

  it("refuses a deck whose every card is locked", async () => {
    s.inputs = inputs({ allLocked: "Commander" });
    expect(await start()).toMatchObject({ kind: "refused" });
    expect(s.started).toEqual([]);
  });

  it("asks once when the deck and the request both match the newest ok v2 run (G4), naming that run", async () => {
    const hash = requestHash({ count: 3, text: "more draw", bracketChoice: "none", bracketTarget: 0 });
    s.last = [{ id: "run_old", fingerprint: "fp", at: new Date("2026-10-27T10:00:00Z"), requestHash: hash }];
    expect(await start({ request: "more draw" })).toEqual({ kind: "confirm", runId: "run_old", at: "2026-10-27T10:00:00.000Z", refunded: false });
    expect(s.started).toEqual([]);
    // A run that gave its credit back says so, for its reopened head (History's `refunded` tier).
    s.last = [{ id: "run_old", fingerprint: "fp", at: new Date("2026-10-27T10:00:00Z"), requestHash: hash, refunded: true }];
    expect(await start({ request: "more draw" })).toMatchObject({ kind: "confirm", refunded: true });
    s.last = [{ id: "run_old", fingerprint: "fp", at: new Date("2026-10-27T10:00:00Z"), requestHash: hash }];
    // A different request, a moved deck, or the player's yes: it runs.
    expect(await start({ request: "more removal" })).toMatchObject({ kind: "started" });
    s.last = [{ id: "run_old", fingerprint: "moved", at: new Date(), requestHash: hash }];
    expect(await start({ request: "more draw" })).toMatchObject({ kind: "started" });
    s.last = [{ id: "run_old", fingerprint: "fp", at: new Date(), requestHash: hash }];
    expect(await start({ request: "more draw", wire: wire({ confirmed: true }) })).toMatchObject({ kind: "started" });
  });

  it("never runs again a request that found nothing on this same deck, even confirmed, until the Maybeboard moves", async () => {
    s.nothing = [{ id: "run_empty", at: new Date("2026-10-27T10:00:00Z"), maybeIds: ["m1"] }];
    s.maybe = ["m1"];
    expect(await start({ wire: wire({ confirmed: true }) })).toEqual({ kind: "nothing", runId: "run_empty", at: "2026-10-27T10:00:00.000Z" });
    expect(s.started).toEqual([]);
    s.maybe = ["m1", "m2"];
    expect(await start()).toMatchObject({ kind: "started" });
  });

  it("does not call it the same request once the Maybeboard has changed, whatever its order", async () => {
    const hash = requestHash({ count: 3, text: "", bracketChoice: "none", bracketTarget: 0 });
    s.last = [{ id: "run_old", fingerprint: "fp", at: new Date(), requestHash: hash, maybeIds: ["m1", "m2"] }];
    s.maybe = ["m2", "m1"];
    expect(await start()).toMatchObject({ kind: "confirm" });
    s.maybe = ["m1", "m3"];
    expect(await start()).toMatchObject({ kind: "started" });
    // A run that could not read it, or came before it was read, recorded none: no second credit goes unasked.
    s.last = [{ id: "run_old", fingerprint: "fp", at: new Date(), requestHash: hash, maybeIds: null }];
    expect(await start()).toMatchObject({ kind: "confirm" });
  });

  it("starts without the Maybeboard when it cannot be read", async () => {
    s.maybe = ["m1"];
    s.maybeFails = "box";
    expect(await start()).toMatchObject({ kind: "started" });
    // Unread, it is no reason to call the same request a new one.
    const hash = requestHash({ count: 3, text: "", bracketChoice: "none", bracketTarget: 0 });
    s.last = [{ id: "run_old", fingerprint: "fp", at: new Date(), requestHash: hash, maybeIds: ["m1"] }];
    expect(await start()).toMatchObject({ kind: "confirm" });
  });

  it("does not call Keep over a range the same request as Keep at its top (review round 1)", async () => {
    const top = requestHash({ count: 3, text: "", bracketChoice: "keep", bracketTarget: 5 });
    s.last = [{ id: "run_old", fingerprint: "fp", at: new Date("2026-10-27T10:00:00Z"), requestHash: top }];
    expect(await start({ wire: wire({ bracket: { choice: "keep", target: 5, low: 4 } }) })).toMatchObject({ kind: "started" });
    expect(await start({ wire: wire({ bracket: { choice: "keep", target: 5 } }) })).toMatchObject({ kind: "confirm" });
  });

  it("reserves v2's feature with the count, the request and the bracket choice, after reaping", async () => {
    await start({ request: "more draw", wire: wire({ bracket: { choice: "down", target: 2 } }), runId: "r" });
    expect(s.reaped).toBe(1);
    const [, , fingerprint, readVersion, opts] = s.started[0] as [string, string, string, number, Record<string, unknown>];
    expect([fingerprint, readVersion]).toEqual(["fp", 3]);
    expect(opts).toMatchObject({
      runId: "r",
      v2: {
        requestedCount: 3, requestText: "more draw", bracket: { choice: "down", target: 2 },
        report: { hadNotes: true, v2: { requestHash: requestHash({ count: 3, text: "more draw", bracketChoice: "down", bracketTarget: 2 }) } },
        // The list it read: the list's own fingerprint (not the run's input fingerprint) and every card, commander included.
        readList: { fingerprint: listFingerprint(head), cardIds: [...body, "Basic", "cmd"].sort() },
      },
    });
  });

  it("records a description only when the run reads one: never a tagline a written plan stands in for", async () => {
    const recorded = () => (s.started.at(-1) as [unknown, unknown, unknown, unknown, { v2: { report: { hadDescription?: boolean } } }])[4].v2.report.hadDescription;
    s.inputs = inputs({ intent: "This deck rocks!", intentIsNote: false });
    await start();
    expect(recorded()).toBe(true);
    s.overview = { strategy: [], keyCards: [], wins: { note: null, text: "Swing.", parts: [{ label: "Swing", cards: [{ oracleId: body[0], name: body[0] }] }] } };
    await start();
    expect(recorded()).toBe(false);
    s.inputs = inputs({ intent: "Make them fight.", intentIsNote: true });
    await start();
    expect(recorded()).toBe(true);
  });

  it("says the start's own refusals", async () => {
    s.start = { kind: "in_flight" };
    expect(await start()).toMatchObject({ kind: "refused" });
  });
});

describe("the v2 run's work", () => {
  async function run(over: Partial<Parameters<typeof startTuningV2>[0]> = {}) {
    const started = await start(over);
    if (started.kind !== "started") throw new Error(`not started: ${started.kind}`);
    const revalidate = vi.fn();
    await started.work(revalidate);
    return revalidate;
  }

  it("saves the additions once they are checked, marks them in, then the cuts, and settles spent", async () => {
    s.lookFacts = true;
    const revalidate = await run();
    expect(s.streamed).toBe(0);
    // The stub answers each call's own ask, ceil(1.5 × 3) = 5 (not N, which left every list under-produced).
    const adds = STUB_ADDITIONS.slice(0, 5).map((n) => `line add ${n}`);
    const cuts = body.slice(0, 5).map((n) => `line cut ${n}`);
    expect(s.events).toEqual(["cutAsk 5", ...adds, "in add true", ...cuts, "in cut true"]);
    const [handle, outcome, report, settleAs] = s.persisted[0] as [unknown, unknown, { keptCount: number; v2: Record<string, unknown> }, string];
    expect(handle).toEqual({ runId: "run_1", callId: "call_1" });
    expect(outcome).toEqual({ status: "ok" });
    expect(settleAs).toBe("spent");
    expect(report.keptCount).toBe(10);
    expect(report.v2).toMatchObject({ in: { add: true, cut: true }, callCount: 4, underProduced: { add: false, cut: false } });
    expect(revalidate).toHaveBeenCalledTimes(1);
  });

  it("asks the new-set read with the run's request, and a failed read leaves the run as it was (new cards for your decks)", async () => {
    s.newSetFails = true;
    await run({ request: "Look through the new Fixture Set cards." });
    expect(s.newSetArgs).toMatchObject({ request: "Look through the new Fixture Set cards.", ownedOnly: null });
    expect(s.persisted[0]?.[3]).toBe("spent");
  });

  it("sends the Maybeboard's cards and records them, and a failed read leaves the run silent about them", async () => {
    const recorded = (i: number) => (s.persisted[i] as [unknown, unknown, { v2: { maybeIds?: string[] } }])[2].v2.maybeIds;
    s.maybe = ["m1", "m2"];
    await run();
    expect(s.maybePacked).toEqual(["m1", "m2"]);
    expect(recorded(0)).toEqual(["m1", "m2"]);
    expect(s.events).not.toContain("maybe dropped");
    s.events = [];
    s.maybeFails = "cards";
    await run();
    expect(s.maybePacked).toBeUndefined();
    expect(recorded(1)).toBeUndefined();
    expect(s.events[0]).toBe("maybe dropped");
    expect(s.persisted[1]?.[3]).toBe("spent");
  });

  it("runs on the pack the card-facts read returns, and a failed read leaves the run as it was (prompt v17)", async () => {
    s.factsLock = body[0];
    await run({ request: "swap one out" });
    expect(s.factsAsked).toBe("swap one out");
    expect(s.events).not.toContain(`line cut ${body[0]}`);
    s.events = [];
    s.factsFail = true;
    await run({ request: "swap one out" });
    expect(s.events).toContain(`line cut ${body[0]}`);
    expect(s.persisted[1]?.[3]).toBe("spent");
  });

  it("a run that finds nothing gives both back and is noted, and past three in a day it keeps 1", async () => {
    s.custom = () => answer([]);
    await run();
    expect(s.persisted.map((p) => [p[3], p[5], p[6]])).toEqual([["refunded", undefined, "nothing_valid"]]);
    s.returned = 3;
    await run();
    expect([s.persisted[1]?.[3], s.persisted[1]?.[5], s.persisted[1]?.[6]]).toEqual(["spent", 1, null]);
    expect(s.noted).toEqual(["user_1", "user_1"]);
  });

  it("a run that finds swaps costs the same whatever came before it, and is never noted", async () => {
    s.returned = 3;
    await run();
    expect([s.persisted[0]?.[3], s.persisted[0]?.[5]]).toEqual(["spent", undefined]);
    expect(s.noted).toEqual([]);
  });

  it("Keep saves a cut that lowers the bracket alone when a kept addition makes up for it (run 77eea9f4)", async () => {
    s.soloCut = body[0];
    await run({ wire: wire({ bracket: { choice: "keep", target: 3 } }) });
    expect(s.pairs).toEqual([`${body[0]}+${STUB_ADDITIONS[0]}`]);
    expect(s.events).toContain(`line cut ${body[0]}`);
  });

  it("Down drops an addition whose card alone bars the target, a restriction the player chose", async () => {
    await run({ wire: wire({ bracket: { choice: "down", target: 2 } }) });
    expect(s.events).not.toContain(`line add ${STUB_ADDITIONS[1]}`);
    const report = (s.persisted[0] as [unknown, unknown, { drops: { rule: string }[] }])[2];
    expect(report.drops.map((d) => d.rule)).toContain("bracketAim");
  });

  it("a failed catalog read fails the run as the app's error, never as the model's malformed reply (pre-open review)", async () => {
    s.failResolve = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await run();
    log.mockRestore();
    expect(s.persisted).toEqual([]);
    expect(s.failed).toHaveLength(1);
  });

  it("makes no further model call once a catalog read has failed (PR #2316 review)", async () => {
    s.failResolve = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await run();
    log.mockRestore();
    // The first call's read failed: no additions refill (which a list kept empty would otherwise start) and no cut call.
    expect(s.calls).toEqual(["additions"]);
    expect(s.failed).toHaveLength(1);
  });

  it("two streams naming a card at once share ONE catalog read, and neither validates before it lands (PR #2316 review)", async () => {
    // Call 1 keeps one addition, so the additions refill and the cut call stream side by side (H2). The cut call names
    // "Shared" first and its read is held; the refill names it while that read is still out.
    let release!: () => void;
    s.gate = new Promise((res) => { release = res; });
    s.slowName = "Shared";
    s.custom = ({ stage }) => {
      if (stage === "additions") return answer([{ card: "Fresh" }]);
      if (stage === "cuts") return answer([{ card: "Shared" }]);
      if (stage === "additionsRefill") return answer([{ card: "Shared", waitMs: 5 }]);
      return answer([]);
    };
    setTimeout(() => release(), 30);
    await run({ wire: wire({ requestedCount: 2 }) });
    expect(s.reads.filter((names) => names.includes("Shared"))).toHaveLength(1);
    // The refill's addition validated against the row the cut call's read brought in: kept and saved, never dropped as a
    // card that does not exist.
    expect(s.events).toContain("line add Shared");
    const report = (s.persisted[0] as [unknown, unknown, { drops: { rule: string }[] }])[2];
    expect(report.drops.map((d) => d.rule)).not.toContain("cardExists");
  });

  it("chips each line on a focus run before it is saved, as v10 does (strategyChips)", async () => {
    const add = STUB_ADDITIONS[0];
    s.inputs = inputs({ focus: "tokens" });
    s.runStrategy = {
      key: "tokens", name: "Tokens", copies: 4, top: ["tokens"],
      cards: body.map((oracleId) => ({ oracleId, typeLine: "Creature", manaValue: 2, keywords: [], quantity: 1, themes: [] })),
      names: new Map(body.map((n) => [n, n])),
    };
    s.addCards = new Map([[add, { oracleId: add, typeLine: "Artifact", manaValue: 2, keywords: [], quantity: 1, themes: ["tokens"] }]]);
    await run();
    const added = s.lines.find((l) => l.addOracleId === add)!;
    expect(added.evidence[0]).toEqual({ kind: "focus", value: "Tokens 4 \u2192 5" });
    // An addition off the focus gets no chip; a cut on none of the top strategies leads with the app's own.
    expect(s.lines.find((l) => l.addOracleId === STUB_ADDITIONS[1])!.evidence.some((c) => c.kind === "focus")).toBe(false);
    expect(s.lines.find((l) => l.cutOracleId === body[0])!.evidence[0]).toEqual({ kind: "decklist", value: "on none of the top 1" });
  });

  // Spec §4: v2 has no owned-only fallback. An owned-only focus run whose shortlist and owned focus candidates are both
  // empty must not read its focus candidates without the owned rule: the model would be shown cards to buy that the
  // validator then drops as notOwned.
  it("an owned-only focus run never offers a focus candidate that is not owned with a free copy", async () => {
    const buyable = { oracleId: "buy", name: "Buy", typeLine: "Artifact", roles: [] };
    s.inputs = inputs({ focus: "tokens", limits: { capCents: null, sets: [], ownedOnly: true } });
    s.runStrategy = { key: "tokens", name: "Tokens", copies: 4, top: ["tokens"], cards: [], names: new Map() };
    s.focusLoad = (limits) => (limits.ownedOnly ? [] : [buyable]);
    await run();
    expect(s.focusPacked).toEqual([]);
    expect(s.packArgs!.ownedCandidates).toEqual([]);
  });

  it("an owned-only focus run offers its owned focus candidates and joins them to the shortlist", async () => {
    const ownedFree = { oracleId: "own", name: "Own", typeLine: "Artifact", roles: [] };
    s.inputs = inputs({ focus: "tokens", limits: { capCents: null, sets: [], ownedOnly: true } });
    s.runStrategy = { key: "tokens", name: "Tokens", copies: 4, top: ["tokens"], cards: [], names: new Map() };
    s.focusLoad = (limits) => (limits.ownedOnly ? [ownedFree] : [{ ...ownedFree, oracleId: "buy", name: "Buy" }]);
    await run();
    expect(s.focusPacked).toEqual([ownedFree]);
    expect(s.packArgs!.ownedCandidates).toEqual([{ oracleId: "own", name: "Own", typeLine: "Artifact" }]);
    expect(s.packArgs!.ownedCandidatesComplete).toBe(true);
  });

  // Review: the pool may be called spent only when every tier of it is complete (`engine.ts` `poolExhausted`).
  it("an owned-only run's pool is incomplete when its focus candidates hit their cap or its shortlist stopped at the page limit", async () => {
    const ownedFree = { oracleId: "own", name: "Own", typeLine: "Artifact", roles: [] };
    s.inputs = inputs({ focus: "tokens", limits: { capCents: null, sets: [], ownedOnly: true } });
    s.runStrategy = { key: "tokens", name: "Tokens", copies: 4, top: ["tokens"], cards: [], names: new Map() };
    s.focusLoad = () => [ownedFree];
    s.focusComplete = false;
    await run();
    expect(s.packArgs!.ownedCandidatesComplete).toBe(false);

    s.focusComplete = true;
    s.ownedComplete = false;
    s.inputs = inputs({ limits: { capCents: null, sets: [], ownedOnly: true } });
    s.ownedShortlist = [{ oracleId: "own", name: "Own", typeLine: "Artifact" }];
    await run();
    expect(s.packArgs!.ownedCandidatesComplete).toBe(false);
  });

  // Prompt v12: the off-index tier fills the room the first tier leaves, never repeats one of its cards, and carries its
  // own completeness to the pack.
  it("an owned-only run reads the off-index tier into the room the shortlist leaves, with its completeness", async () => {
    s.inputs = inputs({ limits: { capCents: null, sets: [], ownedOnly: true } });
    s.ownedShortlist = [{ oracleId: "own", name: "Own", typeLine: "Artifact" }];
    s.offIndex = [{ oracleId: "off", name: "Off", typeLine: "Artifact" }];
    s.offIndexComplete = false;
    await run();
    expect(s.offIndexArgs!.max).toBe(40);
    expect([...s.offIndexArgs!.exclude!]).toEqual(["own"]);
    expect(s.byJobKeys).toMatchObject({ focuses: [], top: [] });
    // Both of two picks are asked for.
    s.inputs = inputs({ focus: toFocus(["tokens", "mill"]), limits: { capCents: null, sets: [], ownedOnly: true } });
    s.runStrategy = { key: "tokens", name: "Tokens", copies: 4, top: ["tokens"], cards: [], names: new Map(), also: { key: "mill", name: "Mill", copies: 2 } };
    await run();
    expect(s.byJobKeys).toMatchObject({ focuses: ["tokens", "mill"] });
    s.inputs = inputs({ limits: { capCents: null, sets: [], ownedOnly: true } });
    s.runStrategy = null;
    // A card found by what it does is never offered again by the tier after it.
    s.byJob = [{ oracleId: "job", name: "Job", typeLine: "Instant", does: ["Burn"] }];
    await run();
    expect([...s.offIndexArgs!.exclude!]).toEqual(["own", "job"]);
    // That read failing leaves the run its other lists.
    s.byJobFails = true;
    await run();
    expect([...s.offIndexArgs!.exclude!]).toEqual(["own"]);
    s.byJobFails = false;
    expect(s.packArgs).toMatchObject({ ownedOffIndex: s.offIndex, ownedOffIndexComplete: false, ownedCandidatesComplete: true });

    s.offIndexComplete = true;
    await run();
    expect(s.packArgs!.ownedOffIndexComplete).toBe(true);

    // A first tier of 60 leaves 20 of the 80: the room follows the first tier's size, under the off-index cap.
    s.ownedShortlist = Array.from({ length: 60 }, (_, i) => ({ oracleId: `own${i}`, name: `Own ${i}`, typeLine: "Artifact" }));
    await run();
    expect(s.offIndexArgs!.max).toBe(20);
  });

  it("a run that is no longer pending fails before the cut call or a second look is made (round 2)", async () => {
    s.goneRun = true;
    s.lookFacts = true;
    s.custom = ({ stage }) => answer(stage === "additions" ? [{ card: "Fresh" }, { card: "Other" }, { card: "Third" }] : []);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await run();
    log.mockRestore();
    expect(s.calls).toEqual(["additions"]);
    expect(s.persisted).toEqual([]);
    expect(s.failed).toHaveLength(1);
  });

  it("a failed line save fails the run the P4 way, never charging, never throwing", async () => {
    s.failInsert = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const revalidate = await run();
    log.mockRestore();
    expect(s.persisted).toEqual([]);
    expect(s.failed).toEqual([[{ runId: "run_1", callId: "call_1" }, []]]);
    expect(revalidate).toHaveBeenCalledTimes(1);
  });
});

// Prompt v12: the off-index tier fills only the room the index cards and focus candidates leave, at most its own cap.
describe("ownedOffIndexRoom", () => {
  it("is the room under the pool's total, never past the tier's own cap, never below zero", () => {
    expect(ownedOffIndexRoom(0)).toBe(40);
    expect(ownedOffIndexRoom(40)).toBe(40);
    expect(ownedOffIndexRoom(50)).toBe(30);
    expect(ownedOffIndexRoom(80)).toBe(0);
    expect(ownedOffIndexRoom(95)).toBe(0);
  });
});
