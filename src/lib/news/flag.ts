/**
 * `FEATURE_POSTS_ENABLED`: the pages about The 99's own big features (`/new`), the card on Home about the newest one and the row
 * on About. Not `ANNOUNCEMENTS_ENABLED`, which is Wizards' posts at `/announcements`. Off, `/new` answers 404. Exactly `'true'`
 * turns it on; a signed-out reader is decided by the app-wide setting alone.
 */
export function featurePostsEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.FEATURE_POSTS_ENABLED === "true";
}
