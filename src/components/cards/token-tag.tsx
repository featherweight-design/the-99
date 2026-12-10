// How a token reads apart from a card wherever the two share a list (Cards tiles and rows, the Add cards line). The deck's token glyph and the word, in the house's mono kicker: never a colour of its own, so it
// adds no meaning a reader without colour would miss.

import { TokenGlyph } from "../decks/token-glyph";
import { tokensCopy } from "../../lib/copy/tokens";
import { CARD_TILE_SLOT_BOX, slotOutline } from "../ui/card-tile-caption";

/**
 * The tile's TOKEN chip: the caption's meta slot above the name, where `none free` and the other tile
 * chips sit (token chip addendum R3, Hugh 2026-12-09). The shared slot box, so it is the same height,
 * radius and type as every chip beside it; neutral ink, because a token is a kind, not a state. The word
 * is the copy key lowercased (the slot's lowercase mono) and stays visible text, so the tile's accessible
 * name carries "token" exactly as the old tag did.
 */
export function TokenChip() {
  return (
    <span
      data-token-tag=""
      className={`${CARD_TILE_SLOT_BOX} tracking-[0.02em] text-[color:var(--fg-muted)]`}
      style={slotOutline("var(--border-strong)")}
    >
      <TokenGlyph size={9} />
      {tokensCopy.collection.tag.toLowerCase()}
    </span>
  );
}

export function TokenTag({ className = "" }: { className?: string }) {
  return (
    <span
      data-token-tag=""
      className={`inline-flex h-[18px] gap-[4px] px-[5px] text-[9.5px] flex-none items-center self-start rounded-[4px] border border-solid border-[color:var(--border-strong)] font-mono font-medium uppercase leading-none tracking-[.14em] text-[color:var(--fg-muted)] ${className}`}
    >
      <TokenGlyph size={11} />
      {tokensCopy.collection.tag}
    </span>
  );
}
