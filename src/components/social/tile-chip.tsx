// A spare tile's chip, shared by the Spares tab and the trade picker so the two draw one chip. `size` is the only thing that
// differs: the Spares tab's 11.5px chip, and the picker's chip height and type size (W2).

import type { ReactNode } from "react";
import { tradeCopy } from "../../lib/copy/trades";
import { DeckDot } from "./spares-wanted-callout";
import { WishGlyph } from "./spare-key-item";

export const CHIP_TONE = {
  muted: "text-[color:var(--fg-muted)] bg-[color-mix(in_oklab,var(--fg-muted)_12%,transparent)]",
  accent: "text-[color:var(--accent-text)] bg-[color-mix(in_oklab,var(--accent)_14%,transparent)]",
  success: "text-[color:var(--success)] bg-[color-mix(in_oklab,var(--success)_14%,transparent)]",
} as const;

const CHIP_SIZE = {
  tile: "gap-[4px] px-[6px] text-[11.5px]",
  picker: "gap-[3px] px-[4px] text-[10.5px] min-[375px]:text-[11px]",
} as const;

/** A tile's chip: one fills the tile's width, two share it. The label truncates rather than wrapping. */
export function TileChip({ tone, testId, ask, glyph, label, size = "tile" }: {
  tone: keyof typeof CHIP_TONE; testId: string; ask?: "requested" | "accepted"; glyph?: ReactNode; label: string; size?: keyof typeof CHIP_SIZE;
}) {
  return (
    <span data-testid={testId} data-ask={ask} className={`inline-flex h-[22px] min-w-0 flex-1 basis-0 items-center whitespace-nowrap rounded-[4px] font-sans font-medium tabular-nums ${CHIP_SIZE[size]} ${CHIP_TONE[tone]}`}>
      {glyph}
      <span className="min-w-0 truncate">{label}</span>
    </span>
  );
}

/** What a spare is wanted for: the wishlist (with the deck dot when a deck also needs it), else a deck, else nothing. */
export function wantedKind(line: { onWishlist: boolean; deckNeed: number }): "wishlist" | "deck" | null {
  return line.onWishlist ? "wishlist" : line.deckNeed > 0 ? "deck" : null;
}

/** The Wishlist chip, or the A deck chip. Null when nothing wants the card. */
export function WantedChip({ line, size = "tile" }: { line: { onWishlist: boolean; deckNeed: number }; size?: keyof typeof CHIP_SIZE }) {
  const kind = wantedKind(line);
  if (kind === "wishlist") {
    return <TileChip size={size} tone="accent" testId="spare-on-wishlist" glyph={<><WishGlyph size={11} />{line.deckNeed > 0 && <DeckDot />}</>} label={tradeCopy.chipWishlist} />;
  }
  if (kind === "deck") return <TileChip size={size} tone="muted" testId="spare-deck-need" glyph={<DeckDot />} label={tradeCopy.chipDeck} />;
  return null;
}
