// The rarity of the printing a tile draws. `cards.rarity` is one arbitrary printing's (Sacred Foundry is rare in one set and
// mythic in another), so a symbol colored by it could wear the wrong color for its set. Only the printings that differ
// travel, keyed by card and set (`printed-rarity.ts`). Applied after an art pick, which can move the card to another set.

import { RARITY_ORDER, type BrowseListCard } from "./browse";

export type PrintedRarities = Readonly<Record<string, string>>;

export const rarityKey = (oracleId: string, setCode: string) => `${oracleId}|${setCode.toUpperCase()}`;

/** The cards with their drawn printing's rarity, for the symbol, the spoken words and the Rarity sort. A `special` or `bonus` printing colors the symbol and sorts by the card's own. */
export function withPrintedRarity<T extends Pick<BrowseListCard, "kind" | "oracleId" | "primarySetCode" | "rarity" | "printedRarity">>(
  cards: T[],
  rarities: PrintedRarities | null,
): T[] {
  if (!rarities || Object.keys(rarities).length === 0) return cards;
  return cards.map((c) => {
    const printed = c.kind === "token" ? undefined : rarities[rarityKey(c.oracleId, c.primarySetCode)];
    if (!printed) return c;
    return { ...c, printedRarity: printed, ...(printed in RARITY_ORDER ? { rarity: printed as BrowseListCard["rarity"] } : {}) };
  });
}
