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
