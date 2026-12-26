import { loadComboFacts } from "./combo-facts";
import { factCounts, interaction } from "../benchmarks/interaction";
import { benchmarkInput } from "../benchmarks/load";
import { readLabels } from "../labels/read";
import type { InteractionCounts } from "./facts-extra";
import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";

import { db } from "../../db";
import { cards, deckProfiles, deckSynopses, decks } from "../../db/schema";
import { isUniqueViolation } from "../db-error";
import { AllowanceSpentError, recordModelUsage, reserveModelCall, settleModelCall, type Billed } from "../model/allowance";
import { callModel, type ModelOutcome, type ModelUsage } from "../model/client";
import { readProfileHead } from "../profile/load";
import { readStoredReading, requestProfileDeps, sameList, type StoredProfileDeps } from "../profile/stored";
import { loadUniversalStaples } from "../staples/universal";
import { buildSynopsisFacts, deckNameIndex, normalizeName, type SynopsisFacts } from "./facts";
import { FIX_MAX_TOKENS, PLAN_MAX_TOKENS, SYNOPSIS_CONTRACT_VERSION_STAGES, SYNOPSIS_DEADLINE_MS, SYNOPSIS_MAX_TOKENS, SYNOPSIS_MAX_TOKENS_V8, SYNOPSIS_REPAIR_MIN_MS } from "./limits";
import { fixPartsOf, fixPrompt, fixSchema, withFix, type FixPart, type FixReply } from "./fix";
import { FREE_ATTEMPTS, freeRunAvailable, freeRunsFor, methodNoticeOf } from "./method-notice";
import { SYNOPSIS_EFFORT, SYNOPSIS_EFFORT_V7, SYNOPSIS_MODEL, SYNOPSIS_MODEL_V7 } from "./model";
import { buildSynopsisPrompt, isRepair } from "./prompt";
import { reapSynopses } from "./reaper";
import { type SynopsisReply, type SynopsisReplyV8Wire, type SynopsisResponse } from "./response-schema";
import { buildSecondPlanPrompt } from "../how-deck-wins/alone";
import { betterPlan, gapsIn, readGroups } from "../how-deck-wins/groups";
import { overviewWithPlanSchema, planAloneSchema, planColumns, readWinPlan, type WinAsk, type WinPlan, type WinPlanReply } from "../how-deck-wins/plan";
import { noteWaits } from "../how-deck-wins/flag";
import { readWinWords } from "../how-deck-wins/store";
import { readUsual } from "../how-deck-wins/usual";
import { applyStagesShape, repairNote, settleStages, stagesPromptOption, stagesRepairTargets } from "./stages-run";
import { stagesSchemaFor, type StagesReply } from "./stages";
import { STUB_MODEL, stubDelay, stubMode, stubReply, synopsisLive } from "./stub";
import type { CheckedSynopsis, FirstDraftFaults, SectionId, SectionVerdict, SynopsisOutcome } from "./types";
import { marksIn, validateSynopsis } from "./validate";
import { normalizeV8, validateSynopsisV8, weaknessLines } from "./validate-v8";
import { overviewDataMovedFor } from "../notices/overview";
import { holdsIllegalCard, liveOffendingIds } from "../notices/read";
import { reportSurvived } from "../sentry/survived";

/**
 * Writing a synopsis: reserve, call, check, store, settle. SERVER-ONLY: it imports the database.
 * Exported from here rather than from the action module so `probe:synopsis` can call the real
 * functions; from a `"use server"` module they would become public actions.
 *
 * IT NEVER ANALYZES. A synopsis is written from the STORED reading, and only a fresh one (plan,
 * decision 1): the press that analyzed has already stored it, and a write asked for over a stale
 * or missing reading is refused rather than paying for an analysis nobody pressed.
 *
 * ONLY A WHOLE ANSWER SPENDS (Hugh, 2026-09-24, replacing 2026-09-23's "any section passes"): a
 * write, the player's Try again included, is spent only when all four sections render after the
 * repair (`chargeFor`); anything less refunds the unit, while its dollars stay counted. A run is written
 * `pending` in the transaction that reserves its unit, and settled in the transaction that writes
 * its outcome, so the two can never disagree.
 */

type Card = { oracleId: string; name: string };

export type SynopsisRow = {
  id: string;
  fingerprint: string;
  contractVersion: number;
  createdAt: Date;
  content: CheckedSynopsis;
  /** The change log head the reading it was written from had seen (deck notices plan D11). */
  seenSeq?: number;
  /** A precon start carried it over (`precon_file` set, `carry-over.ts`): the label row says so. */
  fromPrecon?: boolean;
  /** The player's note it was written from (`deck_synopses.win_note`). */
  winNote?: string | null;
};

export type WriteResult =
  /** A new run finished; `shown` is false when every section was refused. */
  | { kind: "written"; outcome: SynopsisOutcome; synopsis: SynopsisRow | null }
  /** The list already has a synopsis: nothing was called or charged. */
  | { kind: "reused"; synopsis: SynopsisRow }
  /** No reading, or a stale one: a write needs a fresh analysis of the list it describes. Also what
   *  a write gets when the list moved on its way to the reservation: nothing was called or charged. */
  | { kind: "no_reading" }
  /** Refused at the reservation: the player's allowance (`allowance`), the owner's testing
   *  share (`ownerShare`), or the app-wide model-call switch (`paused`), which refuses a free
   *  method-change rewrite (`origin = 'system'`) too. Nothing was called or charged. */
  | { kind: "allowance" }
  | { kind: "ownerShare" }
  | { kind: "paused" }
  | { kind: "in_flight" }
  /** A press shown as FREE reached the lock after the free tries were spent (another tab used the
   *  last one): nothing was reserved or charged, and the client's re-read shows the paid fallback
   *  for a new, informed press. */
  | { kind: "free_gone" }
  /** The reaper failed this run as `interrupted` before its answer landed; the answer was discarded
   *  and nothing was charged. */
  | { kind: "superseded" }
  /** A retry with nothing to retry, or a retry over a list the synopsis no longer describes. */
  | { kind: "nothing_to_retry" }
  /** The deck holds a card a legality notice stands for (deck notices HANDOFF §6, plan D10): a new
   *  overview is withheld. Refused before the reservation, so nothing was called or charged. */
  | { kind: "illegal" };

