// The rules page's "N of your decks moved" box (rules history R2, P4): the reader's decks whose bracket range moved when
// the Dec 14, 2026 rules shipped (bracket-rules version 2), from `bracket_rules_moves`. The old range is the bracket_rules_dec26 migration's
// snapshot, the new one the one-time re-read's (`pnpm db:backfill:rules-moves`); a deck the re-read has not reached, or
// could not read, has no new range and is left out rather than guessed at. Until the re-read has reached any of the
// reader's decks there is no answer at all, and the box is left off rather than drawn as "none moved".

import { and, eq } from "drizzle-orm";
import { db } from "../../db";
import { bracketRulesMoves, cards, decks } from "../../db/schema";
import type { Bracket } from "../bracket/types";

/** The rules version the box answers for: the Dec 14, 2026 brackets post. */
export const RULES_MOVES_VERSION = 2;

export type RulesMoveRow = { id: string; name: string; art: string | null; from: number[]; to: number[] | null };
export type RulesMove = { id: string; name: string; art: string | null; from: Bracket[]; to: Bracket[] };

/** A stored range as the page draws it, or null for a shape no writer produces (the table's own check is on
 *  `deck_profiles`, not here): one or two brackets, 1 to 5, ascending. */
export function rangeOf(permits: readonly number[] | null): Bracket[] | null {
  if (!permits || permits.length < 1 || permits.length > 2) return null;
  if (!permits.every((b) => Number.isInteger(b) && b >= 1 && b <= 5)) return null;
  const sorted = [...permits].sort((a, b) => a - b);
  if (sorted.length === 2 && sorted[0] === sorted[1]) return null;
  return sorted as Bracket[];
}

/** The rows whose two ranges differ, by deck name. Pure, for the test. */
export function movedDecks(rows: readonly RulesMoveRow[]): RulesMove[] {
  const out: RulesMove[] = [];
  for (const r of rows) {
    const from = rangeOf(r.from);
    const to = rangeOf(r.to);
    if (!from || !to || from.join(",") === to.join(",")) continue;
    out.push({ id: r.id, name: r.name, art: r.art, from, to });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** The reader's moved decks, or undefined while the re-read has recorded no new range for any of them (or there is
 *  nothing snapshotted to answer for). One indexed read; the deck's own name and its commander's art as Decks draws it. */
export async function readRulesMoves(userId: string): Promise<RulesMove[] | undefined> {
  const rows = await db
    .select({
      id: bracketRulesMoves.deckId,
      name: decks.name,
      art: cards.artCropUri,
      from: bracketRulesMoves.fromPermits,
      to: bracketRulesMoves.toPermits,
    })
    .from(bracketRulesMoves)
    // The deck's owner, not only the row's: a deck that changed hands since the snapshot is not this reader's to list.
    .innerJoin(decks, and(eq(decks.id, bracketRulesMoves.deckId), eq(decks.userId, userId)))
    .leftJoin(cards, eq(cards.oracleId, decks.commanderOracleId))
    .where(and(
      eq(bracketRulesMoves.userId, userId),
      eq(bracketRulesMoves.rulesVersion, RULES_MOVES_VERSION),
    ));
  return rows.some((r) => r.to !== null) ? movedDecks(rows) : undefined;
}
