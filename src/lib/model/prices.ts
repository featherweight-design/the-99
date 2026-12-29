import { INTAKE_MAX_TOKENS, INTAKE_MODEL, READ_JUDGE_MAX_TOKENS, READ_JUDGE_MODEL, READ_SHORTLIST_INPUT_TOKENS, READ_SHORTLIST_MAX_TOKENS, READ_SHORTLIST_MODEL } from "../intake/limits";
import { PLAN_MAX_TOKENS, SYNOPSIS_MAX_TOKENS_V8 } from "../synopsis/limits";
import { SYNOPSIS_MODEL } from "../synopsis/model";
import { STUB_MODEL } from "../synopsis/stub";
import { FITS_READ_INPUT_CEILING, FITS_READ_MAX_TOKENS, FITS_READ_MODEL } from "../swaps/fits-read-limits";
import { CUTS_MAX_TOKENS, CUTS_MODEL, TUNING_MAX_TOKENS, TUNING_MODEL } from "../tuning/limits";
import { REPAIR_MAX_TOKENS, UPGRADE_INPUT_CEILING_TOKENS, UPGRADE_MAX_TOKENS, UPGRADE_MODEL } from "../precons/upgrade/constants";
import { NOTE_INPUT_CEILING_TOKENS, NOTE_MAX_TOKENS, NOTE_MODEL } from "../guided/note-prompt";
import { askFor, MAX_COUNT, replyCeilingFor } from "../tuning/v2/count";
import { LOOK_INPUT_TOKENS, LOOK_MODEL, LOOK_REPLY_TOKENS } from "../tuning/second-look";
import { WHY_INPUT_TOKENS, WHY_MODEL, WHY_REPLY_TOKENS } from "../tuning/v2/why";
import type { ModelFeature } from "./allowance-rule";
import type { ModelUsage } from "./client";

/**
 * What a model call costs, in integer MICRO-DOLLARS. Pure and client-safe.
 *
 * The app's own copy of the rates, deliberately not an import of the eval harness's
 * (`scripts/eval/lib/pricing.mts`): nothing under `src` imports from `scripts`.
 *
 * Rates are dollars per million tokens, from Anthropic pricing, as recorded by the claude-api
 * skill's model table, 2026-09-24. A dollar per million tokens is exactly one micro-dollar per
 * token, so a rate here is also the micro-dollar price of one token. Cache reads cost 0.1x input
 * and cache writes 1.25x input (the 5-minute TTL, the only one the app sends). Find a deck's
 * read (`cacheSystem`) and Suggested changes v2's calls (`cachedUser`, prompt v13) can send
 * `cache_control`; every other call's cache meters read zero and are priced anyway. A step that
 * sends a cached prefix is reserved at the cache-write rate (`cacheWrite`), since a cold cache writes it.
 *
 * A model with an `above` row has TWO rate cards, chosen by the prompt's length: Claude Haiku 5.5
 * costs $0.10 / $0.50 up to 100K prompt tokens and $0.50 / $2.50 above (claude-api skill's model
 * table, 2026-10-11). The prompt is every input token, cached or not.
 *
 * A model with no row here is a HARD ERROR, never a zero: a ledger that priced an unknown model
 * at nothing would let the owner's share wave every call through.
 */
type Rate = { input: number; output: number };
export const RATES: Readonly<Record<string, Rate & { above?: Rate & { promptTokens: number } }>> = {
  "claude-sonnet-5": { input: 2, output: 10 },
  // The Overview's model from 2026-10-11 (claude-api skill's model table, cached 2026-10-06).
  "claude-sonnet-5-5": { input: 2, output: 10 },
  // Proposed cuts' first step from 2026-12-27 (claude-api skill's model table, cached 2026-12-10).
  "claude-sonnet-5-6": { input: 2, output: 10 },
  "claude-haiku-4-5": { input: 1, output: 5 },
  // Help me choose's shortlist step from 2026-10-11 (rework plan, the orchestrator's ruling).
  "claude-haiku-5-5": { input: 0.1, output: 0.5, above: { promptTokens: 100_000, input: 0.5, output: 2.5 } },
  "claude-opus-5": { input: 5, output: 25 },
  // Guided build v2's model arms (plan phase 3, 2026-12-20; claude-api skill's model table, cached 2026-11-03).
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-fable-5-2": { input: 8, output: 40 },
  // The card-label job's model, called only through the Batch API (`batchRates`); no press uses it.
  "claude-sonnet-4-5": { input: 3, output: 15 },
};

