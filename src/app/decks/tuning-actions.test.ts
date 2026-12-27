import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

// The reader's resolved switches: a sentinel holding no variable, so a write is
// seen to receive exactly the env the action resolved, and a failing diff prints nothing real.
const ENV = vi.hoisted(() => ({ SENTINEL: "resolved" }) as unknown as NodeJS.ProcessEnv);
vi.mock("../../lib/flags/request", () => ({ requestFlags: vi.fn(async () => ENV) }));

// The actions are public endpoints: what the tests pin is what they do with a wire value that
// is not what the TypeScript type claims.
const calls = vi.hoisted(() => ({ stateOpts: undefined as { runId?: string | null; head?: unknown } | undefined, head: { list: "now" }, inputs: 0, started: 0, applied: 0, saved: 0, startOpts: undefined as unknown, startKind: "in_flight",
  resolveAsked: [] as unknown[], catalog: new Map<string, string>(), savedText: [] as string[], modelQueue: [] as unknown[], modelCalls: 0, onModelCall: undefined as ((req: unknown) => void) | undefined, lockedIds: [] as string[], runPending: true, reachModel: false, finished: [] as unknown[][], modelRequest: undefined as unknown, modelOutcome: undefined as unknown,
  contextRead: 0, packInput: undefined as unknown, allLocked: null as string | null,
  // H35, PR 4a (8-asked/5-kept): a test-supplied pack and catalog, so a full run can reach the
  // real catalog read, price read and `validateSuggestions` rather than throwing on a bare `db`
  // stub. `persisted` captures `persistRun`'s own arguments, the first of which is `withBracketAfter`'s
  // return — mocked here to echo its own `sized` argument back, since the real slicing happens
  // BEFORE that call.
  evidencePack: undefined as unknown, catalogRows: [] as unknown[], persisted: [] as unknown[][],
  // Review round 4: configurable so a test can prove the mocked reads actually flow into the
  // hard filters, not just that the validator's own unit tests apply them in isolation.
  priceRows: new Map<string, number>(), ownedIds: new Set<string>(), freeCopies: new Map<string, number>(),
  // The owned shortlist `loadOwnedCandidates` returns for an owned-only run, and the arguments it got.
  ownedCandidates: [{ oracleId: "own0", name: "Own 0", typeLine: "Artifact" }] as { oracleId: string; name: string; typeLine: string }[],
  candidateArgs: undefined as unknown,
  // The ONE source of truth for limits: `tuningInputs` hands it to `runTuning`, which passes the
  // SAME value on to `buildEvidencePack` — so the mocked pack mirrors whatever was read in,
  // rather than risking two configs that could silently disagree with production's own flow.
  limits: { capCents: null as number | null, sets: [] as readonly string[], ownedOnly: false },
  // `saveDeckHeader`'s one query shape: `db.update(decks).set(values).where(cond).returning(shape)`.
  // `headerUpdateRows` is the row count the "owned deck" where-clause would have matched —
  // set to `[]` to simulate a deck that is not this user's (or does not exist).
  headerUpdates: [] as { set: unknown }[], headerUpdateRows: [{ id: "deck_1" }] as { id: string }[],
  // The WHERE condition passed to `saveDeckHeader`'s update, one per call — rendered to SQL
  // in the test itself, the same way `combo-map-action.test.ts` proves its own scoping.
  headerWhere: [] as unknown[] }));

vi.mock("../../lib/auth", () => ({ requireUserId: async () => "user_1" }));
// The reader's zone is read in the request (the run settles in after(), where no cookie is readable) and handed on.
vi.mock("../../lib/zone/server", () => ({ resolveZone: async () => "America/Denver" }));
// Suggested changes has no switch: its own retired 2026-11-01, the Analysis tab's it mounts on too, and v2's 2026-12-21.
// The catalog read behind a tag: the real module would reach the (stubbed) database. The stand-in knows only the
// ids a test puts in `catalog`; any other id is unknown to it, so its tag degrades to the name it carried, and
// every ask is recorded with whether it was the Commander-legal lookup.
vi.mock("../../lib/decks/notes-store", () => ({
  currentLegalNames: async (ids: string[]) => { calls.resolveAsked.push({ commanderLegalOnly: true }); return new Map(ids.flatMap((id) => (calls.catalog.has(id) ? [[id, calls.catalog.get(id)!] as const] : []))); },
  currentNames: async (ids: string[]) => { calls.resolveAsked.push({ commanderLegalOnly: false }); return new Map(ids.flatMap((id) => (calls.catalog.has(id) ? [[id, calls.catalog.get(id)!] as const] : []))); },
}));
// `updateTag` too: `saveDeckHeader`'s name path reaches `revalidateClaims` → `revalidateUserLists`.
vi.mock("next/cache", () => ({ revalidatePath: () => undefined, updateTag: () => undefined }));
// `after()` runs the run's model call and settle once the response is sent: tests collect them and
// wait for them where the real server would have finished them.
const later = vi.hoisted(() => ({ queue: [] as (() => Promise<unknown>)[] }));
vi.mock("next/server", () => ({ after: (fn: () => Promise<unknown>) => { later.queue.push(fn); } }));
// The Tuning intro's seen mark (R5c G1): written in after(), apart from the run, its failure reported and swallowed.
const intro = vi.hoisted(() => ({ marks: [] as string[], fail: false, reported: [] as string[] }));
vi.mock("../../lib/tuning/intro-seen", () => ({
  markTuningIntroSeen: async (userId: string) => {
    intro.marks.push(userId);
    if (intro.fail) throw new Error("mark write failed");
    return true;
  },
}));
vi.mock("../../lib/sentry/capture", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/sentry/capture")>()),
  captureServerError: (tag: string) => { intro.reported.push(tag); },
}));
vi.mock("../../db", () => ({
  db: {
    update: () => ({
      set: (values: unknown) => ({
        where: (cond: unknown) => {
          calls.headerWhere.push(cond);
          return {
            returning: async () => {
              calls.headerUpdates.push({ set: values });
              return calls.headerUpdateRows;
            },
          };
        },
      }),
    }),
    // The one catalog read `runTuning` makes after a reply: `db.select({...}).from(cards).where(...)`.
    // Canned, never a real query — `calls.catalogRows` is the only thing a test configures.
    select: () => ({ from: () => ({ where: async () => calls.catalogRows }) }),
  },
}));
vi.mock("../../lib/decks/availability-query", () => ({
  // SLEEVEABLE MEANS SLEEVEABLE (review round 6): a row absent here reads as "nothing known",
  // same as `fill.ts`'s own predicate (`a === undefined || a.free > 0`).
  loadAvailability: async () => {
    return new Map([...calls.freeCopies].map(([id, free]) => [id, { free }]));
  },
}));
vi.mock("../../lib/decks/price-query", () => ({
  loadPrices: async () => {
    if (calls.priceRows.size === 0) return { prices: new Map(), newestAsOf: null };
    const asOf = new Date(0);
    const prices = new Map([...calls.priceRows].map(([id, cents]) => [id, { cents, foilCents: null, etchedCents: null, asOf }]));
    return { prices, newestAsOf: asOf };
  },
}));
// The env each mocked read or write was handed, by name.
const envs = vi.hoisted(() => ({ seen: {} as Record<string, unknown[]> }));
const sawEnv = (name: string, env: unknown) => { (envs.seen[name] ??= []).push(env); };
vi.mock("../../lib/decks/tuning-read", () => ({
  tuningInputs: async () => {
    calls.inputs += 1;
    return {
      head: calls.head, games: [], intent: null, declared: null, fingerprint: "fp", locked: calls.lockedIds, allLocked: calls.allLocked,
      limits: calls.limits,
    };
  },
  // A deck whose last run saw exactly this fingerprint: the gate reads `unchanged`.
  readTuningState: async (_d: string, _u: string, _f: string, _n: Date, opts?: { allLocked?: string | null; runId?: string | null; head?: unknown }, env?: unknown) => (sawEnv("readTuningState", env), calls.stateOpts = opts, {
    run: { id: "r", status: "ok" }, items: [], lastOkFingerprint: "fp", lastOkAt: new Date(),
    stale: false, modelVersionMoved: false, retired: null, allowance: { used: 0, limit: 5, reopensAt: null, nextAt: null }, gameCount: 0, newestPriceAsOf: null,
    allLocked: opts?.allLocked ?? null,
  }),
  readOwnedOracleIds: async () => calls.ownedIds,
  readTuningContext: async () => { calls.contextRead += 1; return { overview: { strategy: ["Attack."], keyCards: ["Oxen"] }, universal: [{ oracleId: "ring", name: "Sol Ring" }] }; },
  profileOfHead: async (_head: unknown, env?: unknown) => {
    sawEnv("profileOfHead", env);
    if (!calls.reachModel) throw new Error("stop after the gate");
    return { cards: [], skeleton: { staples: [] }, commanderOracleIds: ["cmd"], colours: { identity: ["W"] } };
  },
  // Echoes its own `sized` argument back: the real 8-to-5 slice happens before this call, so
  // this must never reshape what reaches `persistRun`.
  withBracketAfter: async (..._args: unknown[]) => (sawEnv("withBracketAfter", _args[4]), _args[3]),
  commanderName: async () => "Kykar, Wind's Fury",
}));
const winNote = vi.hoisted(() => ({ saved: [] as string[] }));
vi.mock("../../lib/how-deck-wins/store", () => ({ saveWinNote: async (_d: string, _u: string, text: string) => { winNote.saved.push(text); return "saved"; } }));
vi.mock("../../lib/tuning/run-store", () => ({
  saveIntent: async (_deck: string, _user: string, raw: string) => { calls.saved += 1; calls.savedText.push(raw); return "saved"; },
  startRun: async (...args: unknown[]) => {
    calls.started += 1;
    calls.startOpts = args[4];
    return calls.startKind === "started" ? { kind: "started", runId: "run_1", callId: "call_1" } : { kind: calls.startKind };
  },
  finishRun: async (...args: unknown[]) => { calls.finished.push(args); return true; },
  persistRun: async (...args: unknown[]) => { calls.persisted.push(args); return true; },
  runIsPending: async () => calls.runPending,
}));
vi.mock("../../lib/profile/play", () => ({ buildPlayGroup: () => ({}) }));
vi.mock("../../lib/tuning/owned-candidates", () => ({
  loadOwnedCandidates: async (args: unknown) => { calls.candidateArgs = args; return calls.ownedCandidates; },
}));
vi.mock("../../lib/tuning/evidence", () => ({
  buildEvidencePack: (input: { limits: unknown }) => {
    calls.packInput = input;
    // Mirrors the real flow: `runTuning` passes the SAME `limits` it read from `tuningInputs` on
    // to `buildEvidencePack`, so the mocked pack never risks disagreeing with it.
    return { notes: null, ...(calls.evidencePack as object ?? { cards: [] }), limits: input.limits };
  },
}));
vi.mock("../../lib/tuning/prompt", () => ({ buildPrompt: () => ({ system: "s", user: "u" }) }));
// A reply that came back, billed, and names cards: the catalog read after it is what throws here,
// since `db` is a stub.
vi.mock("../../lib/model/client", () => ({
  callModel: async (req: unknown) => {
    calls.modelRequest = req;
    calls.modelCalls += 1;
    calls.onModelCall?.(req);
    if (calls.modelQueue.length > 0) return calls.modelQueue.shift();
    return calls.modelOutcome ?? {
      ok: true,
      value: { additions: [{ card: "Sol Ring" }], cuts: [{ card: "Island" }] },
      usage: { inputTokens: 4_000, outputTokens: 900, cacheReadTokens: 0, cacheWriteTokens: 0 },
    };
  },
}));
// Suggested changes v2's run (plan 2026-10-27, PR 3): its start is stood in for, so these tests pin the ACTION's branch
// (which presses reach v2, what reaches it, what comes back); the run itself is `v2/run.test.ts`'s. Its pure wire check
// is the real one.
const v2 = vi.hoisted(() => ({ starts: [] as unknown[], next: { kind: "started" } as Record<string, unknown>, worked: 0 }));
vi.mock("../../lib/tuning/v2/run", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/tuning/v2/run")>()),
  startTuningV2: async (args: unknown) => {
    v2.starts.push(args);
    return v2.next.kind === "started" ? { kind: "started", runId: "run_v2", work: async () => { v2.worked += 1; } } : v2.next;
  },
}));
vi.mock("../../lib/tuning/verdicts", () => ({
  applyItem: async () => { calls.applied += 1; return "deck"; },
  undoItem: async () => "deck",
  setDismissed: async () => "deck",
}));

