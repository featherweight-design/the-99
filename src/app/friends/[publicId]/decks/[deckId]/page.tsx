// /friends/[publicId]/decks/[deckId]: a friend's deck, read-only (friend decks handoff, G1). Under the friend, so the back
// link is theirs and the friendship is what reads it; not under /decks, which is the reader's own and edits. Outside the
// friend page's tabs group: the deck draws the precon page's head, not the friend's.
//
// What the deck shows follows the OWNER's rules, in
// `loadFriendDeck`. A stranger, a deck not theirs, or a hidden or unfinished one: the app's
// one not-found page, so a hidden deck and a deleted one read the same.
import { notFound } from "next/navigation";
import { requireUserId } from "../../../../../lib/auth";
import { loadFriend } from "../../../../../lib/social/access";
import { loadFriendDeck } from "../../../../../lib/social/decks";
import { RefreshOnReturn } from "../../../../../components/shell/refresh-on-return";
import { FriendDeckView } from "../../../../../components/social/friend-deck-view";

export default async function FriendDeckPage({ params }: { params: Promise<{ publicId: string; deckId: string }> }) {
  const userId = await requireUserId();
  const { publicId, deckId } = await params;
  const [friend, deck] = await Promise.all([loadFriend(userId, publicId), loadFriendDeck(userId, publicId, deckId)]);
  if (!friend || !deck) notFound();
  return (
    <>
      <RefreshOnReturn deploymentId={process.env.VERCEL_DEPLOYMENT_ID ?? null} />
      <FriendDeckView
        deck={deck}
        friend={{ publicId: friend.publicId, displayName: friend.displayName, commander: friend.commander }}
      />
    </>
  );
}
