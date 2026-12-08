import { and, eq, exists, or } from "drizzle-orm";
import { db } from "../../db";
import { cards, scanLabResults, tokens } from "../../db/schema";

/**
 * Names the card a ✗ tap really showed: the player's pick from "What card was it?" goes onto that
 * tap's row as `true_oracle_id`. Only the player's own row, only a ✗ row (a ✓ row's guess is the
 * card), and only a card or token the catalog holds. A token is named by its token oracle id, so the lab scores a token at the oracle level: any printing of the right token is right. A later pick replaces an earlier one. Returns whether a
 * row took it.
 */
export async function labelResult(userId: string, resultId: string, oracleId: string): Promise<boolean> {
  const rows = await labelQuery(userId, resultId, oracleId);
  return rows.length === 1;
}

/** The write itself, apart so its guards can be read off the emitted SQL. */
export function labelQuery(userId: string, resultId: string, oracleId: string) {
  return db
    .update(scanLabResults)
    .set({ trueOracleId: oracleId })
    .where(and(
      eq(scanLabResults.id, resultId),
      eq(scanLabResults.userId, userId),
      eq(scanLabResults.correct, false),
      or(
        exists(db.select({ one: cards.oracleId }).from(cards).where(eq(cards.oracleId, oracleId))),
        exists(db.select({ one: tokens.oracleId }).from(tokens).where(eq(tokens.oracleId, oracleId))),
      ),
    ))
    .returning({ id: scanLabResults.id });
}
