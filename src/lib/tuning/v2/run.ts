import { heldPlan, wordsWithPlan } from "../plan-line";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";

import { db } from "../../../db";
import { deckSuggestionRuns } from "../../../db/schema";
import { runUnits } from "../run-charge";
import { creditsCopy } from "../../copy/credits";
import { deckTuningCopy } from "../../copy/deck-tuning";
import { spentMessage } from "../spent-message";
import { lockedCardsCopy } from "../../copy/locked-cards";
import {
  profileOfHead, readOwnedOracleIds, readTuningContext, suggestedRunsOfDeck, tuningInputs, withBracketAfter,
} from "../../decks/tuning-read";
import { readDeckCombos } from "../../decks/deck-combos";
import { loadBracketGateFacts } from "../../intake/fill-facts";
import type { Billed } from "../../model/allowance";
import { streamModel } from "../../model/client";
import type { ProfileHead } from "../../profile/load";
import { listFingerprint } from "../../profile/fingerprint";
import { buildPlayGroup } from "../../profile/play";
import { planFocusCandidates, readFocusCandidates } from "../../strategy/candidates";
import { focusKeys } from "../../strategy/focus-pick";
import { focusPack, loadAddCards, loadRunStrategy, loadTopStrategies, strategyChips } from "../../strategy/run";
import { readResolvedRows } from "../answer";
import { buildEvidencePack } from "../evidence";
import { OWNED_OFF_INDEX_MAX, OWNED_SHORTLIST_MAX, TUNING_EFFORT, TUNING_MODEL, V2_RUN_BUDGET_MS } from "../limits";
import { readOwnedByJob, requestedStrategies } from "../owned-by-job";
import { readMaybeEvidence } from "../maybe-evidence";
import { readMaybe } from "../../decks/maybe";
import { readPrizedSpells } from "../../decks/prized-spells-read";
import { readLookCards } from "../second-look-read";
import { readOwnedCandidates, readOwnedOffIndex } from "../owned-candidates";
import { reapReaderRuns } from "../reap-runs";
import { nameResolver } from "../resolve-names";
import { dropV2Maybe, failV2Run, insertV2Line, markV2CutAsk, markV2Progress, persistV2, runIsPending, startRun, type RunHandle } from "../run-store";
import { stagedStubOutcome, STUB_ADDITIONS } from "../stub";
import type { ResolvedCard } from "../validate";
import { cardFloorOf, type BracketAim, type BracketChoice } from "./bracket-aim";
import { isCount } from "./count";
import { runV2, type V2CallModel, type V2Side } from "./engine";
import { readListCardIds } from "./read-list";
import { v2Outcome, v2StartReport, withoutMaybe } from "./report";
import { captureServerError } from "../../sentry/capture";
import { readCardFacts } from "./card-facts-read";
import { readNewSetPack } from "./new-set-pack";
import { requestHash } from "./request-hash";
import { missCosts, noteMiss, readReturnedMisses } from "./misses";
import { lineStream } from "./stream-lines";
import { readerStoreForPage } from "../../stores/preference";
import { reportSurvived } from "../../sentry/survived";
import { readDeckStrategies } from "../../commander-strategies/deck";
import { strategyIdeasEnabled } from "../../commander-strategies/flag";
import { splitToward, towardOf, type Toward } from "../../commander-strategies/toward";

/**
 * Suggested changes v2's run (plan 2026-10-27, PR 3), from the press to the settle. SERVER-ONLY. `runTuning` reaches it
 * only when the press carries `requestedCount` (plan P1) or `toward`, so v10's path is untouched; this module adds what v2 changes:
 *
 * - The deck must be at size (spec §3: its total, commanders included, is 100), refused BEFORE a credit is reserved.
 * - No `unchanged` gate and no "Suggest again anyway" (§8). Identical inputs on an unchanged deck ask once instead: the
 *   newest ok v2 run's deck fingerprint AND request hash both match → `confirm`, carrying that run's id and date (G4),
 *   unless the press says `confirmed`.
 * - No `ownedNone` fallback (§4): an owned-only run that cannot fill its count comes back short and says why.
 * - The work is `runV2` inside `V2_RUN_BUDGET_MS` (P2), streamed (`streamModel`); each kept line is saved once its list's
 *   second look is done (`second-look.ts`, `insertV2Line`), each list's "in" and "refilling" are written for the wait, and the run settles by
 *   `charge.ts` (`persistV2`). A failed line save fails the run the P4 way: lines saved stay, refunded (`failV2Run`).
 */

