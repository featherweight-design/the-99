/**
 * A read of the CATALOG alone, held in the data cache every server shares: the deck page's precon figures, its Set
 * picker's sets and its strategy baseline.
 *
 * Each is also memoised in its own process (the caller's `memo`), and that alone was not enough. Every release and every
 * new server started with an empty memo, so the first deck opened on it read the whole catalog again: on staging the
 * precon figures took 0.5 to 0.9 s of the wait for the card list, and the baseline about 2 s of the rest (2026-12-22).
 *
 * The key names the catalog generation (and whatever else the caller puts in `generation`), so an ingest retires the
 * entry by moving its stamp, and the code behind the read in place of the deployment (`code-key.ts`), so a release that
 * leaves that code alone leaves the entry alone. `load` may read nothing of any player's: one entry answers for everyone.
 */
import { unstable_cache } from "next/cache";

import { UNSTAMPED, codeKey } from "./code-key";
import { databaseKey } from "./database-key";
import { DEPLOYMENT_ID } from "./deployment";
import { packJson, unpackJson } from "./packed";

/** A day, as `cacheForCollection`: the key names every input, and this bounds what a stamp an ingest failed to write can cost (`stamp-catalog.ts` warns). */
const CEILING_SECONDS = 24 * 60 * 60;

export async function cacheForCatalog<T>(
  /** What the entry was read from. An unreadable catalog stamp names nothing, so nothing is stored under it. */
  generation: string,
  /** The read's name: a string literal at the call, which is how the build finds the call to fingerprint. */
  name: string,
  /** JSON in, JSON out: a Map or a Date does not survive the trip. */
  load: () => Promise<T>,
): Promise<T> {
  if (generation.split("|")[0] === UNSTAMPED) return load();
  // Told apart from the cache's own failure, so a read that failed is not run a second time.
  let failed: { error: unknown } | null = null;
  const stored = async () => {
    try {
      return packJson(await load());
    } catch (error) {
      failed = { error };
      throw error;
    }
  };
  try {
    return unpackJson<T>(await unstable_cache(
      stored,
      ["catalog-read", name, codeKey(name) ?? DEPLOYMENT_ID, generation, databaseKey()],
      { revalidate: CEILING_SECONDS },
    )());
  } catch {
    if (failed) throw (failed as { error: unknown }).error;
    // `unstable_cache` raises outside a request (a script, a workflow step): the read then answers for itself.
    return load();
  }
}