/** `deadlineMs` is what is left of the write's one budget: the repair gets only the remainder. */
export type ModelCall = (req: { system: string; user: string; deadlineMs: number; /** Always true from `run()` (contract 13 only); kept for injected stubs and probes that read them. */ v2?: boolean; stages?: boolean; /** The prompt asks for "How this deck wins", so the reply's schema holds it. */ wins?: boolean }, facts: SynopsisFacts) =>
  Promise<ModelOutcome<SynopsisReply>>;

export type GenerateDeps = {
  /** Stored on the run, so the harness can tell models apart and a probe can prove the stub ran. */
  modelName: string;
  model: ModelCall;
  /** The plan alone, for its one more try. A stub has none: its plan stands. */
  plan?: (req: { system: string; user: string; deadlineMs: number }) => Promise<ModelOutcome<{ wins: WinPlanReply }>>;
  /** The brief correction (`fix.ts`): the parts that did not pass, alone. A stub has none, and takes the whole one. */
  fix?: (req: { system: string; user: string; parts: readonly FixPart[]; deadlineMs: number }) => Promise<ModelOutcome<FixReply>>;
  now: () => Date;
  profile?: StoredProfileDeps;
};

/**
 * The model call each contract makes, tied to the contract (decided 2026-10-11): contract 7 is
 * exactly what production ran before Sonnet 5.5, and only the v2 contracts, where Sonnet 5.5 at
 * medium was measured, use it, streamed under their larger ceiling. Production writes only the v2
 * contracts; contract 7's settings stay for the eval harness, which runs it on purpose.
 */
export function synopsisCallSettings(v2: boolean): { model: string; effort: "low" | "medium" | "high"; maxTokens: number; stream: boolean } {
  return v2
    ? { model: SYNOPSIS_MODEL, effort: SYNOPSIS_EFFORT, maxTokens: SYNOPSIS_MAX_TOKENS_V8, stream: true }
    : { model: SYNOPSIS_MODEL_V7, effort: SYNOPSIS_EFFORT_V7, maxTokens: SYNOPSIS_MAX_TOKENS, stream: false };
}

/** The real model in production or under `SYNOPSIS_LIVE=1`; the stub everywhere else. */
export function defaultDeps(): GenerateDeps {
  const live = synopsisLive();
  return {
    modelName: live ? synopsisCallSettings(true).model : STUB_MODEL,
    model: live
      // Contract 13, every write's: contract 8's reply with the land line added, constrained to its own
      // schema (`stagesSchemaFor(3)`: a player's deck has no alternates).
      ? (req): Promise<ModelOutcome<SynopsisReply>> =>
        callModel({ ...synopsisCallSettings(true), system: req.system, user: req.user, schema: req.wins ? overviewWithPlanSchema : stagesSchemaFor(3, []), deadlineMs: req.deadlineMs })
      : async (req, facts) => {
        await stubDelay();
        return stubReply(facts, stubMode(), isRepair(req.user), true, true, [], req.wins);
      },
    ...(live ? { plan: (req) => callModel({ ...synopsisCallSettings(true), maxTokens: PLAN_MAX_TOKENS, system: req.system, user: req.user, schema: planAloneSchema, deadlineMs: req.deadlineMs }) } : {}),
    ...(live ? { fix: (req) => callModel({ ...synopsisCallSettings(true), maxTokens: FIX_MAX_TOKENS, system: req.system, user: req.user, schema: fixSchema(req.parts), deadlineMs: req.deadlineMs }) } : {}),
    now: () => new Date(),
  };
}

// ---------------------------------------------------------------------------------------------
// Pure decisions, unit-tested.

export function shown(content: CheckedSynopsis | null): boolean {
  return !!content && content.verdicts.some((v) => v.status === "ok");
}

export function outcomeOf(verdicts: readonly SectionVerdict[]): "survived" | "refused" {
  return verdicts.every((v) => v.status === "ok") ? "survived" : "refused";
}

/**
 * THE CREDIT RULE (Hugh, 2026-09-24): a write is charged only when all four sections render. Any
 * refused section refunds the reservation, whatever the rest shows; what the call cost is still
 * recorded as spend (#914).
 */
export function chargeFor(content: CheckedSynopsis | null): "spent" | "refunded" {
  return content && outcomeOf(content.verdicts) === "survived" ? "spent" : "refunded";
}

/**
 * A run's bills, one per provider call that reported usage: the write, then the repair when one
 * was made. Undefined when neither reported, so the run settles with no meters.
 */
export function synopsisBills(
  model: string,
  effort: Billed["effort"],
  write: ModelUsage | undefined,
  repair?: ModelUsage,
  plan?: ModelUsage,
): Billed[] | undefined {
  const bills: Billed[] = [];
  if (write) bills.push({ model, usage: write, step: "write", effort });
  if (repair) bills.push({ model, usage: repair, step: "repair", effort });
  if (plan) bills.push({ model, usage: plan, step: "plan", effort });
  return bills.length > 0 ? bills : undefined;
}

/** Two replies' usage, for a write that made the repair call too. */
export function sumUsage(a: ModelUsage | undefined, b: ModelUsage | undefined): ModelUsage | undefined {
  if (!a || !b) return a ?? b;
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
    cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
  };
}

export function refusedSections(content: CheckedSynopsis): SectionId[] {
  return content.verdicts.filter((v) => v.status === "refused").map((v) => v.section);
}

/**
 * A section retry's result: the stored passing sections BYTE FOR BYTE, and only the retried
 * sections from the new reply. So a retry can never change what the player already read, and the
 * modal's "The rest did" stays true (plan, decision 6).
 */
