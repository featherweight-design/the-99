// What a Collection tile or row says about foil (foil handoff F1 to F3): the card-wide rule, read off the list payload (card details reads the same rule off `BrowseCard.printings`).
// A mark shows when ANY copy, in any printing, is foil or etched (the Foil quick chip's own test). When every copy is
// foil the glint stands alone; when only some are, it carries the count. The film over the art is a separate rule
// and does not read this: the Collection and card details read `heldFoilFinish` (any foil copy), a deck's surfaces `soleFoilFinish`.
import type { BrowseListCard, Finish, FoilFinish } from "./browse";

export type FoilTally = {
  /** Etched when every foil copy held is etched, else foil: one glint, words say which. */
  finish: FoilFinish;
  /** Present only when some, not all, of the copies are foil. */
  part?: { n: number; of: number };
};

/** A Collection list card or a deck line: what the tally reads, with `imageUri` as optional as a hand-built deck card makes it. */
type TallyCard = Pick<BrowseListCard, "quantity" | "foil" | "foilCopies" | "foilEtched"> & { imageUri?: string | null };

/**
 * The card-wide counts a tally reads, summed over every printing held (F1): foil-or-etched copies, and how many of those
 * are etched. A key is absent at 0, so a card with no foil puts nothing on the wire. The one place the card-wide sum is taken (`printing-region.tsx` counts per printing, a different scope): the
 * Collection list and a deck's lines spread this; card details reads it through `foilTallyOfHeld`. Never their own loop.
 */
export function foilCountsOf(printings: readonly { finishes?: Partial<Record<Finish, number>> }[]): { foilCopies?: number; foilEtched?: number } {
  let foilCopies = 0;
  let foilEtched = 0;
  for (const p of printings) {
    const f = p.finishes;
    foilCopies += (f?.foil ?? 0) + (f?.etched ?? 0);
    foilEtched += f?.etched ?? 0;
  }
  return { ...(foilCopies > 0 ? { foilCopies } : {}), ...(foilEtched > 0 ? { foilEtched } : {}) };
}

export function foilTallyOf(c: TallyCard): FoilTally | undefined {
  // The glint keeps the film's own rule that it lives over art: a card drawn as a placeholder says nothing.
  if (!c.imageUri) return undefined;
  return foilTallyOfCounts(c);
}

/**
 * The tally with no art gate, for a surface that is not a tile over art: card details names what the reader owns whether or
 * not the picture loaded. Everything but the art rule is `foilTallyOf`'s.
 */
export function foilTallyOfCounts(c: Omit<TallyCard, "imageUri">): FoilTally | undefined {
  const n = c.foilCopies ?? 0;
  // No count yet (a fields batch has landed the drawn printing's film before the list re-read, or a hand-built card): the
  // glint still says what the drawn printing's film says. On the Collection that film is any-foil, so this lone glint can
  // stand for a part-foil stack until the counts arrive; the next list read brings the count.
  if (n === 0) return c.foil ? { finish: c.foil } : undefined;
  const finish: FoilFinish = (c.foilEtched ?? 0) >= n ? "etched" : "foil";
  return n >= c.quantity ? { finish } : { finish, part: { n, of: c.quantity } };
}

/**
 * Card details' tally: the card's quantity and printings, through the same sum and rule as the Collection tile. A token's
 * foil copies on no printing (`unnamedFoil`) add to the sum, as the Collection row's count includes them.
 */
export function foilTallyOfHeld(card: { quantity: number; printings: Parameters<typeof foilCountsOf>[0]; unnamedFoil?: number }): FoilTally | undefined {
  const counts = foilCountsOf(card.printings);
  const foilCopies = (counts.foilCopies ?? 0) + (card.unnamedFoil ?? 0);
  return foilTallyOfCounts({ quantity: card.quantity, ...counts, ...(foilCopies > 0 ? { foilCopies } : {}) });
}
