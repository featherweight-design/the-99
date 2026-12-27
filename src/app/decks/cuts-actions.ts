"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { requireUserId } from "../../lib/auth";
import { requestFlags } from "../../lib/flags/request";
import { spentMessage } from "../../lib/tuning/spent-message";
import { creditsCopy } from "../../lib/copy/credits";
import { deckCutsCopy } from "../../lib/copy/deck-cuts";
import { deckTuningCopy } from "../../lib/copy/deck-tuning";
import { lockedCardsCopy } from "../../lib/copy/locked-cards";
import { maybeCopy } from "../../lib/copy/maybe";
import { readProposedCuts, reapCutsRuns } from "../../lib/decks/cuts-read";
import type { DeckMutationResult } from "../../lib/decks/mutation-result";
import { deckSurfaces } from "../../lib/decks/revalidate";
import { revalidateClaims } from "../../lib/decks/revalidate-claims";
import { commanderName } from "../../lib/decks/tuning-read";
import { packNameResolver, readCutsPack } from "../../lib/decks/cuts-pack-read";
import { callModel } from "../../lib/model/client";
import { FEATURE_CALLS } from "../../lib/model/prices";
import { cutCounts } from "../../lib/tuning/cuts-count";
import { loadCutsPanel } from "../../lib/tuning/cuts-panel-read";
import { buildCutsPrompt } from "../../lib/tuning/cuts-prompt";
import { finishCutsRun, persistCutsRun, startCutsRun } from "../../lib/tuning/cuts-run-store";
import type { CutsPanel } from "../../lib/tuning/cuts-state";
import { cutItem, setCutKept, undoCutItem, type CutOutcome } from "../../lib/tuning/cuts-verdicts";
import { cutsResponseSchema } from "../../lib/tuning/cuts-schema";
import { cutsToLookAt, cutsToShow, validateCuts, withSecondLook, type CutsReport } from "../../lib/tuning/cuts-validate";
import { CUTS_MAX_TOKENS, CUTS_MODEL_TIMEOUT_MS, TUNING_EFFORT, TUNING_MODEL, TUNING_RETRY_FLOOR_MS } from "../../lib/tuning/limits";
import { retryable } from "../../lib/tuning/retry";
import { LOOK_EFFORT, LOOK_MODEL, LOOK_REPLY_TOKENS, LOOK_TIMEOUT_MS, lookSchema, lookVerdictOf, lookVerdicts, prepareLook } from "../../lib/tuning/second-look";
import { readLookCards } from "../../lib/tuning/second-look-read";
import { runIsPending, type Billed } from "../../lib/tuning/run-store";
import { heldStubOutcome } from "../../lib/tuning/stub";
import { isUuid } from "../../lib/uuid";
import { reportSurvived } from "../../lib/sentry/survived";

/**
 * Proposed cuts' server actions, in the shape of `tuning-actions.ts`'s `runTuning`. Every
 * one is a PUBLIC ENDPOINT, so every gate the panel applies is re-applied here, and every argument
 * is checked for what it claims to be (an id that is not a uuid is refused, not handed to Postgres).
 * The transactions live in `src/lib/tuning/cuts-run-store.ts`.
 */

function revalidateDeck(deckId: string): void {
  for (const path of deckSurfaces(deckId)) revalidatePath(path);
}

/** Less of the run's deadline left than this and the second look is not made: it could not answer. */
const LOOK_FLOOR_MS = 5_000;

/**
 * One Proposed cuts run, start to finish: the model pass over a deck that is over 100.
 *
 * The order is the design. Every refusal that needs no credit comes first (the switch, the ids, a
 * deck that is not the reader's, a deck that is not over 100, a deck with every card locked), then
 * `startCutsRun`'s one transaction holding the unit and the pending row, committed before any
 * network call. Everything after that sits in one `try`, so a throw anywhere fails the run and
 * refunds its unit: no unit is ever spent on a call never made.
 *
 * `callModel` makes the one schema-failure retry inside the run's single deadline.
 */
