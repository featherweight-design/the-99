/**
 * Held copies P1 (R2): the to-do card's Pull these row. The ONE other deck holding 3 or more of this list's spoken-for
 * cards. Pure, so the rule is tested apart from the page.
 *
 * A card counts when that deck is its only holder and the pull could take it from there (a senior sleeved claim on a card
 * the draft adds over its version), or when that deck keeps it as locked or as its commander: counted, never pulled (P2).
 * A deck with nothing it could give up gets no row. Ties go to the dearer set. The rest stay on the spoken-for row, named
 * when one card is left, as the shipped row names a lone card.
 */
import { availabilityState, hardDecks } from "../cards/availability";
import { formatCents, summarisePrices } from "../cards/price-fact";
import { gotItNeed } from "./got-it-preset";
import type { DraftState } from "./draft-shape";
import type { DeckDetailCard } from "./grouping";

/** Hugh's threshold (R2 Q1): one deck must hold this many of the list's spoken-for cards. */
export const HELD_ROW_MIN = 3;

export type HeldRow = {
  deck: { id: string; name: string };
  /** Every card of the list that deck holds, the title's figure. */
  count: number;
  /** The ones the press asks to pull. */
  pull: string[];
  /** What second copies of the counted cards would cost, formatted; null when none is priced. */
  buy: string | null;
  /** The spoken-for row's figure under this one. */
  rest: number;
  restCard: { name: string; deckCount: number; ownedQty: number } | null;
};

type Card = Pick<DeckDetailCard, "oracleId" | "name" | "quantity" | "availability" | "price">;

export function heldRow(
  cards: readonly Card[],
  draft: Pick<DraftState, "version" | "adds"> | null,
  newestAsOf: Date | null,
): HeldRow | null {
  // A brew's whole list is additions; a deck whose draft is not read offers nothing to pull (the server would refuse
  // every card as not waiting).
  if (draft === null) return null;
  const adds = draft.version === null ? null : new Set(draft.adds.map((a) => a.oracleId));
  const by = new Map<string, { deck: { id: string; name: string }; cards: Card[]; pull: string[] }>();
  for (const card of cards) {
    const a = card.availability;
    if (!a || availabilityState(a, { selfExcluded: true }) !== "over") continue;
    const named = hardDecks(a);
    if (named.length !== 1) continue;
    const claim = a.claims.find((c) => c.id === named[0].id);
    if (!claim) continue;
    const kept = claim.locked === true || claim.commander;
    const pullable = claim.mature && claim.senior && (adds === null || adds.has(card.oracleId));
    if (!kept && !pullable) continue;
    const g = by.get(claim.id) ?? { deck: named[0], cards: [], pull: [] };
    g.cards.push(card);
    if (!kept) g.pull.push(card.oracleId);
    by.set(claim.id, g);
  }
  // Second copies of what the deck is short, never of copies it already has (`gotItNeed`).
  const price = (g: { cards: Card[] }) =>
    summarisePrices(g.cards.map((c) => ({ ...c, quantity: gotItNeed({ ...c, owned: true }) })), newestAsOf);
  const cents = (g: { cards: Card[] }) => price(g).totalCents;
  const top = [...by.values()]
    .filter((g) => g.cards.length >= HELD_ROW_MIN && g.pull.length > 0)
    .sort((x, y) => y.cards.length - x.cards.length || cents(y) - cents(x))[0];
  if (!top) return null;
  const priced = price(top);
  const inRow = new Set(top.cards.map((c) => c.oracleId));
  let restCard: HeldRow["restCard"] = null;
  let rest = 0;
  for (const card of cards) {
    const a = card.availability;
    if (!a || inRow.has(card.oracleId) || availabilityState(a, { selfExcluded: true }) !== "over") continue;
    rest++;
    const named = hardDecks(a);
    restCard = named.length > 0 ? { name: card.name, deckCount: named.length, ownedQty: a.owned } : null;
  }
  return {
    deck: top.deck,
    count: top.cards.length,
    pull: top.pull,
    buy: priced.pricedCopies > 0 ? formatCents(priced.totalCents) : null,
    rest,
    restCard: rest === 1 ? restCard : null,
  };
}