/** `toward`: the strategy the run is aimed at (handoff item 15), which sets the count itself, so the press sends none. */
export type V2Wire = { requestedCount?: number; toward?: string; request: string | undefined; bracket: BracketAim | null; confirmed: boolean };

const CHOICES: readonly BracketChoice[] = ["keep", "down", "up"];

/** The press's v2 fields, or null when any is not what it claims (a server action is a public endpoint). Pure. */
export function parseV2Wire(opts: Record<string, unknown>): V2Wire | null {
  const toward = opts.toward;
  if (toward !== undefined ? typeof toward !== "string" || toward === "" || toward.length > 200 || opts.requestedCount !== undefined : !isCount(opts.requestedCount)) return null;
  if (opts.request !== undefined && typeof opts.request !== "string") return null;
  let bracket: BracketAim | null = null;
  if (opts.bracket !== undefined && opts.bracket !== null) {
    const b = opts.bracket as { choice?: unknown; target?: unknown; low?: unknown };
    if (typeof b !== "object" || !CHOICES.includes(b.choice as BracketChoice)) return null;
    if (!Number.isInteger(b.target) || (b.target as number) < 1 || (b.target as number) > 5) return null;
    // A range's bottom, on Keep only, and no higher than its top.
    if (b.low !== undefined && (b.choice !== "keep" || !Number.isInteger(b.low) || (b.low as number) < 1 || (b.low as number) > (b.target as number))) return null;
    bracket = { choice: b.choice as BracketChoice, target: b.target as number, ...(b.low !== undefined ? { low: b.low as number } : {}) };
  }
  const asked = { request: opts.request as string | undefined, bracket, confirmed: opts.confirmed === true };
  return toward !== undefined ? { toward: toward as string, ...asked } : { requestedCount: opts.requestedCount as number, ...asked };
}

/** The same cards, whatever their order. Pure. */
const sameCards = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id) => b.includes(id));

/** The deck's total as the profile counts it (`countCards`): every `deck_cards` copy, and each commander that is not
 *  also a row. Read off the head the run already holds, so the size gate costs no query. Pure. */
export function deckTotal(head: Pick<ProfileHead, "cards" | "commanderOracleId" | "partnerOracleId">): number {
  const ids = new Set(head.cards.map((c) => c.oracleId));
  const commanders = [head.commanderOracleId, head.partnerOracleId].filter((id): id is string => id !== null && !ids.has(id));
  return head.cards.reduce((n, c) => n + c.quantity, 0) + commanders.length;
}

/** Spec §3's "at size": the deck's total, commanders included. */
export const V2_DECK_TOTAL = 100;

/** The newest ok v2 run of this deck, for the same-request check (G4). */
export async function readLastV2Run(deckId: string, userId: string) {
  const [row] = await db.select({
    id: deckSuggestionRuns.id,
    fingerprint: deckSuggestionRuns.inputFingerprint,
    at: deckSuggestionRuns.createdAt,
    requestHash: sql<string | null>`${deckSuggestionRuns.validationReport} -> 'v2' ->> 'requestHash'`,
    maybeIds: sql<string[] | null>`${deckSuggestionRuns.validationReport} -> 'v2' -> 'maybeIds'`,
    // Its credit came back (as `v2RunFacts` reads it): the confirm's reopen then says `refunded`, as its History row does.
    refunded: sql<boolean>`coalesce(${deckSuggestionRuns.validationReport} -> 'v2' -> 'charge' ->> 'outcome' = 'refunded'
      or ${deckSuggestionRuns.validationReport} ->> 'refunded' = 'true', false)`,
    // What its own unit charged (`run-charge.ts`): the confirm's reopen says it, as its History row does.
    units: runUnits,
  }).from(deckSuggestionRuns)
    .where(and(suggestedRunsOfDeck(deckId), eq(deckSuggestionRuns.userId, userId), eq(deckSuggestionRuns.status, "ok"), isNotNull(deckSuggestionRuns.requestedCount)))
    .orderBy(desc(deckSuggestionRuns.createdAt)).limit(1);
  return row ?? null;
}