export const CACHE_READ_MULTIPLIER = 0.1;
export const CACHE_WRITE_MULTIPLIER = 1.25;

/**
 * Models that make no API call at all, and so cost nothing: the synopsis stub every non-live run
 * uses (`src/lib/synopsis/stub.ts`), which records `"stub"` as its model. Named here rather than
 * priced at zero in `RATES`, so a zero can only ever mean "no request was made".
 */
const UNBILLED_MODELS: ReadonlySet<string> = new Set([STUB_MODEL]);

/**
 * The Batch API halves every meter, cache reads and writes included (the discounts stack).
 *
 * ONE source for the card-label job's rates (admin audit finding 9): the label scripts
 * (`scripts/lib/card-labels-pricing.mjs`) read `batchRates`, and any app reader of
 * `card_label_batches` (the admin's Card label runs is the planned one) prices from the same
 * function, because the table stores tokens and no dollars and a second rate table could disagree.
 */
export const BATCH_DISCOUNT = 0.5;

/** Dollars per million tokens at Batch API rates (so also micro-dollars per token). */
export type BatchRates = { in: number; out: number; cacheWrite: number; cacheRead: number };

// Rounded to a millionth of a dollar, so a product like 3 x 0.1 x 0.5 reads 0.15 and not 0.15000000000000002.
const exact = (x: number) => Math.round(x * 1e6) / 1e6;

/**
 * The rate card a stored model id names. A dated snapshot id (`claude-haiku-4-5-20251001`, as the
 * label job stores it on `card_label_batches.model`) is priced as its base model.
 */
export function batchRateCard(model: string): (typeof RATES)[string] | undefined {
  return RATES[model] ?? RATES[model.replace(/-\d{8}$/, "")];
}

/**
 * Batch rates for a model with ONE rate card. A model whose price steps up past a prompt length
 * (an `above` row) is refused: batch meters are summed across requests, so no single card can be
 * chosen for them, and the lower one would understate every long request.
 */
export function batchRates(model: string): BatchRates {
  const r = batchRateCard(model);
  if (!r) throw new Error(`prices: no rate for model ${model}`);
  if (r.above) throw new Error(`prices: ${model} has a rate step past ${r.above.promptTokens} prompt tokens, so summed batch meters cannot be priced`);
  return {
    in: exact(r.input * BATCH_DISCOUNT),
    out: exact(r.output * BATCH_DISCOUNT),
    cacheWrite: exact(r.input * CACHE_WRITE_MULTIPLIER * BATCH_DISCOUNT),
    cacheRead: exact(r.input * CACHE_READ_MULTIPLIER * BATCH_DISCOUNT),
  };
}

export type BatchTokens = { inTokens: number; outTokens: number; cacheWriteTokens: number; cacheReadTokens: number };

/** What batched requests cost, in whole micro-dollars, from their summed meters. */
export function batchCostMicroUsd(model: string, t: BatchTokens): number {
  const r = batchRates(model);
  return Math.round(t.inTokens * r.in + t.outTokens * r.out + t.cacheWriteTokens * r.cacheWrite + t.cacheReadTokens * r.cacheRead);
}

/** The rate card for a prompt of `promptTokens` input tokens, cached or not. */
function ratesFor(model: string, promptTokens: number): Rate {
  if (UNBILLED_MODELS.has(model)) return { input: 0, output: 0 };
  const r = RATES[model];
  if (!r) throw new Error(`prices: no rate for model ${model}`);
  return r.above && promptTokens > r.above.promptTokens ? r.above : r;
}

/**
 * What one settled call cost, from its (both-attempt) usage. Rounded UP to a whole micro-dollar.
 * The rate card is chosen on the usage's whole prompt, which sums both attempts when there were
 * two: a retried call near a card's line can be priced on the dearer card. That errs toward the
 * cap, never away from it.
 */
export function costMicroUsd(model: string, usage: ModelUsage): number {
  const r = ratesFor(model, usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens);
  const inputUnits =
    usage.inputTokens +
    usage.cacheReadTokens * CACHE_READ_MULTIPLIER +
    usage.cacheWriteTokens * CACHE_WRITE_MULTIPLIER;
  return Math.ceil(inputUnits * r.input + usage.outputTokens * r.output);
}

