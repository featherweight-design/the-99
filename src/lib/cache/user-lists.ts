/**
 * The server-side cache behind `/commanders`, `/discover` and `/collection`.
 *
 * Measured against the largest collection in the database, `/discover` spent
 * 1.1–1.6s, `/commanders` 1.2s and `/collection` 0.6s assembling their payload,
 * and paid it again on every visit — the browser's own timings put TTFB at 6ms,
 * so the wait is compute, not transport. None of that work depends on anything
 * but the reader's own rows, so it is cached here rather than recomputed.
 *
 * Not `experimental.staleTimes`, and not the client: this is the one lever that
 * also helps a first visit, which no client cache can reach. See the caching
 * section in AGENTS.md for the client-side rule this sits underneath.
 *
 * Every entry carries one tag, `user-lists:<userId>` (but a list keyed on what the reader owns, `collection-cache.ts`), and every write path that
 * revalidates a list surface clears it — see `revalidateUserLists`. The hour
 * ceiling is a backstop, not the invalidation story: a write whose tag call was
 * missed self-heals within the hour instead of persisting until the next deploy.
 *
 * The reader's own writes are not the only thing these payloads depend on, though. Every
 * one of them is derived from the card catalog, which a weekly job rewrites and which no
 * tag can name — so the catalog's generation is part of the KEY. See
 * `catalog-generation.ts`.
 *
 * So is the DEPLOYMENT (`deployment.ts`): a build that changes what a payload says for
 * unchanged rows must not serve the previous build's entries, and the tag cannot see a deploy.
 * The lists of `CODE_KEYED_PAGES` name the CODE that makes the payload instead (`code-key.ts`), so
 * their entries outlive a release that leaves it alone.
 *
 * And the DATABASE (`database-key.ts`): staging and production share one data cache.
 */

import { unstable_cache, updateTag } from "next/cache";

import { catalogGeneration } from "./catalog-generation";
import { UNSTAMPED } from "./code-key";
import { databaseKey } from "./database-key";
import { DEPLOYMENT_ID } from "./deployment";

const CEILING_SECONDS = 60 * 60;

function tagFor(userId: string): string {
  return `user-lists:${userId}`;
}

/**
 * Caches one reader's list payload under `key`.
 *
 * `key` must name every input the loader reads apart from `userId` — a sort
 * order, a mode. `unstable_cache` cannot see a closure's variables, so an input
 * left out of the key is an input two different answers get filed under.
 *
 * The DEPLOYMENT is not one you pass: it is added to every key here
 * (`DEPLOYMENT_ID`) unless `opts.code` takes its place, so a build that changes what a payload says for unchanged
 * rows never serves the previous build's entries. The tag cannot do that job —
 * it is dropped only by the reader's own writes. The version strings some
 * callers still carry (`browse-5`, `commanderRankingsKey`) predate this and are
 * now redundant across deploys; they do no harm, and no new one is needed.
 *
 * The result is stored as JSON, so the loader must return plain data: a `Map`
 * comes back as `{}` and a `Date` as a string. Hand back entries rather than a
 * map, and format dates at the edge that renders them.
 *
 * That JSON must also come in under 2 MB, which is the data cache's per-entry
 * ceiling. An entry over it is refused with a warning and never stored, so the
 * loader runs on every request AND pays to serialise its result first — slower
 * than not caching at all. It is the reason each of these three payloads was cut
 * down before being cached: `/commanders` ships its second ranking as a delta
 * rather than a second list, `/discover` caches the dictionary-encoded form
 * (3.1 MB plain, 1.1 MB encoded) and `/collection` caches a browse list with no
 * printings, oracle text or back art (2.4 MB before, 1.0 MB after) and files it gzipped (`packed.ts`,
 * about 0.3 of its size, so the entry limit is ~20,000 cards rather than ~5,400). Anything added to one
 * of these payloads spends headroom that is measured in hundreds of KB, not MB.
 *
 * `opts.store`, when given, is asked of every value the loader returns: false SERVES it and never
 * files it. For a payload the key describes wrongly, such as one counted by the classifier because
 * the label read failed while the key names the labels basis (admin PR 6d-2): stored, it would be
 * served as the labels' until the ceiling. The degraded-ranking rule of `cachePageForUser`.
 *
 * `opts.ceilingSeconds` replaces the hour for a payload whose every input the tag, the catalog
 * generation and the deployment already name, or SHORTENS it for one with an input none of them
 * names (the set page's deck fits read `edhrec_cache`, whose writes clear no tag). The ceiling only backstops a missed tag call, and a
 * short one is paid by every reader who is idle for longer than it: with a few real visitors most
 * visits land after the entry expired, and each of those rebuilds the list.
 *
 * `opts.code` is the fingerprint of the code behind the payload (`codeKey`), and it takes the deployment's place in the
 * key. Only for an entry whose rows are named by the key as well: a deploy also hid a missed tag call, and this does not.
 *
 * `opts.tagged: false` leaves the reader's tag off, for an entry whose key names every row it reads (`collection-cache.ts`):
 * the tag would throw it away on writes that cannot have changed it. It takes `opts.code` with it: while the catalog's
 * generation is unread the key names neither, so the entry keeps the tag and the default ceiling.
 */