import { lockedCardsCopy } from "../../lib/copy/locked-cards";
import { creditsCopy } from "../../lib/copy/credits";
import { deckTuningCopy } from "../../lib/copy/deck-tuning";
import { howDeckWinsCopy } from "../../lib/copy/how-deck-wins";
import { requestFlags } from "../../lib/flags/request";
import { deckDescriptionCopy } from "../../lib/copy/deck-description";
import { boxRawMax } from "../../lib/cards/tagged-text";
const NOTES_RAW_MAX = boxRawMax(500, 3);
import {
  applySuggestion,
  readTuningPanel,
  undoSuggestion,
  hideTuningIntro,
  runTuning as runTuningRequest,
  saveDeckDescription,
  saveDeckWinNote,
  saveDeckHeader,
  saveDeckLimits,
  type V2RunOpts,
} from "./tuning-actions";

const DECK = "11111111-1111-4111-8111-111111111111";

/** The request, then the work it handed to `after()`, as the server finishes them. */
async function runTuning(...args: Parameters<typeof runTuningRequest>) {
  const result = await runTuningRequest(...args);
  await Promise.all(later.queue.splice(0).map((f) => f()));
  return result;
}

beforeEach(() => {
  envs.seen = {};
  calls.inputs = 0;
  calls.started = 0;
  calls.applied = 0;
  calls.saved = 0;
  calls.savedText = [];
  calls.startKind = "in_flight";
  calls.allLocked = null;
  calls.reachModel = false;
  calls.finished = [];
  calls.modelRequest = undefined;
  calls.modelOutcome = undefined;
  calls.modelQueue = [];
  calls.resolveAsked = [];
  calls.catalog = new Map();
  calls.lockedIds = [];
  calls.runPending = true;
  calls.modelCalls = 0;
  calls.contextRead = 0;
  calls.packInput = undefined;
  calls.headerUpdates = [];
  calls.headerWhere = [];
  calls.headerUpdateRows = [{ id: "deck_1" }];
  calls.evidencePack = undefined;
  calls.catalogRows = [];
  calls.persisted = [];
  calls.priceRows = new Map();
  calls.ownedIds = new Set();
  calls.freeCopies = new Map();
  calls.ownedCandidates = [{ oracleId: "own0", name: "Own 0", typeLine: "Artifact" }];
  calls.candidateArgs = undefined;
  calls.limits = { capCents: null, sets: [], ownedOnly: false };
  calls.stateOpts = undefined;
  later.queue.length = 0;
  intro.marks = [];
  intro.fail = false;
  intro.reported = [];
  v2.starts = [];
  v2.next = { kind: "started" };
  v2.worked = 0;
});

describe("runTuning after the call returned", () => {
  it("settles a throw past the reply with the usage the reply billed, logging it rather than throwing", async () => {
    calls.startKind = "started";
    calls.reachModel = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(runTuning(DECK, { anyway: true })).resolves.toEqual({ ok: true });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
    expect(calls.finished).toEqual([[
      { runId: "run_1", callId: "call_1" },
      { status: "failed", errorClass: "upstream_busy", droppedCount: undefined },
      [{ model: "claude-sonnet-5-5", usage: { inputTokens: 4_000, outputTokens: 900, cacheReadTokens: 0, cacheWriteTokens: 0 }, step: "suggest", effort: "medium" }],
    ]]);
  });
});