/**
 * The most one call can cost: both attempts (a malformed reply is sent once more), each with the
 * whole input ceiling and the reply at its `max_tokens`. The input is at the plain rate, or, for a
 * call that writes a cache (`cacheWrite`), all of it at the cache-write rate: a cold cache on both
 * attempts is the worst case. The rate card is the one BOTH attempts' summed prompt picks, because
 * that is how `costMicroUsd` settles them: a retry of a 60,000-token Haiku prompt settles at the
 * rate above 100,000, and a reservation priced per attempt would be a third of what it costs.
 */
export function worstCaseMicroUsd(model: string, inputCeilingTokens: number, maxTokens: number, opts: { cacheWrite?: boolean } = {}): number {
  const r = ratesFor(model, 2 * inputCeilingTokens);
  const input = inputCeilingTokens * (opts.cacheWrite ? CACHE_WRITE_MULTIPLIER : 1);
  return Math.ceil(2 * (input * r.input + maxTokens * r.output));
}

/** One call a feature's reservation can make, as the reservation prices it. */
export type FeatureStep = { model: string; inputCeilingTokens: number; maxTokens: number; cacheWrite?: boolean };

/** The second look over a tuning tool's finished list. */
const LOOK_STEP: FeatureStep = { model: LOOK_MODEL, inputCeilingTokens: LOOK_INPUT_TOKENS, maxTokens: LOOK_REPLY_TOKENS };

/** Proposed cuts' asks and its second look, which a Find a deck read's included cut makes too. */
const CUT_STEPS: readonly FeatureStep[] = [
  ...Array.from({ length: 2 }, () => ({ model: CUTS_MODEL, inputCeilingTokens: 24_000, maxTokens: CUTS_MAX_TOKENS })),
  LOOK_STEP,
];

/**
 * Each feature's call, as a reservation prices it before it is made. ONE definition each.
 *
 * INPUT CEILINGS, measured on staging read-only 2026-09-24 with the count_tokens API over all 19
 * staging decks: the tuning prompt ran 3,748 to 5,116 tokens; the synopsis prompt 6,551 to 10,342,
 * and a synopsis section retry adds the kept synopsis on top, up to its 3,000-token output. The
 * ceilings are those maxima with room to grow: tuning 12,000, synopsis 24,000.
 *
 * The retired one-call read (intake), measured the same way 2026-09-25 against staging's tags: 3,434 tokens
 * with the picker's 307 labels and the worst 800 characters of words (`READ_WORDS_MAX_CHARS`,
 * dense names and digits), and 3,946 were every one of the 401 tags offered. Its ceiling is 6,000.
 */
