import { availabilityState, type Availability } from "../decks/availability";
import { countCharacters } from "../text/count-characters";
import { deckDescriptionCopy } from "../copy/deck-description";

/**
 * Deck tuning's fixed numbers, in one place. Pure and client-safe.
 *
 * No hourly ceiling here: the per-player allowance is shared with the deck synopsis and lives
 * in `src/lib/model/allowance-rule.ts`.
 */

/** At most five cards SHOWN in EACH list, Additions and Cuts (Hugh, 2026-09-23 for five swaps; the
 *  two lists of sub-project 8 keep five apiece, as Design's B10 draws them). Fewer is legitimate;
 *  zero that survive checking in both lists is `ungrounded`. The model is asked for more than this
 *  (`ASK_PER_LIST`) so a run with some invalid candidates still has enough survivors to fill five. */
export const MAX_SUGGESTIONS = 5;

/**
 * How many candidates the model is ASKED for in each list (H35, PR 4a set 8 swaps; the two lists
 * ask six apiece, sub-project 8). One more than are kept is enough buffer for the hard filters,
 * and eight apiece would double the answer's tokens for a buffer the eval did not need.
 * `validateSuggestions` drops the invalid ones and `runTuning` keeps the first `MAX_SUGGESTIONS`
 * survivors of each list in whatever order the validator already gives — no second ranking pass,
 * no retry, no second model call.
 */
export const ASK_PER_LIST = 6;
/** The `deck_suggestion_runs.tool` value Suggested changes writes and every one of its readers scopes to,
 *  so a run another tool wrote on the same deck is never read as one of these. */
export const SUGGESTED_CHANGES_TOOL = "suggested_changes";

/** The `deck_suggestion_runs.tool` value Proposed cuts writes and its readers scope to. */
export const PROPOSED_CUTS_TOOL = "proposed_cuts";

/** A pending run older than this was abandoned, and the read-time reaper fails it. */
export const REAPER_CUTOFF_MS = 5 * 60 * 1000;

/**
 * Suggested changes v2's time limit (plan 2026-10-27, P2). The deck page's `maxDuration` (600s) bounds the run's Server
 * Action AND its `after()` work, which Next runs for the route's configured limit. A v2 run is given this BUDGET, the
 * limit less a margin: the reads before the engine starts (about 3s measured for v10's, the same reads), the bracket
 * check of the last line (under 1s) and `persistV2`'s one transaction all sit in the 30s left. Each streamed call's
 * deadline is the smaller of its own cap and what the budget has left (`runV2`), so a run that somehow reaches it
 * finishes with what it has and is refunded rather than being killed mid-write. `limits.test.ts` pins budget < limit.
 */
export const V2_RUN_BUDGET_MS = 570_000;

/**
 * A pending v2 run older than this was abandoned. Past the deck page's 600s limit (P2), so a live run is never reaped,
 * where v10 and Proposed cuts keep `REAPER_CUTOFF_MS`. A v2 run the reaper finds with items already saved settles `ok`
 * and refunded (plan P4); one with none fails `interrupted`, as v10's do.
 */
export const V2_REAPER_CUTOFF_MS = 11 * 60 * 1000;

/**
 * One deadline across both attempts of a run's model call: the schema-fail retry runs inside it.
 *
 * 110s, up from 90 (the-99-d9's harness latency, 2026-09-24). With `TUNING_MAX_TOKENS` at 8,000
 * the timed attempts ran p50 36s, p90 56s, max 60s, but the slowest answer that needed its retry
 * took 82.9s of the 90, and one batch answer reached the full 8,000 output tokens, about 100s at
 * ~80 tokens a second. At 90s those runs time out.
 *
 * It has to fit under the deck page's `maxDuration` of 120s, since that bounds the Server Action.
 * Everything else a run does fits in the ~10s left, measured on local-dev against three whole
 * decks: the inputs read, the gate read and `startRun`'s reserve before the call; the name read,
 * the five bracket-after profiles and `persistRun`'s settle after it. The worst deck took 3.0s
 * in total, most of it the five profiles (1.8s). `limits.test.ts` pins the ordering.
 */
