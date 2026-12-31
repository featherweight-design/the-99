/**
 * What ties a sealed product at a store to a precon (docs/agents/catalog-prices-precons.md, "Precon prices"). No store
 * names our deck files, and an announced deck has none yet, so a deck is its set and its folded name: the same key before
 * and after its list is out, which is what lets a price alert set early carry over. Pure and client-safe.
 */
export const PRICE_EDITIONS = ["regular", "premium", "collector"] as const;
export type PriceEdition = (typeof PRICE_EDITIONS)[number];
export const isPriceEdition = (v: unknown): v is PriceEdition => typeof v === "string" && (PRICE_EDITIONS as readonly string[]).includes(v);

const COLLECTOR = /collector['’]?s edition/i;
const PREMIUM = /premium edition/i;

/** The edition a name says it is: a listed deck's and a store's product's alike. */
export const editionOf = (name: string): PriceEdition => (COLLECTOR.test(name) ? "collector" : PREMIUM.test(name) ? "premium" : "regular");

/** A name with its edition, any bracketed note ("(FINAL FANTASY X)", "[Set of 2]"), case, accents and punctuation taken out. */
export const foldDeckName = (name: string): string =>
  name.replace(COLLECTOR, " ").replace(PREMIUM, " ").replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/æ/g, "ae").replace(/œ/g, "oe").replace(/&/g, "and").replace(/[^a-z0-9]+/g, "");

export const deckPriceKey = (setCode: string, name: string): string => `${setCode.toUpperCase()}:${foldDeckName(name)}`;

/** The shape `deckPriceKey` writes: what an action accepts from the browser. */
export const isDeckPriceKey = (v: unknown): v is string => typeof v === "string" && v.length <= 120 && /^[A-Z0-9]{2,8}:[a-z0-9]+$/.test(v);

/** A deck we know of: a listed precon, or one an announced set's post names. */
export type KnownDeck = { setCode: string; name: string };

/** What a store sells beside the deck itself: several decks at once, a kit, a deck with less in its box, a dearer printing, an anthology. */
const NOT_THE_DECK = /\b(set of|case|display|kit|pack|game edition|foil edition|minimal packaging|booster|bundle|anthology)\b/i;

/** Anthologies sold their decks four to a box, so one deck of theirs is never a product. Their names repeat older decks'. */
const ONE_BOX_SETS = new Set(["CMA", "CM2"]);

/** The known decks by folded name, longest first, so "Limit Break" never answers for a longer name ending in it. */
export function deckIndex(decks: readonly KnownDeck[]): { fold: string; key: string; setCode: string }[] {
  const seen = new Map<string, { fold: string; key: string; setCode: string }>();
  for (const d of decks) {
    const setCode = d.setCode.toUpperCase();
    const fold = foldDeckName(d.name);
    if (!fold || ONE_BOX_SETS.has(setCode)) continue;
    seen.set(`${setCode}:${fold}`, { fold, key: `${setCode}:${fold}`, setCode });
  }
  return [...seen.values()].sort((a, b) => b.fold.length - a.fold.length);
}

/**
 * The deck and edition a sealed product is, from its name, or null when it is not one precon we know. Every store puts the
 * deck's name last once the edition and a closing "Commander Deck" are off: "… Commander Deck Doom Prevails Collector's
 * Edition" (Mana Pool), "… Collector's Edition Commander Deck - Doom Prevails" (Card Kingdom), "Commander 2013 - Power
 * Hungry Deck" (TCGplayer). `setCode` narrows to one set where the store names it; without it, a name two sets share is
 * refused rather than guessed.
 */
export function matchSealedDeck(product: string, index: ReturnType<typeof deckIndex>, setCode?: string | null): { key: string; edition: PriceEdition } | null {
  if (NOT_THE_DECK.test(product)) return null;
  const whole = foldDeckName(product);
  const name = whole.replace(/(commander)?deck$/, "");
  const set = setCode?.toUpperCase();
  const hits = index.filter((d) => (!set || d.setCode === set) && (name.endsWith(d.fold) || whole.endsWith(d.fold)));
  if (hits.length === 0 || (hits.length > 1 && hits[1].fold === hits[0].fold)) return null;
  return { key: hits[0].key, edition: editionOf(product) };
}
