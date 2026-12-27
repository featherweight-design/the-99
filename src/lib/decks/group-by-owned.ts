// By owned: the deck list grouped by what the player can pull for it now. Pure, so the rule is tested apart from the page.
// Handoff `design/design_handoff_the99_by_owned` (R2).
import { recommendationsCopy } from "../copy/recommendations";
import { hardDecks } from "./availability";
import { cardCopies, isBasicLand, type DeckDetailCard } from "./grouping";
import { isSpokenFor } from "./shopping";

/**
 * Held copies L1 (H6): which Spoken for group a card goes in under By role and By owned. One per deck holding it, keyed by
 * that deck; a card more than one deck holds goes in the last group, counted; a card whose holders came back unnamed stays
 * in the plain group, whose clause names no deck.
 */
export function spokenForHome(card: DeckDetailCard): { key: string; deck: string | null; many: number } {
  const named = card.availability ? hardDecks(card.availability) : [];
  if (named.length === 1) return { key: `spoken-for:${named[0].id}`, deck: named[0].name, many: 0 };
  if (named.length > 1) return { key: "spoken-for:many", deck: null, many: named.length };
  return { key: "spoken-for", deck: null, many: 0 };
}

/**
 * A stack the player owns only some of, as the rows By owned draws: the copies this deck can use, the copies another deck
 * holds, and the copies not owned, each at its own count and carrying the whole count as `stack`. Any other card is itself.
 * `free` already has this deck's ask taken out, so what the deck can use is `free + quantity`.
 */
export function splitOwned(card: DeckDetailCard): DeckDetailCard[] {
  const a = card.availability;
  if (!a || card.quantity < 2 || card.proxied || !isSpokenFor(card)) return [card];
  const usable = Math.max(0, a.free + card.quantity);
  const held = Math.min(card.quantity - usable, Math.max(0, a.owned - usable));
  const missing = card.quantity - usable - held;
  if (held === card.quantity) return [card];
  const row = { ...card, stack: card.quantity };
  return [
    ...(usable > 0 ? [{ ...row, quantity: usable, availability: null }] : []),
    ...(held > 0 ? [{ ...row, quantity: held, availability: { ...a, free: -held } }] : []),
    ...(missing > 0 ? [{ ...row, quantity: missing, owned: false, availability: null }] : []),
  ];
}

export type OwnedSection = {
  key: string;
  label: string;
  cards: DeckDetailCard[];
  /** A Spoken for group's count with the deck that holds its cards, as Shopping draws it. */
  clause?: (copies: number) => string;
};

/** Basics are never bought, so they are owned whatever the collection says; a proxy stands in for a card, owned or not. */
function homeOf(card: DeckDetailCard): "owned" | "held" | "missing" | "proxy" {
  if (isBasicLand(card.typeLine)) return "owned";
  if (card.proxied) return "proxy";
  if (!card.owned) return "missing";
  return isSpokenFor(card) ? "held" : "owned";
}

/** By owned's sections in reading order: Owned, Spoken for (one per holding deck, most first), Not owned, Proxies. None empty. */
export function groupByOwned(
  cards: readonly DeckDetailCard[],
  compare: (a: DeckDetailCard, b: DeckDetailCard) => number,
): OwnedSection[] {
  const words = recommendationsCopy.shopping;
  const rows = cards.flatMap(splitOwned).sort(compare);
  const at = (home: ReturnType<typeof homeOf>) => rows.filter((c) => homeOf(c) === home);
  const held = new Map<string, { home: ReturnType<typeof spokenForHome>; cards: DeckDetailCard[]; decks: Set<string> }>();
  for (const card of at("held")) {
    const home = spokenForHome(card);
    const group = held.get(home.key) ?? { home, cards: [], decks: new Set<string>() };
    group.cards.push(card);
    if (card.availability) for (const deck of hardDecks(card.availability)) group.decks.add(deck.id);
    held.set(home.key, group);
  }
  const rank = ({ deck, many }: ReturnType<typeof spokenForHome>) => (deck !== null ? 0 : many === 0 ? 1 : 2);
  const sections: OwnedSection[] = [
    { key: "owned", label: words.ownedGroups.owned, cards: at("owned") },
    ...[...held.values()]
      .sort((a, b) => rank(a.home) - rank(b.home) || cardCopies(b.cards) - cardCopies(a.cards))
      .map(({ home, cards: inGroup, decks }): OwnedSection => ({
        key: home.key,
        label: words.spokenForGroupLabel,
        cards: inGroup,
        clause: (copies) =>
          home.deck !== null
            ? words.spokenForInClause(String(copies), home.deck)
            : home.many > 0
              ? words.spokenForAcrossClause(String(copies), decks.size)
              : words.spokenForGroupClause(String(copies)),
      })),
    { key: "missing", label: words.ownedGroups.missing, cards: at("missing") },
    { key: "proxy", label: words.ownedGroups.proxy, cards: at("proxy") },
  ];
  return sections.filter((s) => s.cards.length > 0);
}
