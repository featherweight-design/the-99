/**
 * `LORE_ENABLED` (Lore handoff Y0, Release 2): the reader surfaces of Card of the week, the public `/lore` pages and the
 * `lore` What's new kind (with its Settings row and push). Off, the pages 404 and the kind is neither offered nor read.
 * Admin › Lore is never gated (readiness clarification 13). Exactly `'true'` turns it on.
 */
export function loreEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.LORE_ENABLED === "true";
}
