/**
 * A price alert's news item: a `price-drop` whose `data.precon` names a deck in place of a card (`precons/price-notice.ts`
 * writes it). Read back here, once, for Home and the push alike. Pure.
 */
import { preconPriceCopy } from "../copy/precon-price";
import { isPriceEdition } from "../precons/price-key";

export type PreconDrop = {
  /** The deck, with its edition when it is not the regular one. */
  name: string;
  alertCents: number;
  toCents: number;
  /** The last price before, null when it was not dearer. */
  fromCents: number | null;
  /** How many were for sale; null where the store gives no count. */
  quantity: number | null;
  /** The product's page at the store the figures are in. */
  url: string;
  /** The deck's `precons.file_name`, null while its list is not out. */
  file: string | null;
};

const count = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

/** The item's deck, or null when the item is a card's drop or is not whole. */
export function preconDrop(data: Record<string, unknown> | undefined): PreconDrop | null {
  const p = data?.precon as Record<string, unknown> | undefined;
  if (typeof p !== "object" || p === null) return null;
  if (typeof p.name !== "string" || !p.name || !isPriceEdition(p.edition) || !count(p.alertCents) || !count(data?.toCents)) return null;
  if (typeof p.url !== "string" || !p.url.startsWith("https://")) return null;
  return {
    name: p.edition === "regular" ? p.name : `${p.name} ${preconPriceCopy.editions[p.edition]}`,
    alertCents: p.alertCents, toCents: data!.toCents as number,
    fromCents: count(data!.fromCents) ? data!.fromCents : null,
    quantity: count(p.quantity) ? p.quantity : null,
    url: p.url, file: typeof p.file === "string" ? p.file : null,
  };
}