/** The newest run of this same request on this same list that left nothing to apply: no additions held up, or no cuts to go
 *  with them. A run that failed on our side is not one, so it can always be tried again. */
export async function readFoundNothing(deckId: string, userId: string, fingerprint: string, hash: string) {
  const v2 = sql`${deckSuggestionRuns.validationReport} -> 'v2'`;
  return db.select({
    id: deckSuggestionRuns.id,
    at: deckSuggestionRuns.createdAt,
    maybeIds: sql<string[] | null>`${v2} -> 'maybeIds'`,
  }).from(deckSuggestionRuns)
    .where(and(
      suggestedRunsOfDeck(deckId), eq(deckSuggestionRuns.userId, userId), isNotNull(deckSuggestionRuns.requestedCount),
      eq(deckSuggestionRuns.inputFingerprint, fingerprint), sql`${v2} ->> 'requestHash' = ${hash}`,
      sql`(${deckSuggestionRuns.errorClass} = 'ungrounded' or ${v2} -> 'charge' ->> 'why' = 'noCuts')`,
    ))
    .orderBy(desc(deckSuggestionRuns.createdAt)).limit(5);
}

export type V2Start =
  /** `costs`: refused only because this run costs that many credits (`RUN_UNITS`) and no single source
   *  holds them; a one-credit run would start. Absent on every other refusal. */
  | { kind: "refused"; message: string; costs?: number }
  | { kind: "confirm"; runId: string; at: string; refunded: boolean; units: number }
  /** The same request on the same deck already found nothing to apply: never run again, `confirmed` or not. */
  | { kind: "nothing"; runId: string; at: string }
  | { kind: "started"; runId: string; work: (revalidate: () => void) => Promise<void> };

