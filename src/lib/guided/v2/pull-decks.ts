import { and, arrayContained, desc, eq, gt, inArray, ne, notExists, sql } from "drizzle-orm";

import { db } from "../../../db";
import { cards, collectionItems, deckCards, deckLocks, decks, deckVersions } from "../../../db/schema";
import { PULL_DECKS_MAX, type PullDeck } from "../pull-deck-ids";

export type { PullDeck };



/**
 * The player's decks holding at least one card the build could take for these commanders: one the collection owns, legal in
 * Commander, inside their colors, not a basic land and not locked in that deck. A commander is never a deck_cards row, so it never counts. A deck led by this same
 * commander is left out: it is most likely the deck being rebuilt. Most such cards first, so the useful deck leads; then by name.
 */
export async function loadPullDecks(userId: string, commanderIds: readonly string[]): Promise<PullDeck[]> {
  if (commanderIds.length === 0) return [];
  const heads = await db.select({ identity: cards.colorIdentity }).from(cards).where(inArray(cards.oracleId, [...commanderIds]));
  const identity = [...new Set(heads.flatMap((h) => h.identity ?? []))];
  const count = sql<number>`count(*)::int`;
  const rows = await db.select({ id: decks.id, name: decks.name, n: count }).from(decks)
    .innerJoin(deckCards, eq(deckCards.deckId, decks.id))
    .innerJoin(cards, eq(cards.oracleId, deckCards.oracleId))
    .where(and(
      eq(decks.userId, userId),
      // Only a sleeved deck (one with a committed version) holds its copies; a brew's claim is soft, so its cards are spare already.
      sql`exists (select 1 from ${deckVersions} dv where dv.deck_id = ${decks}.id)`,
      ne(decks.commanderOracleId, commanderIds[0]),
      eq(cards.commanderLegal, true),
      identity.length > 0 ? arrayContained(cards.colorIdentity, identity) : sql`${cards.colorIdentity} = '{}'`,
      sql`split_part(${cards.typeLine}, ' // ', 1) !~ '\\yBasic\\y'`,
      // A card the collection holds no copy of is a buy wherever it sits, so a deck of those frees nothing.
      inArray(deckCards.oracleId, db.select({ id: collectionItems.oracleId }).from(collectionItems).where(and(eq(collectionItems.userId, userId), gt(collectionItems.quantity, 0)))),
      notExists(db.select({ one: sql`1` }).from(deckLocks)
        .where(and(eq(deckLocks.deckId, deckCards.deckId), eq(deckLocks.oracleId, deckCards.oracleId), sql`${deckLocks.removedAt} is null`))),
    ))
    .groupBy(decks.id, decks.name)
    .orderBy(desc(count), decks.name)
    .limit(PULL_DECKS_MAX);
  return rows.map((r) => ({ id: r.id, name: r.name }));
}