export function mergeRetry(
  stored: CheckedSynopsis,
  fresh: CheckedSynopsis,
  retried: readonly SectionId[],
): { content: CheckedSynopsis; anyRetriedPassed: boolean } {
  const take = (s: SectionId) => retried.includes(s);
  const verdicts = stored.verdicts.map((v) => (take(v.section) ? fresh.verdicts.find((f) => f.section === v.section)! : v));
  const content: CheckedSynopsis = {
    verdicts,
    overview: take("overview") ? fresh.overview : stored.overview,
    primer: take("primer") ? fresh.primer : stored.primer,
    keyCards: take("keyCards") ? fresh.keyCards : stored.keyCards,
    weaknesses: take("weaknesses") ? fresh.weaknesses : stored.weaknesses,
    // The land range is the facts', not a section's: the fresh check read the same facts.
    lands: fresh.lands ?? stored.lands,
    cards: { ...stored.cards, ...fresh.cards },
  };
  // Contract 13: the land line is no section, so the stored one stands (the first answer's); a
  // fresh one fills it only when the stored row had none (it failed its check).
  const landKeep = stored.landKeep ?? fresh.landKeep;
  if (landKeep !== undefined) content.landKeep = landKeep;
  // The alternate line (a precon's) follows the same rule: the stored one stands, a fresh one fills a gap.
  const alternate = stored.alternate ?? fresh.alternate;
  if (alternate !== undefined) content.alternate = alternate;
  const backup = stored.backup ?? fresh.backup;
  if (backup !== undefined) content.backup = backup;
  // How this deck wins, by the same rule: a retry never changes a plan the player has read.
  const wins = stored.wins ?? fresh.wins;
  if (wins !== undefined) content.wins = wins;
  // Contract 8: the evidence follows its section, and the checklist follows the Weaknesses it chose
  // them from. A stored answer with neither (contract 7) stays without.
  if (stored.evidence && fresh.evidence) {
    const primer = take("primer");
    const e = stored.evidence;
    const f = fresh.evidence;
    content.evidence = {
      strategy: primer ? f.strategy : e.strategy,
      keep: primer ? f.keep : e.keep,
      sendBack: primer ? f.sendBack : e.sendBack,
      tips: primer ? f.tips : e.tips,
      keyCards: take("keyCards") ? f.keyCards : e.keyCards,
      weaknesses: take("weaknesses") ? f.weaknesses : e.weaknesses,
    };
    const landIds = stored.landKeep !== undefined ? e.landKeep : f.landKeep;
    if (landKeep !== undefined && landIds) content.evidence.landKeep = landIds;
    const altIds = stored.alternate !== undefined ? e.alternate : f.alternate;
    if (alternate !== undefined && altIds) content.evidence.alternate = altIds;
    if (backup !== undefined) content.evidence.backup = [];
  }
  const assessment = take("weaknesses") ? fresh.assessment : stored.assessment;
  if (assessment) content.assessment = assessment;
  const anyRetriedPassed = verdicts.some((v) => take(v.section) && v.status === "ok");
  return { content, anyRetriedPassed };
}

// ---------------------------------------------------------------------------------------------
// Reads.

/** The draft's synopsis: the newest finished run with at least one section shown. */
export async function readShownSynopsis(
  deckId: string,
  userId: string,
  list?: string,
  /** A caller's transaction, when the overview must come from the same snapshot as its list. */
  on: Pick<typeof db, "select"> = db,
): Promise<SynopsisRow | null> {
  const [row] = await on
    .select({
      id: deckSynopses.id,
      fingerprint: deckSynopses.fingerprint,
      contractVersion: deckSynopses.contractVersion,
      createdAt: deckSynopses.createdAt,
      content: deckSynopses.content,
      seenSeq: deckSynopses.seenSeq,
      winNote: deckSynopses.winNote,
      fromPrecon: sql<boolean>`(${deckSynopses.preconFile} is not null)`,
    })
    .from(deckSynopses)
    .where(and(
      eq(deckSynopses.deckId, deckId),
      eq(deckSynopses.userId, userId),
      eq(deckSynopses.status, "done"),
      sql`${deckSynopses.content} -> 'verdicts' @> '[{"status":"ok"}]'::jsonb`,
    ))
    // THE LIST'S OWN OVERVIEW FIRST, when a list is named: reuse is keyed on the fingerprint alone
    // (ruling B), so after A, an edit and a write of B, and a revert to A, A's overview is still
    // A's. Newest-only would describe the deck as B and write, and charge, a duplicate A (7d).
    .orderBy(...(list ? [sql`(${deckSynopses.fingerprint} = ${list}) desc`] : []), desc(deckSynopses.createdAt))
    .limit(1);
  return row?.content ? (row as SynopsisRow) : null;
}

/**
 * `readShownSynopsis` for several decks in ONE statement, newest passing Overview per deck (no list
 * preference: the caller has no list fingerprint to prefer). A deck with none is absent.
 */
export async function readShownSynopses(deckIds: readonly string[], userId: string): Promise<Map<string, SynopsisRow>> {
  if (deckIds.length === 0) return new Map();
  const rows = await db
    .selectDistinctOn([deckSynopses.deckId], {
      deckId: deckSynopses.deckId,
      id: deckSynopses.id,
      fingerprint: deckSynopses.fingerprint,
      contractVersion: deckSynopses.contractVersion,
      createdAt: deckSynopses.createdAt,
      content: deckSynopses.content,
      seenSeq: deckSynopses.seenSeq,
    })
    .from(deckSynopses)
    .where(and(
      inArray(deckSynopses.deckId, [...deckIds]),
      eq(deckSynopses.userId, userId),
      eq(deckSynopses.status, "done"),
      sql`${deckSynopses.content} -> 'verdicts' @> '[{"status":"ok"}]'::jsonb`,
    ))
    .orderBy(deckSynopses.deckId, desc(deckSynopses.createdAt));
  return new Map(rows.flatMap(({ deckId, ...row }) => (row.content ? [[deckId, row as SynopsisRow]] : [])));
}

/**
 * The fresh reading a write works from, with the list it describes. Null when there is none.
 *
 * ONE STORED ROW. `readStoredReading` answers from its own transaction, so the row's list is read
 * after it, and the row must still be the one the reading came from: the same `computed_at` as
 * the reading's `analyzedAt`, and no edit since. A new analysis stored, or an edit, in between
 * would otherwise hand the model one list's profile under another list's fingerprint. Comparing
 * against the READING's stamp rather than an earlier read of the row is what lets the quiet
 * rebuild of an older `PROFILE_VERSION` through, since that rebuild moves `computed_at` itself.
 */
