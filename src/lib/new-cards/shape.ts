import type { Theme } from "../recs/themes";

/**
 * Which deck each new card goes under (handoff C2 and C3). Pure, so every rule here is tested without a database.
 *
 * A card MATCHES a deck when it completes a two-card combo with a card already in it, or when decks with the same commander
 * run it far more often than other decks do (`SYNERGY_MIN`). Our labels never match a card on their own: tried on 25
 * staging decks (Dec 31, 2026), 1 to 3% of what they picked was a card those decks really play, no better than chance. They
 * word the reason instead. Only 8 of 3,654 commanders have no play data, and their decks match on combos alone.
 */
export const SYNERGY_MIN = 0.15;

/** A theme words the reason only when the deck has a few cards of it; below that, the commander's own play figure says more. */
export const THEME_MIN = 3;

export type NewCardReason =
  | { kind: "combo"; with: { id: string; name: string } }
  | { kind: "theme"; theme: Theme | { type: string }; n: number }
  | { kind: "plays" };

export type NewCardFace = { id: string; name: string; image: string | null };
export type NewCardRow = NewCardFace & {
  reason: NewCardReason;
  /** How many of the reader's other decks it also matches. */
  more: number;
  /** On this deck's Maybeboard already. */
  parked: boolean;
};
export type NewCardDeck = { id: string; name: string; commanders: string[]; cards: NewCardRow[] };
export type NewCardLead = { id: string; slug: string; name: string; art: string | null; fit: number };
export type NewCardsRead = {
  /** The new cards in no deck, and how many of them stand out for one. */
  all: number;
  fit: number;
  decks: NewCardDeck[];
  leads: NewCardLead[];
  rest: NewCardFace[];
  /** The reader has a deck, so Find a deck has something to answer with. */
  hasDeck: boolean;
};

/** What changed under a read since it was made: cards a deck has taken, and every `deck:card` now on a Maybeboard. */
export type NewCardsPlaced = { taken: string[]; parked: string[] };

/** The same read with what has been placed since. `keep` holds the cards added on the page itself, whose rows say so. */
export function withPlaced(read: NewCardsRead, placed: NewCardsPlaced, keep: ReadonlySet<string>): NewCardsRead {
  const gone = new Set(placed.taken.filter((id) => !keep.has(id)));
  const parked = new Set(placed.parked);
  const stays = (c: { id: string }) => !gone.has(c.id);
  const matched = read.decks.flatMap((d) => d.cards);
  const lost = new Set([...matched, ...read.leads, ...read.rest].filter((c) => gone.has(c.id)).map((c) => c.id));
  return {
    ...read,
    all: read.all - lost.size,
    fit: read.fit - matched.filter((c) => gone.has(c.id)).length,
    decks: read.decks
      .map((d) => ({ ...d, cards: d.cards.filter(stays).map((c) => ({ ...c, parked: parked.has(`${d.id}:${c.id}`) })) }))
      .filter((d) => d.cards.length > 0),
    leads: read.leads.filter(stays),
    rest: read.rest.filter(stays),
  };
}

export type ShapeCard = NewCardFace & { colors: readonly string[] };
export type ShapeDeck = { id: string; name: string; commanders: string[]; identity: readonly string[] };

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

export function shapeNewCards({ cards, decks, synergy, combos, themeOf, parked, leads }: {
  cards: readonly ShapeCard[];
  decks: readonly ShapeDeck[];
  /** Deck id, then card id: the commander's (or pair's) synergy for the card. */
  synergy: ReadonlyMap<string, ReadonlyMap<string, number>>;
  /** Deck id, then card id: the other piece, already in the deck. */
  combos: ReadonlyMap<string, ReadonlyMap<string, { id: string; name: string }>>;
  themeOf: (cardId: string, deckId: string) => { theme: Theme | { type: string }; n: number } | null;
  /** `deck:card` for each card on a deck's Maybeboard. */
  parked: ReadonlySet<string>;
  leads: readonly NewCardLead[];
}): NewCardsRead {
  const placed = new Map<string, { row: NewCardRow; combo: boolean; synergy: number }[]>();
  const leading = new Set(leads.map((l) => l.id));
  const rest: NewCardFace[] = [];
  let fit = 0;
  for (const card of cards) {
    const matches = decks.flatMap((deck) => {
      if (!card.colors.every((c) => deck.identity.includes(c))) return [];
      const combo = combos.get(deck.id)?.get(card.id) ?? null;
      const s = synergy.get(deck.id)?.get(card.id) ?? 0;
      return combo || s >= SYNERGY_MIN ? [{ deck, combo, synergy: s }] : [];
    });
    // A combo first, then the deck whose commander wants it most, then the name, so the pick never moves between visits.
    matches.sort((a, b) => Number(b.combo !== null) - Number(a.combo !== null) || b.synergy - a.synergy || byName(a.deck, b.deck));
    const best = matches[0];
    const face: NewCardFace = { id: card.id, name: card.name, image: card.image };
    if (!best) {
      // A card that could lead a deck has its place already.
      if (!leading.has(card.id)) rest.push(face);
      continue;
    }
    fit++;
    const theme = best.combo ? null : themeOf(card.id, best.deck.id);
    const reason: NewCardReason = best.combo
      ? { kind: "combo", with: best.combo }
      : theme && theme.n >= THEME_MIN ? { kind: "theme", ...theme } : { kind: "plays" };
    const row = { ...face, reason, more: matches.length - 1, parked: parked.has(`${best.deck.id}:${card.id}`) };
    placed.set(best.deck.id, [...(placed.get(best.deck.id) ?? []), { row, combo: best.combo !== null, synergy: best.synergy }]);
  }
  const groups = decks.flatMap((d): NewCardDeck[] => {
    const rows = placed.get(d.id);
    if (!rows) return [];
    rows.sort((a, b) => Number(b.combo) - Number(a.combo) || b.synergy - a.synergy || byName(a.row, b.row));
    return [{ id: d.id, name: d.name, commanders: d.commanders, cards: rows.map((r) => r.row) }];
  });
  return {
    all: cards.length,
    fit,
    decks: groups.sort((a, b) => b.cards.length - a.cards.length || byName(a, b)),
    leads: [...leads].sort((a, b) => b.fit - a.fit || byName(a, b)),
    rest: rest.sort(byName),
    hasDeck: decks.length > 0,
  };
}
