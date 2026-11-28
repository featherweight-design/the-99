// Where a deck stands on the Tuning intro's four steps (handoff `design_handoff_the99_tuning_hub/addendum-intro`,
// README "When a step is met"). Pure, so the panel and the folded line read one answer.

export type IntroStepState = "done" | "next" | "optional" | "later";

export type IntroFacts = {
  /** The cards in the list, as the deck header counts them. */
  built: number;
  /** The list's full size: 99, or 98 for a pair (`deckBodySize`). */
  bodySize: number;
  /** Games logged on the deck. */
  games: number;
  /** A strategy focus is picked. */
  focused: boolean;
  /** A Suggested changes run settled ok on the deck; null while the hub's first read is out, which reads as not yet. */
  suggestedRan: boolean | null;
};

export type IntroSteps = {
  states: readonly [IntroStepState, IntroStepState, IntroStepState, IntroStepState];
  /** The Next step's index, or null when no step is Next (every step met, or only step 2 left unmet). */
  next: number | null;
  /** How many of the four are met. */
  done: number;
};

export function introSteps(f: IntroFacts): IntroSteps {
  const met = [f.built === f.bodySize, f.games > 0, f.focused, f.suggestedRan === true];
  // Step 2 is optional: unmet, it never takes Next, and Next moves on to the first unmet step after it.
  const next = met.findIndex((m, i) => !m && i !== 1);
  const states = met.map((m, i): IntroStepState => (m ? "done" : i === 1 ? "optional" : i === next ? "next" : "later"));
  return {
    states: states as unknown as IntroSteps["states"],
    next: next === -1 ? null : next,
    done: met.filter(Boolean).length,
  };
}