async function freshReading(deckId: string, userId: string, deps: StoredProfileDeps) {
  const reading = await readStoredReading(deckId, userId, deps);
  if (!reading?.fresh) return null;
  const [row] = await db
    .select({ list: deckProfiles.fingerprint, at: deckProfiles.computedAt, dirty: deckProfiles.dirty, seenSeq: deckProfiles.seenSeq })
    .from(deckProfiles)
    .where(and(eq(deckProfiles.deckId, deckId), eq(deckProfiles.userId, userId)));
  if (!row || row.dirty || row.at.getTime() !== reading.analyzedAt.getTime()) return null;
  return { profile: reading.profile, list: row.list, seenSeq: row.seenSeq };
}

/** Exported for the eval harness, which must run this exact input builder rather than a copy. */
export async function factsFor(
  profile: Parameters<typeof buildSynopsisFacts>[0],
  /** Read the combos of any size, assembled or one card short (one query): the v2 method's facts. The eval
   *  harness passes false to rebuild contract 7's. */
  v2 = true,
): Promise<SynopsisFacts> {
  return (await factsWithSource(profile, v2)).facts;
}

/** `factsFor`, saying whether the interaction figures are the benchmarks' (`shared`) or the
 *  classifier's: a failed label read falls back, and the write stamps the contract it really used. */
export async function factsWithSource(
  profile: Parameters<typeof buildSynopsisFacts>[0],
  v2: boolean,
): Promise<{ facts: SynopsisFacts; shared: boolean }> {
  const ids = profile.cards.map((c) => c.oracleId);
  const texts = ids.length === 0 ? [] : await db
    .select({ oracleId: cards.oracleId, oracleText: cards.oracleText, keywords: cards.keywords })
    .from(cards)
    .where(inArray(cards.oracleId, ids));
  const anySize = v2 ? await loadComboFacts(profile) : null;
  const shared = await sharedInteraction(profile, texts);
  const facts = buildSynopsisFacts(profile, new Map(texts.map((t) => [t.oracleId, t.oracleText])), await loadUniversalStaples(), anySize,
    v2 ? new Map(texts.map((t) => [t.oracleId, t.keywords])) : null,
    shared);
  return { facts, shared: shared !== null };
}

/** The benchmarks' interaction reading over the profile's own list: fresh labels, and a card's rules
 *  text where it has none. Null when the label read fails, which keeps the classifier's figures. */
async function sharedInteraction(
  profile: Parameters<typeof buildSynopsisFacts>[0],
  texts: readonly { oracleId: string; oracleText: string | null; keywords: string[] }[],
): Promise<InteractionCounts | null> {
  try {
    const labels = await readLabels(profile.cards.map((c) => c.oracleId));
    const rows = texts.map((t) => ({ ...t, manaCost: null, colorIdentity: [] }));
    return factCounts(interaction(benchmarkInput(profile, rows, labels, []).cards));
  } catch (error) {
    reportSurvived("synopsis.shared-read", error);
    console.error("shared interaction read failed", error);
    return null;
  }
}

/** Check a reply under the contract it was written for: the one validator the write, the repair and the eval harness all call. */
export async function checkReply(value: SynopsisReply, facts: SynopsisFacts, v2: boolean, stages = false, alternates: readonly string[] = []): Promise<CheckedSynopsis> {
  if (!v2) {
    const reply = value as SynopsisResponse;
    return validateSynopsis(reply, facts, await catalogFor(reply, facts));
  }
  const reply = normalizeV8(value as SynopsisReplyV8Wire);
  const checked = validateSynopsisV8(reply, facts, await catalogFor({ weaknesses: weaknessLines(reply) }, facts));
  // Contract 13: the contract-8 part above, then the stages shape's counts and the land line.
  return stages ? applyStagesShape(checked, value as StagesReply, facts, alternates) : checked;
}

/** The one repair call's prompt: the facts, the passing sections to return unchanged, each refused section's reason. Shared by the write and the eval harness. */
export function repairPrompt(facts: SynopsisFacts, content: CheckedSynopsis, failing: SectionId[], v2: boolean, first?: SynopsisReply, stages?: { reasons: readonly string[]; /** A precon's box alternates; absent for a player's deck. */ alternates?: readonly string[]; /** The player's words with the plan that is kept, or, when the first answer's did not hold up, to ask for it again. */ wins?: WinAsk }) {
  const built = buildSynopsisPrompt(facts, { keep: content, refused: failing, first }, { v2, contract8: v2, ...(stages ? { stages: stagesPromptOption(facts, stages.alternates, stages.wins) } : {}) });
  return stages && stages.reasons.length > 0 ? { ...built, user: `${built.user}\n${repairNote(stages.reasons)}` } : built;
}

/**
 * The repair's result merged over the first answer: checked by the same rules, every passing
 * section byte for byte, a refused section the repair fails again left refused. A repair that
 * did not come back (`ok: false`) leaves the first answer as it was. Shared by the write and the
 * eval harness, so what the gate measures is what a reader is shown.
 */
export async function applyRepair(
  first: CheckedSynopsis,
  repair: ModelOutcome<SynopsisReply>,
  failing: SectionId[],
  facts: SynopsisFacts,
  v2: boolean,
  stages = false,
  alternates: readonly string[] = [],
): Promise<CheckedSynopsis> {
  if (!repair.ok) return first;
  return mergeRetry(first, await checkReply(repair.value, facts, v2, stages, alternates), failing).content;
}

/** The brief correction laid over the first answer, as the whole reply the checks read. A call that fails or throws leaves the first answer, as the whole correction does. */
async function briefFix(
  call: NonNullable<GenerateDeps["fix"]>, facts: SynopsisFacts, content: CheckedSynopsis, first: StagesReply, parts: FixPart[], extra: { reasons: readonly string[] }, ask: WinAsk, deadlineMs: number,
): Promise<ModelOutcome<SynopsisReply>> {
  try {
    const reply = await call({ ...fixPrompt(facts, content, first, parts, extra, ask), parts, deadlineMs });
    return reply.ok ? { ...reply, value: withFix(first, reply.value) } : reply;
  } catch (error) {
    reportSurvived("synopsis.model-call", error);
    console.error("synopsis model call threw", error);
    return { ok: false, errorClass: "upstream_busy" };
  }
}

