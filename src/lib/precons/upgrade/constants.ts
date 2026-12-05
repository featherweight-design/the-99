import { TUNING_MODEL } from "../../tuning/limits";

/**
 * "Upgrade this precon" (research 2026-11-10; Hugh's rulings of the same day). One model call per upgrade, checked in
 * code, repaired once. Every number here is a ruling or a measurement, named once so the staging measurement (PR 3) can
 * tune it.
 */

export const UPGRADE_MODEL = TUNING_MODEL;

/** Credits one run costs, flat (Hugh, 2026-11-10): reserved whole as `model_calls.units`, refunded whole. */
export const UPGRADE_UNITS = 2;

/** Swaps a run lands on: fewer than the floor after repair is the model's shortfall (refunded); the ceiling is the prompt's and the validator's. */
export const MIN_SWAPS = 12;
export const MAX_SWAPS = 18;

/** An added card costs at most this much, on its cheapest printing: a hard cap in code (the pool is filtered by it and the validator drops a line over it). */
export const CARD_CAP_CENTS = 1200;
/** What the prompt steers to: Hugh said "$10 to $12", so the cap is the ceiling and this is the preference. */
export const CARD_PREFER_CENTS = 1000;

/** A strategy is offered only when the deck's own cards back it with at least this many (orchestrator, 2026-11-10). */
export const MIN_BACKING = 5;
/** Strategies offered at most. */
export const MAX_STRATEGIES = 3;

/** Game changers in the pool's own block when the pick is 3 or 4 (affordable, in the lead's colors, even when EDHREC does not list them), so a run can land the bracket. */
export const GC_BLOCK_MAX = 12;

/** Cards of a theme the player's note names, injected into the pool in their own block (guided build): at most this many, inside `POOL_MAX`. */
export const THEME_BLOCK_MAX = 20;
/** Catalog rows read per run to pick those from, before pricing. */
export const THEME_READ_MAX = 120;

/** Candidate cards sent, after the cap filter, by EDHREC inclusion. 80 measured at about 16.4k input tokens a call. */
export const POOL_MAX = 80;

/**
 * Measured 2026-11-10 (single call, claude-sonnet-5-5): 16.4k tokens in on average, 2.05k out, before cut reasons; ceilings
 * leave room. The reply ceiling is 5k (Hugh, 2026-11-20) so a full run of 14 swaps carries a full cut reason each (up to
 * 25 words, as the add's reason) with room to spare.
 */
export const UPGRADE_INPUT_CEILING_TOKENS = 24_000;
export const UPGRADE_MAX_TOKENS = 5_000;
/** The repair call answers only the missing swaps, so its reply is smaller. */
export const REPAIR_MAX_TOKENS = 2_000;
/** One deadline per call; the run is two calls at most. */
export const UPGRADE_CALL_DEADLINE_MS = 60_000;

/** A pending run older than this is reaped: its process died, and its pending row would block every later press. Two call deadlines and a margin. */
export const UPGRADE_REAP_MS = 5 * 60_000;

/**
 * A done run of the same picks counts as the one a second press lost the race to only while it is this fresh. Older, the press is a
 * deliberate repeat (the confirm's `Run it again`, which says it costs 2 credits), and it starts a new run.
 */
export const UPGRADE_CURRENT_MS = 30_000;

/** How many of the commander's most-included cards are priced and offered to `poolForPrompt`, which then keeps at most `POOL_MAX` of the affordable ones. */
export const POOL_READ_MAX = 400;