export async function runProposedCuts(
  deckId: string,
  opts: { runId?: string } = {},
): Promise<DeckMutationResult> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  if (!isUuid(deckId)) return { ok: false, message: deckCutsCopy.run.refused };
  // The panel names its run so it can wait on that run and no other (`await-run.ts`). Anything but
  // a uuid is refused rather than dropped: a wait keyed on an id the row does not carry would never end.
  const requested = typeof opts === "object" && opts !== null ? opts.runId : undefined;
  if (requested !== undefined && (typeof requested !== "string" || !isUuid(requested))) {
    return { ok: false, message: deckCutsCopy.run.refused };
  }

  const inputs = await readProposedCuts(deckId, userId, env);
  if (!inputs) return { ok: false, message: deckCutsCopy.run.refused };
  const { head, facts, allLocked, fingerprint, readVersion } = inputs;

  // Both refusals land BEFORE `startCutsRun` reserves a credit: "No credit is used" is true of the
  // server, not only of a disabled button.
  if (facts.over === 0) return { ok: false, message: deckCutsCopy.run.notOver };
  if (allLocked) return { ok: false, message: lockedCardsCopy.tuning.allLocked(await commanderName(head)) };

  const { pack, name } = await readCutsPack(inputs, env);
  // Every card left to cut is a Key card or named by the deck's plan: the validator would drop every answer, so no credit is held.
  if (pack.cards.length > 0 && pack.cards.every((c) => pack.keyCardIds.includes(c.oracleId) || pack.wins?.kept.includes(c.oracleId))) {
    return { ok: false, message: deckCutsCopy.panel.allLocked(await commanderName(head)) };
  }
  const { system, user } = buildCutsPrompt(pack);
  // The reservation prices a request at the feature's input ceiling, so a prompt past it is refused
  // here, before a credit is held, rather than sent at a cost the reservation never counted. Three
  // characters a token over-counts English and card text alike.
  if (Math.ceil((system.length + user.length) / 3) > FEATURE_CALLS.proposed_cuts.inputCeilingTokens) {
    return { ok: false, message: deckCutsCopy.run.tooBig };
  }

  // A run abandoned by a process that is gone would otherwise answer "in flight" until someone
  // opened the panel.
  await reapCutsRuns(deckId, userId);
  const started = await startCutsRun(userId, deckId, fingerprint, readVersion, { runId: requested });
  if (started.kind === "ownerShare") return { ok: false, message: creditsCopy.ownerShare(new Date()) };
  if (started.kind === "paused") return { ok: false, message: creditsCopy.paused };
  if (started.kind === "allowance") return { ok: false, message: await spentMessage(userId, env) };
  if (started.kind === "in_flight") return { ok: false, message: deckTuningCopy.announce.started };
  // The last card was locked after the read's snapshot: refused under the lock, nothing reserved.
  if (started.kind === "allLocked") {
    return { ok: false, message: lockedCardsCopy.tuning.allLocked(await commanderName(head)) };
  }

  // The run and its ledger unit, held for the whole request: every settle below reaches the unit by
  // its own id, so a deck deleted mid-call still gets its bill onto the ledger.
  const run = { runId: started.runId, callId: started.callId };
  // What each call was billed for, once it returned. Every outcome write after that records them together.
  const billed: Billed[] = [];
  const fail = async (
    errorClass: Parameters<typeof finishCutsRun>[1]["errorClass"],
    report?: CutsReport,
  ) => {
    if (await finishCutsRun(run, { status: "failed", errorClass, droppedCount: report?.drops.length, report }, billed.length > 0 ? billed : undefined)) {
      revalidateDeck(deckId);
    }
    return { ok: true } as const;
  };

  // The call and its settle run AFTER the response (`after()`): the request returns once the run holds
  // its unit and its pending row, and the run finishes whether or not the player stays. The panel
  // reads the run until it settles.
  const work = async (): Promise<unknown> => {
    try {
      // One more ask when no card survived (a reply of hallucinated or repeated cards, or a degenerate one). The
      // reservation is two attempts of one call: the second ask is made only when the first cost no more than one
      // attempt's worth, and gets no retry of its own inside `callModel`, so the two stay inside what was set aside.
      // The credit is given back when no card is left to cut: after the second ask, or after the second look and `cutsToShow`, which
      // ask for no more.
      const startedAt = Date.now();
      let checked: ReturnType<typeof validateCuts>;
      for (let attempt = 1; ; attempt++) {
        const outcome = (attempt === 1 ? await heldStubOutcome(env) : null) ?? await callModel({
          model: TUNING_MODEL, system, user, maxTokens: CUTS_MAX_TOKENS,
          schema: cutsResponseSchema(pack.drafted), deadlineMs: attempt === 1 ? CUTS_MODEL_TIMEOUT_MS : CUTS_MODEL_TIMEOUT_MS - (Date.now() - startedAt),
          effort: TUNING_EFFORT, retryFloorMs: attempt === 1 ? TUNING_RETRY_FLOOR_MS : CUTS_MODEL_TIMEOUT_MS,
        });
        if (outcome.usage) billed.push({ model: TUNING_MODEL, usage: outcome.usage, step: attempt === 1 ? "cuts" : "cuts_retry", effort: TUNING_EFFORT });
        // A rejection is stored as busy: the distinction is kept for the overview only, for now.
        if (!outcome.ok) return await fail(outcome.errorClass === "upstream_rejected" ? "upstream_busy" : outcome.errorClass);

        checked = validateCuts({ reply: outcome.value, pack, resolveName: packNameResolver(pack) });
        if (checked.kept.length > 0 || attempt === 2) break;
        // A deleted deck or the reaper may have settled the run while the first ask was out: no second ask is
        // made for a run that is no longer pending. The first ask's usage is recorded late, as ever.
        if (!(await runIsPending(run.runId))) return await fail("upstream_busy");
        // After that await, so the deadline it measures is the one left now.
        if (!retryable(billed, checked.dropped, Date.now() - startedAt, { feature: "proposed_cuts", lockedRule: "keyCard", deadlineMs: CUTS_MODEL_TIMEOUT_MS })) break;
      }
      // The second look, before anything shows (`second-look.ts`): a cut that works against the deck goes, a wrong reason is
      // corrected. It waits only inside the run's own deadline, and when it fails the checked cuts stand, less any whose reason was withheld.
      const left = () => CUTS_MODEL_TIMEOUT_MS - (Date.now() - startedAt);
      const look = left() < LOOK_FLOOR_MS || !(await runIsPending(run.runId).catch(() => false)) ? null : await prepareLook({
        read: readLookCards, commanderIds: [head.commanderOracleId, head.partnerOracleId].filter((id): id is string => id !== null), deck: pack.cards,
        request: null, intent: pack.intent?.raw ?? null, wins: pack.wins?.plan, adds: [], cuts: cutsToLookAt(checked.kept), reasonMax: deckCutsCopy.reasonMaxLength,
      });
      // After those reads, so the deadline it measures is the one left now.
      const lookMs = Math.min(LOOK_TIMEOUT_MS, left());
      if (look && lookMs >= LOOK_FLOOR_MS) {
        const outcome = await callModel({
          model: LOOK_MODEL, system: look.system, user: look.user, maxTokens: LOOK_REPLY_TOKENS, schema: lookSchema, deadlineMs: lookMs,
          effort: LOOK_EFFORT, retryFloorMs: LOOK_TIMEOUT_MS,
        });
        if (outcome.usage) billed.push({ model: LOOK_MODEL, usage: outcome.usage, step: "look", effort: LOOK_EFFORT });
        if (outcome.ok) {
          const verdicts = lookVerdicts(outcome.value, "out");
          checked = withSecondLook(checked, (cut) => lookVerdictOf(verdicts, look.facts.get(cut.oracleId)?.name ?? cut.name), pack);
        }
      }
      checked = cutsToShow(checked, pack);
      const { kept } = checked;
      const report: CutsReport = { ...checked.report, chips: cutCounts(facts, (head.declaredBracket as 1 | 2 | 3 | 4 | 5 | null) ?? null, name).chips };
      // No card survived: refunded like every failure, and the report says why.
      if (kept.length === 0) return await fail("ungrounded", report);

      if (await persistCutsRun(run, kept, report, billed.length > 0 ? billed : undefined)) revalidateDeck(deckId);
      return undefined;
    } catch (err) {
      reportSurvived("cuts.run", err);
      // Nobody is waiting on this request, so a throw is logged, not rethrown; the run is failed and refunded.
      console.error(`[cuts] run ${run.runId} threw after its reservation`, err);
      await fail("upstream_busy").catch((error) => {
        reportSurvived("cuts.settle", error);
      });
      return undefined;
    }
  };
  after(work);
  return { ok: true };
}

