// The set symbol of a Collection tile or row, in the color of the drawn printing's rarity (`design/design_handoff_the99_collection_same_info/`,
// C2). 14px on every width, about as tall as the marks beside it are drawn (Hugh, 2026-12-31: 20px was "a bit too large"). A symbol not on file
// keeps its space, so nothing beside it moves.
//
// Silent: the tile and the row each speak the rarity in their own place, so `RarityIcon`'s own label would say it twice.

import type { BrowseListCard } from "../../lib/collection/browse";
import { RarityIcon } from "../sets/rarity-icon";

const SIZE = 14;

export function SetSymbol({ card, icons }: { card: Pick<BrowseListCard, "kind" | "rarity" | "printedRarity" | "primarySetCode">; icons: Readonly<Record<string, string>> }) {
  const uri = icons[card.primarySetCode];
  return (
    <span aria-hidden data-testid="set-symbol" className="flex h-[14px] w-[14px] flex-none">
      {/* A token has no rarity of its own, so its symbol takes the quiet ink. */}
      {uri ? <RarityIcon uri={uri} rarity={card.kind === "token" ? null : (card.printedRarity ?? card.rarity)} size={SIZE} /> : null}
    </span>
  );
}
