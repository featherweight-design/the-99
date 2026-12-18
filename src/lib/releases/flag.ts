/**
 * `RELEASE_ENABLED` (Set release handoff G4; readiness C6): the reader surfaces of a set release, the `/release/{code}`
 * page, the `release` What's new kind (with its Settings row and push), the release-day takeover and the precon buy
 * links. A feature switch, so a staging tester can have it per account. The admin preview route works either way (R17).
 * Exactly `'true'` turns it on.
 */
export function releaseEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.RELEASE_ENABLED === "true";
}
