import { RESERVATION_TTL_MS } from "../model/allowance-rule";

/**
 * The synopsis contract's fixed values. Every one of them is part of what the contract version
 * covers: moving a count, a budget or a rule means bumping `SYNOPSIS_CONTRACT_VERSION`. The versions themselves, and the
 * history of each bump, are in `precons/synopsis-contract.ts` (re-exported here, so no caller changes).
 */
export {
  SYNOPSIS_CONTRACT_VERSION,
  SYNOPSIS_CONTRACT_VERSION_V2,
  SYNOPSIS_CONTRACT_VERSION_BENCHMARKS,
  SYNOPSIS_CONTRACT_VERSION_V2_BENCHMARKS,
  SYNOPSIS_CONTRACT_VERSION_STAGES,
  synopsisPreconContractVersion,
  synopsisContractVersion,
} from "../precons/synopsis-contract";

/** The most cards one claim's evidence may cite (contract 8). */
export const EVIDENCE_MAX = 4;

/** A pending run older than this was abandoned; the read-time reaper fails it as `interrupted`
 *  and refunds its unit. Below `RESERVATION_TTL_MS`, so the reap always lands while the unit
 *  is still reserved and can be refunded rather than silently expiring. */
export const SYNOPSIS_REAPER_CUTOFF_MS = 5 * 60 * 1000;
if (SYNOPSIS_REAPER_CUTOFF_MS >= RESERVATION_TTL_MS) {
  throw new Error("SYNOPSIS_REAPER_CUTOFF_MS must be below RESERVATION_TTL_MS");
}

/**
 * One budget across the client's two attempts. 110s, as tuning's (#902). It was sized when the
 * synopsis ran adaptive thinking at an 8,000-token ceiling (83-100s with the in-deadline retry);
 * at Sonnet 5 `low` and 3,000 tokens a call ran far shorter, and Sonnet 5.5 at `medium` measured a
 * 12s median and 36s at most (2026-10-11); the budget is kept so the
 * repair call (contract B) shares it. The action runs from the deck page, whose `maxDuration`
 * (120s, set by tuning D1) must stay above this or the platform kills the call before it can refund.
 */
export const SYNOPSIS_DEADLINE_MS = 110_000;

/**
 * The least of that budget worth sending the repair with (contract B). The measured repair runs
 * about 18s at the median (eval harness, 2026-09-24); one sent with less than this would mostly
 * time out, and a timed-out call is still billed. Below it the first answer stands as checked.
 */
export const SYNOPSIS_REPAIR_MIN_MS = 30_000;
/**
 * The answer's worst case, from the contract's own counts and budgets (below), since a reply past
 * them is refused anyway. At every section's maximum: overview 576, strategy 5 × 144, mulligan
 * 6 × 80, tips 4 × 176 plus their card lists, key cards 8 × 60 plus names and claims, weaknesses
 * 3 × 176. About 4,700 characters of text and 1,000 more of names, marks and JSON keys: roughly
 * 1,500 tokens, rounded up to 2,000.
 */
export const SYNOPSIS_ANSWER_TOKENS_WORST_CASE = 2_000;

/**
 * Room for the model's reasoning at `effort: "low"`, which counts inside `max_tokens`: the
 * contract-7 ceiling, sized for Sonnet 5 at low (eval harness, 2026-09-24), which contract 7 still
 * runs (`SYNOPSIS_EFFORT_V7`); the v2 contracts run Sonnet 5.5 at medium under
 * `SYNOPSIS_MAX_TOKENS_V8` (`synopsisCallSettings`).
 */
export const SYNOPSIS_REASONING_HEADROOM_TOKENS = 1_000;

/**
 * The most output any measured answer used: sonnet-low's maximum over 176 answers (eval harness,
 * 2026-09-24). The ceiling must hold it, or a reply the harness accepted is cut off here.
 */
export const SYNOPSIS_OBSERVED_MAX_OUTPUT_TOKENS = 2_240;

/**
 * The output ceiling (the-99-d9, relaying Hugh's ruling, 2026-09-24): the answer's worst case plus
 * the reasoning headroom, and above the measured maximum. `limits.test.ts` pins both.
 */
export const SYNOPSIS_MAX_TOKENS = 3_000;