export const MODEL_TIMEOUT_MS = 110_000;

/**
 * Proposed cuts' own output ceiling (small items G2, d9 2026-10-27, option b). Suggested changes keeps
 * `TUNING_MAX_TOKENS`. A Look deeper run names up to 20 cuts (`MAX_CUTS_PER_RUN`, derived from this in
 * `cuts-ask.ts`): 20 x 440 tokens a cut (the worst measured rate) with 15% kept free is 10,353, so
 * 10,500. A clean 11,000 would derive a cap of 21, not 20.
 */
export const CUTS_MAX_TOKENS = 10_500;

/**
 * Proposed cuts' own deadline, both attempts included (the schema-fail retry inside `callModel` and the
 * action's second ask). The worst full reply, 10,500 tokens at the slowest real-time rate the repo has
 * measured (79 tokens a second, `TUNING_RETRY_FLOOR_MS`), is about 133s, over the shared 110s. That rate
 * was measured on Sonnet 5; Sonnet 5.6's (`CUTS_MODEL`) is not measured apart, but its first step took about
 * 15 to 25s on four staging decks (2026-12-27), well inside it. 170s leaves the deck page's `maxDuration` (180) the ~10s the run's reads and writes need,
 * the margin `MODEL_TIMEOUT_MS` keeps under 120; `limits.test.ts` pins both.
 */
export const CUTS_MODEL_TIMEOUT_MS = 170_000;

/**
 * The model a run calls, recorded per run in `deck_suggestion_runs.model`, for Suggested
 * changes; Proposed cuts names its cards on `CUTS_MODEL`.
 *
 * Sonnet 5.5 (Hugh, 2026-10-12, model tiering: `docs/superpowers/eval/model-tiering-2026-10-12.md`),
 * at the same $2 / $10 per MTok as the Sonnet 5 it replaced and the same effort. Measured on his
 * twelve staging decks it answered in about a third of the time, at about two thirds of the cost,
 * and found as many of his cuts. Chosen for a structured-output task checked by strict validation.
 */
export const TUNING_MODEL = "claude-sonnet-5-5";

/**
 * Proposed cuts' first step alone (2026-12-27): Sonnet 5.6, at the same rates. Run once on each of four staging decks at medium effort (about 8.6 cents a run
 * against 6.1 for the model above, because it writes more) and at low (7.6 cents, which lost good cuts). On two of those decks the
 * model above at high effort (7.8), or with the cards grouped by label (6.7), still named cards the deck wants, and Opus 5.6
 * (13.7) was no better. The second look over the finished cuts stays on `TUNING_MODEL`.
 */
export const CUTS_MODEL = "claude-sonnet-5-6";

/**
 * The answer's own worst case, from the response schema's caps rather than guessed. One line at its
 * longest is 200 + 400 + 80 characters of text plus four 160-character citations: 1,320 characters,
 * about 350 tokens, and about 400 with its JSON keys. `ASK_PER_LIST` (6) of those in each of the two
 * lists is 4,800 — the schema's own ceiling, not `MAX_SUGGESTIONS` (5 a list, what is kept): a
 * reply sized for the worst case the schema allows, not the worst case the panel shows.
 */
export const ANSWER_TOKENS_WORST_CASE = 4_800;

