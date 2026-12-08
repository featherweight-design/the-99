// How a token reads apart from a card wherever the two share a list (Cards tiles and rows, the Add cards line). The deck's token glyph and the word, in the house's mono kicker: never a colour of its own, so it
// adds no meaning a reader without colour would miss.

import { TokenGlyph } from "../decks/token-glyph";
import { tokensCopy } from "../../lib/copy/tokens";

/** `compact` fits a tile's 14px sub-line (the grid), where the full tag would be clipped. */
export function TokenTag({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span
      data-token-tag=""
      className={`inline-flex ${compact ? "h-[14px] gap-[3px] px-[4px] text-[8.5px]" : "h-[18px] gap-[4px] px-[5px] text-[9.5px]"} flex-none items-center self-start rounded-[4px] border border-solid border-[color:var(--border-strong)] font-mono font-medium uppercase leading-none tracking-[.14em] text-[color:var(--fg-muted)] ${className}`}
    >
      <TokenGlyph size={compact ? 9 : 11} />
      {tokensCopy.collection.tag}
    </span>
  );
}
