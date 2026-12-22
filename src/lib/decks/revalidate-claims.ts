import { revalidatePath } from "next/cache";

import { revalidateUserLists } from "../cache/user-lists";
import { claimSurfaces } from "./revalidate";

/**
 * Everything a claim change invalidates, for the reader who made it and nobody else.
 *
 * A claim moves figures well past the deck it is made on: another deck's pull offers and proxies, the commander
 * pages, the collection's marks, the precon pages, an old import receipt. All of them are reached without naming
 * them. The saved lists behind them carry this reader's tag or their data stamp, the rest are read live, and the
 * browser drops every page it holds on any revalidation. Naming a shared page as well would clear it for every
 * other player (`revalidate.ts`).
 *
 * Separate from `revalidate.ts` so that module stays pure: the path lists are assertable without a `next/cache`
 * mock, and nothing importing them pulls server-only code in behind them.
 */
export function revalidateClaims(deckId: string, userId: string): void {
  for (const path of claimSurfaces(deckId)) revalidatePath(path);
  revalidateUserLists(userId);
}
