import { eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { cardRulings } from "../../db/schema";
import type { CardRuling } from "../scryfall/rulings";

/**
 * One card's rulings, newest day first. Empty only when Wizards has published none: a card with none has no row, and
 * neither has any card before the daily job's first run, so an empty table answers null (not known).
 */
export async function loadRulings(oracleId: string): Promise<CardRuling[] | null> {
  const [row] = await db.select({ rulings: cardRulings.rulings }).from(cardRulings).where(eq(cardRulings.oracleId, oracleId));
  if (row) return row.rulings;
  const { rows } = await db.execute<{ loaded: boolean }>(sql`select exists (select 1 from ${cardRulings}) as loaded`);
  return rows[0]?.loaded === true ? [] : null;
}