/**
 * The contract-8 ceiling (plan 2026-10-10-overview-accuracy.md, section 6). The reply adds a
 * `{ text, evidence }` object to every line and a seven-topic checklist whose weakness lines are
 * written before the code cuts them to three: about 1,100 tokens over contract 7's worst case of
 * 2,000, plus the same 1,000 of reasoning headroom.
 *
 * 6,000, raised from the plan's 4,500 after the gate's third and fourth samples (2026-10-10):
 * seven calls in 30 failed as an "Unterminated string", and each cost about what 4,500 output
 * tokens would (an inference from the ledger's dollars; the stop reason was not logged then, and
 * it is now), against 2,100 to 2,400 for an answer that finished. Gods failed both attempts in
 * sample 4 and finished at about 4,600 tokens under the new ceiling. The finished answers are
 * tight (JSON 4.0 to 4.9k characters, about 1,300 tokens), so the spread is reasoning, which counts inside the ceiling
 * and is unbounded by it. Paying for the headroom costs nothing on a call that finishes; it is
 * priced in full only by the spend guard's reservation (`FEATURE_CALLS.synopsis`, then +$0.06 per
 * write) and by a reply that runs away.
 *
 * 16,000 from 2026-10-11, with the switch to Sonnet 5.5 at effort `medium` (`model.ts`): thinking
 * at medium counts inside this ceiling, and the eval arm that was measured ran at 16,000, streamed,
 * with no reply cut off (stop reason `end_turn` on all 25 answers across its four runs, the largest
 * 5,082 tokens). The request streams (`generate.ts`), so a ceiling this high carries no HTTP-timeout
 * risk. The write and its repair reserve $0.832, $0.40 above 6,000's, and settles to the actual cost.
 * Only the v2 contracts use it; contract 7 keeps Sonnet 5 at low under `SYNOPSIS_MAX_TOKENS`.
 */
export const SYNOPSIS_MAX_TOKENS_V8 = 16_000;

/**
 * Counts per section (`SYNOPSIS-modal.md` §4.2). Checked by the validator, never by the schema:
 * a count out of range is a REFUSED section with a reason the player is shown, not a malformed
 * reply that is silently retried.
 */
export const SECTION_COUNTS = {
  strategy: { min: 3, max: 5 },
  // 1-2 since the land range became a fixed line (Hugh, 2026-09-24): each generated line says
  // something the range cannot, so fewer of them.
  keep: { min: 1, max: 2 },
  sendBack: { min: 1, max: 2 },
  tips: { min: 2, max: 4 },
  keyCards: { min: 5, max: 8 },
  weaknesses: { min: 1, max: 3 },
} as const;

/** A tip names at least this many cards, every one in the deck (brief §6). */
export const TIP_MIN_CARDS = 2;

/**
 * Character budgets, one per item, as a proxy for the LINE budgets Design set
 * (`SYNOPSIS-modal.md` §4.2), taking the tighter of the two widths. Counted over the text as it
 * RENDERS: a `[[Name]]` mark counts as its name.
 *
 * THE LINES ARE THE DESIGN VALUE and these are derived from them, never the other way round
 * (brief §4.2: a budget is not loosened to make generation pass). The derivation, per item:
 * - overview: ≤ 6 lines in the tab's two-thirds column at 1300 (~100 chars a line), ≤ 12 in the
 *   modal at 390 (~48) → 576;
 * - a strategy step: ≤ 2 lines at 1300 (~88 in the 700 modal), ≤ 3 at 390 → 144;
 * - a keep / send-back line: ≤ 2 lines in a half column at 1300 (~40), ≤ 2 at 390 → 80;
 * - a tip: ≤ 2 lines at 1300, ≤ 4 at 390 → 176;
 * - a key card's job: ≤ 1 line in its column at 1300 (~60), ≤ 2 at 390 → 60;
 * - a weakness: ≤ 2 lines at 1300, ≤ 4 at 390 → 176.
 * Characters per line are estimates from the measure; `probe:synopsis-ui` (PR 3) measures the
 * longest accepted text in each slot at both widths, and a figure it shows to be too loose is
 * TIGHTENED here with a contract bump.
 */
export const CHAR_BUDGETS = {
  overview: 576,
  strategy: 144,
  mulligan: 80,
  tip: 176,
  job: 60,
  weakness: 176,
} as const;

/**
 * The stages shape's alternate-commander line (contract 13, precon Overviews): a stage line's budget
 * for one alternate, plus this much room for every further one it must name.
 */
export const ALTERNATE_EXTRA_PER_COMMANDER = 50;

/** The most characters the alternate line may render, for a box that carries `count` alternate commanders (a stage line's budget when it carries none or one). */
export function alternateBudget(count: number): number {
  return CHAR_BUDGETS.strategy + ALTERNATE_EXTRA_PER_COMMANDER * Math.max(0, count - 1);
}

/**
 * Contract 13's length ceiling: the stages shape may show this much of today's Overview's rendered
 * length (a fuller teaser, concrete stage lines). A write does not judge it (`stages-run.ts`); the
 * prompt states it and the eval harness's `checkLength` reads it.
 */
export const STAGES_LENGTH_FACTOR = 1.25;

/** The longest the stages shape may render for a deck whose old Overview rendered `oldChars`. */
export function stagesLengthCeiling(oldChars: number): number {
  return Math.floor(oldChars * STAGES_LENGTH_FACTOR);
}

/** The plan alone, written once more when it left something out (`how-deck-wins/alone.ts`): about 300 tokens of reply, and the rest is room to think. */
export const PLAN_MAX_TOKENS = 8_000;

/** The brief correction (`fix.ts`): at most a Primer, and the rest is room to think. */
export const FIX_MAX_TOKENS = 8_000;