/**
 * The output ceiling, which must hold ADAPTIVE THINKING as well as the answer. `callModel` sends
 * no `thinking` field, so Sonnet 5 thinks adaptively (Sonnet 5.5, run the same way in the model-tiering
 * eval, reported thinking tokens too; one answer used none), and that thinking is counted inside
 * `max_tokens`. At the old 3,000, sized for the answer alone, the eval harness (2026-09-24, n=4)
 * saw 2 of 4 decks hit the ceiling on the first try AND the retry: a mean output of 2,691 tokens
 * against about 450 visible, one reply all thinking, and the player got nothing.
 *
 * 8,000 held at default effort too rarely: S used most or all of it thinking, and lost 2 of 15
 * held-out answers that way. v2 keeps the ceiling and caps the thinking instead (`TUNING_EFFORT`).
 */
export const TUNING_MAX_TOKENS = 8_000;

/**
 * The reasoning effort a run asks for (Hugh's ruling, 2026-09-24). Round 4 of the eval, a blind
 * read on 8 held-out decks, preferred S at "medium" over S at its default on 7 of 7 rated, at about
 * half the time and cost: 4.00 suggestions kept per answer against 2.50, and no answer lost to a
 * ceiling. Default effort spent 6,000 to 8,000 tokens thinking, about 100s an attempt.
 */
export const TUNING_EFFORT = "medium";

/**
 * The least of `MODEL_TIMEOUT_MS` a retry needs to START (Hugh's ruling, 2026-09-24: fail fast
 * and refund). A retry that cannot finish still bills its tokens and keeps the player waiting the
 * whole deadline for a certain failure. 70s is the p95 of one Sonnet 5 medium attempt (Sonnet 5.5's p95
 * measured 14s in the tiering eval, so it is conservative for the model now in use), read from the
 * output tokens of all 21 attempts the eval measured at the slowest real-time rate it saw, 79
 * tokens a second (p95 69.0s), rounded up to 5s. So a retry starts only after a first attempt that
 * ended within 40s.
 */
export const TUNING_RETRY_FLOOR_MS = 70_000;

/** The room the ceiling must leave over the answer for thinking: the longest reply measured was
 *  all thinking at the old 3,000, so at least that again. */
export const THINKING_HEADROOM_TOKENS = 3_000;

/**
 * Whether a deck description is over the cap (240, H35), counted in code points as the column's
 * `char_length` check counts — `.length` would refuse 61 emoji as 122 characters.
 */
export function intentTooLong(intent: string): boolean {
  return countCharacters(intent) > deckDescriptionCopy.description.maxLength;
}

/** The cards the player may tag in "Additional notes": a run reads a handful, and a tag costs the body 41 more units than its name. */
export const NOTES_TAGS_MAX = 3;

/**
 * Most names an owned-only run's shortlist sends (`owned-candidates.ts`). A name and type line run about 12 tokens, so the
 * list is under 1,000 tokens at this size, which the model reads against the 99 it already gets. More than this has
 * stopped being a shortlist: the model needs candidates it can compare, not the whole collection. A shortlist that reached
 * it is the top of a longer list, so it is never complete; one under it is every owned card that fits only when its read
 * also ran out of ranked rows (not its page limit) and, on a focus run, the focus candidates stopped short of their own
 * cap (`readOwnedCandidates`, `readFocusCandidates`). Only a complete pool lets a v2 run call it spent (`v2/engine.ts`).
 */
export const OWNED_SHORTLIST_MAX = 80;

/**
 * Most names an owned-only run's second tier sends: owned cards that fit the deck's colors but sit on no row of this
 * commander's index (`loadOwnedOffIndex`, ranked by the commanders whose lists overlap the deck most). They only fill room
 * under `OWNED_SHORTLIST_MAX` in total, after the index cards and the focus candidates. A tier that came back under this
 * (and a pool under `OWNED_SHORTLIST_MAX`) is every such card that scores and does a job (`offIndexWorthOffering`),
 * which is what lets a v2 run call the pool spent.
 */
export const OWNED_OFF_INDEX_MAX = 40;
/** Where the positions of those cards start in a run's additions, so they sort after every other (`additionPosition`). */
export const OFF_INDEX_POSITION_BASE = 1000;