describe("runTuning returns before the model is called", () => {
  it("reserves the run and answers ok, leaving the call and its settle to after()", async () => {
    calls.startKind = "started";
    calls.reachModel = true;
    await expect(runTuningRequest(DECK, { anyway: true })).resolves.toEqual({ ok: true });
    expect(calls.started).toBe(1);
    expect(calls.modelRequest).toBeUndefined();
    expect(calls.finished).toEqual([]);
    // The run's work and the intro's seen mark, apart.
    expect(later.queue).toHaveLength(2);
    expect(intro.marks).toEqual([]);
    await Promise.all(later.queue.splice(0).map((f) => f()));
    expect(calls.modelRequest).toBeDefined();
    expect(intro.marks).toEqual(["user_1"]);
  });

  it("schedules nothing when the run was refused before a unit was held", async () => {
    calls.startKind = "allowance";
    await runTuningRequest(DECK, { anyway: true });
    expect(later.queue).toHaveLength(0);
  });
});

describe("runTuning's model call (v2)", () => {
  it("asks for medium effort, with the retry floor inside the one deadline", async () => {
    calls.startKind = "started";
    calls.reachModel = true;
    await runTuning(DECK, { anyway: true }).catch(() => undefined);
    expect(calls.modelRequest).toMatchObject({ model: "claude-sonnet-5-5", effort: "medium", deadlineMs: 110_000, retryFloorMs: 70_000 });
  });

  it("hands the deck's overview and the universal staples to the pack", async () => {
    calls.startKind = "started";
    calls.reachModel = true;
    await runTuning(DECK, { anyway: true }).catch(() => undefined);
    expect(calls.contextRead).toBe(1);
    expect(calls.packInput).toMatchObject({ overview: { strategy: ["Attack."], keyCards: ["Oxen"] }, universal: [{ oracleId: "ring", name: "Sol Ring" }] });
  });

  it("hands the pack the reader's zone, read in the request, so note dates are drawn in it", async () => {
    calls.startKind = "started";
    calls.reachModel = true;
    await runTuning(DECK, { anyway: true }).catch(() => undefined);
    expect(calls.packInput).toMatchObject({ zone: "America/Denver" });
  });

  // "Additional notes" (H35, PR 4b): never saved, so the request itself carries it — trimmed,
  // and blank after trimming reads the same as none.
  it("hands the request's own notes to the pack, trimmed, and null when blank", async () => {
    calls.startKind = "started";
    calls.reachModel = true;
    await runTuning(DECK, { anyway: true, notes: "  swap out Sol Ring  " }).catch(() => undefined);
    expect(calls.packInput).toMatchObject({ notes: "swap out Sol Ring" });
    await runTuning(DECK, { anyway: true, notes: "   " }).catch(() => undefined);
    expect(calls.packInput).toMatchObject({ notes: null });
  });

  it("hands the pack the names a tagged note resolves to, asking for Commander-legal cards only", async () => {
    calls.startKind = "started";
    calls.reachModel = true;
    const tag = "[[c0ffee00-0000-4000-8000-000000000001|Sol Ring]]";
    await runTuning(DECK, { anyway: true, notes: `swap out ${tag}` }).catch(() => undefined);
    expect(calls.packInput).toMatchObject({ notes: "swap out Sol Ring" });
    expect(calls.resolveAsked).toEqual([{ commanderLegalOnly: true }]);
  });

  it("measures the cap on what a tagged note draws, so ids do not count, and refuses a fourth tag", async () => {
    calls.startKind = "started";
    calls.reachModel = true;
    const tag = (n: number) => `[[c0ffee00-0000-4000-8000-00000000000${n}|A]]`;
    // 497 letters + 3 one-letter tags draw 500 characters but carry far more raw: within the cap.
    await runTuning(DECK, { anyway: true, notes: `${"x".repeat(497)}${tag(1)}${tag(2)}${tag(3)}` }).catch(() => undefined);
    expect(calls.started).toBe(1);
    calls.started = 0;
    expect(await runTuning(DECK, { anyway: true, notes: `${tag(1)}${tag(2)}${tag(3)}${tag(4)}` })).toEqual({ ok: false, message: deckTuningCopy.run.refused });
    expect(await runTuning(DECK, { anyway: true, notes: `${"x".repeat(499)}${tag(1)}${tag(2)}` })).toEqual({ ok: false, message: deckTuningCopy.run.refused });
    expect(calls.started).toBe(0);
  });

  it("refuses a tagged note whose resolved names outgrow the cap, before a credit is reserved", async () => {
    calls.startKind = "started";
    calls.catalog.set("c0ffee00-0000-4000-8000-000000000001", "x".repeat(501));
    expect(await runTuning(DECK, { anyway: true, notes: "[[c0ffee00-0000-4000-8000-000000000001|A]]" })).toEqual({ ok: false, message: deckTuningCopy.run.refused });
    expect(calls.started).toBe(0);
  });

  it("refuses a raw notes body past the wire bound without reading it", async () => {
    calls.startKind = "started";
    const before = calls.resolveAsked.length;
    // Trailing whitespace is trimmed before any later check, so only the raw bound can tell this from a valid note.
    expect(await runTuning(DECK, { anyway: true, notes: `a${" ".repeat(NOTES_RAW_MAX)}` })).toEqual({ ok: false, message: deckTuningCopy.run.refused });
    expect(calls.resolveAsked.length).toBe(before);
    expect(calls.started).toBe(0);
  });

  it("refuses a notes string over its own character cap", async () => {
    calls.startKind = "started";
    const over = "a".repeat(501);
    const result = await runTuning(DECK, { anyway: true, notes: over });
    expect(result).toEqual({ ok: false, message: deckTuningCopy.run.refused });
    expect(calls.started).toBe(0);
  });

  // The floor itself is `client.test.ts`'s; what the action owes is that a failed outcome, whatever
  // refused it, settles as failed with its usage, which `finishRun` refunds.
  it("settles a failed call as failed with the usage it burned, never as spent", async () => {
    calls.startKind = "started";
    calls.reachModel = true;
    const usage = { inputTokens: 4_000, outputTokens: 3_600, cacheReadTokens: 0, cacheWriteTokens: 0 };
    calls.modelOutcome = { ok: false, errorClass: "malformed", usage };
    await runTuning(DECK, { anyway: true });
    expect(calls.finished).toEqual([[
      { runId: "run_1", callId: "call_1" },
      { status: "failed", errorClass: "malformed", droppedCount: undefined },
      [{ model: "claude-sonnet-5-5", usage, step: "suggest", effort: "medium" }],
    ]]);
  });
});

