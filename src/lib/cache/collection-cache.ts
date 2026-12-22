/**
 * A list that turns only on what the reader OWNS, cached for them: Collection, the Sets index and a set's grid.
 *
 * `cachePageForUser`'s idea with a narrower counter. The key names the reader's `collection_stamp`, which the database
 * moves at commit for the six tables that say what they own (`COLLECTION_STAMP_TABLES`), so a card, token or art write
 * retires the entry by construction and nothing else does: a deck edit moves the other counter and leaves these alone.
 * The code behind the list stands in the key too, in place of the deployment, so a release that leaves it alone keeps
 * the reader's list (`code-key.ts`).
 *
 * NO READER TAG, and that is the point. Every deck write clears the tag (`revalidateClaims`), and an entry carrying it
 * would be thrown away with it. So `load` may read NO per-user table outside the six, and `check:list-cache` follows
 * each call's loader, function by function, to hold that.
 *
 * With `LIST_CACHE_ENABLED` off, or the counter unreadable, it is plain `cacheForUser`: the tag, the deployment and the
 * default hour, since that key does not say what the reader owns. The writes still clear the tag, so that path holds.
 */
import { requestFlags } from "../flags/request";
import { perfRead } from "../perf/timing";
import { codeKey } from "./code-key";
import { listCacheEnabled } from "./list-cache-flag";
import { cacheForUser } from "./user-lists";
import { collectionStamp } from "./user-data-stamp";

/**
 * A DAY. The key names every input, so this only bounds how long an entry nobody asks for again is kept, and heals what
 * the key missed: an input someone failed to name, or card data an ingest committed before it failed to stamp the catalog.
 * At an hour a reader who came back after lunch paid the whole rebuild.
 */
const CEILING_SECONDS = 24 * 60 * 60;

export async function cacheForCollection<T>(
  userId: string,
  /** The list's name: a string literal at the call, which is how the build finds the call to fingerprint. */
  list: string,
  key: string[],
  load: () => Promise<T>,
  /** The reader's resolved switches. Given by a caller that has them, and always by one inside `after()`. */
  env?: NodeJS.ProcessEnv,
): Promise<T> {
  const on = listCacheEnabled(env ?? await requestFlags(userId));
  const stamp = on ? await perfRead("collectionStamp", () => collectionStamp(userId)) : null;
  if (stamp === null) return cacheForUser(userId, [list, ...key], load);
  return cacheForUser(userId, ["owned", list, String(stamp), ...key], load, {
    ceilingSeconds: CEILING_SECONDS, code: codeKey(list), tagged: false,
  });
}
