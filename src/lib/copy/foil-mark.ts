/**
 * The foil mark's words (foil handoff addendum M1, R4: `design/design_handoff_the99_foil_treatment/addendum-foil-mark/`).
 * One glint and one key entry for foil and etched, so the key says `foil` alone; the tooltip and the spoken name still
 * tell the two finishes apart.
 */
import type { FoilFinish } from "../collection/browse";

export const foilMarkCopy = {
  /** The key entry, after a drawn glint (R4: foil and etched share one). */
  key: "foil",
  tooltip: {
    foil: "Every copy you own of this printing is foil.",
    etched: "Every copy you own of this printing is etched foil.",
    /** A precon: the box's own copies, never the player's. */
    preconOne: "This deck’s copy is foil.",
    preconMany: "This deck’s copies are foil.",
  },
  /** Foil handoff F5: some, not all, of the copies. `n` of `of` copies held, across every printing. One key per wording, so no
   *  word hides behind a computed slot. */
  partFoilOne: (n: number, of: number) => `${n} of your ${of} copies is foil.`,
  partFoilMany: (n: number, of: number) => `${n} of your ${of} copies are foil.`,
  partEtchedOne: (n: number, of: number) => `${n} of your ${of} copies is etched foil.`,
  partEtchedMany: (n: number, of: number) => `${n} of your ${of} copies are etched foil.`,
  /** Appended to a name in its tile's or row's accessible name. */
  spoken: { foil: ", foil", etched: ", etched foil" },
  /** The glint's own accessible name when it is not silent. */
  name: { foil: "foil", etched: "etched foil" },
} as const;

/** The tooltip sentence for a part-foil holding: whichever of the four wordings reads true for `n` copies of this finish. */
export function foilPartSentence(n: number, of: number, etched: boolean): string {
  const c = foilMarkCopy;
  if (etched) return n === 1 ? c.partEtchedOne(n, of) : c.partEtchedMany(n, of);
  return n === 1 ? c.partFoilOne(n, of) : c.partFoilMany(n, of);
}

/** The clause a name takes, or nothing for a card with no finish to say. `part` is the "n of m" a part-foil holding adds. */
export function foilSpoken(finish: FoilFinish | undefined, part?: { n: number; of: number }): string {
  if (!finish) return "";
  return part ? `, ${part.n} of ${part.of} ${foilMarkCopy.name[finish]}` : foilMarkCopy.spoken[finish];
}