export async function startTuningV2(args: {
  deckId: string; userId: string; env: NodeJS.ProcessEnv; runId?: string; wire: V2Wire;
  /** The request as `resolveBoxText` resolved it, trimmed; "" for none. */
  request: string;
  /** The reader's zone, read in the request (the run finishes in `after()`): note dates are drawn in it. */
  zone?: string | null;
}): Promise<V2Start> {
  const { deckId, userId, env, request, zone } = args;
  let wire = args.wire;
  const inputs = await tuningInputs(deckId, userId);
  if (!inputs) return { kind: "refused", message: deckTuningCopy.run.refused };
  if (inputs.allLocked) return { kind: "refused", message: lockedCardsCopy.tuning.allLocked(inputs.allLocked) };
  // Spec §3: Suggested changes v2 is 99 to 99. The panel offers it only at size; this is the server's own word on it.
  if (deckTotal(inputs.head) !== V2_DECK_TOTAL) return { kind: "refused", message: deckTuningCopy.run.refused };

  // Aimed at a strategy, code picks the cards: its missing ones the deck's limits allow, by the rule the form counted them with.
  let aimed: Aimed | null = null;
  if (wire.toward !== undefined) {
    const strategies = strategyIdeasEnabled(env) ? await readDeckStrategies(userId, deckId) : null;
    const toward = strategies && towardOf(strategies, wire.toward);
    const inDeck = new Set([...inputs.head.cards.map((c) => c.oracleId), inputs.head.commanderOracleId, ...(inputs.head.partnerOracleId ? [inputs.head.partnerOracleId] : [])]);
    if (toward) aimed = { toward, ...splitToward(toward, inDeck, inputs.limits) };
    if (!aimed || aimed.coming.length === 0) return { kind: "refused", message: deckTuningCopy.run.refused };
    // A strategy that needs a bracket sets it, as the form's locked card shows: a lower one sent anyway would leave its cards out.
    const needs = aimed.toward.needs?.bracket;
    if (needs !== undefined && wire.bracket !== null && wire.bracket.target < needs) wire = { ...wire, bracket: { choice: "up", target: needs } };
  }
  const count = aimed ? aimed.coming.length : wire.requestedCount!;
  const hash = requestHash({
    ...(aimed ? { toward: [aimed.toward.id, ...aimed.coming.map((c) => c.oracleId).sort()] } : {}), count, text: request, bracketChoice: wire.bracket?.choice ?? "none", bracketTarget: wire.bracket?.target ?? 0,
    ...(wire.bracket?.low !== undefined ? { bracketLow: wire.bracket.low } : {}),
  });
  // Every run reads the Maybeboard. Optional evidence: a failed read leaves the run without it, and its record silent about it.
  // One aimed at a strategy looks for nothing there: it only marks which of its cards the player already had on it.
  const maybeIds = await readMaybe(userId, deckId).then((rows) => rows.map((r) => r.oracleId).filter((id) => !aimed || aimed.coming.some((c) => c.oracleId === id)), (err: unknown) => {
    captureServerError("tuning.v2.maybe", err);
    return null;
  });
  // Unread by either run, the Maybeboard is no difference; a card put on it, or taken off it, asks a different question.
  const sameMaybe = (then: string[] | null) => maybeIds === null || !then || sameCards(then, maybeIds);
  const empty = (await readFoundNothing(deckId, userId, inputs.fingerprint, hash)).find((r) => sameMaybe(r.maybeIds));
  if (empty) return { kind: "nothing", runId: empty.id, at: empty.at.toISOString() };
  if (!wire.confirmed) {
    const last = await readLastV2Run(deckId, userId);
    if (last && last.fingerprint === inputs.fingerprint && last.requestHash === hash && sameMaybe(last.maybeIds)) {
      return { kind: "confirm", runId: last.id, at: last.at.toISOString(), refunded: last.refunded === true, units: last.units };
    }
  }

  // An abandoned run would hold the one-pending index and read as "already running": the panel's read reaps it, and so
  // does this press, since v2 reads no panel state first.
  await reapReaderRuns(deckId, userId);
  // A tagline is not read on a deck whose Overview says how it wins (`wordsWithPlan`), and the record claims only what is.
  const plan = !inputs.intent?.trim() || inputs.intentIsNote ? undefined : await readTuningContext(inputs.head).then((c) => c.overview?.wins, () => undefined);
  const words = wordsWithPlan(inputs.intent, inputs.intentIsNote, heldPlan(plan, new Set(inputs.head.cards.map((c) => c.oracleId)), null));
  const startReport = v2StartReport({ requestHash: hash, restrictions: inputs.limits, hadRequest: request !== "", focus: inputs.focus ?? undefined,
    hadDescription: words !== null && words.trim() !== "", maybeIds: maybeIds ?? undefined,
    ...(aimed ? { toward: { id: aimed.toward.id, name: aimed.toward.name, kind: aimed.toward.kind, cards: aimed.coming.map((c) => c.oracleId) } } : {}),
  });
  const started = await startRun(userId, deckId, inputs.fingerprint, inputs.readVersion, {
    runId: args.runId,
    v2: {
      requestedCount: count, requestText: request === "" ? null : request, bracket: wire.bracket, report: startReport,
      readList: { fingerprint: listFingerprint(inputs.head), cardIds: readListCardIds(inputs.head) },
    },
  });
  if (started.kind === "ownerShare") return { kind: "refused", message: creditsCopy.ownerShare(new Date()) };
  if (started.kind === "paused") return { kind: "refused", message: creditsCopy.paused };
  if (started.kind === "allowance") {
    return started.costs
      ? { kind: "refused", message: deckTuningCopy.allowance.costsTwo, costs: started.costs }
      : { kind: "refused", message: await spentMessage(userId, env) };
  }
  if (started.kind === "in_flight") return { kind: "refused", message: deckTuningCopy.announce.started };
  if (started.kind === "allLocked") return { kind: "refused", message: deckTuningCopy.run.refused };
  const run: RunHandle = { runId: started.runId, callId: started.callId };
  return { kind: "started", runId: run.runId, work: (revalidate) => workV2({ run, inputs, count, aimed, wire, request, startReport, env, revalidate, zone }) };
}

