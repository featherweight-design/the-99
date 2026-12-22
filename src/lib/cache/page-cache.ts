/**
 * A whole page's payload, cached for one reader and keyed on their data stamp (Performance PR 6).
 *
 * Home, `/decks` and `/decks/shopping` spend most of their time assembling figures from a dozen per-user tables.
 * Nothing they draw changes unless one of those tables does, and every one of them carries the
 * `user_data_touch` trigger, which moves the stamp at commit. So an entry keyed on the stamp is
 * correct for exactly as long as it is asked for, whatever wrote the change: an action, an
 * `after()`, the render path itself, or a job. `check:list-cache` fails when a page starts
 * reading a table the trigger is not on, and `probe:list-stamp` proves each trigger moves it.
 *
 * Also in the key, by way of `cacheForUser`: the catalog generation, which retires every entry
 * after an ingest, and the DEPLOYMENT, so a build that changes what a payload says for
 * unchanged rows never serves the previous build's entries. Home, `/decks` and the cart carry
 * the fingerprint of their own code there instead (`code-key.ts`), as do Commanders and Discover, so a release that leaves
 * it alone keeps the reader's entry.
 *
 * A `load` that returns `store: false` is served and not stored. That is how a degraded
 * ranking stays out of the cache: it recomputes on every visit by design, and a stored copy
 * would freeze it until the reader next writes something. A load during which any read fell
 * back (`soft-failure.ts`) is not stored either, for the same reason.
 */
import { switchBits } from "../flags/resolve";
import { requestFlags } from "../flags/request";
import { codeKey } from "./code-key";
import { listCacheEnabled } from "./list-cache-flag";
import { cacheForUser } from "./user-lists";
import { decodePlain, encodePlain } from "./plain";
import { watchSoftFailures } from "./soft-failure";
import { userDataStamp } from "./user-data-stamp";
import { perfRead } from "../perf/timing";

/**
 * The reader's RESOLVED switches, every one of them, as bits (brief, locked rule 6). An override
 * changes no stamp, so it is the key that retires a cached page when an admin flips a switch for
 * this reader, their group or the whole app; a redeploy that flips a variable moves it too. Every
 * switch rather than a hand-picked few, so a loader that starts reading another one is covered.
 */
const switches = (env: NodeJS.ProcessEnv): string => switchBits(env);

/** Carries a result out of the cached function without it being stored. */
class NotStored {
  constructor(readonly value: unknown) {}
}

export type PageLoad<T> = { value: T; store: boolean };

/**
 * `load` is handed the env the key was built from, and must decide every switch from it: only then
 * is the key the whole story. The claim model decides no switch, so claim reads such as
 * `loadDeckBuyRows` and `loadAvailability` take no env.
 * Every reader that decides a switch requires its `env`, so an env-less call does not compile, and
 * `check:flag-reads` keeps `process.env` itself from being handed in. A page that also decides switches OUTSIDE the cached load
 * resolves once (`requestFlags`) and passes that env as `env`, so the key, the loader and the
 * rest of the render read one snapshot; without it, the reader's switches are resolved here.
 *
 * `opts.unstamped: "tag"` is for a list that was saved under the reader's tag before it was saved here, and that costs
 * seconds to build (Commanders, Discover). Switched off, or with the stamp unreadable, it goes back to that: the tag,
 * the deployment and the hour, which its writes still clear. Without it such a page is not saved at all.
 */
export async function cachePageForUser<T>(
  userId: string,
  page: string,
  key: string[],
  load: (env: NodeJS.ProcessEnv) => Promise<PageLoad<T>>,
  env?: NodeJS.ProcessEnv,
  opts: { unstamped?: "tag" } = {},
): Promise<T> {
  const resolved = env ?? await requestFlags(userId);
  const run = () => load(resolved);
  // Switched off, the page runs exactly as it did before this cache: no stamp read, nothing stored.
  // Without a stamp there is nothing to say an entry is still true, so nothing is cached then either. `unstamped: "tag"`
  // is the exception to both.
  const stamp = listCacheEnabled(resolved) ? await perfRead("userDataStamp", () => userDataStamp(userId)) : null;
  if (stamp === null && opts.unstamped !== "tag") return (await run()).value;
  try {
    const text = await cacheForUser(userId, ["page", page, switches(resolved), stamp === null ? "tag" : String(stamp), ...key], async () => {
      const { value: result, fellBack } = await watchSoftFailures(run);
      // Thrown rather than returned: the data cache stores whatever the function returns.
      if (!result.store || fellBack) throw new NotStored(result.value);
      return encodePlain(result.value);
    }, { code: stamp === null ? null : codeKey(page) });
    return decodePlain<T>(text);
  } catch (error) {
    // not a fallback: a result carried out unstored, or the load's own error rethrown.
    if (error instanceof NotStored) return error.value as T;
    throw error;
  }
}