// H35, PR 4a: more asked than kept. Review round 2 (Low, previously missed): the production
// slice and its persisted report are otherwise unexercised, since every other test's `db` stub
// throws before reaching the catalog read. Two lists since sub-project 8: six asked in EACH, five
// kept from each.
describe("runTuning's 6-asked/5-kept slice, per list", () => {
  const LINE = (card: string) => ({
    card, rationale: "Good value for this deck.", rationaleShort: "Good value.",
    evidence: [{ kind: "decklist" as const, value: "x" }],
  });
  const SIX = Array.from({ length: 6 }, (_, i) => i);
  const ADDS = SIX.map((i) => LINE(`Add ${i}`));
  const CUTS = SIX.map((i) => LINE(`Cut ${i}`));
  type Flagged = { addOracleId: string | null; cutOracleId: string | null }[];
  type Report = { askedCount: number; survivedCount: number; keptCount: number; drops: unknown[] };
  const persistedOnce = () => calls.persisted[0] as [unknown, Flagged, number, unknown, Report];

  beforeEach(() => {
    calls.startKind = "started";
    calls.reachModel = true;
    calls.modelOutcome = {
      ok: true,
      value: { additions: ADDS, cuts: CUTS },
      usage: { inputTokens: 4_000, outputTokens: 900, cacheReadTokens: 0, cacheWriteTokens: 0 },
    };
    calls.evidencePack = {
      commanders: [{ oracleId: "cmd", name: "Commander" }],
      colorIdentity: [],
      cards: SIX.map((i) => ({ oracleId: `cut${i}`, name: `Cut ${i}`, commander: false })),
      play: { games: [], summary: { count: 0, record: { wins: 0, losses: 0, draws: 0 }, marked: 0, axes: [] } },
      intent: null,
      limits: { capCents: null, sets: [], ownedOnly: false },
    };
    calls.catalogRows = SIX.flatMap((i) => [
      { oracleId: `add${i}`, name: `Add ${i}`, colorIdentity: [], commanderLegal: true, printedInSelectedSets: true },
      { oracleId: `cut${i}`, name: `Cut ${i}`, colorIdentity: [], commanderLegal: true, printedInSelectedSets: true },
    ]);
  });

  // Admin adoption 6c: every read and write the tuning actions reach takes the env the action resolved for
  // the reader. Identity with the sentinel as a boolean, so a failing diff prints nothing real.
  it("hands the reader's resolved env to every read and write it reaches", async () => {
    await runTuning(DECK, { anyway: true });
    expect(calls.persisted).toHaveLength(1);
    await readTuningPanel(DECK);
    // `tuningInputs` took it too until the store choice's switch retired (2026-12-21): it reads no switch now.
    const names = ["readTuningState", "profileOfHead", "withBracketAfter"];
    for (const name of names) {
      const seen = envs.seen[name] ?? [];
      expect(seen.length, name).toBeGreaterThan(0);
      for (const env of seen) expect(env === ENV, name).toBe(true);
    }
  });

  it("applies and undoes a line for the reader", async () => {
    const ITEM = "44444444-4444-4444-8444-444444444444";
    expect(await applySuggestion(ITEM)).toEqual({ ok: true });
    expect(calls.applied).toBe(1);
    expect(await undoSuggestion(ITEM)).toEqual({ ok: true });
  });

  it("keeps only the first five of six valid survivors in EACH list, additions first", async () => {
    await runTuning(DECK, { anyway: true });
    expect(calls.persisted).toHaveLength(1);
    const [, flagged, droppedCount, , report] = persistedOnce();
    expect(flagged).toHaveLength(10);
    expect(flagged.slice(0, 5).map((f) => [f.addOracleId, f.cutOracleId])).toEqual(
      [0, 1, 2, 3, 4].map((i) => [`add${i}`, null]),
    );
    expect(flagged.slice(5).map((f) => [f.addOracleId, f.cutOracleId])).toEqual(
      [0, 1, 2, 3, 4].map((i) => [null, `cut${i}`]),
    );
    expect(droppedCount).toBe(0);
    expect(report).toEqual({ askedCount: 12, survivedCount: 12, keptCount: 10, hadNotes: false, drops: [] });
  });

  // The refund floor (Hugh, 2026-10-11): fewer than three kept, or under a third of what the model
  // returned, still shows what held up and gives the credit back. `persistRun`'s sixth argument is how
  // the run settles; the report carries `refunded` for the panel's note.
  describe("the refund floor", () => {
    const bogus = (n: number, tag: string) => Array.from({ length: n }, (_, i) => LINE(`${tag} ${i} that is not a card`));
    const run = async (adds: ReturnType<typeof LINE>[], cuts: ReturnType<typeof LINE>[]) => {
      calls.modelOutcome = {
        ok: true, value: { additions: adds, cuts },
        usage: { inputTokens: 4_000, outputTokens: 900, cacheReadTokens: 0, cacheWriteTokens: 0 },
      };
      await runTuning(DECK, { anyway: true });
      const [, , , , report, settleAs] = calls.persisted[0] as [unknown, unknown, unknown, unknown, Report & { refunded?: true }, string];
      return { report, settleAs };
    };

    it("refunds 2 of 11, still persisting the two that held up", async () => {
      const { report, settleAs } = await run([...ADDS.slice(0, 2), ...bogus(4, "Add")], bogus(5, "Cut"));
      expect(report).toMatchObject({ askedCount: 11, keptCount: 2, refunded: true });
      expect(settleAs).toBe("refunded");
    });

    it("spends 3 of 8 and 9 of 10", async () => {
      const three = await run(ADDS.slice(0, 3), bogus(5, "Cut"));
      expect(three.report).toMatchObject({ askedCount: 8, keptCount: 3 });
      expect(three.report.refunded).toBeUndefined();
      expect(three.settleAs).toBe("spent");

      calls.persisted = [];
      const nine = await run(ADDS.slice(0, 5), [...CUTS.slice(0, 4), ...bogus(1, "Cut")]);
      expect(nine.report).toMatchObject({ askedCount: 10, keptCount: 9 });
      expect(nine.settleAs).toBe("spent");
    });
  });

  // "Additional notes" (H35, PR 4b): the persisted report says whether THIS run carried any,
  // since the field itself is never saved and `ReadFrom`'s "your notes" line has nothing else
  // to read.
  it("records hadNotes true on a run whose request carried notes", async () => {
    await runTuning(DECK, { anyway: true, notes: "swap out Sol Ring" });
    const [, , , , report] = calls.persisted[0] as [unknown, unknown, unknown, unknown, { hadNotes: boolean }];
    expect(report.hadNotes).toBe(true);
  });

  // Review round 4: proves the mocked `loadPrices`/`readOwnedOracleIds` results actually reach
  // the hard filters through the real wiring, not just that `validateSuggestions` applies them
  // in its own isolated unit tests.
  it("drops an addition over an active price cap, from the price read's own result", async () => {
    calls.limits = { capCents: 300, sets: [], ownedOnly: false };
    calls.priceRows = new Map([["add0", 1000], ...SIX.slice(1).map((i) => [`add${i}`, 100] as const)]);
    await runTuning(DECK, { anyway: true });
    const [, flagged, droppedCount, , report] = persistedOnce();
    expect(flagged.map((f) => f.addOracleId)).not.toContain("add0");
    expect(flagged).toHaveLength(10);
    expect(droppedCount).toBe(1);
    expect(report).toEqual({
      askedCount: 12, survivedCount: 11, keptCount: 10, hadNotes: false,
      drops: [{ side: "add", position: 0, rule: "overCap", name: "Add 0" }],
    });
  });

  it("drops an unowned addition when owned-only is active, from the ownership read's own result", async () => {
    calls.limits = { capCents: null, sets: [], ownedOnly: true };
    calls.ownedIds = new Set(SIX.slice(1).map((i) => `add${i}`));
    await runTuning(DECK, { anyway: true });
    const [, flagged, droppedCount, , report] = persistedOnce();
    expect(flagged.map((f) => f.addOracleId)).not.toContain("add0");
    expect(flagged).toHaveLength(10);
    expect(droppedCount).toBe(1);
    expect(report).toEqual({
      askedCount: 12, survivedCount: 11, keptCount: 10, hadNotes: false,
      drops: [{ side: "add", position: 0, rule: "notOwned" }],
    });
  });

  // Review round 6: "owned" alone is not "sleeveable" — a collection row with every copy
  // already claimed by another deck must still be dropped, the same rule `fill.ts`'s
  // `pool: "sleeveable"` applies (`a === undefined || a.free > 0`).
  it("drops an addition the player owns but has no free copy of", async () => {
    calls.limits = { capCents: null, sets: [], ownedOnly: true };
    calls.ownedIds = new Set(SIX.map((i) => `add${i}`));
    calls.freeCopies = new Map([["add0", 0]]);
    await runTuning(DECK, { anyway: true });
    const [, flagged, droppedCount, , report] = persistedOnce();
    expect(flagged.map((f) => f.addOracleId)).not.toContain("add0");
    expect(flagged).toHaveLength(10);
    expect(droppedCount).toBe(1);
    expect(report).toEqual({
      askedCount: 12, survivedCount: 11, keptCount: 10, hadNotes: false,
      drops: [{ side: "add", position: 0, rule: "notOwned" }],
    });
  });

  // Owned-only shows the model what the player owns (Soldiers kept no add when it was left to guess).
  it("hands an owned-only run its shortlist, and none to a run without the limit", async () => {
    calls.limits = { capCents: 500, sets: ["mh3"], ownedOnly: true };
    calls.ownedIds = new Set(SIX.map((i) => `add${i}`));
    await runTuning(DECK, { anyway: true });
    expect(calls.candidateArgs).toMatchObject({ userId: "user_1", commanderOracleIds: ["cmd"], colorIdentity: ["W"], limits: { capCents: 500, sets: ["mh3"] } });
    expect(calls.packInput).toMatchObject({ ownedCandidates: calls.ownedCandidates, ownedNone: false });
    expect((calls.packInput as { limits: { ownedOnly: boolean } }).limits.ownedOnly).toBe(true);

    calls.candidateArgs = undefined;
    calls.persisted = [];
    calls.limits = { capCents: null, sets: [], ownedOnly: false };
    await runTuning(DECK, { anyway: true });
    expect(calls.candidateArgs).toBeUndefined();
    expect((calls.packInput as { ownedCandidates?: unknown }).ownedCandidates).toBeUndefined();
  });

  // Hugh, 2026-10-11: nothing owned fits, so the adds are cards to buy, said plainly. Owned-only stops
  // filtering (it would drop every buyable add as `notOwned`), the cap and sets still hold.
  it("falls back to cards to buy when nothing the player owns fits, and says so", async () => {
    calls.limits = { capCents: 300, sets: [], ownedOnly: true };
    calls.ownedCandidates = [];
    calls.ownedIds = new Set();
    await runTuning(DECK, { anyway: true });
    const input = calls.packInput as { limits: { ownedOnly: boolean; capCents: number | null }; ownedCandidates?: unknown; ownedNone: boolean };
    expect(input.ownedNone).toBe(true);
    expect(input.limits).toEqual({ capCents: 300, sets: [], ownedOnly: false });
    expect(input.ownedCandidates).toBeUndefined();
    const [, flagged, , , report] = persistedOnce();
    expect(flagged).toHaveLength(10);
    expect(report.drops).toEqual([]);
    expect(report).toMatchObject({ ownedNone: true });
  });

  // Review round 6 (Low): the Set limit's own wiring was untested at the action level — the
  // validator test injects `printedInSelectedSets` directly, and `printed-in.test.ts`
  // reconstructs a separate query, so a regression here (an empty set list reaching the real
  // query, say) would leave both green.
  it("drops an addition printed outside the deck's selected sets, from the catalog read's own result", async () => {
    calls.limits = { capCents: null, sets: ["lea"], ownedOnly: false };
    calls.catalogRows = (calls.catalogRows as { oracleId: string }[]).map((r) => (r.oracleId === "add0" ? { ...r, printedInSelectedSets: false } : r));
    await runTuning(DECK, { anyway: true });
    const [, flagged, droppedCount, , report] = persistedOnce();
    expect(flagged.map((f) => f.addOracleId)).not.toContain("add0");
    expect(flagged).toHaveLength(10);
    expect(droppedCount).toBe(1);
    expect(report).toEqual({
      askedCount: 12, survivedCount: 11, keptCount: 10, hadNotes: false,
      drops: [{ side: "add", position: 0, rule: "offSet" }],
    });
  });

  // The hard filters belong to additions: the same cap never touches a cut.
  it("leaves the cuts alone when the cap drops every addition", async () => {
    calls.limits = { capCents: 300, sets: [], ownedOnly: false };
    calls.priceRows = new Map(SIX.map((i) => [`add${i}`, 1000] as const));
    await runTuning(DECK, { anyway: true });
    const [, flagged, droppedCount] = persistedOnce();
    expect(flagged.every((f) => f.addOracleId === null && f.cutOracleId !== null)).toBe(true);
    expect(flagged).toHaveLength(5);
    expect(droppedCount).toBe(6);
  });

  // Model tiering: a Sonnet 5.5 answer came back as one "skip" placeholder (1 in 24). One more ask, and the
  // credit goes back only when that one fails too.
  describe("an answer with nothing to show", () => {
    const USAGE = { inputTokens: 4_000, outputTokens: 900, cacheReadTokens: 0, cacheWriteTokens: 0 };
    const capped = { ok: true, value: { additions: ADDS, cuts: [] }, usage: USAGE };
    const good = { ok: true, value: { additions: [], cuts: CUTS }, usage: USAGE };
    const setup = () => {
      calls.limits = { capCents: 300, sets: [], ownedOnly: false };
      calls.priceRows = new Map(SIX.map((i) => [`add${i}`, 1000] as const));
    };

    it("asks once more, keeps the second answer, and bills both asks under the one reservation", async () => {
      setup();
      calls.modelQueue = [capped, good];
      await runTuning(DECK, { anyway: true });
      expect(calls.modelCalls).toBe(2);
      const [, flagged, , billed] = persistedOnce() as unknown as [unknown, unknown[], number, { step: string; usage: unknown }[]];
      expect(flagged).toHaveLength(5);
      // One entry per provider call, so the ledger writes one part for each.
      expect(billed.map((b) => [b.step, b.usage])).toEqual([["suggest", USAGE], ["suggest_retry", USAGE]]);
    });

    it("fails as ungrounded, billed for both asks, when the second ask is empty too", async () => {
      setup();
      calls.modelQueue = [capped, capped];
      await runTuning(DECK, { anyway: true });
      expect(calls.modelCalls).toBe(2);
      expect(calls.persisted).toHaveLength(0);
      const [, patch, billed] = calls.finished[calls.finished.length - 1] as [unknown, { errorClass: string }, { usage: unknown }[]];
      expect(patch.errorClass).toBe("ungrounded");
      expect(billed.map((b) => b.usage)).toEqual([USAGE, USAGE]);
    });

    it("gives the first ask the whole deadline even when the clock ticks before it is made", async () => {
      setup();
      const requests: { deadlineMs: number }[] = [];
      let now = 1_000_000;
      // Every read advances the clock, so any elapsed-time subtraction on the first ask shows as a short deadline.
      const clock = vi.spyOn(Date, "now").mockImplementation(() => (now += 1));
      calls.modelQueue = [good];
      calls.onModelCall = (req) => { requests.push(req as (typeof requests)[number]); };
      try { await runTuning(DECK, { anyway: true }); } finally { clock.mockRestore(); calls.onModelCall = undefined; }
      expect(requests[0].deadlineMs).toBe(110_000);
    });

    it("gives the second ask only the deadline the first left, and no retry of its own", async () => {
      setup();
      const requests: { deadlineMs: number; retryFloorMs: number }[] = [];
      let now = 1_000_000;
      const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
      calls.modelQueue = [capped, good];
      calls.onModelCall = (req) => { requests.push(req as (typeof requests)[number]); now += 30_000; };
      try { await runTuning(DECK, { anyway: true }); } finally { clock.mockRestore(); calls.onModelCall = undefined; }
      expect(requests).toHaveLength(2);
      expect(requests[0].deadlineMs).toBe(110_000);
      expect(requests[1].deadlineMs).toBe(80_000);
      expect(requests[1].retryFloorMs).toBeGreaterThanOrEqual(110_000);
    });

    it("does not ask again for a run a Stop settled while the first ask was out, and records the first ask's usage", async () => {
      setup();
      calls.modelQueue = [capped, good];
      calls.runPending = false;
      await runTuning(DECK, { anyway: true });
      expect(calls.modelCalls).toBe(1);
      expect(calls.persisted).toHaveLength(0);
      const [, , billed] = calls.finished[calls.finished.length - 1] as [unknown, unknown, { usage: unknown }[]];
      expect(billed.map((b) => b.usage)).toEqual([USAGE]);
    });

    it("spends the credit for whatever the second ask kept, even a thin answer the first ask would have refunded", async () => {
      setup();
      // Two additions asked of the second answer, one kept: thin enough that a single ask refunds it.
      const thin = { ok: true, value: { additions: [], cuts: CUTS.slice(0, 1) }, usage: USAGE };
      calls.modelQueue = [capped, thin];
      await runTuning(DECK, { anyway: true });
      const [, flagged, , , report, settleAs] = persistedOnce() as unknown as [unknown, unknown[], number, unknown, { refunded?: boolean }, string];
      expect(flagged).toHaveLength(1);
      expect(report.refunded).toBeUndefined();
      expect(settleAs).toBe("spent");
    });

    it("never asks again for a run whose every drop was a locked card", async () => {
      setup();
      // Every card the model proposes to cut is one the player locked.
      calls.evidencePack = { ...(calls.evidencePack as object), cards: SIX.map((i) => ({ oracleId: `cut${i}`, name: `Cut ${i}`, commander: false, locked: true })) };
      calls.modelQueue = [{ ok: true, value: { additions: [], cuts: CUTS }, usage: USAGE }, good];
      await runTuning(DECK, { anyway: true });
      expect(calls.modelCalls).toBe(1);
      const [, patch] = calls.finished[calls.finished.length - 1] as [unknown, { errorClass: string }];
      expect(patch.errorClass).toBe("locked_only");
    });

    it("fails with the second ask's own class when it fails, billed for both", async () => {
      setup();
      calls.modelQueue = [capped, { ok: false, errorClass: "malformed", usage: USAGE }];
      await runTuning(DECK, { anyway: true });
      expect(calls.modelCalls).toBe(2);
      const [, patch, billed] = calls.finished[calls.finished.length - 1] as [unknown, { errorClass: string }, { usage: unknown }[]];
      expect(patch.errorClass).toBe("malformed");
      expect(billed.map((b) => b.usage)).toEqual([USAGE, USAGE]);
    });

    it("does not ask again when the first answer had something to show", async () => {
      setup();
      calls.modelQueue = [good, good];
      await runTuning(DECK, { anyway: true });
      expect(calls.modelCalls).toBe(1);
    });
  });

  // An all-dropped run is persisted as "ungrounded" with only a one-line `refusal` the player
  // sees — but the full per-candidate `drops` list is what lets anyone read back WHY every
  // candidate failed without re-running the model (no cost: already computed, pure data).
  it("persists every candidate's own drop reason on an all-dropped (ungrounded) run", async () => {
    calls.limits = { capCents: 300, sets: [], ownedOnly: false };
    calls.priceRows = new Map(SIX.map((i) => [`add${i}`, 1000] as const));
    calls.modelOutcome = {
      ok: true, value: { additions: ADDS, cuts: [] },
      usage: { inputTokens: 4_000, outputTokens: 900, cacheReadTokens: 0, cacheWriteTokens: 0 },
    };
    await runTuning(DECK, { anyway: true });
    expect(calls.persisted).toHaveLength(0);
    const [, patch] = calls.finished[calls.finished.length - 1] as [
      unknown,
      { status: string; errorClass: string; droppedCount: number; validationReport: { drops: { position: number; rule: string; name?: string }[] } },
    ];
    expect(patch.status).toBe("failed");
    expect(patch.errorClass).toBe("ungrounded");
    expect(patch.droppedCount).toBe(6);
    expect(patch.validationReport.drops).toHaveLength(6);
    expect(patch.validationReport.drops.every((d) => d.rule === "overCap")).toBe(true);
    expect(patch.validationReport.drops.map((d) => d.name)).toEqual(SIX.map((i) => `Add ${i}`));
  });
});

