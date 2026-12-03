// Outbound links to Mana Pool. Both call sites are client components, so
// nothing here may reach for `Buffer` — the client bundle has no Node globals.

export const MANAPOOL_ADD_DECK_URL = "https://manapool.com/add-deck";
export const MANAPOOL_CARDS_URL = "https://manapool.com/cards";

/** Keyed by the oracle card name, never the printing on screen: the target is
 *  Mana Pool's all-printings grid, so the user picks the printing there.
 *
 *  A wishlist entry that names a printing links here too. Measured 2026-11-22 in a browser: Mana Pool has no page for
 *  one printing, and its `add-deck` cart, given `1 Sol Ring [C21] 263`, opens on the "Any Printing" tab with the
 *  exact printing one press away on "Exact" (`Exact: (1/1 in stock)`, `(0/1 in stock)` for a printing it does not
 *  stock). A printing-specific link would still not buy that printing on landing, so the name link stays. */
export function manapoolCardUrl(name: string): string {
  return `${MANAPOOL_CARDS_URL}?q=${encodeURIComponent(name)}`;
}

/**
 * One line of a Mana Pool decklist. A CARD line is name and quantity only: the player picks the
 * printing on Mana Pool. A TOKEN line may name its printing, because a token's name is not an
 * identity (`Ninja`, `Spirit`, `Timeless Witness` and `Treasure` are each also a real card's name)
 * and the printing is what says which object is meant. Mana Pool's own format is
 * `4 Plains [M20] 261`; measured 2026-10-11 in a browser, one link may mix name-only lines and
 * `[SET] number` lines, and a line it cannot place is shown as `Card not found`.
 */
export type ManapoolLine = {
  name: string;
  quantity: number;
  printing?: { setCode: string; collectorNumber: string };
};

export function manapoolDeckText(cards: ManapoolLine[]): string {
  return cards
    .map((c) => (c.printing
      ? `${c.quantity} ${c.name} [${c.printing.setCode.toUpperCase()}] ${c.printing.collectorNumber}`
      : `${c.quantity} ${c.name}`))
    .join("\n");
}

function base64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** Null for an empty list — the link is absent, not disabled. */
export function manapoolAddDeckUrl(cards: ManapoolLine[]): string | null {
  if (cards.length === 0) return null;
  return `${MANAPOOL_ADD_DECK_URL}?deck=${encodeURIComponent(base64Utf8(manapoolDeckText(cards)))}`;
}

/**
 * The longest add-deck URL a part may be. Measured 2026-10-11 against Mana Pool by padding a real
 * payload: 32,099 characters answered 200 and 40,115 answered 414 URI Too Long, so the ceiling is
 * somewhere between. 32,000 keeps every part under the largest length proved to work. About 27.7
 * characters per line puts a single part near 1,150 lines; Hugh's staging cart is 291 (8,051).
 */
export const MANAPOOL_URL_MAX = 32_000;

/**
 * One cart as many add-deck URLs as it takes, each at most `max` characters (Hugh, 2026-10-11:
 * a cart over the limit splits into several links, `part 1 of 2`). Lines keep their order and a
 * line is never split across parts, so a card with several copies lands whole in one part.
 *
 * Each part carries the number of lines it sends (`checkout.sends`). Empty for an empty list, as `manapoolAddDeckUrl` is null for one. A single line too long to fit
 * any part on its own (a card name of thousands of characters, which no card has) is a refusal:
 * this throws rather than emitting a URL Mana Pool would answer with a 414.
 */
export function manapoolAddDeckUrls(
  cards: ManapoolLine[],
  max: number = MANAPOOL_URL_MAX,
): { href: string; lineCount: number }[] {
  const parts: { href: string; lineCount: number }[] = [];
  let current: ManapoolLine[] = [];
  let currentUrl: string | null = null;
  for (const card of cards) {
    const trial = manapoolAddDeckUrl([...current, card])!;
    if (trial.length <= max) {
      current.push(card);
      currentUrl = trial;
      continue;
    }
    if (currentUrl === null) {
      throw new Error(`one Mana Pool line is longer than a whole link may be (${trial.length} > ${max})`);
    }
    parts.push({ href: currentUrl, lineCount: current.length });
    current = [card];
    currentUrl = manapoolAddDeckUrl(current)!;
    if (currentUrl.length > max) {
      throw new Error(`one Mana Pool line is longer than a whole link may be (${currentUrl.length} > ${max})`);
    }
  }
  if (currentUrl !== null) parts.push({ href: currentUrl, lineCount: current.length });
  return parts;
}

/** The most cards one Mana Pool cart takes (Hugh, 2026-12-02: a send over 99 splits into carts of 99). */
export const MANAPOOL_CART_CARDS = 99;

/**
 * A list as one add-deck link per cart, each holding at most `limit` cards (summed quantities).
 * Lines keep their order and a line is never split, so a line whose quantity alone passes the
 * limit gets a cart of its own. The URL-length ceiling is not a concern at 99 lines (about 2.8K
 * characters), so this does not chain through `manapoolAddDeckUrls`. Empty for an empty list.
 */
export function manapoolCartUrls(
  cards: ManapoolLine[],
  limit: number = MANAPOOL_CART_CARDS,
): { href: string; cardCount: number }[] {
  const carts: ManapoolLine[][] = [];
  let current: ManapoolLine[] = [];
  let held = 0;
  for (const card of cards) {
    if (current.length > 0 && held + card.quantity > limit) {
      carts.push(current);
      current = [];
      held = 0;
    }
    current.push(card);
    held += card.quantity;
  }
  if (current.length > 0) carts.push(current);
  return carts.map((lines) => ({
    href: manapoolAddDeckUrl(lines)!,
    cardCount: lines.reduce((sum, c) => sum + c.quantity, 0),
  }));
}
