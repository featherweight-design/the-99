/** How far back "new" reaches on Decks for your new cards (handoff C1). Client-safe: the page, its loading shape and the picker read it. */
export const RANGES = ["last", "7", "30", "90"] as const;
export type Range = (typeof RANGES)[number];

/** The page's own default, and what the line above the Collection list counts (READINESS 2). */
export const DEFAULT_RANGE: Range = "30";

/** The address's `?added=`. */
export const RANGE_PARAM = "added";

export const isRange = (v: unknown): v is Range => (RANGES as readonly unknown[]).includes(v);

export function parseRange(raw: string | string[] | null | undefined): Range {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return isRange(v) ? v : DEFAULT_RANGE;
}

export const NEW_CARDS_PATH = "/collection/new-cards";
export const newCardsHref = (range: Range) => (range === DEFAULT_RANGE ? NEW_CARDS_PATH : `${NEW_CARDS_PATH}?${RANGE_PARAM}=${range}`);