/** The strategy a run is aimed at, and its cards against the deck. */
type Aimed = { toward: Toward } & ReturnType<typeof splitToward>;
type Inputs = NonNullable<Awaited<ReturnType<typeof tuningInputs>>>;

/** The room the owned pool's second tier fills: at most `OWNED_OFF_INDEX_MAX`, and what the first tier leaves under
 *  `OWNED_SHORTLIST_MAX` in total. */
export function ownedOffIndexRoom(firstTier: number): number {
  return Math.max(0, Math.min(OWNED_OFF_INDEX_MAX, OWNED_SHORTLIST_MAX - firstTier));
}

/** The run ended under the work (its deck was deleted, or it was settled): the work stops, and nothing broke. */
class RunSettled extends Error {}

/**
 * Everything a v2 run's calls are built from, read before the first one: the deck's profile, its evidence pack with every
 * optional part, and what the run's own checks reuse. Reads only, so the comparison eval (`scripts/eval/tuning-compare.mts`)
 * builds its pack here too, with no copy of these steps to drift. `overview` stands in for the deck's own there.
 */
export async function readV2Evidence(args: {
  inputs: Inputs; bracket: BracketAim | null; request: string; env: NodeJS.ProcessEnv; zone?: string | null;
  overview?: Awaited<ReturnType<typeof readTuningContext>>["overview"];
  /** The Maybeboard's cards, newest first (`readMaybe`). */
  maybeIds?: readonly string[];
}) {
  const { inputs, request, env, zone, maybeIds = [] } = args;
  const { head, games, intent, intentIsNote, locked, limits, focus } = inputs;
  const { deckId, userId } = head;
  // The reader's store (store preference): every price under the cap, the pool's and each streamed line's, is read there.
  const storeRead = readerStoreForPage(userId);
  const profile = await profileOfHead(head, env);
  const inDeckIds = new Set(profile.cards.map((c) => c.oracleId));
  const [owned, context, combos, prized] = await Promise.all([
    readOwnedOracleIds(userId, [...profile.cards.map((c) => c.oracleId), ...profile.skeleton.staples.map((s) => s.oracleId)]),
    readTuningContext(head),
    // Null when the read fails, which it reports itself: the run goes on with no word about combos.
    readDeckCombos(profile),
    readPrizedSpells([...inDeckIds]),
  ]);
  const focusRun = focus ? await loadRunStrategy(head, focus) : null;
  const store = await storeRead;
  const shared = {
    userId, deckId, commanderOracleIds: profile.commanderOracleIds, colorIdentity: [...profile.colours.identity], inDeck: inDeckIds, env, store,
  };
  const ownedRead = limits.ownedOnly ? await readOwnedCandidates({ ...shared, limits }) : undefined;
  const ownedCandidates = ownedRead?.cards;
  // Whether every tier of the pool holds every card that qualifies: the shortlist, and on a focus run the candidates
  // joined to it. Only a complete pool can be called spent (`engine.ts` `poolExhausted`).
  let poolComplete = ownedRead?.complete ?? false;
  const focusPlan = focus && focusRun
    ? await planFocusCandidates(limits, ownedCandidates, async (l) => {
      const read = await readFocusCandidates({
        ...shared, limits: l, focus,
        stapleCondition: profile.skeleton.condition, roleBasis: profile.skeleton.roleBasis ?? "classifier",
      });
      if (!read.complete) poolComplete = false;
      return read.cards;
    }, { buyFallback: false })
    : null;
  const firstTier = focusPlan ? focusPlan.shortlist : ownedCandidates;
  // Owned cards found by what they do (prompt v20): read before the off-index tier, which must not offer one again.
  // Optional evidence: a failed read leaves the two lists as they were, and the pool is then not known to be whole.
  const byJobRead = limits.ownedOnly
    ? await (async () => readOwnedByJob({
      ...shared, limits, exclude: new Set((firstTier ?? []).map((c) => c.oracleId)),
      keys: { requested: requestedStrategies(request), focuses: focusKeys(focus), top: focusRun?.top ?? await loadTopStrategies(head) },
    }))().catch((err: unknown) => {
      captureServerError("tuning.v2.owned-by-job", err);
      return { cards: [], complete: false };
    })
    : null;
  // The owned pool's second tier (prompt v12): owned cards off the commander's index, filling only the room the index
  // cards and the focus candidates leave under `OWNED_SHORTLIST_MAX`, and never one of theirs again.
  const offIndexRead = limits.ownedOnly
    ? await readOwnedOffIndex({
      ...shared, limits,
      exclude: new Set([...(firstTier ?? []), ...(byJobRead?.cards ?? [])].map((c) => c.oracleId)),
      max: ownedOffIndexRoom(firstTier?.length ?? 0),
    })
    : undefined;
  // Spec §4: no owned-only fallback. The limits stay as the player set them, whatever fits, the focus candidates'
  // owned and free-copy rule included (`buyFallback: false`).
  const pack = buildEvidencePack({
    profile, play: buildPlayGroup(games), intent, intentIsNote, owned, overview: args.overview ?? context.overview, universal: context.universal, locked: new Set(locked), limits, zone,
    ownedCandidates: firstTier,
    ownedCandidatesComplete: poolComplete,
    ownedOffIndex: offIndexRead?.cards,
    ownedOffIndexComplete: offIndexRead?.complete ?? false,
  });
  pack.combos = combos;
  if (prized.length > 0) pack.prized = prized;
  if (byJobRead && byJobRead.cards.length > 0) pack.ownedByJob = byJobRead.cards;
  if (byJobRead && !byJobRead.complete) pack.ownedByJobCut = true;
  if (focusRun && focusPlan) pack.focus = focusPack(focusRun, focusPlan.candidates);
  let maybeRead = true;
  if (maybeIds.length > 0) {
    const maybe = await (async () => readMaybeEvidence({
      userId, deckId, maybeIds, colorIdentity: shared.colorIdentity, inDeck: inDeckIds, limits, store,
    }))().catch((err: unknown) => {
      captureServerError("tuning.v2.maybe", err);
      maybeRead = false;
      return [];
    });
    if (maybe.length > 0) pack.maybe = maybe;
  }
  // New cards for your decks (G1, G2): a request that asks about a set in its window carries that set's cards, which the
  // model cannot know. Optional evidence: a failed read leaves the run as it would have been without it.
  pack.newSet = await readNewSetPack({
    commanderIds: profile.commanderOracleIds, inDeck: inDeckIds, request, today: new Date().toISOString().slice(0, 10),
    ownedOnly: limits.ownedOnly ? { userId, owned: (ids) => readOwnedOracleIds(userId, ids) } : null,
    sets: limits.sets,
  }).catch((err: unknown) => {
    captureServerError("tuning.v2.new-set", err);
    return null;
  });

  // Which cards are Game Changers, and the deck's rules text (prompt v17). Optional evidence, as the new set's is.
  const facts = await readCardFacts(pack, { request, aim: args.bracket, userId, deckId, store }).catch((err: unknown) => {
    captureServerError("tuning.v2.card-facts", err);
    return pack;
  });
  return { profile, inDeckIds, store, focusRun, maybeRead, pack: facts };
}