export const FEATURE_CALLS: Readonly<Record<ModelFeature, {
  model: string;
  inputCeilingTokens: number;
  maxTokens: number;
  /** Model calls one reservation can make. A synopsis write is up to THREE: the first answer, contract B's
   *  automatic repair (both under the one unit; Hugh, 2026-09-24) and the plan's one more try. */
  callsPerWrite: number;
  /** A reservation whose calls differ in model or size: priced as the sum of its steps, in place of
   *  `callsPerWrite` of the one call above. */
  steps?: readonly FeatureStep[];
}>> = {
  tuning: { model: TUNING_MODEL, inputCeilingTokens: 12_000, maxTokens: TUNING_MAX_TOKENS, callsPerWrite: 1 },
  // Priced at the LARGER of the two contracts' ceilings whatever the switch says: a reservation is
  // priced from the feature, not from the contract that created it, so a flag turned off or a
  // rollback while a contract-8 call is in flight would otherwise price it below what it can cost.
  synopsis: {
    model: SYNOPSIS_MODEL, inputCeilingTokens: 24_000, maxTokens: SYNOPSIS_MAX_TOKENS_V8, callsPerWrite: 3,
    steps: [
      ...Array.from({ length: 2 }, () => ({ model: SYNOPSIS_MODEL, inputCeilingTokens: 24_000, maxTokens: SYNOPSIS_MAX_TOKENS_V8 })),
      { model: SYNOPSIS_MODEL, inputCeilingTokens: 24_000, maxTokens: PLAN_MAX_TOKENS },
    ],
  },
  // Help me choose's read (rework plan, 2026-10-11): two steps under one reservation. The shortlist
  // reads the whole commander list in two calls under Haiku's 100K line (`READ_SHORTLIST_LINES`); the list was MEASURED at
  // 147,736 tokens for 3,467 commanders (`scripts/eval/measure-pool-list.mts`, staging). Past 4,000 commanders a third call
  // joins them, which this still covers unless every call is also retried. The
  // judgement reads only the shortlist. The first fields are the retired one-call read's, kept only as the shape's required
  // base; `steps` prices every reservation.
  intake: {
    model: INTAKE_MODEL, inputCeilingTokens: 6_000, maxTokens: INTAKE_MAX_TOKENS, callsPerWrite: 1,
    steps: [
      { model: READ_SHORTLIST_MODEL, inputCeilingTokens: READ_SHORTLIST_INPUT_TOKENS, maxTokens: READ_SHORTLIST_MAX_TOKENS },
      { model: READ_SHORTLIST_MODEL, inputCeilingTokens: READ_SHORTLIST_INPUT_TOKENS, maxTokens: READ_SHORTLIST_MAX_TOKENS },
      { model: READ_JUDGE_MODEL, inputCeilingTokens: 30_000, maxTokens: READ_JUDGE_MAX_TOKENS },
    ],
  },
  // MEASURED 2026-10-10 (`pnpm eval:cuts-model --text`, dry run, five staging decks): the largest
  // request with type, mana value and card text was 15,266 input tokens, and the largest reply 4,049
  // output tokens against the 8,000 ceiling.
  // TWO calls since 2026-10-13: a press that leaves no card to cut asks once more (`runProposedCuts`), and the
  // second ask can cost a whole call, so a reservation for one would let the pair outrun what the reservation admitted.
  // Prompt v7 lists both faces of every card: the ceiling is raised by 4,000 so no large deck is newly refused.
  // Then one second look over the finished cuts (`second-look.ts`).
  proposed_cuts: {
    model: CUTS_MODEL, inputCeilingTokens: 24_000, maxTokens: CUTS_MAX_TOKENS, callsPerWrite: 3,
    steps: CUT_STEPS,
  },
  // Find a deck read (eval 2026-10-12, `docs/superpowers/eval/metrics-find-a-deck-read.md`): one
  // call. MEASURED 63,360 input tokens at most on the eval (21 candidates) and 4,257 output; the
  // press refuses a prompt over `FITS_READ_INPUT_CEILING`, so this prices the worst it can settle at.
  // Then its included cut (`swaps/fits-cut.ts`), only when the player asks for it: a ledger row of its own at 0 credits under this same
  // feature. A reservation is priced by feature, so each of the two rows holds the whole press's worst case while it runs.
  fits_read: {
    model: FITS_READ_MODEL, inputCeilingTokens: FITS_READ_INPUT_CEILING, maxTokens: FITS_READ_MAX_TOKENS, callsPerWrite: 4,
    steps: [{ model: FITS_READ_MODEL, inputCeilingTokens: FITS_READ_INPUT_CEILING, maxTokens: FITS_READ_MAX_TOKENS }, ...CUT_STEPS],
  },
  // Suggested changes v2 (plan 2026-10-27, P1): its own key, so v10's `tuning` row above is untouched. A run is at most FOUR
  // streamed calls (additions, cuts, and one refill each; `runV2`), each priced at N=15's ceiling: ask 23, reply 17,800
  // tokens (`replyCeilingFor`). INPUT: `buildPromptV2` on the two fixture decks (`scripts/fixtures/tuning-pack.json`, 82
  // cards; `tuning-v2-round4.json`, 92) with a 500-character request, measured 2026-10-27 in characters: 10,991 for the
  // first ask, 20,301 for the worst one, a cut refill told 30 additions coming in and 45 rejections (about 7,000 tokens at
  // the eval's 3 characters a token). v10's same decks run 10,331 characters, and staging's largest v10 prompt measured
  // 5,116 tokens against the fixture's ~3,700, so 16,000 held the worst v2 call on a large deck. Prompt v17 lists the
  // deck's rules text (at most 160 characters a card, about 4,500 tokens); production's largest list call before it was 12,263.
  // Prompt v18 adds rules text to the staples (at most 7,535 characters for one commander condition, production 2026-12-23)
  // and to the Game Changers list (57 for a five-color deck, about 10,000 characters): about 5,800 tokens more, so 24,000.
  // Prompt v19 lists every text whole: at most 6,300 characters more for a deck (17,966 for production's longest,
  // 2026-12-24), and an estimated 13,000 across a full owned pool, the staples, the Game Changers and the combo list: about
  // 6,000 tokens more, so 30,000. Prompt v22 adds the Maybeboard to the additions calls: a full one is an estimated 21,000
  // characters (`MAYBE_TEXT_MAX` cards with their text, the rest by name and type), about 7,000 tokens, so 37,000.
  // A fifth, small call writes why these cards once both lists are final (`v2/why.ts`): its own step, at its own ceilings.
  suggested_changes_v2: {
    model: TUNING_MODEL, inputCeilingTokens: 37_000, maxTokens: replyCeilingFor(askFor(MAX_COUNT)), callsPerWrite: 9,
    // The four list calls send the cached prefix (prompt v13), so a cold cache writes it: priced at the write rate. The why
    // call sends no cached prefix, so it is priced at the plain input rate.
    steps: [
      ...Array.from({ length: 4 }, () => ({
        model: TUNING_MODEL, inputCeilingTokens: 37_000, maxTokens: replyCeilingFor(askFor(MAX_COUNT)), cacheWrite: true,
      })),
      { model: WHY_MODEL, inputCeilingTokens: WHY_INPUT_TOKENS, maxTokens: WHY_REPLY_TOKENS },
      // A second look over each list and over what each refill added (`second-look.ts`): at most four.
      ...Array.from({ length: 4 }, () => LOOK_STEP),
    ],
  },
  // Upgrade this precon (research 2026-11-10): one call, plus ONE repair call when the checked answer is short of the
  // floor (`runUpgrade`), so a reservation covers both. MEASURED the same day on claude-sonnet-5-5, ten precons, the single
  // call: 16.4k tokens in on average, 2.05k out, $0.045 to $0.061; the ceilings leave room. The repair resends the deck and
  // pool plus the accepted and rejected lines, so it carries the same input ceiling with a smaller reply.
  // The first call's reply ceiling rose from 3.5k to 5k (Hugh, 2026-11-20) for a full cut reason per swap: worst case $0.332 a run.
  // No Overview is written at Start (Hugh, 2026-11-21, reversing G13): the player writes it with the 1-credit Overview button, so the run's worst case
  // is these two steps alone.
  precon_upgrade: {
    model: UPGRADE_MODEL, inputCeilingTokens: UPGRADE_INPUT_CEILING_TOKENS, maxTokens: UPGRADE_MAX_TOKENS, callsPerWrite: 2,
    steps: [
      { model: UPGRADE_MODEL, inputCeilingTokens: UPGRADE_INPUT_CEILING_TOKENS, maxTokens: UPGRADE_MAX_TOKENS },
      { model: UPGRADE_MODEL, inputCeilingTokens: UPGRADE_INPUT_CEILING_TOKENS, maxTokens: REPAIR_MAX_TOKENS },
    ],
  },
  // Guided build (plan 2026-11-21, Y4/Y5): the same run as `precon_upgrade` over a deck of the player's own, with no Overview
  // written for it (Hugh, 2026-11-21). Written out, not aliased, so a later change to Upgrade's steps is a visible choice here.
  guided_build: {
    model: UPGRADE_MODEL, inputCeilingTokens: UPGRADE_INPUT_CEILING_TOKENS, maxTokens: UPGRADE_MAX_TOKENS, callsPerWrite: 2,
    steps: [
      { model: UPGRADE_MODEL, inputCeilingTokens: UPGRADE_INPUT_CEILING_TOKENS, maxTokens: UPGRADE_MAX_TOKENS },
      { model: UPGRADE_MODEL, inputCeilingTokens: UPGRADE_INPUT_CEILING_TOKENS, maxTokens: REPAIR_MAX_TOKENS },
      // The note-to-themes call (PR 4), billed under the same reservation: a small Haiku call, no credit of its own.
      { model: NOTE_MODEL, inputCeilingTokens: NOTE_INPUT_CEILING_TOKENS, maxTokens: NOTE_MAX_TOKENS },
    ],
  },
};

/**
 * A feature's worst case at `model` (the model its reservation recorded; the feature's own when
 * the row predates the column).
 */
export function featureWorstCaseMicroUsd(feature: ModelFeature, model: string | null = null): number {
  const call = FEATURE_CALLS[feature];
  // A reservation made with the stub costs nothing however many steps the feature has.
  if (model !== null && UNBILLED_MODELS.has(model)) return 0;
  if (call.steps) return call.steps.reduce((sum, s) => sum + worstCaseMicroUsd(s.model, s.inputCeilingTokens, s.maxTokens, { cacheWrite: s.cacheWrite }), 0);
  return call.callsPerWrite * worstCaseMicroUsd(model ?? call.model, call.inputCeilingTokens, call.maxTokens);
}
