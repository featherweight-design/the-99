/**
 * `STRATEGY_IDEAS_ENABLED`: whether a reader sees "Strategies for this commander" (`design/design_handoff_the99_commander_strategies/`):
 * the commander page's section, the strategies in New deck and Guided build, Refine strategy, and Suggested changes aimed at one.
 * It hides surfaces alone: a deck already built with a strategy keeps drawing it. Exactly `'true'` turns it on; every caller
 * passes the reader's resolved env (`requestFlags`). Hugh has it on his account first.
 */
export function strategyIdeasEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.STRATEGY_IDEAS_ENABLED === "true";
}