describe("runTuning's Tuning intro mark", () => {
  it("is written only once a run is reserved, never on a refusal", async () => {
    calls.startKind = "allowance";
    await runTuning(DECK, { anyway: true });
    expect(intro.marks).toEqual([]);
  });

  it("is written outside the reservation: a failed mark is reported and costs the run nothing", async () => {
    calls.startKind = "started";
    calls.reachModel = true;
    intro.fail = true;
    await expect(runTuning(DECK, { anyway: true })).resolves.toEqual({ ok: true });
    expect(calls.started).toBe(1);
    expect(intro.marks).toEqual(["user_1"]);
    expect(intro.reported).toEqual(["tuning.intro-seen"]);
    expect(calls.modelRequest).toBeDefined();
  });

  it("is written by Hide without a run", async () => {
    await expect(hideTuningIntro()).resolves.toEqual({ ok: true });
    await Promise.all(later.queue.splice(0).map((f) => f()));
    expect(intro.marks).toEqual(["user_1"]);
    expect(calls.started).toBe(0);
  });
});

describe("runTuning's refused reservation", () => {
  it("names the owner's share and the spent allowance apart", async () => {
    const said = async (kind: string) => {
      calls.startKind = kind;
      const result = await runTuning(DECK, { anyway: true });
      return result.ok ? null : result.message;
    };
    expect(await said("ownerShare")).toBe(creditsCopy.ownerShare(new Date()));
    expect(await said("paused")).toBe(creditsCopy.paused);
    expect(await said("allowance")).toBe(deckTuningCopy.allowance.spent);
  });
});

