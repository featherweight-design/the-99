/**
 * `ARCHIDEKT_LINKS_ENABLED`: whether Import a deck takes an Archidekt link (`design/design_handoff_the99_archidekt_link/`). Off, the
 * tab is gone and the action asks Archidekt for nothing, which is also the stop if they ever object. Exactly `'true'` turns it on;
 * every caller passes the reader's resolved env (`requestFlags`). For everyone on 2027-02-10; until then on Hugh's account alone.
 */
export function archidektLinksEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.ARCHIDEKT_LINKS_ENABLED === "true";
}
