/**
 * Which database a cached entry was read from, as a segment of its key.
 *
 * On our Vercel plan every project in the team shares ONE data cache, split only by `VERCEL_ENV`
 * (https://vercel.com/docs/runtime-cache/data-cache#storage-scope-by-plan), and staging deploys as `production`
 * exactly as production does. So a key that names neither the database nor the deployment is one entry for both
 * sites: whichever filled it last answers for the other. Every `unstable_cache` key that holds something read from
 * the database carries this, whatever else is in it.
 *
 * The host only, never the credentials.
 */
export function databaseKey(): string {
  try {
    return new URL(process.env.DATABASE_URL ?? "").host;
  } catch {
    // not a fallback: an unparsable URL fails the read itself; the key only needs to be stable.
    return "unknown";
  }
}
