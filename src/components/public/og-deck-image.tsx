import { identityGradient } from "../../lib/cards/gradients";
import { publicDeckCopy } from "../../lib/copy/public-deck";
import { cardsCount } from "./deck-preview";
import { INK, Lockup, OG_SIZE } from "./og-card-image";

/**
 * The public deck page's link-preview image (public deck link R1): the commander page's image (`og-commander-image.tsx`)
 * with the deck in its place. The commander's art crop full bleed under the same shade, the kicker, the deck's name, its
 * commanders, then its size and identity; with no art crop, the identity gradient. Never the owner's name.
 */
export function OgDeckImage({ deck }: { deck: { name: string; commanders: string; count: number; identity: string; colorIdentity: string[]; artCropUri: string | null } }) {
  return (
    <div style={{ ...OG_SIZE, display: "flex", position: "relative", overflow: "hidden", background: INK.bg, fontFamily: "Sans" }}>
      {deck.artCropUri ? (
        // eslint-disable-next-line @next/next/no-img-element -- drawn into a PNG by `next/og`, never served as a page.
        <img src={deck.artCropUri} alt="" width={OG_SIZE.width} height={OG_SIZE.height} style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        <div style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", backgroundImage: identityGradient(deck.colorIdentity) }} />
      )}
      <div style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", backgroundImage: "linear-gradient(90deg, rgba(20,17,14,.92) 0%, rgba(20,17,14,.8) 48%, rgba(20,17,14,.15) 100%)" }} />
      <div style={{ position: "absolute", left: 72, top: 68, width: 660, display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", fontFamily: "Mono", fontSize: 20, letterSpacing: "0.3em", textTransform: "uppercase", color: INK.accent }}>{publicDeckCopy.page.kicker}</div>
        <div style={{ display: "flex", fontFamily: "Display", fontWeight: 700, fontSize: 54, lineHeight: 1.1, color: INK.fg }}>{deck.name}</div>
        <div style={{ display: "flex", fontSize: 27, lineHeight: 1.5, color: INK["fg-body"] }}>{deck.commanders}</div>
        <div style={{ display: "flex", fontFamily: "Mono", fontSize: 23, color: INK["fg-muted"] }}>{`${cardsCount(deck.count)} · ${deck.identity}`}</div>
      </div>
      <Lockup at={{ left: 72, bottom: 44 }} />
    </div>
  );
}
