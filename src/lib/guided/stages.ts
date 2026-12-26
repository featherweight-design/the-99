// Guided build v2's wait (addendum-guided-wait, proposal): the steps a draft run walks through, in order, as the run row names them while it
// is going (`GuidedState.stage`). Client-safe: the wait, the deck page's line and Home's resume row all read it.

/** The steps the wait draws, in the run's order (agreed with the build thread 2026-12-21: the pool is gathered at the start, before the read).
 *  The run also writes `saving`; it is a second or two, so the wait draws it inside the `lands` row. */
export const GUIDED_STAGES = ["pool", "reading", "drafting", "checking", "lands"] as const;
export type GuidedStage = (typeof GUIDED_STAGES)[number] | "saving";
/** The row a stage lights: `saving` is the mana base row's tail. */
export const stageRow = (s: GuidedStage): (typeof GUIDED_STAGES)[number] => (s === "saving" ? "lands" : s);

/** What a step found, written as it finishes: each done row says it back, so the wait shows the deck taking shape. */
export type StageFacts = {
  /** pool: the cards that fit, and how many of them are spare copies. */
  candidates?: number;
  spare?: number;
  /** pool: the picked strategy's cards the build keeps (the whole deck's, else the addition's); checking: how many are still in after the second look. */
  strategyCards?: number;
  strategyHeld?: number;
  /** reading: the commander read's themes, lead first. */
  themes?: string[];
  /** drafting: the nonland cards the draft picked. */
  cards?: number;
  /** checking: the cards the second look swapped (0 says so). */
  swaps?: number;
  /** checking, below bracket 4: the two-card combos the check broke up. */
  combosBroken?: number;
  /** lands: the mana base's count. */
  lands?: number;
};

/** About how long each step takes, in seconds (the build thread's timings, arm B): the bar's segments are this wide, so the long draft looks long. */
export const STAGE_SECONDS: Record<(typeof GUIDED_STAGES)[number], number> = { pool: 2, reading: 8, drafting: 38, checking: 15, lands: 4 };

/** Past this the wait says the run is slower than usual (arm B's slowest ran 132 s). It never stops the run. */
export const GUIDED_SLOW_MS = 150_000;
