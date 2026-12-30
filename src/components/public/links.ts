/**
 * Every address the public pages link to, in one place. Plain strings: a public page's exits are plain `<a>` links (plan,
 * follow-up B's facts), and nothing here reads a visitor.
 */

/** Scryfall's search, the top bar's hand-off where a search box would be (README call 5). */
export const SCRYFALL_SEARCH = "https://scryfall.com/search";

/** One printing on Scryfall: both fields are the catalog's own (`PublicPrinting`). */
export function scryfallPrintingUrl(setCode: string, collectorNumber: string): string {
  return `https://scryfall.com/card/${encodeURIComponent(setCode.toLowerCase())}/${encodeURIComponent(collectorNumber)}`;
}

/** Every printing of a card on Scryfall, by its exact name: where `More on Scryfall` goes once the chips hit their cap. */
export function scryfallPrintsUrl(name: string): string {
  return `https://scryfall.com/search?unique=prints&q=${encodeURIComponent(`!"${name}"`)}`;
}

/**
 * One artist's work on Scryfall, every artwork once (`unique=art`): where *Art by* goes (Card of the week C1; Hugh,
 * 2026-12-18, over an in-app artist search, which is signed-in only). One artist's name, quoted; a `"` in it is dropped,
 * since Scryfall's quoted search cannot hold one.
 */
export function scryfallArtistUrl(artist: string): string {
  return `https://scryfall.com/search?unique=art&q=${encodeURIComponent(`a:"${artist.replaceAll('"', "")}"`)}`;
}

/**
 * The card's own Scryfall page, for `Rulings, prices and every printing on Scryfall`: the page of the card's own printing
 * (its `scryfall_id`) when the read holds it, else the exact-name search.
 */
export function scryfallCardUrl(name: string, representative: { setCode: string; collectorNumber: string } | undefined): string {
  return representative ? scryfallPrintingUrl(representative.setCode, representative.collectorNumber) : `https://scryfall.com/search?q=${encodeURIComponent(`!"${name}"`)}`;
}

/** The public pages' own addresses. */
export const cardPagePath = (slug: string) => `/card/${slug}`;
export const commanderPagePath = (slug: string) => `/commander/${slug}`;

/** The in-app sign-in (`app/sign-in`), a plain link: nothing here imports the auth library. Clerk's `signInUrl` too. */
export const SIGN_IN_PATH = "/sign-in";
/** The sign-up page (`app/sign-up`), Clerk's `signUpUrl`. */
export const SIGN_UP_PATH = "/sign-up";

/** The landing page, for a stranger who wants to see more. */
export const LANDING_PATH = "/";
/** The landing's parameter for the shop or community code a visitor came from (`/?invite=<CODE>`). The route checks the code before the page uses it. */
export const INVITE_PARAM = "invite";
/** The landing for a visitor holding a shop or community code: its Sign up leads back to that code's page. */
export const invitedLandingPath = (code: string) => `${LANDING_PATH}?${INVITE_PARAM}=${encodeURIComponent(code)}`;
/** A shop or community code's own page. */
export const joinPagePath = (code: string) => `/join/${code}`;
/** The signed-out block's id: where the top bar's `Join` jumps. */
export const JOIN_ANCHOR = "join";
