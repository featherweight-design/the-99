/**
 * `HOW_DECK_WINS_ENABLED`: whether a reader sees "How this deck wins" (`design/design_handoff_the99_how_this_deck_wins/`): the
 * question before Analyze, the box under the Overview, its note and the offer to re-analyze for it. It hides surfaces alone: a note already saved is read
 * by both Tuning tools and the Overview whatever the switch says. Exactly `'true'` turns it on; every caller passes the reader's resolved env
 * (`requestFlags`). Hugh has it on his account first.
 */
export function howDeckWinsEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.HOW_DECK_WINS_ENABLED === "true";
}
