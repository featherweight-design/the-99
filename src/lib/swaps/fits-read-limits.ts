/**
 * Find a deck read's limits, apart from the prompt so the price table (`model/prices.ts`, which is
 * client-safe) reads them without the prompt's imports.
 */

/** The reply's output ceiling. MEASURED: 4,257 at most on the eval (Haiku, version 2 prompt). */
export const FITS_READ_MAX_TOKENS = 8_000;

/**
 * The read's model: ONE constant, so Hugh's pick (the eval doc, 2026-10-12) is a one-line change.
 * Haiku 5.5 at effort medium is the eval's recommendation and the default pending his call.
 */
export const FITS_READ_MODEL = "claude-haiku-5-5";
export const FITS_READ_EFFORT = "medium" as const;
/**
 * The prompt's input ceiling, in tokens. MEASURED: 63,360 at most on the eval (Tangle Wire, 21
 * candidate decks, staging, 2026-10-12). 100,000 is Haiku 5.5's lower rate card's edge, so a read
 * is never priced on the higher one; a press whose prompt would pass it is refused before any credit.
 */
export const FITS_READ_INPUT_CEILING = 100_000;
/** One deadline over both attempts. The eval's slowest Haiku press took 21 s. */
export const FITS_READ_DEADLINE_MS = 110_000;
/** A pending read older than this was abandoned (the deadline plus margin), and is failed and refunded. */
export const FITS_READ_REAP_MS = 5 * 60 * 1000;

/**
 * THE INCLUDED CUT (`fits-cut.ts`): Proposed cuts' model, effort and second look, asked for one card. MEASURED on six decks
 * (2026-12-28): 5.3 cents and 22 seconds. How many cards it reads in full; the rest are named with their type and cost.
 */
export const FITS_CUT_IN_FULL = 25;
/** The prompt's input ceiling, in tokens: Proposed cuts' own. A deck past it finds no cut, and nothing is asked. */
export const FITS_CUT_INPUT_CEILING = 24_000;
/** One deadline over the cut, its one more ask and the second look. A pending cut is reaped as a read is (`FITS_READ_REAP_MS`). */
export const FITS_CUT_DEADLINE_MS = 150_000;
/** Failed tries on one read inside `FITS_CUT_REST_MS` before another press answers without asking the model: a try is free to the player. */
export const FITS_CUT_TRIES = 3;
export const FITS_CUT_REST_MS = 60 * 60 * 1000;
/** The most decks a read lists (default 4: three to five). */
export const FITS_READ_TOP = 5;
/** A full deck, commanders included: one under it has room for the card, so it has no cut to find. */
export const DECK_FULL = 100;