/**
 * The panel's one read: the run state, and the count the model reads for the deck as it stands.
 * Null when the id is not a uuid or the deck is not the reader's. The read itself is `loadCutsPanel`
 * (`cuts-panel-read.ts`), shared with the landing demo's exporter (PR 6b-2).
 */
export async function readCutsPanel(deckId: string, runId: string | null = null): Promise<CutsPanel | null> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  if (!isUuid(deckId)) return null;
  return loadCutsPanel(deckId, userId, env, runId);
}

const REFUSALS = deckCutsCopy.panel.refusals;

/** A verdict's outcome as the message the panel draws. The run's fingerprint follows a cut inside
 *  the verdict's own transaction (`cuts-verdicts.ts`), so there is nothing to chain here. */
async function settleVerdict(outcome: CutOutcome, userId: string, membership: boolean): Promise<DeckMutationResult> {
  if (!outcome.ok) {
    return { ok: false, message: outcome.reason === "cutGone" ? REFUSALS.cutGone : outcome.reason === "cutLocked" ? REFUSALS.cutLocked : outcome.reason === "moved" ? REFUSALS.moved : outcome.reason === "stale" ? REFUSALS.stale : outcome.reason === "stacked" ? maybeCopy.error.inDeck : outcome.reason === "full" ? maybeCopy.error.full : REFUSALS.generic };
  }
  // A cut or an undo changes deck membership, so it retires every surface a claim reaches (the
  // collection, commanders, discover, the changes page); Keep and Show it again move no card.
  if (membership) revalidateClaims(outcome.deckId, userId);
  else revalidateDeck(outcome.deckId);
  return { ok: true };
}