/**
 * Most names the third owned list sends: cards that do what the request, the focus or the deck's top strategies are about
 * (`owned-by-job.ts`). It has its own room, outside `OWNED_SHORTLIST_MAX`, because a large collection fills that with the
 * commander's own list and the cards this one exists for would never be read. A list cut at this size is never complete.
 */
export const OWNED_BY_JOB_MAX = 20;

/** Most Maybeboard cards sent with their rules text (`maybe-evidence.ts`): the box holds up to 200, and past this many the older ones go by name and type. */
export const MAYBE_TEXT_MAX = 60;

/**
 * Whether an owned card's copies let an owned-only run offer it: a copy free of every other deck, or, with Include my
 * other decks (`limits.otherDecks`, Small items 4 item 2), any owned copy, a held one included. `free` is the
 * availability read's `free` from the asking deck's vantage (`excludeDeckId`); undefined when the read has no row,
 * which no claim holds. Every owned-only reader decides it here: the three candidate tiers and the answer's `owned`.
 */
export function ownedCopyOffered(free: number | undefined, limits: { otherDecks?: boolean }): boolean {
  return free === undefined || free > 0 || limits.otherDecks === true;
}

/**
 * An addition whose owned copies are all held in the player's other decks, on a run that offered them
 * (`ownedFromOtherDecks`, Small items 4 item 2). ONE predicate for both sides of the feature, so they cannot disagree:
 * the results list's held mark (`addMarkOf`) and Apply's confirmation (its held row, foot line, staged pulls and the
 * picker's figures).
 *
 * `hard` and `over` only, never "not free": `soft` is a copy a brew asks for while a spare still sits in the box
 * (owned 2, free 1), so it is free on both sides, and a pull would take nothing the deck needs (Apply skips it as
 * covered).
 */
export function heldInOtherDecks(
  l: { side: "add" | "cut"; owned: boolean; availability: Availability | null; inDeck: boolean },
  ownedFromOtherDecks: boolean,
): boolean {
  if (!ownedFromOtherDecks || l.side !== "add" || !l.owned || l.availability === null) return false;
  const state = availabilityState(l.availability, { selfExcluded: l.inDeck });
  return state === "hard" || state === "over";
}

/**
 * Ties go to a spare copy (Small items 4 item 2): among cards a tier ranks equally (`sameRank`, on rows already in rank
 * order), the ones with a free copy go ahead of the ones held in another deck, each group in its old order. A stable
 * reorder inside each run of ties, so it moves nothing a run's ranking separates and nothing at all without held cards.
 */
export function spareBeforeHeld<T>(rows: readonly T[], sameRank: (a: T, b: T) => boolean, held: (r: T) => boolean): T[] {
  const out: T[] = [];
  for (let i = 0; i < rows.length;) {
    let j = i + 1;
    while (j < rows.length && sameRank(rows[i], rows[j])) j++;
    const run = rows.slice(i, j);
    out.push(...run.filter((r) => !held(r)), ...run.filter(held));
    i = j;
  }
  return out;
}

/**
 * Whether a tier reading ranked cards in pages can stop: it holds `max` passing cards and the last one it read no longer
 * ties the max-th (`sameRank`). Until then a card still to be read could tie the max-th, and `spareBeforeHeld` must see
 * it, or a page boundary would let held copies keep an equally ranked spare out of the tier.
 */
export function tieClosed<T>(pool: readonly T[], max: number, sameRank: (a: T, b: T) => boolean, heldOffered: boolean): boolean {
  // With no held copy offered every card is a spare, so no tie can reorder and the tier stops at `max` as before.
  if (!heldOffered) return pool.length >= max;
  return pool.length >= max && !sameRank(pool[max - 1], pool[pool.length - 1]);
}

/** The most cuts of one kind of card, such as instants and sorceries, beside an addition that works off that kind (2026-12-27). */
export const CLASH_CUTS_KEPT = 3;