async function workV2(args: {
  run: RunHandle; inputs: Inputs; count: number; aimed: Aimed | null; wire: V2Wire; request: string; startReport: ReturnType<typeof v2StartReport>;
  env: NodeJS.ProcessEnv; revalidate: () => void; zone?: string | null;
}): Promise<void> {
  const { run, inputs, count, aimed, wire, request, env, zone } = args;
  const { head, declared, locked, limits } = inputs;
  const { deckId, userId } = head;
  // One entry per streamed call that billed, settled together under the one reservation, whatever ends the run.
  const billed: Billed[] = [];
  try {
    const { profile, inDeckIds, store, focusRun, maybeRead, pack } = await readV2Evidence({
      inputs, bracket: wire.bracket, request, env, zone, ...(aimed ? {} : { maybeIds: args.startReport.v2?.maybeIds }),
    });
    // Counted before the run, as the form counted it for the player (`TuningState.misses`). Unread, nothing is kept.
    const returned = await readReturnedMisses(userId, new Date()).catch((err: unknown) => {
      captureServerError("tuning.v2.misses", err);
      return 0;
    });
    // Said before the first line lands, so neither the wait nor an interrupted run claims a Maybeboard nobody read.
    if (!maybeRead) await dropV2Maybe(run.runId).catch((err: unknown) => captureServerError("tuning.v2.maybe", err));

    // The validator's name lookup is synchronous, and a line's names are known only once it streams in: each line's
    // card is read (`readResolvedRows`, v10's own read) before its last delta reaches the engine. The READ is what is
    // cached per name, not the fact of asking (PR #2316 review): the cut call streams beside the additions refill, and a
    // stream naming a card the other is still reading awaits that same read rather than reaching the validator without
    // the row.
    const rows: (ResolvedCard & { name: string })[] = [];
    const reads = new Map<string, Promise<void>>();
    let resolve = nameResolver(rows, inDeckIds);
    const ensure = async (names: string[]) => {
      const unique = [...new Set(names)];
      const fresh = unique.filter((n) => !reads.has(n));
      if (fresh.length > 0) {
        const read = readResolvedRows({ userId, deckId, limits, names: fresh, store }).then((found) => {
          rows.push(...found);
          resolve = nameResolver(rows, inDeckIds);
        });
        for (const n of fresh) reads.set(n, read);
      }
      await Promise.all([...new Set(unique.map((n) => reads.get(n)!))]);
    };

    const commanders = new Set(profile.commanderOracleIds);
    const stub = stagedStubOutcome(env, {
      adds: STUB_ADDITIONS.filter((n) => !pack.cards.some((c) => c.name === n)),
      cuts: pack.cards.filter((c) => !commanders.has(c.oracleId) && !locked.includes(c.oracleId)).map((c) => c.name),
    });
    // A catalog read failing inside a call's stream is the APP's failure, not the model's: the engine would read a throw
    // from `next()` as the stream failing (malformed, refunded as the model's shortfall). So it is held here, the stream
    // ends, and the run fails through `failV2Run` once the engine returns.
    let appError: unknown = null;
    const sideOf = (stage: string): V2Side => (stage.startsWith("additions") ? "add" : "cut");
    const callModel: V2CallModel = (req) => {
      // After a catalog read failed, no further call is made (PR #2316 review): the run is failing as the app's error,
      // and a refill or cut call started now would be paid for nothing. The throw rejects `runV2` (its `run` makes the
      // call outside the stream's own try), which is the app-error path below.
      if (appError !== null) throw appError;
      const refill = req.stage.endsWith("Refill");
      if (refill) void markV2Progress(run.runId, "refilling", sideOf(req.stage), true).catch(() => undefined);
      const call = stub
        ? stub({ stage: req.stage, ask: req.ask })
        : streamModel({
          model: req.model ?? TUNING_MODEL, system: req.system, cachedUser: req.cachedUser, user: req.user, maxTokens: req.maxTokens, schema: req.schema,
          deadlineMs: req.deadlineMs, effort: req.effort ?? TUNING_EFFORT,
        });
      const shadow = lineStream();
      const deltas = (async function* () {
        for await (const delta of call.deltas) {
          // The look's flags are shaped like lines, and name cards read already.
          const names = req.stage === "look" ? [] : shadow.push(delta).flatMap((l) => {
            const card = (l as { card?: unknown } | null)?.card;
            return typeof card === "string" ? [card] : [];
          });
          try {
            await ensure(names);
          } catch (err) {
            appError ??= err;
            return;
          }
          yield delta;
        }
      })();
      const outcome = call.outcome.then((o) => {
        if (o.usage) billed.push({ model: req.model ?? TUNING_MODEL, usage: o.usage, step: req.stage, effort: req.effort ?? TUNING_EFFORT });
        if (refill) void markV2Progress(run.runId, "refilling", sideOf(req.stage), false).catch(() => undefined);
        return o.ok ? { ok: true as const, usage: o.usage } : { ok: false as const, errorClass: o.errorClass, usage: o.usage };
      });
      return { deltas, outcome };
    };

    if (aimed) await ensure(aimed.coming.map((c) => c.name));
    const report = await runV2({
      ...(aimed ? { toward: { name: aimed.toward.name, line: aimed.toward.line, coming: aimed.coming, keep: aimed.has } } : {}),
      callModel, pack, n: count, request, aim: wire.bracket, missCosts: missCosts(returned),
      resolveName: (name) => resolve(name),
      // The bracket flag, per line, through the Analysis tab's own verdict on the changed list (`withBracketAfter`).
      // About 0.36s a line measured from a laptop against local-dev, and it overlaps the stream: the reply keeps
      // arriving into `streamModel`'s buffer while a line is checked.
      bracketAfter: async (_side, line) => (await withBracketAfter(head, profile, declared, [line], env))[0].bracketAfter,
      // A Keep line that fails alone, judged as half of a swap (`madeUpBy`): the same verdict, on the swapped list.
      pairAfter: async (cutOracleId, addOracleId) => (await withBracketAfter(head, profile, declared, [{
        cutOracleId, addOracleId, rationale: "", rationaleShort: "", evidence: [], position: 0, bracketAfter: null,
      }], env))[0].bracketAfter,
      // Only Down reads a card's floor (`aimDrops`); Keep and Up have what they need from `bracketAfter`.
      cardFloor: async (side, line) =>
        wire.bracket?.choice === "down" && side === "add" && line.addOracleId ? cardFloorOf(line.addOracleId, await loadBracketGateFacts([line.addOracleId])) : null,
      budgetMs: V2_RUN_BUDGET_MS,
      readCards: async (ids) => {
        // As `onCutAsk` does: a run that is gone is found before its look is paid for.
        if (!(await runIsPending(run.runId).catch(() => true))) throw new RunSettled(`v2 run ${run.runId} is no longer pending`);
        return readLookCards(ids);
      },
      // AFTER validation, as v10 does (`runTuning`): the focus chips are the app's figures, which the validator would drop
      // from the model. A line's own addition is read for its chip, so each line is chipped as it is saved.
      onLine: async (_side, line) => {
        const [chipped] = focusRun
          ? strategyChips([line], focusRun, await loadAddCards(line.addOracleId ? [line.addOracleId] : []))
          : [line];
        // False: the run is no longer pending (the deck was deleted, or the run was settled). Fail it here, so the engine
        // makes no further paid call for a run that cannot keep its lines (Copilot round 2).
        if (!(await insertV2Line(run.runId, chipped))) throw new RunSettled(`v2 run ${run.runId} is no longer pending`);
      },
      onListIn: (side) => markV2Progress(run.runId, "in", side, true),
      onCutAsk: async (ask) => {
        // No line is saved before the cut call starts, so a run that is gone is found here, before that call is paid for.
        if (!(await runIsPending(run.runId))) throw new RunSettled(`v2 run ${run.runId} is no longer pending`);
        await markV2CutAsk(run.runId, ask);
      },
    });
    if (appError !== null) throw appError;
    const { outcome, validationReport, settleAs, chargeUnits, refundReason } = v2Outcome(report, maybeRead ? args.startReport : withoutMaybe(args.startReport), limits.capCents);
    if (await persistV2(run, outcome, validationReport, settleAs, billed, chargeUnits, refundReason)) {
      args.revalidate();
      const why = report.charge.why;
      if (report.callCount > 0 && (why === "ungrounded" || why === "noCuts")) await noteMiss(userId, new Date());
    }
  } catch (err) {
    if (!(err instanceof RunSettled)) reportSurvived("tuning.v2.run", err);
    // Nobody is waiting on this request: logged, and the run settled with its saved lines and its credit back.
    console.error(`[tuning] v2 run ${run.runId} threw after its reservation`, err);
    if (await failV2Run(run, billed).catch((error) => {
      reportSurvived("tuning.v2.settle", error);
      return false;
    })) args.revalidate();
  }
}
