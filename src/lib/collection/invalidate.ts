import { revalidateUserLists } from "../cache/user-lists";

/**
 * Retires every saved reading of `userId`'s collection. One definition, because every collection write calls it after
 * it commits: the upload's confirm, each ledger action, a confirmed trade.
 *
 * ONE TAG, NOT A LIST OF ROUTES. It used to name every page that reads the collection as well, and `revalidatePath`
 * clears a page's saved entries for every reader, so one player's edit threw away everybody's lists. Every per-reader
 * entry is stored through `cacheForUser`, which gives it this reader's tag, so the tag reaches all of them; the pages
 * keyed on the data stamp (`cachePageForUser`) are retired by the write itself. Clearing the tag inside an action also
 * makes the browser drop every page it holds.
 */
export function invalidateCollectionReaders(userId: string): void {
  revalidateUserLists(userId);
}