describe("runTuning's `anyway`", () => {
  it("passes the unchanged gate only for the literal true", async () => {
    await runTuning(DECK, { anyway: true });
    expect(calls.started).toBe(1);
  });

  it("treats a truthy non-boolean as absent, so the gate holds", async () => {
    for (const anyway of ["false", "true", 1, {}]) {
      const result = await runTuning(DECK, { anyway } as unknown as { anyway: boolean });
      expect(result.ok).toBe(false);
    }
    expect(calls.started).toBe(0);
  });

  // "Additional notes" (H35, PR 4b, review round 2): the same bypass `anyway` gives — notes are
  // new input the model has never seen, so "unchanged" is not true of this request.
  it("passes the unchanged gate on non-blank notes alone, with no anyway", async () => {
    await runTuning(DECK, { notes: "more removal" });
    expect(calls.started).toBe(1);
  });

  it("does not bypass the unchanged gate on blank or whitespace-only notes", async () => {
    const result = await runTuning(DECK, { notes: "   " });
    expect(result.ok).toBe(false);
    expect(calls.started).toBe(0);
  });
});

describe("ids off the wire", () => {
  it("hands the panel's run id to startRun, and refuses one that is not a uuid", async () => {
    const RUN = "22222222-2222-4222-8222-222222222222";
    await runTuning(DECK, { anyway: true, runId: RUN });
    expect(calls.startOpts).toEqual({ runId: RUN });
    for (const runId of ["not-a-uuid", 7, {}]) {
      const result = await runTuning(DECK, { anyway: true, runId } as unknown as { runId: string });
      expect(result.ok).toBe(false);
    }
    expect(calls.started).toBe(1);
  });

  it("refuses a deck id that is not a uuid before reading anything", async () => {
    expect((await runTuning("not-a-uuid")).ok).toBe(false);
    expect(calls.inputs).toBe(0);
  });

  it("refuses an item id that is not a uuid before writing anything", async () => {
    expect((await applySuggestion("1; drop table")).ok).toBe(false);
    expect(calls.applied).toBe(0);
  });

});

describe("saveDeckDescription's field", () => {
  it("refuses a missing or non-text intent rather than clearing the line", async () => {
    const file = new FormData();
    file.set("intent", new Blob(["x"]), "intent.txt");
    for (const form of [new FormData(), file, null as unknown as FormData]) {
      expect((await saveDeckDescription(DECK, form)).ok).toBe(false);
    }
    expect(calls.saved).toBe(0);
  });

  it("saves a text intent, empty included, since clearing is a real edit", async () => {
    const form = new FormData();
    form.set("intent", "");
    expect((await saveDeckDescription(DECK, form)).ok).toBe(true);
    expect(calls.saved).toBe(1);
  });
});

const SOL_ID = "c0ffee00-0000-4000-8000-000000000001";

describe("a description that carries card tags", () => {
  it("stores the catalog's name for a tag, as plain words, through the pencil and through the empty-state field", async () => {
    calls.catalog.set(SOL_ID, "Sol Ring");
    const body = `keep [[${SOL_ID}|sol rong]] in`;
    await saveDeckHeader(DECK, { description: body });
    expect(calls.headerUpdates[0].set).toMatchObject({ intent: "keep Sol Ring in" });
    const form = new FormData();
    form.set("intent", body);
    expect((await saveDeckDescription(DECK, form)).ok).toBe(true);
    expect(calls.savedText).toEqual(["keep Sol Ring in"]);
    expect(calls.resolveAsked).toEqual([{ commanderLegalOnly: true }, { commanderLegalOnly: true }]);
  });

  it("refuses, writing nothing, a fourth tag, a drawn length over the cap and a resolved name that outgrows it", async () => {
    const tag = (n: number) => `[[c0ffee00-0000-4000-8000-00000000000${n}|A]]`;
    const tooLong = deckDescriptionCopy.description.tooLong;
    expect(await saveDeckHeader(DECK, { description: `${tag(1)}${tag(2)}${tag(3)}${tag(4)}` })).toEqual({ ok: false, message: tooLong });
    expect(await saveDeckHeader(DECK, { description: "x".repeat(241) })).toEqual({ ok: false, message: tooLong });
    // A one-letter tag whose catalog name is far longer: 1 drawn character on the wire, 300 once resolved.
    calls.catalog.set(SOL_ID, "n".repeat(300));
    expect(await saveDeckHeader(DECK, { description: `[[${SOL_ID}|A]]` })).toEqual({ ok: false, message: tooLong });
    const form = new FormData();
    form.set("intent", `${"x".repeat(100)}[[${SOL_ID}|A]]`);
    expect(await saveDeckDescription(DECK, form)).toEqual({ ok: false, message: tooLong });
    expect(calls.headerUpdates).toHaveLength(0);
    expect(calls.savedText).toEqual([]);
  });
});

