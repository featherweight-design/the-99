// The Wishlist tab's tile, as it draws (Social R2 PR 4, boards W1–W5 and WP1–WP5): the full card at the collection
// grid's 63/88 and the `have M of N` caption. Its own module so the tab, a friend's page (whose tiles read
// `wants N`, `have: null`) and About's `wishlist` specimen (the addendum's E1) render one tree, and so About imports
// the drawing alone: the tab's view also holds its search, its writes and the card details provider, none of which an
// inert specimen may reach.

import { NotLegalMark } from "../cards/not-legal-mark";
import { wishlistCopy, wishlistPrintingCopy, type CopyPart } from "../../lib/copy/wishlist";
import type { WishlistTileLine } from "../../lib/wishlist/tile-line";
import { TILE_ART_CLIP, TILE_ART_RATIO, TILE_SHELL } from "../ui/card-tile-caption";
import { HydratedImg } from "../ui/hydrated-art";

/** What a tile draws. The tab's `WishlistViewTile` carries this and more. `have` is null on a friend's tile, which
 * reads `wants N` and never an owned count. */
export type WishlistTileCard = {
  name: string;
  imageUri: string | null;
  want: number;
  have: number | null;
  /** The third line: the price and the wanted printing (`wishlistTileLine`). Absent on a friend's tile, and where no line is drawn. */
  line?: WishlistTileLine | null;
  /** Not legal in Commander (banned mark handoff, C3): the `!` after the name. The press's label says it. Absent when legal. */
  notLegal?: true;
};

/** The tile's outer box: the press on the tab and on a friend's page, a plain box in the specimen. */
export const WISHLIST_TILE_SHELL = `${TILE_SHELL} w-full text-left bg-[color:var(--surface)] border border-solid border-[color:var(--border)]`;

/** The caption's parts: `have M of N`, or `wants N` on a friend's tile (`have: null`). */
function captionParts(tile: WishlistTileCard): CopyPart[] {
  return tile.have === null ? wishlistCopy.tile.wants(tile.want) : wishlistCopy.tile.caption(tile.want, tile.have);
}

/** The caption as words, for the press's accessible name: the press's own label replaces its content's, so a name
 * without this would never speak the count. */
export function wishlistCaptionText(tile: WishlistTileCard): string {
  const printing = tile.line?.printing;
  const base = captionParts(tile).map((p) => p.text).join("");
  return printing ? `${base}, ${wishlistPrintingCopy.tile.aria(printing.setCode.toUpperCase(), printing.collectorNumber)}` : base;
}

/** A bookmark in the accent colour: the wishlist's mark, before the printing it names (the tile line, the strip's thumb). */
export function WantedMark() {
  return (
    <svg aria-hidden width="8" height="10" viewBox="0 0 24 24" fill="currentColor" className="mr-[3px] inline-block align-[-1px] text-[color:var(--accent-text)]">
      <path d="M6 3h12v18l-6-4-6 4z" />
    </svg>
  );
}

/** The third line: `$24.50 ▮ SLD 2125`. The phone draws the set code alone; the number joins from `md`. */
function TileLine({ line, room = "" }: { line: WishlistTileLine; room?: string }) {
  const { price, printing } = line;
  return (
    <span data-testid="wishlist-tile-printing" className={`truncate font-mono text-[9px] leading-[1.2] text-[color:var(--fg-muted)] md:text-[9.5px]${room}`}>
      {price}
      {printing && (
        <>
          {price !== null && " "}
          <WantedMark />
          {printing.setCode.toUpperCase()}
          <span className="hidden md:inline"> {printing.collectorNumber}</span>
        </>
      )}
    </span>
  );
}

/** Copy parts as the boards draw them: a strong part in the caller's strong class. */
export function Parts({ parts, strong }: { parts: readonly CopyPart[]; strong: string }) {
  return (
    <>
      {parts.map((p, i) =>
        p.strong ? (
          <span key={i} className={strong}>
            {p.text}
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

/**
 * The tile's art and caption, everything inside its shell. Every element is a span, because on the tab the shell is
 * the button that opens card details, and a button holds phrasing content only.
 */
export function WishlistTileFace({ tile, eager, pressRoom = 0, tall = false }: { tile: WishlistTileCard; eager: boolean; pressRoom?: number; tall?: boolean }) {
  // A tile that draws the friend-spare press keeps its caption lines 2 and 3 clear of it: 38px on the phone, 44px from `md`
  // for the glyph alone; the count of two or more friends widens the box by ~10px, so those lines clear 48px and 54px.
  const room = pressRoom > 1 ? " pr-[48px] md:pr-[54px]" : pressRoom === 1 ? " pr-[38px] md:pr-[44px]" : "";
  return (
    <>
      <span
        className={`relative block w-full overflow-hidden ${TILE_ART_CLIP}`}
        style={{ aspectRatio: TILE_ART_RATIO, background: "var(--surface-sunken)" }}
      >
        {tile.imageUri && (
          <HydratedImg
            eager={eager}
            src={tile.imageUri}
            alt=""
            decoding="async"
            className="art-lift absolute inset-0 block h-full w-full object-cover object-center"
          />
        )}
        <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.25)]" />
      </span>
      <span className="flex min-h-[54px] min-w-0 flex-col justify-center gap-[3px] px-[7px] pb-[8px] pt-[6px] md:min-h-[62px] md:gap-[4px] md:px-[10px] md:pb-[9px] md:pt-[7px]">
        <span className="flex min-w-0 items-center gap-[6px]">
          <span className="truncate text-[12px] font-semibold leading-[16px] text-[color:var(--fg)] md:text-[13px] md:leading-[17px]">{tile.name}</span>
          {tile.notLegal ? <NotLegalMark ground="--surface" /> : null}
        </span>
        <span data-testid="wishlist-tile-caption" className={`truncate font-mono text-[9px] ${tall ? "min-h-[26px] leading-[26px]" : "leading-[1.2]"} text-[color:var(--fg-faint)] md:text-[9.5px]${room}`}>
          <Parts
            parts={captionParts(tile)}
            strong="font-semibold text-[color:var(--fg-body)]"
          />
        </span>
        {tile.line ? <TileLine line={tile.line} room={room} /> : null}
      </span>
    </>
  );
}
