// The Buy step's other ways to get a card: for each card on the under deck's Shopping list over the $10 limit, the picks the
// stand-ins sheet leads with (`sheetModel`). The picks alone, not the rows behind See more, so the demo ships what it draws. A card
// nothing cheaper comes close to is left out: its row has no press.
import type { StandInsRead } from "../swaps/gather";
import { rulesText, sheetModel, type StandInPick } from "../swaps/sheet-model";
import { isHalfPrice } from "../swaps/stand-ins";

export type DemoBuyWay = {
  /** The rules text of the card replaced, as the sheet prints it. */
  rules: string;
  heading: string;
  headingNote: string;
  picks: StandInPick[];
};
export type DemoBuyWays = {
  /** The newest price run the sheet's prices are read against. */
  newestAsOf: Date | null;
  /** By the card's oracle id, dearest first. */
  cards: Record<string, DemoBuyWay>;
};

/**
 * `shownCents` is the price the demo's row draws, kept from its own export: each pick's savings are counted from that figure. A saved
 * list's picks were cut at half of TODAY's price, so one over half of the price drawn is dropped, and no other takes its place.
 */
export function projectBuyWays(reads: readonly { read: StandInsRead; shownCents: number }[]): DemoBuyWays {
  const cards: Record<string, DemoBuyWay> = {};
  for (const { read, shownCents } of reads) {
    const kept = read.judged ? read.picks.filter((s) => isHalfPrice(s, shownCents)) : read.picks;
    const { heading, headingNote, picks } = sheetModel({ ...read, picks: kept, originalCents: shownCents });
    if (picks.length > 0) cards[read.original.oracleId] = { rules: rulesText(read.original), heading, headingNote, picks };
  }
  return { newestAsOf: reads[0]?.read.newestAsOf ?? null, cards };
}