/** What a plan is written from besides the cards: how the commander is usually played, and what the deck's cards are counted to do. */
async function planLeads(facts: SynopsisFacts): Promise<Pick<WinAsk, "usual" | "groups">> {
  const [usual, groups] = await Promise.all([readUsual(facts), readGroups(facts)]);
  return { usual, groups };
}

/** Never throws, since the Overview beside the plan is already good: a call that fails leaves the draft. */
async function secondPlan(
  call: NonNullable<GenerateDeps["plan"]>, facts: SynopsisFacts, ask: WinAsk, draft: WinPlan, gaps: ReturnType<typeof gapsIn>, deadlineMs: number,
): Promise<{ plan: WinPlan; usage: ModelUsage | undefined }> {
  try {
    const reply = await call({ ...buildSecondPlanPrompt(facts, ask, { plan: draft, gaps }), deadlineMs });
    return { plan: reply.ok ? betterPlan(draft, readWinPlan(reply.value.wins, facts), ask.groups ?? []) : draft, usage: reply.usage };
  } catch (error) {
    reportSurvived("synopsis.second-plan", error);
    console.error("the plan's second try threw", error);
    return { plan: draft, usage: undefined };
  }
}

/** The catalog cards Weaknesses names that the deck does not hold. Exported for the eval harness,
 *  which must run this exact read rather than a copy. */
export async function catalogFor(reply: Pick<SynopsisResponse, "weaknesses">, facts: SynopsisFacts): Promise<Map<string, Card>> {
  const deck = deckNameIndex(facts.cards);
  const keys = [...new Set(reply.weaknesses.flatMap(marksIn).map(normalizeName))].filter((k) => !deck.has(k));
  if (keys.length === 0) return new Map();
  const rows = await db
    .select({ oracleId: cards.oracleId, name: cards.name })
    .from(cards)
    .where(inArray(sql`lower(${cards.name})`, keys));
  return new Map(rows.map((r) => [normalizeName(r.name), r]));
}

// ---------------------------------------------------------------------------------------------
// Writes.

/** Reap, reserve a unit, insert the pending run: one transaction, before any network call.
 *  Exported for its unit test, which proves a refusal under the lock reserves nothing. */