export async function cacheForUser<T>(
  userId: string,
  key: string[],
  load: () => Promise<T>,
  opts: { store?: (value: T) => boolean; ceilingSeconds?: number; code?: string | null; tagged?: boolean } = {},
): Promise<T> {
  // THE CATALOG IS AN INPUT TO EVERY ONE OF THESE PAYLOADS, and the tag cannot express it:
  // the tag is per reader, and the weekly refresh has no list of readers to drop. In the key
  // it needs none — an entry built from the previous catalog is simply never asked for
  // again. See `catalog-generation.ts` for what it costs and why it is cached for a minute.
  // THE DEPLOYMENT TOO, so a build that changes a payload's shape never serves the last
  // build's entries. That used to be a version each caller had to remember to bump.
  const catalog = await catalogGeneration();
  const { store } = opts;
  // With the catalog's generation unread, nothing in the key says how old the entry's catalog is, so the deployment does.
  const code = catalog === UNSTAMPED ? null : (opts.code ?? null);
  const run = store
    ? async () => {
        const value = await load();
        // Thrown rather than returned: the data cache stores whatever the function returns.
        if (!store(value)) throw new NotStored(value);
        return value;
      }
    : load;
  const keyed = opts.tagged === false && code !== null;
  // Next puts the function's own text in the key, and a build names its variables afresh each time.
  const filed = code ? Object.assign(() => run(), { toString: () => "user-lists" }) : run;
  try {
    return await unstable_cache(filed, ["user-lists", userId, code ?? DEPLOYMENT_ID, catalog, ...key, databaseKey()], {
      tags: keyed ? [] : [tagFor(userId)],
      revalidate: opts.tagged === false && !keyed ? CEILING_SECONDS : (opts.ceilingSeconds ?? CEILING_SECONDS),
    })();
  } catch (error) {
    // not a fallback: a value served unstored, or the loader's own error rethrown.
    if (error instanceof NotStored) return error.value as T;
    throw error;
  }
}

class NotStored {
  constructor(readonly value: unknown) {}
}

/**
 * Drops every cached list payload for one reader.
 *
 * `updateTag` rather than `revalidateTag`: a player who has just confirmed an
 * upload or claimed a card must see that on the next page, and `revalidateTag`
 * serves the stale entry while the fresh one is computed. The cost is that the
 * next read of each list blocks on recomputing it — which is the read the write
 * just invalidated anyway.
 *
 * Callable only from a Server Action, which is what every write path here is.
 */
export function revalidateUserLists(userId: string): void {
  updateTag(tagFor(userId));
}
