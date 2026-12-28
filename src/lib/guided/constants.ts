import { UPGRADE_UNITS } from "../precons/upgrade/constants";

/** Credits one guided run costs, flat: the same two as Upgrade this precon, no Overview (Hugh, 2026-11-21). Reserved whole, refunded whole. */
export const GUIDED_UNITS = UPGRADE_UNITS;

/** The three pools a run can add from (G4): what the player owns, anything up to the per-card cap, or anything within a total budget. */
export const POOL_MODES = ["owned", "cap", "budget"] as const;
export type PoolMode = (typeof POOL_MODES)[number];

/** A short or failed run's line, and its tile's, stays this long (a v1 run has no "seen" mark to retire it; a drafted v2 run's is `guided_builds.ready_seen_at`): derived from the run's start, never stored. */
export const GUIDED_LINE_HOURS = 24;

/** The total a budget run may be given, in cents: the sheet and the start both refuse outside it. */
export const BUDGET_MIN_CENTS = 100;
export const BUDGET_MAX_CENTS = 500_000;

/**
 * D8 (typed direction): the most the player's own words may run to, and the cards they may tag in them. The same caps as Help me
 * choose's *Describe the deck* (`READ_WORDS_MAX_CHARS`, `READ_TAGS_MAX`), so words carried in from there always fit.
 */
export { READ_WORDS_MAX_CHARS as DIRECTION_MAX_CHARS, READ_TAGS_MAX as DIRECTION_TAGS_MAX } from "../intake/limits";

/** Credits one guided v2 run costs, flat: the drafted 99 (Hugh, 2026-12-20: 3 credits once the results hold). Reserved whole,
 *  refunded whole. v1's swaps run stays `GUIDED_UNITS`. The marketing and Where credits work copy states this price; it ships with the v2 launch. */
export const GUIDED_V2_UNITS = 3;