describe("saveDeckWinNote", () => {
  it("saves the note with tags as names while the switch is on, and nothing over the cap or while it is off", async () => {
    winNote.saved.length = 0;
    calls.catalog.set(SOL_ID, "Sol Ring");
    const request = vi.mocked(requestFlags);
    request.mockResolvedValueOnce({ HOW_DECK_WINS_ENABLED: "true" } as unknown as NodeJS.ProcessEnv);
    expect(await saveDeckWinNote(DECK, `around [[${SOL_ID}|sol rong]]`)).toEqual({ ok: true });
    expect(winNote.saved).toEqual(["around Sol Ring"]);
    request.mockResolvedValueOnce({ HOW_DECK_WINS_ENABLED: "true" } as unknown as NodeJS.ProcessEnv);
    expect(await saveDeckWinNote(DECK, "x".repeat(801))).toEqual({ ok: false, message: howDeckWinsCopy.tooLong });
    request.mockResolvedValueOnce({} as unknown as NodeJS.ProcessEnv);
    expect(await saveDeckWinNote(DECK, "hello")).toEqual({ ok: false, message: howDeckWinsCopy.refused });
    expect(winNote.saved).toHaveLength(1);
  });
});

describe("saveDeckHeader (H35, the pencil's one atomic write)", () => {
  it("writes both fields in one update, scoped to the deck and the reader", async () => {
    const result = await saveDeckHeader(DECK, { name: "New Name", description: "New desc" });
    expect(result.ok).toBe(true);
    expect(calls.headerUpdates).toHaveLength(1);
    expect(calls.headerUpdates[0].set).toMatchObject({ name: "New Name", intent: "New desc", intentSeeded: false });
    // The WHERE must carry BOTH predicates — a deck a reader does not own must never match.
    // Rendered to real SQL rather than inspected as a tree, so dropping either `eq()` call
    // fails this assertion rather than passing against a mock that ignores its argument.
    const where = new PgDialect().sqlToQuery(calls.headerWhere[0] as SQL);
    expect(where.sql).toContain('"decks"."id"');
    expect(where.sql).toContain('"decks"."user_id"');
    expect(where.params).toEqual([DECK, "user_1"]);
  });

  it("sends only the field it was given — the other is left exactly as the row holds it", async () => {
    await saveDeckHeader(DECK, { name: "New Name" });
    expect(calls.headerUpdates[0].set).toMatchObject({ name: "New Name" });
    expect(calls.headerUpdates[0].set).not.toHaveProperty("intent");

    await saveDeckHeader(DECK, { description: "New desc" });
    expect(calls.headerUpdates[1].set).toMatchObject({ intent: "New desc", intentSeeded: false });
    expect(calls.headerUpdates[1].set).not.toHaveProperty("name");
  });

  it("clears an emptied description to null rather than an empty string", async () => {
    await saveDeckHeader(DECK, { description: "   " });
    expect(calls.headerUpdates[0].set).toMatchObject({ intent: null, intentSeeded: false });
  });

  it("refuses when no row matches the deck and the reader together", async () => {
    calls.headerUpdateRows = [];
    const result = await saveDeckHeader(DECK, { name: "New Name" });
    expect(result.ok).toBe(false);
  });

  it("refuses a malformed request rather than throwing", async () => {
    for (const fields of [null, { name: 42 }, { description: 42 }, "not an object"] as const) {
      const result = await saveDeckHeader(DECK, fields as never);
      expect(result.ok).toBe(false);
    }
    expect(calls.headerUpdates).toHaveLength(0);
  });

  it("writes nothing and still answers ok when neither field is given", async () => {
    const result = await saveDeckHeader(DECK, {});
    expect(result.ok).toBe(true);
    expect(calls.headerUpdates).toHaveLength(0);
  });
});

describe("saveDeckLimits (H35 PR 2, \"Kept for this deck\")", () => {
  it("converts whole dollars to cents, scoped to the deck and the reader", async () => {
    const result = await saveDeckLimits(DECK, { capDollars: 25, sets: ["MH3", "lci"], ownedOnly: true });
    expect(result.ok).toBe(true);
    expect(calls.headerUpdates[0].set).toMatchObject({ tuningCapCents: 2500, tuningSets: ["mh3", "lci"], tuningOwnedOnly: true });
    const where = new PgDialect().sqlToQuery(calls.headerWhere[0] as SQL);
    expect(where.sql).toContain('"decks"."id"');
    expect(where.sql).toContain('"decks"."user_id"');
    expect(where.params).toEqual([DECK, "user_1"]);
  });

  it("clears the cap and sets to no limit at all", async () => {
    await saveDeckLimits(DECK, { capDollars: null, sets: [], ownedOnly: false });
    expect(calls.headerUpdates[0].set).toMatchObject({ tuningCapCents: null, tuningSets: [], tuningOwnedOnly: false });
  });

  it("saves Include my other decks alone (Small items 4, item 2)", async () => {
    const result = await saveDeckLimits(DECK, { otherDecks: true });
    expect(result.ok).toBe(true);
    expect(calls.headerUpdates[0].set).toMatchObject({ tuningOtherDecks: true });
    expect(calls.headerUpdates[0].set).not.toHaveProperty("tuningOwnedOnly");
  });

  it("dedupes sets, case-insensitively", async () => {
    await saveDeckLimits(DECK, { capDollars: null, sets: ["mh3", "MH3", "lci"], ownedOnly: false });
    expect(calls.headerUpdates[0].set).toMatchObject({ tuningSets: ["mh3", "lci"] });
  });

  it("refuses a cap out of bounds, zero, or non-integer", async () => {
    for (const capDollars of [0, -5, 1.5, 100_001]) {
      const result = await saveDeckLimits(DECK, { capDollars, sets: [], ownedOnly: false });
      expect(result.ok).toBe(false);
    }
    expect(calls.headerUpdates).toHaveLength(0);
  });

  it("refuses a malformed request rather than throwing", async () => {
    for (const fields of [
      null, "not an object", { capDollars: "25", sets: [], ownedOnly: false },
      { capDollars: null, sets: "mh3", ownedOnly: false }, { capDollars: null, sets: [1], ownedOnly: false },
      { capDollars: null, sets: [], ownedOnly: "yes" }, { otherDecks: "yes" },
    ] as const) {
      const result = await saveDeckLimits(DECK, fields as never);
      expect(result.ok).toBe(false);
    }
    expect(calls.headerUpdates).toHaveLength(0);
  });

  it("refuses when no row matches the deck and the reader together", async () => {
    calls.headerUpdateRows = [];
    const result = await saveDeckLimits(DECK, { capDollars: null, sets: [], ownedOnly: false });
    expect(result.ok).toBe(false);
  });

  // Pre-open review round 2: each control autosaves on its own debounce, so sending all three
  // every time let one tab's cap edit carry another tab's stale sets/owned-only back over
  // whatever that tab had since saved. Only the field actually named is ever written.
  it("writes only the field it is given, leaving the others untouched", async () => {
    await saveDeckLimits(DECK, { capDollars: 25 });
    expect(calls.headerUpdates[0].set).toMatchObject({ tuningCapCents: 2500 });
    expect(calls.headerUpdates[0].set).not.toHaveProperty("tuningSets");
    expect(calls.headerUpdates[0].set).not.toHaveProperty("tuningOwnedOnly");
  });

  it("writes only ownedOnly when that is the only field given", async () => {
    await saveDeckLimits(DECK, { ownedOnly: true });
    expect(calls.headerUpdates[0].set).toMatchObject({ tuningOwnedOnly: true });
    expect(calls.headerUpdates[0].set).not.toHaveProperty("tuningCapCents");
    expect(calls.headerUpdates[0].set).not.toHaveProperty("tuningSets");
  });

  it("is a no-op that still answers ok when given no fields at all", async () => {
    const result = await saveDeckLimits(DECK, {});
    expect(result.ok).toBe(true);
    expect(calls.headerUpdates).toHaveLength(0);
  });

  it("still refuses an out-of-bounds cap even when it is the only field given", async () => {
    const result = await saveDeckLimits(DECK, { capDollars: 0 });
    expect(result.ok).toBe(false);
    expect(calls.headerUpdates).toHaveLength(0);
  });

  // Pre-open review round 4 (previously missed): a single letter, a space, or a NUL byte were
  // all accepted — persisted as an unmatchable filter, or made Postgres reject the update
  // outright rather than ever returning this action's own refusal.
  it("refuses a malformed set code rather than persisting it or reaching Postgres", async () => {
    for (const sets of [["x"], ["bad code"], ["mh\u0000"], ["toolongcode9"]]) {
      const result = await saveDeckLimits(DECK, { sets });
      expect(result.ok).toBe(false);
    }
    expect(calls.headerUpdates).toHaveLength(0);
  });

  it("still accepts a well-formed set code at each bound", async () => {
    await saveDeckLimits(DECK, { sets: ["mh", "lcisomhc"] });
    expect(calls.headerUpdates[0].set).toMatchObject({ tuningSets: ["mh", "lcisomhc"] });
  });

  // Review round 6: the shape check bounds each code, not the array — an unbounded Sets answer
  // is serialized twice into a paid model request and once into SQL every run. Bounded the same
  // way the create flow bounds its own Sets answer (MAX_SETS).
  it("refuses more than MAX_SETS codes, though every one is individually well-formed", async () => {
    const result = await saveDeckLimits(DECK, { sets: Array.from({ length: 9 }, (_, i) => `s${i}`) });
    expect(result.ok).toBe(false);
    expect(calls.headerUpdates).toHaveLength(0);
  });

  it("still accepts exactly MAX_SETS codes", async () => {
    await saveDeckLimits(DECK, { sets: Array.from({ length: 8 }, (_, i) => `s${i}`) });
    expect(calls.headerUpdates).toHaveLength(1);
  });
});

