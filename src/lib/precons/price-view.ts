/** A precon's price as the screens draw it. Client-safe: types and pure words only. */
import { formatCents } from "../decks/price";
import type { PriceEdition } from "./price-key";

export type { PriceEdition } from "./price-key";
export type SealedPrice = {
  /** What it costs at the reader's store, null while none is for sale. */
  lowCents: number | null;
  /** How many are for sale; null where the store gives no count (TCGplayer). */
  quantity: number | null;
  /** The store's own price for a deck it has none of (Card Kingdom). */
  listedCents?: number;
  /** What the box's cards cost bought one by one at the store. */
  insideCents?: number | null;
  url: string;
  /** When the store was read, in words ("5h ago"). */
  checked: string;
  /** The last price seen for a deck the store no longer lists. */
  last?: { cents: number; day: string } | null;
  alertCents: number | null;
};
export type EditionPrices = Partial<Record<PriceEdition, SealedPrice>>;
/** By `deckPriceKey`. */
export type DeckPrices = Record<string, EditionPrices>;

/** `$70`, or `$69.50` when there are cents. */
export const dollars = (cents: number) => (cents % 100 === 0 ? `$${cents / 100}` : formatCents(cents));

/** Where the alert's field starts: a tenth under today's price, to the dollar, or the store's own price while it has none. */
export const suggested = (low: number | null, listed?: number) =>
  low === null ? (listed === undefined ? "" : String(Math.ceil(listed / 100))) : String(Math.max(1, Math.floor((low * 0.9) / 100)));

/** The alert's figure as typed, in cents; 0 when it is not a price. */
export const typedCents = (draft: string): number => {
  const plain = draft.trim().replace(/^\$\s*/, "");
  return /^(\d{1,5}|\d{1,2},\d{3})(\.\d{0,2})?$/.test(plain) ? Math.round(Number(plain.replace(",", "")) * 100) : 0;
};

/** A wishlist row: one alert, with the price it watches. */
export type PreconAlertRow = { key: string; edition: PriceEdition; deck: string; image: string | null; colorIdentity: string[] | null; price: SealedPrice };

export type SaveAlertResult = { ok: true } | { ok: false; reason: "off" | "invalid" } | { ok: false; reason: "already"; lowCents: number };
