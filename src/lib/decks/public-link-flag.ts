/**
 * `PUBLIC_DECK_LINKS_ENABLED` (public deck link, handoff `design_handoff_the99_public_deck_link`): the ⋯ menu's Share a
 * link row, its write and the `/d/<token>` page. A `feature` switch, decided per reader for the menu and the write. An
 * opened link rides the OWNER's switch (as a friend link does, `link-landing.ts`), so a link made by a reader the switch
 * is on for works for every visitor, and turning it off for that owner ends their links' pages once the switch snapshot
 * refreshes (`resolveFlags`, about a minute; the token stays, so turning it back on restores them). Exactly `'true'` turns it on.
 */
export function publicDeckLinksEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.PUBLIC_DECK_LINKS_ENABLED === "true";
}
