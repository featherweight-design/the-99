/**
 * The owner's write of a deck's public link (handoff `design_handoff_the99_public_deck_link` L3, L5, L11). A stranger's
 * read is `loadPublicDeck` (`src/lib/social/public-deck.ts`); nothing here reads for anyone but the owner.
 */
import { and, eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { deckPublicTokensRetired, decks } from "../../db/schema";
import { isUniqueViolation } from "../db-error";

export type PublicLinkWrite = "ok" | "missing" | "taken";

type Tx = Pick<typeof db, "select" | "update">;

/** Thrown inside the transaction to roll it back when the token turns out to be retired after the UPDATE. */
class RetiredToken extends Error {}

/**
 * Sets (a token) or ends (null) the link on the owner's own deck, in one transaction:
 *
 * 1. the deck's row, the owner's own, locked, with the token it holds now;
 * 2. a NEW token that was ever live (`deck_public_tokens_retired`) is refused as `taken`, and so is one another deck
 *    holds now (the unique index);
 * 3. the UPDATE, only on a change: a repeat press writes nothing and fires no stamp trigger. The token it held is retired
 *    by the `decks_public_token_retire` trigger in the same statement (migration 0302), as a deleted deck's is;
 * 4. a new token is looked up in the retired table AGAIN after the UPDATE. The UPDATE waits on the unique index while
 *    another deck that holds the token is ending it, so the second look (a new statement under READ COMMITTED) sees that
 *    end once it commits, and the write rolls back as `taken`. An ended link is never live again on another deck.
 *
 * Leaves `last_edited_at` alone: sharing is not an edit. `missing`: no deck of this owner's has that id. Selecting a deck
 * that already has a link with a new token replaces it, and the old link ends: only the latest press's token stands.
 */
export async function setDeckPublicToken(userId: string, deckId: string, token: string | null): Promise<PublicLinkWrite> {
  try {
    return await db.transaction(async (tx) => {
      const [deck] = await tx.select({ publicToken: decks.publicToken }).from(decks)
        .where(and(eq(decks.id, deckId), eq(decks.userId, userId))).for("update");
      if (!deck) return "missing";
      if (deck.publicToken === token) return "ok";
      if (token !== null && (await isRetired(tx, token))) return "taken";
      await publicTokenUpdate(userId, deckId, token, tx);
      if (token !== null && (await isRetired(tx, token))) throw new RetiredToken();
      return "ok";
    });
  } catch (error) {
    // Another deck holds the token now (the unique index refused it), or it was ended while this write waited: either
    // way the transaction rolled back whole.
    if (error instanceof RetiredToken || isUniqueViolation(error)) return "taken";
    throw error;
  }
}

async function isRetired(tx: Tx, token: string): Promise<boolean> {
  const [row] = await tx.select({ token: deckPublicTokensRetired.token }).from(deckPublicTokensRetired).where(eq(deckPublicTokensRetired.token, token));
  return row !== undefined;
}

/** The one UPDATE `setDeckPublicToken` issues, apart so a test can render its SQL: the token alone, the owner, only a change. */
export function publicTokenUpdate(userId: string, deckId: string, token: string | null, q: Tx = db) {
  return q.update(decks).set({ publicToken: token })
    .where(and(eq(decks.id, deckId), eq(decks.userId, userId), sql`${decks.publicToken} is distinct from ${token}`));
}