// Locked (never cut): every card but the commander locked. Refused by the gate, BEFORE `startRun`
// reserves a credit, and even with "anyway": the panel's "No credit is used." is the server's truth.
describe("runTuning with every card locked", () => {
  it("refuses before any credit is reserved, anyway or not", async () => {
    calls.allLocked = "Kykar, Wind's Fury";
    const expected = { ok: false, message: lockedCardsCopy.tuning.allLocked("Kykar, Wind's Fury") };
    expect(await runTuning(DECK)).toEqual(expected);
    expect(await runTuning(DECK, { anyway: true })).toEqual(expected);
    expect(calls.started).toBe(0);
  });

  // The last card locked AFTER the gate's snapshot: `startRun` re-checks under the deck row lock
  // and refuses inside its transaction, so nothing is reserved; the action says why.
  it("says why when startRun finds every card locked under its lock", async () => {
    calls.startKind = "allLocked";
    expect(await runTuning(DECK, { anyway: true })).toEqual({
      ok: false, message: lockedCardsCopy.tuning.allLocked("Kykar, Wind's Fury"),
    });
    expect(calls.started).toBe(1);
  });
});

describe("readTuningPanel's re-review (History)", () => {
  it("reads the named run when History names one by id", async () => {
    await readTuningPanel(DECK, "33333333-3333-4333-8333-333333333333");
    expect(calls.stateOpts?.runId).toBe("33333333-3333-4333-8333-333333333333");
    // The list now, from the same read as the fingerprint: History C counts the run's stored list against it.
    expect(calls.stateOpts?.head).toBe(calls.head);
  });

  it("reads the ordinary panel for no id, or for anything that is not a uuid", async () => {
    await readTuningPanel(DECK);
    expect(calls.stateOpts?.runId).toBeNull();
    await readTuningPanel(DECK, "run:not-a-uuid");
    expect(calls.stateOpts?.runId).toBeNull();
  });
});

/** A v2 press (the first overload), then its `after()` work. */
async function press(opts: V2RunOpts) {
  const result = await runTuningRequest(DECK, opts);
  await Promise.all(later.queue.splice(0).map((f) => f()));
  return result;
}

describe("runTuning's v2 branch (plan 2026-10-27, P1 and PR 3)", () => {
  it("never reaches v2 without a count: every v10 press is as it was", async () => {
    await runTuning(DECK, { anyway: true });
    await runTuning(DECK, { notes: "more ramp" });
    await runTuning(DECK);
    expect(v2.starts).toEqual([]);
    expect(calls.inputs).toBeGreaterThan(0);
  });

  it("takes a press with a count to v2, with its request resolved and its wire checked, and runs the work after the response", async () => {
    const result = await press({ requestedCount: 7, request: "  more card draw ", bracket: { choice: "down", target: 2 }, runId: "22222222-2222-4222-8222-222222222222" });
    expect(result).toEqual({ ok: true });
    expect(v2.starts).toEqual([expect.objectContaining({
      deckId: DECK, userId: "user_1", env: ENV, runId: "22222222-2222-4222-8222-222222222222", request: "more card draw", zone: "America/Denver",
      wire: { requestedCount: 7, request: "  more card draw ", bracket: { choice: "down", target: 2 }, confirmed: false },
    })]);
    expect(v2.worked).toBe(1);
    // v10's own reads never ran for it: no gate, no `unchanged`.
    expect(calls.inputs).toBe(0);
    expect(calls.started).toBe(0);
  });

  it("takes a press aimed at a strategy to v2, with no count", async () => {
    expect(await press({ toward: "boss-1" })).toEqual({ ok: true });
    expect(v2.starts).toEqual([expect.objectContaining({ wire: { toward: "boss-1", request: undefined, bracket: null, confirmed: false } })]);
    expect(calls.inputs).toBe(0);
  });

  it("writes the Tuning intro's seen mark once a v2 run has started", async () => {
    expect(await press({ requestedCount: 5 })).toEqual({ ok: true });
    expect(v2.starts).toHaveLength(1);
    expect(intro.marks).toEqual(["user_1"]);
  });

  it.each([
    ["a count of 0", { requestedCount: 0 }],
    ["a count of 16", { requestedCount: 16 }],
    ["a count that is text", { requestedCount: "5" }],
    ["a strategy beside a count", { requestedCount: 5, toward: "boss-1" }],
    ["a strategy that is not text", { toward: 5 }],
    ["an empty strategy", { toward: "" }],
    ["a request that is not text", { requestedCount: 5, request: 5 }],
    ["a bracket choice off the closed set", { requestedCount: 5, bracket: { choice: "sideways", target: 3 } }],
    ["a bracket target off 1 to 5", { requestedCount: 5, bracket: { choice: "up", target: 6 } }],
    ["a run id that is not a uuid", { requestedCount: 5, runId: "r" }],
    ["a request over its 500-character cap", { requestedCount: 5, request: "x".repeat(NOTES_RAW_MAX + 1) }],
  ])("refuses %s before anything is reserved", async (_label, opts) => {
    expect(await press(opts as never)).toEqual({ ok: false, message: deckTuningCopy.run.refused });
    expect(v2.starts).toEqual([]);
  });

  it("answers the same-request check with the matching run's id and date, and runs nothing", async () => {
    v2.next = { kind: "confirm", runId: "run_old", at: "2026-10-27T10:00:00.000Z" };
    expect(await press({ requestedCount: 5 })).toEqual({ ok: false, confirm: "same_request", runId: "run_old", at: "2026-10-27T10:00:00.000Z" });
    expect(later.queue).toEqual([]);
  });

  it("passes `confirmed` only as the literal true", async () => {
    await press({ requestedCount: 5, confirmed: "true" } as never);
    await press({ requestedCount: 5, confirmed: true });
    expect(v2.starts.map((s) => (s as { wire: { confirmed: boolean } }).wire.confirmed)).toEqual([false, true]);
  });

  it("says a refusal in the start's own words", async () => {
    v2.next = { kind: "refused", message: deckTuningCopy.allowance.spent };
    expect(await press({ requestedCount: 5 })).toEqual({ ok: false, message: deckTuningCopy.allowance.spent });
  });
});
