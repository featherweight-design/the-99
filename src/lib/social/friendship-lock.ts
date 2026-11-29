// The one lock every pair write takes first. Its own module, so `spares.ts` and `spare-requests.ts` both take it without
// an import cycle, and a test that mocks `./access` or `./spare-requests` still gets the real statement.
import { sql, type SQL } from "drizzle-orm";
import { friendLinks } from "../../db/schema";

/** Both directed friendship rows, locked for share in the purge's order. Two rows back means the friendship stands. */
export function lockFriendshipQuery(a: string, b: string): SQL {
  return sql`select sfl.user_id from ${friendLinks} sfl
    where (sfl.user_id = ${a} and sfl.friend_user_id = ${b}) or (sfl.user_id = ${b} and sfl.friend_user_id = ${a})
    order by sfl.user_id, sfl.friend_user_id
    for share`;
}

/**
 * The pair's share-and-ask lock, taken after `lockFriendshipQuery` by both a direct share ON and an ask to share. The
 * friendship rows are locked FOR SHARE, which two writers both hold at once; this serializes the two, so an ask cannot
 * read "not shared" while a share lands and then leave its ask open against a friend who already shares. Keyed on the
 * pair in sorted order, so either side takes the same key.
 */
export function shareAskPairLockQuery(a: string, b: string): SQL {
  const [lo, hi] = a < b ? [a, b] : [b, a];
  return sql`select pg_advisory_xact_lock(hashtextextended(${`spare-share:${lo}:${hi}`}, 0))`;
}
