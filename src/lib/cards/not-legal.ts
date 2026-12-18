import { isGameCard } from "./game-card";
import { deckNoticesCopy } from "../copy/notices";

/**
 * Whether a card draws the red `!` "Not legal in Commander" mark (banned mark handoff, B2 and C1): the catalog's
 * `commander_legal` is false AND the card is a game card. The column is one boolean for Scryfall's banned and
 * not_legal together, so the words say "not legal", never "banned". Non-game cardboard (tokens, planes, schemes,
 * front cards) is also `commander_legal = false`, and is never marked: the mark is news only about a real card.
 *
 * Payloads carry the answer as a sparse `notLegal?: true` (`notLegalFlag`), absent when the card is legal, so a
 * list of legal cards puts nothing on the wire.
 */
export function isNotLegal(card: { commanderLegal: boolean; layout: string | null; typeLine: string | null }): boolean {
  // `=== false`, not falsy: a row read without the column (a left join that found no card) is never marked.
  return card.commanderLegal === false && isGameCard(card);
}

/** `{ notLegal: true }` for a marked card and `{}` otherwise, to spread into a payload. */
export function notLegalFlag(card: { commanderLegal: boolean; layout: string | null; typeLine: string | null }): { notLegal?: true } {
  return isNotLegal(card) ? { notLegal: true } : {};
}

/** The clause a composed accessible name gains after the card's name, or "" for a legal card: the glyph is aria-hidden. */
export function notLegalSpoken(notLegal: boolean | undefined): string {
  return notLegal ? `, ${deckNoticesCopy.card.spoken}` : "";
}
