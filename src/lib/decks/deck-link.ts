// What a pasted deck address is, decided before any request: only an Archidekt deck's own page is ever asked for.

export type DeckLink = { kind: "archidekt"; deckId: string } | { kind: "moxfield" } | { kind: "other" };

/** `archidekt.com/decks/123456`, with or without the scheme, `www.`, the name after the number, or a query. */
export function readDeckLink(text: string): DeckLink {
  const t = text.trim();
  const deck = /^(?:https?:\/\/)?(?:www\.)?archidekt\.com\/decks\/(\d{1,12})(?:[/?#]\S*)?$/i.exec(t);
  if (deck) return { kind: "archidekt", deckId: deck[1] };
  if (/^(?:https?:\/\/)?(?:www\.)?moxfield\.com(?:[/?#]\S*)?$/i.test(t)) return { kind: "moxfield" };
  return { kind: "other" };
}
