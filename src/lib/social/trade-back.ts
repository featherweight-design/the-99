/**
 * The friend head's way back after Open the trade (FromDeck D4): `‹ All shopping`, or `‹ <deck name>` for a deck of
 * the reader's own, `‹ <friend>’s spares` for another friend's Spares tab, or `‹ <friend>’s wishlist` for the friend's own Wishlist tab. A deck that is not the reader's (someone else's, deleted, malformed) draws the plain `‹ Friends`.
 */
import { requireDeck } from "../decks/read";
import type { PersonParts } from "../person-name/brand";
import { loadFriend } from "./access";
import { tradeCopy } from "../copy/trades";
import { parseTradeFrom, tradeFromHref } from "./trade-from";

/** `requireDeck`'s error for a deck that is missing or not the reader's. */
const DECK_NOT_FOUND = "deck not found";

/** `label` is plain for a deck or All shopping, and copy that names a third party (`‹ Colin’s spares`) for a friend's tab. */
export type FriendBack = { href: string; label: string | PersonParts };

/**
 * `pageFriend` is the friend whose tab the head draws on: a `wishlist` origin is that friend's own Wishlist tab, so one
 * naming anyone else reads as no origin (a hand-edited address never points the way back at another friend's page).
 */
export async function resolveTradeBack(userId: string, raw: unknown, pageFriend?: string): Promise<FriendBack | null> {
  const from = parseTradeFrom(raw);
  if (from === null) return null;
  if (from.kind === "wishlist" && from.publicId !== pageFriend?.toLowerCase()) return null;
  if (from.kind === "shopping") return { href: tradeFromHref(from), label: tradeCopy.from.shopping };
  if (from.kind === "friend" || from.kind === "wishlist") {
    // Another friend's Spares tab (spare sheet decks R1, call 2): `‹ Colin’s spares`. The name stays a `ThirdPartyName`
    // inside the copy; someone who is not (or no longer) the reader's friend reads as no origin: the plain `‹ Friends`.
    const friend = await loadFriend(userId, from.publicId);
    // The same friend's Wishlist tab (wishlist trade, not drawn: the Spares origin's pattern): `‹ Colin’s wishlist`.
    if (!friend) return null;
    const name = friend.displayName;
    return { href: tradeFromHref(from), label: from.kind === "friend" ? tradeCopy.from.backTo(name) : tradeCopy.from.backToWishlist(name) };
  }
  // Not the reader's deck reads as no origin; any other failure is the caller's to report.
  const deck = await requireDeck(from.deckId, userId).catch((e: unknown) => {
    if (e instanceof Error && e.message === DECK_NOT_FOUND) return null;
    throw e;
  });
  return deck ? { href: tradeFromHref(from), label: deck.name } : null;
}
