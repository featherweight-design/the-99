"use client";
// Card-art gallery per property table §Grid Tile (State 1b).
//
// Grid: 2-up mobile, and a TILE FLOOR on desktop rather than a column count —
// `repeat(auto-fill, minmax(178px, 1fr))`, which is six at the 1300px reference
// width and fewer as the window narrows. It was a fixed 5-up until card
// captions (R1) ruled the 178px tile; see the grid's own comment for why a
// fixed six was rejected.
//
// Nothing is drawn over the art. The availability chip and the count are on the
// caption's meta line, and the bottom wash went with them.
//
// Missing art → color-identity gradient (READINESS #4).

import { waiting } from "../ui/pending-mark";
import { memo } from "react";
import { TokenChip } from "../cards/token-tag";
import type { BrowseListCard } from "../../lib/collection/browse";
import { CARD_GRID_TRACKS, GRID_EAGER_TILES } from "../ui/card-grid";
import { readCardPrice } from "../../lib/cards/copy-price";
import { useZone } from "../zone-context";
import { DateFigure, dateSpoken, readCardDate } from "./date-figure";
import { PriceFigure, priceSpoken } from "./price-figure";
import { SetSymbol } from "./set-symbol";
import { useStoreInfo } from "../stores/store-provider";
import { printedFaceName, printedNameOf } from "../../lib/cards/printed-name";
import { identityGradient } from "../../lib/cards/gradients";
import { availabilityState } from "../../lib/cards/availability";
import { AvailabilityMarker } from "../ui/availability-marker";
import { CardFactMark } from "../cards/card-fact-mark";
import { comboClauseSpoken } from "../cards/combo-clause";
import { NotLegalMark } from "../cards/not-legal-mark";
import { deckNoticesCopy } from "../../lib/copy/notices";
import { ComboMark } from "../cards/combo-mark";
import { FactTooltip } from "../cards/fact-tooltip";
import { FoilTally } from "../cards/foil-mark";
import { foilTallyOf } from "../../lib/collection/foil-tally";
import { foilSpoken } from "../../lib/copy/foil-mark";
import { collectionPlaceCopy } from "../../lib/copy/collection-browse";
import { CollectionMarkKey } from "./collection-mark-key";
import { cardFactName, cardMarkCopy } from "../../lib/copy/card-mark";
import { CardTileCaption, TILE_ART_CLIP } from "../ui/card-tile-caption";
import { GhostButton } from "../ui/button";
import { HydratedImg } from "../ui/hydrated-art";
import { revealOf } from "../ui/reveal-from";
import { ArrivalOrder } from "@/components/ui/arrival-queue";
import { FindADeckButton, type FindADeckButtons } from "./find-a-deck-button";

/**
 * Past three glyphs (facts plus the combo lemniscate), the meta line draws the first two and
 * then `+N` instead of a fourth — decided by COUNT, never by measurement (collection surfaces,
 * Call 3: the worst realistic line, over + two facts + combo, is 87px and fits at both widths,
 * but a fourth glyph does not, and no current card reaches four).
 */
const MAX_TILE_MARKS = 3;

export { GRID_EAGER_TILES };

