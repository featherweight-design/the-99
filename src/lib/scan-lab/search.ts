import { and, asc, eq, ilike, inArray, sql } from "drizzle-orm";
import { db } from "../../db";
import { cards, tokenPrintings, tokens } from "../../db/schema";
import { TOKEN_SCAN_LAYOUTS } from "../cards/game-card";
import { isGameCardWhere } from "../cards/game-card-where";
import { nameSearch } from "../cards/name-search";

export type ScanLabCardHit = { oracleId: string; name: string; flavorName: string | null; imageUri: string | null };

/**
 * The lab's "What card was it?" search: every game card whose name, or Secret Lair name, matches,
 * with its art. The Add cards sheet's matching (`nameSearch`), without its owned counts: the lab
 * names a card, not a holding, so it never reads the collection.
 */
export async function searchLabCards(query: string): Promise<ScanLabCardHit[]> {
  const match = nameSearch(query);
  if (!match) return [];
  const rows = await db
    .select({ oracleId: cards.oracleId, name: cards.name, imageUri: cards.imageUri, flavorName: match.flavorHits.flavorName })
    .from(cards)
    .leftJoin(match.flavorHits, eq(match.flavorHits.oracleId, cards.oracleId))
    .where(and(match.where, isGameCardWhere()))
    .orderBy(asc(cards.name))
    .limit(20);
  const found = rows.map((r) => ({ ...r, flavorName: match.shownFlavor(r.name, r.flavorName) }));
  // Then the tokens the scan index can hold, by name: a token a scan guessed has to be nameable. One row per token,
  // art from its first printing that has an image.
  const room = 20 - found.length;
  if (room <= 0) return found;
  const like = `%${query.trim().replace(/[\\%_]/g, "\\$&")}%`;
  const toks = await db
    .select({
      oracleId: tokens.oracleId,
      name: tokens.name,
      imageUri: sql<string | null>`(select tp.image_uri from ${tokenPrintings} tp where tp.token_oracle_id = ${tokens}.oracle_id and tp.image_uri is not null order by tp.set_code, tp.collector_number limit 1)`,
    })
    .from(tokens)
    .where(and(inArray(tokens.layout, [...TOKEN_SCAN_LAYOUTS]), ilike(tokens.name, like)))
    .orderBy(asc(tokens.name), asc(tokens.typeLine), asc(tokens.oracleId))
    .limit(room);
  return [...found, ...toks.map((t) => ({ ...t, flavorName: null }))];
}
