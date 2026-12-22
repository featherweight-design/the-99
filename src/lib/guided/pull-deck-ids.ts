/** One of the player's other decks the guided build may take cards from (Take cards from your decks?, Hugh 2026-12-22). */
export type PullDeck = { id: string; name: string };

/** More decks than a player keeps: the box folds past a handful anyway, and the start re-checks ids against this cap. */
export const PULL_DECKS_MAX = 50;

/** The deck ids a start may take cards from: the client's list, kept to well-formed ids, once each, under the cap. Untrusted
 *  beyond that: a held copy counts free only when every deck holding it is one of these (`poolOwnership`), and claims are only ever
 *  the player's own decks, so an id that is not theirs matches nothing. */
export function pullDeckIds(sent: unknown): string[] {
  if (!Array.isArray(sent)) return [];
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return [...new Set(sent.filter((s): s is string => typeof s === "string" && uuid.test(s)))].slice(0, PULL_DECKS_MAX);
}
