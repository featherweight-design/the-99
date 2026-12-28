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
/** One deadline over both attempts, shared with the cut step after it. The eval's slowest Haiku press took 21 s. */
export const FITS_READ_DEADLINE_MS = 110_000;
/** The first call's share of it, so a slow one still leaves the cut step time to answer. */
export const FITS_READ_CALL_DEADLINE_MS = 75_000;
/** The most decks a read lists (default 4: three to five). */
export const FITS_READ_TOP = 5;
/**
 * THE CUT STEP (`fits-cut.ts`): one call per listed deck, on the read's own model and effort, with Proposed cuts' prompt and its
 * reply ceiling (`CUTS_MAX_TOKENS`). The input ceiling is Proposed cuts' too: a deck past it is listed with no cut.
 */
export const FITS_CUT_INPUT_CEILING = 24_000;
/** One cut call's deadline over both attempts, and never past the run's (`FITS_READ_DEADLINE_MS`, which the read and the cuts share). */
export const FITS_CUT_DEADLINE_MS = 60_000;
/** With less than this left a cut call is not worth starting, and a failed one is not worth asking again. */
export const FITS_CUT_FLOOR_MS = 20_000;
/** A pending read older than this was abandoned (the deadline plus margin), and is failed and refunded. */
export const FITS_READ_REAP_MS = 5 * 60 * 1000;
