/** The steps of finding a cut, in order: the deck's evidence is read, the cards are weighed, and the pick is checked against its text. */
export const CUT_STEPS = ["reading", "weighing", "checking"] as const;
export type CutStep = (typeof CUT_STEPS)[number];
