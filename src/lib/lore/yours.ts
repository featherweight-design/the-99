import { and, asc, eq, sql, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { collectionItems, deckCards, decks, printings } from "../../db/schema";

/**
 * A signed-in reader's own lines on a Card of the week piece (Lore handoff A3, readiness clarifications 7 and 11): how
 * many of the card they own and which of their decks run it, and how many of their cards the same artist painted. Only
 * ever the session's reader (the route passes `auth()`'s id); nothing here reads another player.
 */
export type LoreYours = { copies: number; decks: string[]; artistCards: number };

/** The reader's decks that run the card: as commander, partner or in the list. Correlated subquery aliased and qualified. */
export function decksWithCardWhere(userId: string, oracleId: string): SQL | undefined {
  return and(
    eq(decks.userId, userId),
    sql`(${decks}.commander_oracle_id = ${oracleId} or ${decks}.partner_oracle_id = ${oracleId}
      or exists (select 1 from ${deckCards} ldc where ldc.deck_id = ${decks}.id and ldc.oracle_id = ${oracleId}))`,
  );
}

/**
 * Cards in the collection whose known printing shares an artist with the piece's printing (clarification 11). A row
 * with no exact printing does not count, so the figure can under-claim; it never over-claims.
 */
export function artistCardsQuery(userId: string, artistIds: string[]): SQL {
  return sql`select count(distinct ci.oracle_id)::int as n
    from ${collectionItems} ci
    join ${printings} pr on pr.scryfall_id = ci.scryfall_id
    where ci.user_id = ${userId} and ci.quantity > 0 and pr.artist_ids && ${sql.param(artistIds)}::uuid[]`;
}

/** Null when the printing is not in the catalog. */
export async function readLoreYours(userId: string, scryfallId: string): Promise<LoreYours | null> {
  const [printing] = await db
    .select({ oracleId: printings.oracleId, artistIds: printings.artistIds })
    .from(printings)
    .where(eq(printings.scryfallId, scryfallId))
    .limit(1);
  if (!printing) return null;
  const artistIds = printing.artistIds ?? [];
  const [[owned], deckRows, artist] = await Promise.all([
    db
      .select({ n: sql<number>`coalesce(sum(${collectionItems.quantity}), 0)::int` })
      .from(collectionItems)
      .where(and(eq(collectionItems.userId, userId), eq(collectionItems.oracleId, printing.oracleId))),
    db.select({ name: decks.name }).from(decks).where(decksWithCardWhere(userId, printing.oracleId)).orderBy(asc(decks.name)),
    artistIds.length > 0 ? db.execute<{ n: number }>(artistCardsQuery(userId, artistIds)) : Promise.resolve(null),
  ]);
  return { copies: owned?.n ?? 0, decks: deckRows.map((d) => d.name), artistCards: artist?.rows[0]?.n ?? 0 };
}