export const GridView = memo(function GridView({
  cards,
  totalCards,
  onShowMore,
  onOpen,
  pendingOracleId = null,
  revealFrom = null,
  busy = false,
  mayBeHidden = false,
  showPrice = false,
  showAdded = false,
  setIcons = null,
  findADeck = null,
}: {
  cards: BrowseListCard[];
  /** Where the latest Show more began, so the tiles it added fade in (E9); null reveals nothing. */
  revealFrom?: number | null;
  /**
   * Sorted by price: the figure leads the sub-line and is spoken last, and the phone tile drops
   * the rarity to make room (Hugh, 2026-10-12). Decided by the sort, never by measurement.
   */
  showPrice?: boolean;
  showAdded?: boolean;
  /**
   * Set symbols by set code. Given, every tile shows the same facts on every sort (`same-info-flag.ts`) and `showPrice` and
   * `showAdded` do nothing. Null is the look before it, which the landing demo keeps until the switch goes.
   */
  setIcons?: Readonly<Record<string, string>> | null;
  totalCards: number;
  /** Absent where the list is a fixed window and no control may offer the rest (the landing demo). */
  onShowMore?: () => void;
  /**
   * The rows a filter or `Show more` asked for are still arriving (list payload plan, PR 4): the
   * list keeps the rows it drew and says so with `aria-busy`, and `Show more` ignores a press
   * while it waits. No drawn waiting state: the rows land in about one round trip.
   */
  busy?: boolean;
  /** `opener`: the tile that was pressed, so the card window hands focus back to it (Safari and touch leave focus on <body>). */
  onOpen: (oracleId: string, opener: HTMLElement) => void;
  /** The tile whose card is being fetched, which shows the click landed. */
  pendingOracleId?: string | null;
  /**
   * This copy may be under `display:none`: `/collection`'s first visit draws both views and lets
   * CSS pick one. Its eager tiles then also carry `loading="lazy"`, because a browser fetches a
   * plain <img> even when hidden and never fetches a lazy one that is.
   */
  mayBeHidden?: boolean;
  /** Free alone with a deck (tool discovery call 1): a Find a deck button under each Commander-legal tile. */
  findADeck?: FindADeckButtons | null;
}) {
  const zone = useZone();
  // The store the figures are from (store preference), so each spoken price names it.
  const store = useStoreInfo();
  return (
    /* §Grid Container. The desktop track is a TILE FLOOR rather than a column
       count (card-captions readiness, erratum 5): `md:grid-cols-6` would begin
       at 768px, where this container has 638px of track and six columns is a
       90px tile — half the phone tile whose parity is the whole argument for the
       178px figure. A floor holds the tile and lets the count fall out: six at
       the 1300px reference width, three at 768.

       The phone is an explicit 3-up (collection surfaces, Call 3): the track
       (362 / 332px at 390 / 360) less two 8px gaps, divided by 3, is 115.3 /
       105.3px — the whole card at 63:88 over a fixed 70px caption. Auto-fill
       would collapse a 178px floor to a single column at this width. */
    <ArrivalOrder>
    <div aria-busy={busy || undefined} className={`grid ${CARD_GRID_TRACKS} gap-[8px] md:gap-[20px] px-[14px] md:px-[34px] pt-[4px] md:pt-[20px] pb-[14px] md:pb-[34px]`}>
      {/* The gloss travels WITH the view: a surface drawing a wordless mark carries the
          thing that decodes it, rather than trusting a caller to mount one above. ONE
          instance (Hugh, 2026-10-03): the desktop key matches the phone's, even though
          the desktop chip spells the availability state out in words too (below). */}
      <CollectionMarkKey className="col-span-full" />
      {cards.map((c, i) => {
        const reveal = revealOf(i, revealFrom);
        const state = c.availability ? availabilityState(c.availability) : "free";
        const spokenPrice = setIcons ? (c.kind === "token" ? null : priceSpoken(c.price, store)) : showPrice ? priceSpoken(c.price, store) : showAdded ? dateSpoken(c, zone) : null;
        // Addendum 2 §2, matching the row: over-committed keeps its border tint
        // and nothing else.
        const border =
          state === "over"
            ? "[border:1px_solid_var(--avail-over-border)] hover:[border:1px_solid_var(--avail-over-border)] transition-colors"
            : "[border:1px_solid_var(--border)] hover:[border:1px_solid_var(--accent)] transition-colors";
        const pending = pendingOracleId === c.oracleId;
        // Facts plus the combo lemniscate, in Round 1's fixed order, collapsed to `+N` past
        // `MAX_TILE_MARKS` — see the constant above.
        const allMarks = [
          ...(c.facts ?? []).map((fact) => ({ kind: "fact" as const, fact })),
          ...(c.comboPartner ? [{ kind: "combo" as const }] : []),
        ];
        // The foil glint takes one glyph's room (12px and its gap) on the same line, so a foil tile collapses one
        // mark sooner: the worst line, glint + two facts + combo, would overrun the 3-up phone tile.
        const tally = foilTallyOf(c);
        // The `!` (banned mark handoff, B3) takes one mark's room too (18px against a fact's 16, inside the line's slack),
        // and never folds itself: with the glint and the `!` both drawn, the line is `✦ ! +N`.
        // With the set symbol at the line's right end, the availability chip takes one more; one place always stays, for the `+N`.
        const room = MAX_TILE_MARKS - (tally ? 1 : 0) - (c.notLegal ? 1 : 0);
        const maxMarks = setIcons ? Math.max(1, room - (state !== "free" ? 1 : 0)) : room;
        // The glint, the `!`, the chip and the symbol together fill a phone tile's line: the marks wait for md there (still spoken).
        const crowded = setIcons !== null && state !== "free" && room < 2;
        const tooMany = allMarks.length > maxMarks;
        const shownMarks = tooMany ? allMarks.slice(0, maxMarks - 1) : allMarks;
        const moreCount = tooMany ? allMarks.length - shownMarks.length : 0;
        const tile = (
        <button
          key={c.oracleId}
          type="button"
          data-collection-tile=""
          onClick={(e) => !pending && onOpen(c.oracleId, e.currentTarget)}
          // Never `disabled`, for the reason CardDetailTrigger states: disabling
          // the focused tile blurs it, and the modal's focus-return would then
          // have nothing to hand focus back to on close.
          {...waiting(pending)}
          style={reveal.style}
          // §Grid Tile Container: radius 9/10px, overflow hidden, bg --surface, border 1px --border
          // Background and border are utilities, not inline style: an inline
          // border outranks the hover: variant and the accent hover never lands.
          className={`art-lift-host w-full min-w-0 text-left overflow-hidden rounded-[9px] md:rounded-[10px] md:cursor-pointer bg-[color:var(--surface)] ${border} ${reveal.className ?? ""}`}
        >
          {/* Art region — §Grid Tile: Art Region */}
          <div
            /* The bottom wash is gone with the marks it was holding off the art
               (call D). The 1px inner edge stays: it is not a scrim for a mark,
               it keeps a pale card frame from bleeding into the tile plate. */
            /* `TILE_ART_CLIP`: the shell rounds this box's top corners because they are
               the tile's; the bottom two sit against the caption and were square, so a
               card whose Scryfall JPEG carries a white corner matte drew a pale notch
               above the caption. Same defect and same fix as the deck's Card view. */
            className={`relative overflow-hidden ${TILE_ART_CLIP}`}
            style={{
              aspectRatio: "63/88",
              // A flat `--surface-sunken` plate sits behind the art while its `img` is still
              // loading: deliberately NOT the identity gradient, which already means "no art
              // exists" and would read as a fact about the card rather than a loading state.
              // No shimmer — the caption's name, ×N, sub-line and chip ship with the row and
              // draw immediately; only the picture itself is pending.
              background: c.imageUri ? "var(--surface-sunken)" : identityGradient(c.colorIdentity),
            }}
          >
            {/* THE ART WAITS FOR THE PAGE, except the first screen's. A CSS background is
                fetched for every rendered tile, on screen or not, which asked for all 200
                windowed tiles' art at once (list payload plan, PR 1). A native lazy img fixed
                that, but it still starts on the HTML parse: on a slow link, once the server
                draws the grid, ~2.4MB of Scryfall `normal` images landed BEFORE hydration
                and the page became usable at ~20s instead of ~6s (PR 4's measurement, on
                `?view=grid`). `HydratedImg` (`ui/hydrated-art`) withholds `src` until the
                tile is near the viewport, which it can only learn after hydration; the first
                screen's tiles are `eager` and ask for their art in the server HTML. The FILE
                stays `normal`: `small` is 146px against a 175-178px tile, soft at any
                density. `object-fit: cover` centred is what `background-size: cover` drew. */}
            {c.imageUri && (
              <HydratedImg
                eager={i < GRID_EAGER_TILES}
                loading={mayBeHidden && i < GRID_EAGER_TILES ? "lazy" : undefined}
                src={c.imageUri}
                alt=""
                decoding="async"
                className="art-lift absolute inset-0 h-full w-full object-cover object-center"
              />
            )}
            {/* The 1px inner edge, drawn OVER the art. An inset shadow on this box would
                paint under its img child and vanish. `rounded-[inherit]` keeps the edge on
                the clip's rounded corners. It carries the foil film too (`data-foil`, foil
                handoff R1): the drawn printing's foil finish once ANY copy held of it is foil (part-foil ruling 2026-12-11), and only
                over art: never over the identity plate a card with none draws. */}
            <span
              aria-hidden
              data-foil={c.imageUri ? c.foil : undefined}
              className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.25)]"
            />
          </div>

          {/* Caption, three lines. Everything that used to sit on the art is on the
              meta line: the availability chip, then the bracket marks and the combo
              mark. The name follows with its count, and `SET · rarity` sits under it
              as sub-text (`nameSub`) — it rode the meta line's right end until the
              marks there pushed it off the tile (2026-09-23). */}
          <CardTileCaption
            compact
            meta={
              <>
                {/* The foil glint, FIRST on the meta line, before the in-use chip and the facts (foil mark addendum:
                    no dot here, every tile is owned). By the film's own rule, only over art. */}
                {tally && <FoilTally tally={tally} />}
                {/* A token says so in the chip slot, where a card's availability chip sits (list-wire never gives a token one). */}
                {c.kind === "token" && <TokenChip />}
                {c.availability && (
                  <>
                    {/* Below `md` ONLY: the word is dropped (collection surfaces, Call 3) —
                        "1 in a draft" is 81px of a 101px caption, and the 3-up phone tile has
                        none to spare. `CollectionMarkKey`'s phone instance carries the three
                        states' words instead; `spoken` still announces the full sentence for
                        assistive tech via `glyphOnly`'s own rule. */}
                    <AvailabilityMarker
                      availability={c.availability}
                      density="chip"
                      plate={false}
                      glyphOnly
                      spoken
                      className="md:hidden"
                    />
                    {/* From `md`: the desktop tile's 178px-floor track has room for the word,
                        exactly as it did before this round, so it keeps the captioned chip. */}
                    <AvailabilityMarker
                      availability={c.availability}
                      density="chip"
                      plate={false}
                      spoken
                      className="hidden md:inline-flex"
                    />
                  </>
                )}
                {/* Absent at one copy, matching the deck tile. It used to be
                    unconditional, because on a collection one copy is the common
                    case and the badge was the tile's ONLY figure — `×1` at least
                    said the count was known. The meta line ended that: the count
                    now sits beside an availability chip and a set code, so `×1`
                    is the one figure there that tells the reader nothing, said
                    loudest on the most ordinary card in the collection. */}
                {/* The count has LEFT this line — see `nameTrail` below. The marks take the
                    room it used: at 157px on a phone the meta line cannot hold a chip, a
                    count, a set code and up to three glyphs, and the count is the one
                    occupant that reads just as well beside the name.

                    The standing bracket facts, after the chip. 16px, the one size
                    the mark draws at on every surface — a dense caption does not get a
                    smaller one, because the same fact would then read as two marks.

                    aria-hidden, because this tile composes its accessible name from its
                    text content: the clause is placed explicitly below, after the card's
                    own name, rather than being read out of the meta line before it. */}
                {c.notLegal ? <NotLegalMark ground="--surface" /> : null}
                <span data-testid="tile-marks" className={crowded ? "contents max-md:hidden" : "contents"}>
                {shownMarks.map((mark) =>
                  mark.kind === "fact" ? (
                    <FactTooltip key={mark.fact} fact={mark.fact}>
                      <CardFactMark fact={mark.fact} silent />
                    </FactTooltip>
                  ) : (
                    c.comboPartner && (
                      <ComboMark
                        key="combo"
                        partnerName={c.comboPartner.name}
                        otherPartners={c.comboOtherPartners ?? 0}
                      />
                    )
                  ),
                )}
                {/* Decided by count on the server, never by measurement (see `MAX_TILE_MARKS`
                    above): no current card reaches four, so this is untested on a live tile.
                    `--fg-faint` (STATES-collection-head.md), not `--fact`: the overflow count
                    is subordinate to the marks it stands in for, not a fourth fact of its own. */}
                {moreCount > 0 && (
                  <span
                    aria-hidden
                    className="flex-none font-mono text-[9px] md:text-[9.5px] font-semibold"
                    style={{ color: "var(--fg-faint)" }}
                  >
                    +{moreCount}
                  </span>
                )}
                </span>
                {/* 20px in a 17px line: it spills into the padding and the gap, so the caption is no taller for it. */}
                {setIcons && (
                  <span className="-my-[2px] ml-auto flex flex-none">
                    <SetSymbol card={c} icons={setIcons} />
                  </span>
                )}
              </>
            }
            /* `SET · rarity` sits UNDER the name, as sub-text. It rode the meta line's right
               end, and once a card carried the chip, three bracket marks and the combo mark
               there was no room left: a tutor's `TLE ·` was cut at the tile's edge and its
               rarity never showed. Ruled by Hugh on 2026-09-23. With a line of its own it
               also shows the rarity on a phone, where the meta line had only had room for
               the set code. */
            nameSub={
              setIcons ? (
                // The same on every sort: the set code, and the price at the right edge. The price never shrinks; the
                // code gives way. The phone drops its `foil` / `max`, which has no room at 3-up: it is still spoken.
                <span className="flex h-full min-w-0 items-center gap-[4px]">
                  <span className="min-w-0 truncate">{c.primarySetCode}</span>
                  {c.kind === "token" ? null : (
                    <>
                      <span className="sr-only">, {c.printedRarity ?? c.rarity}</span>
                      <span className="ml-auto flex flex-none">
                        <PriceFigure code={c.price} className="font-semibold" noStockClassName="font-medium" suffixClassName="hidden md:inline" />
                      </span>
                      {spokenPrice ? <span className="sr-only">, {spokenPrice}</span> : null}
                    </>
                  )}
                </span>
              ) : c.kind === "token" ? (
                // A token has no rarity, price or added date: its set alone. The kind is the chip above the name.
                <>{c.primarySetCode}</>
              ) : showPrice || showAdded ? (
                <span className="flex min-w-0">
                  {showPrice ? (
                    <PriceFigure code={c.price} className="font-semibold" noStockClassName="font-medium" />
                  ) : (
                    <DateFigure card={c} className="font-semibold" />
                  )}
                  <span className="min-w-0 truncate">
                    {(showPrice ? readCardPrice(c.price) === null : readCardDate(c, undefined, zone) === null) ? "" : "\u00a0· "}
                    {c.primarySetCode}
                    <span className="hidden md:inline"> · {c.rarity}</span>
                  </span>
                  {/* The price clause, spoken LAST: the button's name is its text in order, and
                      this sub-line follows the name line's spoken clauses. The figure above is
                      aria-hidden. */}
                  {spokenPrice ? <span className="sr-only">, {spokenPrice}</span> : null}
                </span>
              ) : (
                <>
                  {c.primarySetCode} · {c.rarity}
                </>
              )
            }
            /* The name printed on the copy the player owns, front face only,
               single line and never clamped. This surface carries no `//` mark
               (spec errata 3) — the set code below is the fact that explains the
               name.

               The tile is a real <button> whose accessible name is its text
               content, so the clipped caption is hidden from assistive tech and
               the whole name spoken from an sr-only sibling — rather than a
               renamed two-faced card being announced as its front face alone.
               For every card that is not renamed the two strings are identical
               and nothing moves. */
            name={printedFaceName(c)}
            nameHidden
            /* The count, moved off the meta line. `nameTrail` is the name line's own slot
               and it is FREE on this surface — its only other occupant is the `//` mark,
               which /collection never draws (spec errata 3). No new prop was needed.
               Still `aria-hidden`: the tile speaks its name from `nameSpoken`, and the
               count was never part of that sentence before this move or after it. */
            nameTrail={
              c.quantity > 1 ? (
                <span
                  aria-hidden
                  className="flex-none font-mono text-[10px] md:text-[10.5px] tabular-nums"
                  style={{ color: "var(--fg-faint)" }}
                >
                  ×{c.quantity}
                </span>
              ) : undefined
            }
            nameSpoken={
              <span className="sr-only">
                {printedNameOf(c)}
                {tally ? foilSpoken(tally.finish, tally.part) : ""}
                {/* The facts ride the SPOKEN name rather than the meta line, so they are
                    heard straight after the card they describe. The glyphs above are
                    aria-hidden, which is what lets this sit in the reading order the
                    sentence wants instead of wherever the layout happens to put them. */}
                {c.notLegal ? `, ${deckNoticesCopy.card.spoken}` : ""}
                {c.facts?.length ? `, ${cardMarkCopy.rowAria(c.facts.map(cardFactName))}` : ""}
                {/* The combo clause rides here for the same reason the facts do — heard
                    straight after the card it describes — and in its FULL spoken form, which
                    names what the glyph means. The drawn clause above is aria-hidden. */}
                {c.comboPartner
                  ? `, ${comboClauseSpoken(c.comboPartner.name, "ownBoth")}`
                  : ""}
              </span>
            }
          />
        </button>
        );
        const door = findADeck && !findADeck.illegal.has(c.oracleId) ? findADeck : null;
        if (!door) return tile;
        // Free alone (tool discovery call 1): the labelled button 6px under the tile, the tile's own width.
        return (
          <div key={c.oracleId} className="flex min-w-0 flex-col gap-[6px]">
            {tile}
            <FindADeckButton place="tile" cardName={printedNameOf(c)} onPress={(el) => door.onPress(c.oracleId, el, "tile")} />
          </div>
        );
      })}

      {onShowMore && cards.length < totalCards && (
        <GhostButton
          type="button"
          onClick={busy ? undefined : onShowMore}
          aria-busy={busy || undefined}
          className="col-span-full mx-auto text-[13px] px-[16px] py-[9px] mt-[6px]"
        >
          {collectionPlaceCopy.showMore(totalCards - cards.length)}
        </GhostButton>
      )}
    </div>
    </ArrivalOrder>
  );
});
