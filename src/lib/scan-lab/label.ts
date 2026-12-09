import { and, eq, exists, isNotNull, or, sql } from "drizzle-orm";
import { db } from "../../db";
import { cards, scanLabResults, tokens } from "../../db/schema";

/**
 * Names the card a ✗ tap really showed: the player's pick from "What card was it?" goes onto that
 * tap's row as `true_oracle_id`. Only the player's own row, only a ✗ row (a ✓ row's guess is the
 * card), and only a card or token the catalog holds. A token is named by its token oracle id, so any printing of the
 * right token is right. Dozens of tokens share a name (every Insect, Elemental, Spider), and the picker can only name
 * one of them, so a pick that is a token of the same NAME and TYPE LINE as the guess re-grades the row right
 * (`correct` flips to true; the stored guess and true ids stay as they are). Name alone would let an artifact creature
 * stand for a plain one. A later pick replaces an earlier one, and re-grades with it. Returns whether a row took it.
 */
export async function labelResult(userId: string, resultId: string, oracleId: string): Promise<boolean> {
  const rows = await labelQuery(userId, resultId, oracleId);
  return rows.length === 1;
}

/** The write itself, apart so its guards can be read off the emitted SQL. */
export function labelQuery(userId: string, resultId: string, oracleId: string) {
  return db
    .update(scanLabResults)
    .set({ trueOracleId: oracleId, correct: sameTokenKind(oracleId) })
    .where(and(
      eq(scanLabResults.id, resultId),
      eq(scanLabResults.userId, userId),
      // a ✗ row, or one an earlier pick already named (a same-kind pick re-graded it right; a later pick must still replace it)
      or(eq(scanLabResults.correct, false), isNotNull(scanLabResults.trueOracleId)),
      or(
        exists(db.select({ one: cards.oracleId }).from(cards).where(eq(cards.oracleId, oracleId))),
        exists(db.select({ one: tokens.oracleId }).from(tokens).where(eq(tokens.oracleId, oracleId))),
      ),
    ))
    .returning({ id: scanLabResults.id });
}

/** True when the row's guess is a token with the same name and type line as the picked token. */
function sameTokenKind(oracleId: string) {
  return sql<boolean>`exists (select 1 from ${tokens} g join ${tokens} t on t.name = g.name and t.type_line = g.type_line where g.oracle_id = scan_lab_results.guess_oracle_id and t.oracle_id = ${oracleId})`;
}
