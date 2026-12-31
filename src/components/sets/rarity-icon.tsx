// A card's set symbol in the color of its rarity, as Magic prints it (scanner release handoff, R5).
//
// Masked for the reason `SetIcon` is: Scryfall's SVGs carry no fill, so the element's own background is the color
// and the SVG only decides which pixels of it show. No plate behind it: the symbol sits beside the printing's words.

import type { CSSProperties } from "react";
import { cssUrl } from "../../lib/cards/css-url";

/** Magic's own rarity colors, kept the same in every theme. Common is black or white in print, so it takes the ink. */
export const RARITY_COLOR: Readonly<Record<string, string>> = {
  common: "var(--fg)",
  uncommon: "#8FB0C6",
  rare: "#E3BE55",
  mythic: "#F0642D",
  special: "#B98AE0",
  bonus: "#B98AE0",
};

/** The color a rarity is drawn in; the quiet ink when it is not known. */
export const rarityColor = (rarity: string | null): string => RARITY_COLOR[rarity ?? ""] ?? "var(--fg-muted)";

export function RarityIcon({
  uri,
  rarity,
  size,
  desktopSize,
}: {
  uri: string;
  rarity: string | null;
  size: number;
  /** When given, `size` is the phone size and this is used from `md` up. */
  desktopSize?: number;
}) {
  return (
    <span
      // The color says the rarity, so it is spoken; with none known there is nothing to say.
      {...(rarity && rarity in RARITY_COLOR ? { role: "img", "aria-label": rarity } : { "aria-hidden": true })}
      className="inline-block shrink-0 w-[var(--icon)] h-[var(--icon)] md:w-[var(--icon-md)] md:h-[var(--icon-md)]"
      style={
        {
          "--icon": `${size}px`,
          "--icon-md": `${desktopSize ?? size}px`,
          background: rarityColor(rarity),
          maskImage: cssUrl(uri),
          WebkitMaskImage: cssUrl(uri),
          maskRepeat: "no-repeat",
          WebkitMaskRepeat: "no-repeat",
          maskPosition: "center",
          WebkitMaskPosition: "center",
          maskSize: "contain",
          WebkitMaskSize: "contain",
        } as CSSProperties
      }
    />
  );
}
