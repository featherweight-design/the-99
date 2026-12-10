// What a Collection tile or row says about foil (foil handoff F1 to F3): the card-wide rule, read off the list payload.
// A mark shows when ANY copy, in any printing, is foil or etched (the Foil quick chip's own test). When every copy is
// foil the glint stands alone; when only some are, it carries the count. The film over the art is a separate rule
// (`soleFoilFinish`, F4) and does not read this.
import type { BrowseListCard, FoilFinish } from "./browse";

export type FoilTally = {
  /** Etched when every foil copy held is etched, else foil: one glint, words say which. */
  finish: FoilFinish;
  /** Present only when some, not all, of the copies are foil. */
  part?: { n: number; of: number };
};

/** A Collection list card or a deck line: what the tally reads, with `imageUri` as optional as a hand-built deck card makes it. */
type TallyCard = Pick<BrowseListCard, "quantity" | "foil" | "foilCopies" | "foilEtched"> & { imageUri?: string | null };

export function foilTallyOf(c: TallyCard): FoilTally | undefined {
  // The glint keeps the film's own rule that it lives over art: a card drawn as a placeholder says nothing.
  if (!c.imageUri) return undefined;
  const n = c.foilCopies ?? 0;
  // No count yet (a fields batch has landed the drawn printing's film before the list re-read, or a hand-built card): the
  // glint still says what the drawn printing's film says.
  if (n === 0) return c.foil ? { finish: c.foil } : undefined;
  const finish: FoilFinish = (c.foilEtched ?? 0) >= n ? "etched" : "foil";
  return n >= c.quantity ? { finish } : { finish, part: { n, of: c.quantity } };
}
