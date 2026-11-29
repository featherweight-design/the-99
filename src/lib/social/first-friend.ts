/**
 * The first friend in the viewer's friends list (walkthroughs plan, PR F): About › Friends' `Tour a friend's page →`
 * runs a friend's page tour on that friend's page, and is not drawn with no friend (decision 7). The friends list's own
 * read (`friendsQuery`, on the viewer's link rows) sorted as the list sorts (`sortFriends`), so the press opens the
 * friend the list shows first. Only the public id leaves: the name is compared there and never returned.
 */
import { db } from "../../db";
import { friendsQuery, sortFriends, type Reader } from "./access";

/** The public id of the friend the friends list shows first, or null with no friend. */
export async function firstFriendPublicId(viewerId: string, q: Reader = db): Promise<string | null> {
  const [first] = sortFriends(await friendsQuery(viewerId, q));
  return first?.publicId ?? null;
}
