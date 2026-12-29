/** At most this mana. */
export const PRIZED_MV = 2;
/** Played this widely (EDHREC's rank over every card), so a price that is only scarcity doesn't count. */
const PRIZED_RANK = 1000;
/** The cheapest copy costs at least this much. */
const PRIZED_CENTS = 300;
/** One mana and among the most played cards of all: prized though reprints keep it cheap to buy (Swords to Plowshares). */
const STAPLE_MV = 1;
const STAPLE_RANK = 100;

/**
 * The low-cost spells that do something significant, by oracle id (Hugh, 2026-12-28: "Low cost spells that do something
 * significant are more valuable and, usually, more expensive to buy"). The model kept cutting one from a deck it serves,
 * for serving no named part of the plan, so no cut may take one. What players play and pay is the test, never a list of
 * cards or of what a spell says. Pure.
 */
export function prizedSpells(cards: readonly { oracleId: string; typeLine: string; mv: number | null; rank: number | null; cents: number | null }[]): string[] {
  return cards.filter((c) => {
    if (c.mv === null || c.rank === null || !/\b(?:instant|sorcery)\b/i.test(c.typeLine.split(" // ")[0])) return false;
    return (c.mv <= PRIZED_MV && c.rank <= PRIZED_RANK && (c.cents ?? 0) >= PRIZED_CENTS) || (c.mv <= STAPLE_MV && c.rank <= STAPLE_RANK);
  }).map((c) => c.oracleId);
}
