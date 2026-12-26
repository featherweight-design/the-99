import { and, asc, count, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { cards, commanderStrategies, decks } from "../../db/schema";
import { commanderSlug } from "../edhrec/slug";

/** One of the reader's decks whose commander has strategies, on the strategies page. */
export type Yours = { deckId: string; deck: string; commander: string; art: string; count: number; href: string };

/** At most this many: the box is a way in, not a list of every deck. */
export const MAX_YOURS = 5;

/** Exported so a test can render its SQL. A pair is stored in id order, whichever of the two a deck names first. */
export function yoursQuery(userId: string) {
  return db
    .select({ deckId: decks.id, deck: decks.name, commander: cards.name, art: cards.artCropUri, count: count() })
    .from(decks)
    .innerJoin(cards, eq(cards.oracleId, decks.commanderOracleId))
    .innerJoin(commanderStrategies, sql`(${commanderStrategies.commanderOracleId} = ${decks.commanderOracleId} and ${commanderStrategies.partnerOracleId} is not distinct from ${decks.partnerOracleId})
      or (${commanderStrategies.commanderOracleId} = ${decks.partnerOracleId} and ${commanderStrategies.partnerOracleId} = ${decks.commanderOracleId})`)
    .where(and(eq(decks.userId, userId), isNotNull(cards.artCropUri)))
    .groupBy(decks.id, decks.name, cards.name, cards.artCropUri)
    .orderBy(asc(decks.name), asc(decks.id))
    .limit(MAX_YOURS);
}

export async function loadYours(userId: string): Promise<Yours[]> {
  const rows = await yoursQuery(userId);
  return rows.map((r) => ({ ...r, art: r.art!, href: `/commanders/${commanderSlug(r.commander)}` }));
}
