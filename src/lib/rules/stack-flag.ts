/**
 * `STACK_GUIDE_ENABLED`: the stack guide (`design/design_handoff_the99_stack_guide/`): Rules in the life tracker's Menu, The
 * stack on the Rules page, and its page at `/new`. The rest of Rules (keywords, rulings, brackets and bans) has no switch.
 * Exactly `'true'` turns it on; every caller passes the reader's resolved env (`requestFlags`).
 */
export function stackGuideEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.STACK_GUIDE_ENABLED === "true";
}
