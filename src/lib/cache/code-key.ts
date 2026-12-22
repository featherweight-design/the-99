/** The catalog generation when its stamp cannot be read, and when no ingest has ever run. */
export const UNSTAMPED = "0";

/**
 * The code a cached page is filed under, so a release that leaves that code alone leaves the reader's saved list alone.
 *
 * `scripts/list-code-keys.mjs` fingerprints it before each build and `next.config.ts` inlines the answer. The deployment
 * (`deployment.ts`) did this job alone, and it changes with every release whether or not the list does: over five days
 * in December 2026 there were 149 releases, and the Decks list's fingerprint changed in 35.
 *
 * Null for a page that is not fingerprinted, and for all of them on a local server or when the build could not work the
 * fingerprints out. The caller then keys on the deployment, which is always safe.
 */
export function codeKey(page: string): string | null {
  const keys = process.env.LIST_CODE_KEYS;
  if (!keys) return null;
  const key = (JSON.parse(keys) as Record<string, string>)[page];
  return key ? `code:${key}` : null;
}