/** Cut: writes to the list straight away, refused when the card is locked or gone. */
/** `review`: pressed on a past run History opened, re-checked card by card (`VerdictMode`). */
export async function cutProposed(itemId: string, review = false): Promise<DeckMutationResult> {
  const userId = await requireUserId();
  if (!isUuid(itemId)) return { ok: false, message: REFUSALS.generic };
  return settleVerdict(await cutItem(itemId, userId, { review: review === true }), userId, true);
}

/** Send to Maybeboard: a Cut whose card lands in the box in the same transaction. Undo is `undoProposedCut`. */
export async function sendProposedCut(itemId: string, review = false): Promise<DeckMutationResult> {
  const userId = await requireUserId();
  if (!isUuid(itemId)) return { ok: false, message: REFUSALS.generic };
  return settleVerdict(await cutItem(itemId, userId, { review: review === true, park: true }), userId, true);
}

export async function undoProposedCut(itemId: string, review = false): Promise<DeckMutationResult> {
  const userId = await requireUserId();
  if (!isUuid(itemId)) return { ok: false, message: REFUSALS.generic };
  return settleVerdict(await undoCutItem(itemId, userId, { review: review === true }), userId, true);
}

/** Keep and Show it again change no card, so they move no fingerprint. */
export async function keepProposedCut(itemId: string): Promise<DeckMutationResult> {
  const userId = await requireUserId();
  if (!isUuid(itemId)) return { ok: false, message: REFUSALS.generic };
  return settleVerdict(await setCutKept(itemId, userId, true), userId, false);
}

export async function restoreProposedCut(itemId: string): Promise<DeckMutationResult> {
  const userId = await requireUserId();
  if (!isUuid(itemId)) return { ok: false, message: REFUSALS.generic };
  return settleVerdict(await setCutKept(itemId, userId, false), userId, false);
}
