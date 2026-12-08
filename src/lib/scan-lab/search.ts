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
/** Rows held back for tokens, so a name that 20 cards share ("Goblin", "Elf") still reaches its tokens. */
const TOKEN_ROWS = 8;

/** The token half of the search, apart so its qualified subquery can be read off the emitted SQL. */
export function tokenSearchQuery(query: string, limit: number) {
  const like = `%${query.trim().replace(/[\\%_]/g, "\\$&")}%`;
  return db
    .select({
      oracleId: tokens.oracleId,
      name: tokens.name,
      power: tokens.power,
      toughness: tokens.toughness,
      colors: tokens.colors,
      imageUri: sql<string | null>`(select tp.image_uri from ${tokenPrintings} tp where tp.token_oracle_id = ${tokens}.oracle_id and tp.image_uri is not null order by tp.set_code, tp.collector_number limit 1)`,
    })
    .from(tokens)
    .where(and(inArray(tokens.layout, [...TOKEN_SCAN_LAYOUTS]), ilike(tokens.name, like)))
    .orderBy(asc(tokens.name), asc(tokens.typeLine), asc(tokens.oracleId))
    .limit(limit);
}

export async function searchLabCards(query: string): Promise<ScanLabCardHit[]> {
  const match = nameSearch(query);
  if (!match) return [];
  // Tokens the scan index can hold, by name (a token a scan guessed has to be nameable), read first so the cards
  // take what they leave of the 20 rows. One row per token, art from its first printing that has an image.
  const toks = await tokenSearchQuery(query, TOKEN_ROWS);
  const rows = await db
    .select({ oracleId: cards.oracleId, name: cards.name, imageUri: cards.imageUri, flavorName: match.flavorHits.flavorName })
    .from(cards)
    .leftJoin(match.flavorHits, eq(match.flavorHits.oracleId, cards.oracleId))
    .where(and(match.where, isGameCardWhere()))
    .orderBy(asc(cards.name))
    .limit(20 - toks.length);
  const found = rows.map((r) => ({ ...r, flavorName: match.shownFlavor(r.name, r.flavorName) }));
  // Dozens of tokens share a name, so each carries its stats and colors: the picker names an oracle id.
  const hits = toks.map((t) => ({
    oracleId: t.oracleId,
    name: [t.name, t.power !== null && t.toughness !== null ? `${t.power}/${t.toughness}` : null, t.colors.join("") || null].filter(Boolean).join(" · "),
    imageUri: t.imageUri,
    flavorName: null,
  }));
  return [...found, ...hits];
}