export async function startRun(
  deckId: string,
  userId: string,
  list: string,
  model: string,
  now: Date,
  retryOf: string | null,
  /** False on a retry, which rewrites the synopsis for this very list on purpose. */
  checkReuse: boolean,
  /** The reading's change log head, stamped on the run (deck notices plan D11). */
  seenSeq = 0,
  /**
   * The list's overview is being REPLACED because the data under it moved (D11). The check under
   * the lock then counts only an overview written for this reading or a later one, which is what a
   * concurrent press would have written; the moved one it replaces does not stop it.
   */
  replacing = false,
  /** The contract the run is written under: 13, every write's. */
  contractVersion: number = SYNOPSIS_CONTRACT_VERSION_STAGES,
  /**
   * The press is the method-change REWRITE (`method-notice.ts`): the deck's shown overview was
   * written under an older contract and no rewrite has produced a new one. `free` is the first
   * two tries, `paid` is the fallback once both are used (the audit's 1e). Either bypasses the
   * reuse early return, because the point is to rewrite an overview the list already has.
   *
   * DECIDED AGAIN under the deck's lock, which every rewrite for a deck takes. A rewrite that
   * produced an overview since the press read it ends the need: the press returns that overview
   * (`reused`) and reserves nothing, a retry included. `free` is granted only while fewer than
   * `FREE_ATTEMPTS` `system` calls exist for the deck at the new contract: granted, the call is
   * reserved as `origin = 'system'` and takes no credit. A `free` press that reaches the lock
   * AFTER the cap returns `free_gone` and reserves nothing: its UI promised no credit, so it is
   * never turned into a charge. Only a press already classified `paid` (it saw the tries spent)
   * takes the PLAYER path, allowance check included.
   */
  method: "free" | "paid" | null = null,
  /** 1 for every write today (0 was an upgraded precon deck's Overview at Start, removed 2026-11-21; `reserveModelCall`). */
  units: 0 | 1 = 1,
  /** The player's note the run is written from, stamped on it. `replaces`: when the Overview this rewrites for a new note was
   *  written. The check under the lock then counts only a later one written from this note: an older one may hold the same note, from before it changed. */
  win: { note: string | null; replaces: Date | null } = { note: null, replaces: null },
): Promise<{ kind: "started"; runId: string; callId: string } | { kind: "allowance" } | { kind: "ownerShare" } | { kind: "paused" } | { kind: "in_flight" } | { kind: "free_gone" } | { kind: "reused"; synopsis: SynopsisRow } | { kind: "illegal" } | { kind: "no_reading" }> {
  // The reap COMMITS ON ITS OWN, before the reservation: a spent allowance rolls the reservation's
  // transaction back, and a reap inside it would roll back too, leaving an abandoned run locking
  // the deck for as long as the allowance stays spent.
  await db.transaction((tx) => reapSynopses(tx, deckId, now));
  try {
    const handle = await db.transaction(async (tx) => {
      // THE DECK ROW'S LOCK, FIRST, on every write: the order every card edit takes, so an edit
      // waits for this reservation or this waits for the edit. Everything checked below is then
      // the list the reservation is for.
      const [deck] = await tx
        .select({ commander: decks.commanderOracleId, partner: decks.partnerOracleId })
        .from(decks)
        .where(and(eq(decks.id, deckId), eq(decks.userId, userId)))
        .for("update");
      if (!deck) throw new ListMovedError();
      // THE LEGALITY CHECK, AGAIN, under the same lock (deck notices HANDOFF §6), and before the
      // list's: a card that makes the deck illegal also moves its list, and `illegal` is the answer
      // that says why. `run` checks first so a withheld write reads nothing.
      if ((await liveOffendingIds(tx, deckId, [deck.commander, ...(deck.partner ? [deck.partner] : [])])).length > 0) {
        throw new IllegalDeckError();
      }
      // THE LIST, AGAIN. `run` read the reading before it got here, and an edit committing in
      // between would otherwise be charged for, and written, as the list it replaced. The reading
      // must still be clean, still be the one `run` read (`list`), and still describe the live
      // list by the stored reading's own rule (`sameList`, which reads a pre-0054 row correctly).
      const [head, [reading]] = await Promise.all([
        readProfileHead(tx, deckId, userId),
        tx.select({ fingerprint: deckProfiles.fingerprint, profileVersion: deckProfiles.profileVersion, dirty: deckProfiles.dirty })
          .from(deckProfiles)
          .where(and(eq(deckProfiles.deckId, deckId), eq(deckProfiles.userId, userId))),
      ]);
      if (!head || !reading || reading.dirty || reading.fingerprint !== list || !sameList(reading, head)) {
        throw new ListMovedError();
      }
      let origin: "player" | "system" = "player";
      let rewrite = method;
      if (method) {
        // The deck row is locked FOR UPDATE above, and every rewrite for a deck starts here, so
        // this count cannot be passed by two presses at once.
        const runs = await freeRunsFor(tx, deckId);
        // A rewrite produced an overview since this press read the deck: whatever the press was
        // (a retry included), the answer is that overview, with nothing reserved.
        if (runs.succeeded) throw new AlreadyWrittenError();
        else if (runs.attempts < FREE_ATTEMPTS) origin = "system";
        // The UI promised a free press and the tries are gone: never turn it into a charge.
        else if (method === "free") throw new FreeGoneError();
        else rewrite = "paid";
      }
      const unit = await reserveModelCall(tx, userId, "synopsis", model, now, origin, units);
      if ("refused" in unit) throw new AllowanceSpentError(unit.refused);
      // REUSE, DECIDED AGAIN UNDER THE LOCK `reserveModelCall` just took. Two first presses both
      // read "no synopsis" before either wrote; if the first finished before the second got here,
      // the one-pending index is clear again and only this check stops a second, charged write.
      if (checkReuse && origin === "player") {
        // Any shown overview for THIS list, not only the newest: the same rule the read uses.
        const [shownNow] = await tx.select({ id: deckSynopses.id })
          .from(deckSynopses)
          .where(and(eq(deckSynopses.deckId, deckId), eq(deckSynopses.userId, userId), eq(deckSynopses.status, "done"),
            eq(deckSynopses.fingerprint, list),
            replacing ? sql`${deckSynopses.seenSeq} >= ${seenSeq}` : sql`true`,
            win.replaces ? and(gt(deckSynopses.createdAt, win.replaces), sql`btrim(coalesce(${deckSynopses.winNote}, '')) = ${(win.note ?? "").trim()}`) : sql`true`,
            // A paid rewrite counts only an overview already at the new contract: the older one it
            // replaces is exactly what the press is for.
            rewrite ? sql`${deckSynopses.contractVersion} >= ${SYNOPSIS_CONTRACT_VERSION_STAGES}` : sql`true`,
            // A rewrite counts only an overview that PASSED: a partial run (another section ok) is not one.
            sql`${deckSynopses.content} -> 'verdicts' @> ${rewrite ? '[{"section":"overview","status":"ok"}]' : '[{"status":"ok"}]'}::jsonb`))
          .limit(1);
        if (shownNow) throw new AlreadyWrittenError();
      }
      const [row] = await tx.insert(deckSynopses).values({
        deckId, userId, fingerprint: list, contractVersion,
        model, modelCallId: unit.id, status: "pending", retryOf, createdAt: now, seenSeq, winNote: win.note,
      }).returning({ id: deckSynopses.id });
      return { runId: row.id, callId: unit.id };
    });
    return { kind: "started", ...handle };
  } catch (err) {
    if (err instanceof IllegalDeckError) return { kind: "illegal" };
    if (err instanceof FreeGoneError) return { kind: "free_gone" };
    if (err instanceof ListMovedError) return { kind: "no_reading" };
    if (err instanceof AllowanceSpentError) return { kind: err.refused };
    if (err instanceof AlreadyWrittenError) {
      const synopsis = await readShownSynopsis(deckId, userId, list);
      if (synopsis) return { kind: "reused", synopsis };
    }
    if (isUniqueViolation(err)) return { kind: "in_flight" };
    throw err;
  }
}

class AlreadyWrittenError extends Error {}
class IllegalDeckError extends Error {}
class FreeGoneError extends Error {}
class ListMovedError extends Error {}

/**
 * The outcome and the unit, together. Guarded on `pending`, so a run the reaper already failed
 * changes nothing here, and its late result is discarded. False when superseded.
 *
 * The run arrives with its unit's id (`callId`), held by the caller since the start, so the bill
 * reaches the ledger even when the run row is GONE: `deck_synopses.deck_id` cascades on a deck
 * delete while `model_calls` is kept.
 */
export async function finishRun(
  { runId, callId }: { runId: string; callId: string },
  set: {
    outcome: SynopsisOutcome;
    content: CheckedSynopsis | null;
    usage: { inputTokens: number; outputTokens: number } | null;
    charge: "spent" | "refunded";
    /** What the call was billed for, when it got a response; written on the unit as it settles. */
    billed?: Billed | readonly Billed[];
    /** The failing call's HTTP status, when it had one (`ModelOutcome.status`). */
    errorStatus?: number;
    /** What was wrong with the first answer; absent when it passed. */
    firstDraft?: FirstDraftFaults | null;
  },
  now: Date = new Date(),
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const rows = await tx.update(deckSynopses)
      .set({
        status: "done",
        outcome: set.outcome,
        content: set.content,
        inputTokens: set.usage?.inputTokens ?? null,
        outputTokens: set.usage?.outputTokens ?? null,
        errorStatus: set.errorStatus ?? null,
        firstDraft: set.firstDraft ?? null,
      })
      .where(and(eq(deckSynopses.id, runId), eq(deckSynopses.status, "pending")))
      .returning({ callId: deckSynopses.modelCallId });
    // Only a pending run is settled here, and a pending run always holds a unit: a carried-over
    // precon overview, the one row without one, is written done.
    for (const r of rows) if (r.callId) await settleModelCall(tx, r.callId, set.charge, set.billed, now, null);
    if (rows.length === 0 && set.billed) {
      // A LATE OUTCOME: the reaper settled this run first, or its deck was deleted and took the run
      // row with it, so nothing about the run or the credit moves, but the call billed all the
      // same and its unit counts at its worst case until its meters land. Reached by the unit's
      // own id, never through the run row. `recordModelUsage` writes them only while none are
      // recorded.
      await recordModelUsage(tx, callId, set.billed);
    }
    return rows.length > 0;
  });
}

/** What was wrong with a first answer (`deck_synopses.first_draft`), so repairs can be counted by cause; null when nothing was. */
export function firstDraftFaults(content: CheckedSynopsis, reasons: readonly string[]): FirstDraftFaults | null {
  const refused = content.verdicts.flatMap((v) => (v.status === "refused" ? [{ section: v.section, reason: v.reason }] : []));
  return refused.length > 0 || reasons.length > 0 ? { refused, reasons: [...reasons] } : null;
}

/**
 * What a failed call settles its run with: the call's own class, and its HTTP status when it had
 * one, so the row says whether the upstream was busy or refused the request (H33). Refunded,
 * always: no answer came back to charge for.
 */
export function failedRunSet(
  outcome: Extract<ModelOutcome<unknown>, { ok: false }>,
  billed: Billed | readonly Billed[] | undefined,
): Parameters<typeof finishRun>[1] {
  return { outcome: outcome.errorClass, content: null, usage: null, charge: "refunded", billed, errorStatus: outcome.status };
}

async function run(
  deckId: string,
  userId: string,
  deps: GenerateDeps,
  retry: SynopsisRow | null,
  env: NodeJS.ProcessEnv,
  /** The credits the write costs. Only 1 is passed today: the 0-credit Overview an upgraded precon deck was started with is gone (Hugh, 2026-11-21). */
  units: 0 | 1 = 1,
): Promise<WriteResult> {
  // FIRST, before the reading, the reuse check and the reservation: a withheld overview spends
  // nothing and starts no run, a retry included.
  if (await holdsIllegalCard(deckId, userId)) return { kind: "illegal" };
  const reading = await freshReading(deckId, userId, deps.profile ?? requestProfileDeps(env));
  if (!reading) return { kind: "no_reading" };
  const current = await readShownSynopsis(deckId, userId, reading.list);
  if (retry && (!current || current.id !== retry.id || current.fingerprint !== reading.list)) return { kind: "nothing_to_retry" };
  const replacing = !retry && !!current && current.fingerprint === reading.list
    && (await overviewDataMovedFor(deckId, userId, current.seenSeq ?? 0));
  // A NOTE SAVED SINCE, or an Overview from before there were plans, is the other thing a press rewrites a current Overview for (`noteWaits`). Behind the
  // switch, with the offer: a reader who sees no offer keeps the Overview the list has.
  const words = await readWinWords(deckId, userId);
  const forNote = !retry && noteWaits(env, current, reading.list, words.note) !== null;
  // THE METHOD-CHANGE REWRITE (free, then paid once both tries are spent), decided from eligibility and not from which button was pressed
  // (the audit's build rule 1): the notice's press, ruling D's, Re-analyze's chained write and a
  // section retry all reach here.
  const notice = methodNoticeOf({ shown: current && { contractVersion: current.contractVersion, overviewOk: !!current.content?.overview }, runs: await freeRunsFor(db, deckId) });
  const method = notice ? (freeRunAvailable(notice) ? "free" : "paid") : null;
  if (!retry && current && current.fingerprint === reading.list && !replacing && !forNote && !method) {
    // REUSE IS KEYED ON THE LIST (ruling B): a contract change never rewrites it. The one exception
    // is data under the list moving (deck notices D11): the read marks that overview stale and
    // offers *Write a new overview*, which must then write one rather than hand the same one back.
    return { kind: "reused", synopsis: current };
  }

  // Every write is contract 13 (the stages shape): the prompt, schema, checks and repair below all follow
  // it. The row records which interaction reading its facts quoted (`shared`: a failed label read falls back
  // to the classifier's figures).
  const { facts, shared } = await factsWithSource(reading.profile, true);
  const contract = SYNOPSIS_CONTRACT_VERSION_STAGES;

  // A section retry works only on the synopsis for this very list, under this very contract. One
  // written under another contract is rewritten whole instead: a document never mixes two
  // contracts (plan, decision 2), so it never quotes two interaction readings either.
  let base: SynopsisRow | null = null;
  // Contract 13 covers both interaction readings, so the row records which one it quoted: a retry across a
  // label read that failed once and worked the next time rewrites the whole document.
  if (retry && current && current.contractVersion === contract && current.content?.interactionShared === shared) {
    if (refusedSections(current.content).length === 0) return { kind: "nothing_to_retry" };
    base = current;
  }
  const refused = base ? refusedSections(base.content) : null;
  // The plan is written with the Overview. A stored one stands through a retry, whose sections are then held to it.
  const winAsk: WinAsk = { words, ...(base?.content.wins ? { keep: base.content.wins } : await planLeads(facts)) };
  const prompt = buildSynopsisPrompt(facts, base && refused ? { keep: base.content, refused } : undefined, { v2: true, contract8: true, stages: stagesPromptOption(facts, undefined, winAsk) });

  // The model this write runs on, which is what its run and its bill record.
  const modelName = deps.modelName;
  const started = await startRun(deckId, userId, reading.list, modelName, deps.now(), base?.id ?? null, !retry, reading.seenSeq, replacing, contract, method, units,
    // A section retry keeps the sections that passed, so it keeps the note they were written from.
    { note: base ? base.winNote ?? null : words.note, replaces: forNote ? current!.createdAt : null });
  if (started.kind !== "started") return started;

  // EVERY PATH AFTER THE RESERVATION SETTLES THE RUN. A throw anywhere past here (the catalog
  // read, the checks, the store) is settled as a refunded upstream failure, so the unit comes
  // straight back and the one-pending index does not hold the deck until the reaper.
  //
  // `billed` is in scope for the WHOLE block for the same reason: once the call has returned, every
  // settle records what it cost, the fallback in the `catch` included. A throw in the catalog read
  // or the checks comes after a reply that was billed all the same.
  let billed: Billed[] | undefined;
  // In scope for the whole block too, so a throw after a billed repair still records why it was sent.
  let firstDraft: FirstDraftFaults | null = null;
  // Each provider call is its own part (the write, then any repair), with the effort the request
  // asked for; a stub sets none.
  const effort = modelName === STUB_MODEL ? null : synopsisCallSettings(true).effort;
  // ONE budget for the whole write, the repair included (contract B): the repair is sent only with
  // what is left of it, so the write can never outlast the deck page's `maxDuration`.
  const startedAt = deps.now().getTime();
  const remaining = () => SYNOPSIS_DEADLINE_MS - (deps.now().getTime() - startedAt);
  const call = async (req: { system: string; user: string; wins: boolean }): Promise<ModelOutcome<SynopsisReply>> => {
    try {
      return await deps.model({ ...req, deadlineMs: remaining(), v2: true, stages: true }, facts);
    } catch (error) {
      reportSurvived("synopsis.model-call", error);
      console.error("synopsis model call threw", error);
      return { ok: false, errorClass: "upstream_busy" };
    }
  };
  try {
    const outcome = await call({ ...prompt, wins: !winAsk.keep });
    billed = synopsisBills(modelName, effort, outcome.usage);

    if (!outcome.ok) {
      const settled = await finishRun(started, failedRunSet(outcome, billed), deps.now());
      return settled ? { kind: "written", outcome: outcome.errorClass, synopsis: null } : { kind: "superseded" };
    }

    let usage: ModelUsage | undefined = outcome.usage;
    let repaired: ModelUsage | undefined;
    let content = await checkReply(outcome.value, facts, true, true);
    // Contract 13: the sections the explained-once pass and its checks leave for the repair, beyond
    // the ones the validator refused (`stages-run.ts` says which checks gate and which advise).
    const extra = !base ? stagesRepairTargets(content, outcome.value as StagesReply, facts) : { sections: [] as SectionId[], reasons: [] as string[] };
    firstDraft = base ? null : firstDraftFaults(content, extra.reasons);
    if (base && refused) {
      content = mergeRetry(base.content, content, refused).content;
    } else if ((refusedSections(content).length > 0 || extra.sections.length > 0) && remaining() >= SYNOPSIS_REPAIR_MIN_MS) {
      // CONTRACT B: ONE repair, before the player sees anything: the parts that failed, alone, when they can be
      // asked for that way (`fix.ts`). Otherwise it is the section-retry prompt:
      // the facts, the first answer's passing sections to return unchanged, and each refused
      // section's reason. Checked by the same rules, and merged so every passing section stays
      // byte for byte. A refused section the repair fails again stays refused, now with the
      // repair's own reason and counts, which is what a later Try again is asked to fix.
      const failing = [...new Set([...refusedSections(content), ...extra.sections])];
      // A plan that held up is not asked for twice; one that did not gets this one more chance, and never a call of its own.
      const again: WinAsk = { ...winAsk, ...(content.wins ? { keep: content.wins } : {}) };
      const parts = deps.fix ? fixPartsOf(content, failing, extra) : null;
      const repair = deps.fix && parts
        ? await briefFix(deps.fix, facts, content, outcome.value as StagesReply, parts, extra, again, remaining())
        : await call({ ...repairPrompt(facts, content, failing, true, outcome.value, { reasons: extra.reasons, wins: again }), wins: !again.keep });
      usage = sumUsage(usage, repair.usage);
      repaired = repair.usage;
      billed = synopsisBills(modelName, effort, outcome.usage, repaired);
      content = await applyRepair(content, repair, failing, facts, true, true);
    }
    // THE PLAN'S ONE MORE TRY, when it left out something many of the deck's cards do: the plan alone, so the Overview stands as it is.
    const gaps = content.wins && !winAsk.keep ? gapsIn(content.wins, winAsk.groups ?? []) : [];
    if (content.wins && gaps.length > 0 && deps.plan && remaining() >= SYNOPSIS_REPAIR_MIN_MS) {
      const again = await secondPlan(deps.plan, facts, winAsk, content.wins, gaps, remaining());
      usage = sumUsage(usage, again.usage);
      billed = synopsisBills(modelName, effort, outcome.usage, repaired, again.usage);
      if (again.plan !== content.wins) content = { ...content, ...planColumns(content, again.plan) };
    }
    content = { ...settleStages(content, facts, base && refused ? refused : undefined), interactionShared: shared };
    const charge = chargeFor(content);
    const result = outcomeOf(content.verdicts);
    const written = await finishRun(
      started,
      { outcome: result, content, usage: usage ?? null, charge, billed, firstDraft },
      deps.now(),
    );
    if (!written) return { kind: "superseded" };
    return {
      kind: "written",
      outcome: result,
      synopsis: shown(content)
        ? { id: started.runId, fingerprint: reading.list, contractVersion: contract, createdAt: deps.now(), content }
        : null,
    };
  } catch (error) {
    reportSurvived("synopsis.write", error);
    console.error("synopsis write failed after its reservation", error);
    const settled = await finishRun(started, { outcome: "upstream_busy", content: null, usage: null, charge: "refunded", billed, firstDraft }, deps.now());
    return settled ? { kind: "written", outcome: "upstream_busy", synopsis: null } : { kind: "superseded" };
  }
}

/**
 * Write the deck's synopsis, or return the one already written for this list. `env` is the reader's
 * resolved switches (`requestFlags`); a probe or a script, outside a request, passes `process.env`.
 */
export function writeSynopsisFor(
  deckId: string,
  userId: string,
  deps: GenerateDeps = defaultDeps(),
  env: NodeJS.ProcessEnv,
): Promise<WriteResult> {
  return run(deckId, userId, deps, null, env);
}

/**
 * Rewrite the refused sections of the synopsis the player is looking at (`synopsisId`), and only
 * those. Refused unless it is still the deck's synopsis and still describes the current list.
 */
export async function retrySynopsisFor(
  deckId: string,
  userId: string,
  synopsisId: string,
  deps: GenerateDeps = defaultDeps(),
  /** As `writeSynopsisFor`'s. */
  env: NodeJS.ProcessEnv,
): Promise<WriteResult> {
  const current = await readShownSynopsis(deckId, userId);
  if (!current || current.id !== synopsisId) return { kind: "nothing_to_retry" };
  return run(deckId, userId, deps, current, env);
}
