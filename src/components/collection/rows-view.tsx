"use client";
// Dense rows view per property table §Collection Row (State 1a).
// Grid columns:
//   mobile:  38px 1fr 76px auto              (qty · name+type · cost · set)
//   desktop: 52px 1fr 90px 150px 92px 18px   (qty · name · cost · type · set/rarity · chevron)
//   desktop with `setIcons`, from lg: 52px 1fr 90px 150px 100px 76px 18px (the price has a column of its own)
// Rarity dot colors per §Rarity Dot Colors.

import { waiting } from "../ui/pending-mark";
import { memo } from "react";
import { TokenTag } from "../cards/token-tag";
import { hasFrontFaceCost } from "../../lib/cards/faces";
import type { BrowseListCard } from "../../lib/collection/browse";
import { printedFaceName, printedNameOf } from "../../lib/collection/browse";
import { CostPips, COST_PIP_CAP, COST_PIP_SIZE } from "../ui/cost-pips";
import { revealOf } from "../ui/reveal-from";
import { spokenManaCost } from "../../lib/copy/card-surfaces";
import { availabilityState } from "../../lib/decks/availability";
import { availabilityCopy } from "../../lib/copy/availability";
import { AvailabilityMarker, markerAria } from "../ui/availability-marker";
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
import { GhostButton } from "../ui/button";
import { TOUCH_HIT } from "../ui/touch-hit";
import { ROW_SHELL_GRID } from "../ui/row-shell";
import { useZone } from "../zone-context";
import { DateFigure, dateSpoken } from "./date-figure";
import { PriceFigure, priceSpoken } from "./price-figure";
import { SetSymbol } from "./set-symbol";
import { useStoreInfo } from "../stores/store-provider";
import { PreviewButton } from "../ui/preview-button";
import { FindADeckButton, type FindADeckButtons } from "./find-a-deck-button";

const RARITY_DOT: Record<BrowseListCard["rarity"], string> = {
  common: "var(--fg-muted)", uncommon: "var(--fg-body)", rare: "var(--accent)", mythic: "var(--warning)",
};

export const RowsView = memo(function RowsView({
  cards,
  totalCards,
  onShowMore,
  onOpen,
  pendingOracleId = null,
  revealFrom = null,
  busy = false,
  showPrice = false,
  showAdded = false,
  setIcons = null,
  findADeck = null,
}: {
  cards: BrowseListCard[];
  /** Where the latest Show more began, so the tiles it added fade in (E9); null reveals nothing. */
  revealFrom?: number | null;
  /** Sorted by price: the figure leads the type line and is spoken last. Off, the row is as shipped. */
  showPrice?: boolean;
  showAdded?: boolean;
  /**
   * Set symbols by set code. Given, every row shows the same facts on every sort (`same-info-flag.ts`) and `showPrice` and
   * `showAdded` do nothing. Null is the look before it.
   */
  setIcons?: Readonly<Record<string, string>> | null;
  totalCards: number;
  onShowMore: () => void;
  /**
   * The rows a filter or `Show more` asked for are still arriving (list payload plan, PR 4): the
   * list keeps the rows it drew and says so with `aria-busy`, and `Show more` ignores a press
   * while it waits. No drawn waiting state: the rows land in about one round trip.
   */
  busy?: boolean;
  /** `opener`: the row that was pressed, so the card window hands focus back to it (Safari and touch leave focus on <body>). */
  onOpen: (oracleId: string, opener: HTMLElement) => void;
  /** The row whose card is being fetched, which shows the click landed. */
  pendingOracleId?: string | null;
  /** Free alone with a deck (tool discovery call 1): a Find a deck control beside each Commander-legal row. */
  findADeck?: FindADeckButtons | null;
}) {
  const zone = useZone();
  // The store the figures are from (store preference), so each spoken price names it.
  const store = useStoreInfo();
  // The rows a `Show more` just added fade in one after another (E9); a filter or a new sort reveals nothing.
  return (
    // §Rows Scroll Container: flex-1, padding 2px 12px 12px mobile / 12px 34px 34px desktop, flex column, gap 6/7px
    <div aria-busy={busy || undefined} className="flex-1 flex flex-col gap-[6px] md:gap-[7px] px-[12px] md:px-[34px] pt-[2px] md:pt-[12px] pb-[12px] md:pb-[34px]">
      {/* The gloss travels WITH the view: a surface drawing a wordless mark carries the
          thing that decodes it, rather than trusting a caller to mount one above. */}
      <CollectionMarkKey />
      {cards.map((c, i) => {
        const reveal = revealOf(i, revealFrom);
        const state = c.availability ? availabilityState(c.availability) : "free";
        // Addendum 2 §1 gave over-committed a border tint. Card-rows call 4
        // moved it to an inset ring: a tinted border froze the row's hover
        // border, so an over-committed row was the one row on the surface that
        // did not answer the pointer. The ring states the same fact and leaves
        // the border free to do its own job.
        // Border color only: this row also swaps `--row-bg` on hover, which cannot ease, and the
        // availability seam reads it, so the fill must change in the same frame as the seam.
        const border = "[border:1px_solid_var(--border)] hover:[border:1px_solid_var(--border-strong)] transition-[border-color]";
        const overRing =
          state === "over" ? "[box-shadow:inset_0_0_0_1px_var(--avail-over-border)]" : "";
        const pending = pendingOracleId === c.oracleId;
        const spokenPrice = setIcons ? (c.kind === "token" ? null : priceSpoken(c.price, store)) : showPrice ? priceSpoken(c.price, store) : showAdded ? dateSpoken(c, zone) : null;
        const door = findADeck && !findADeck.illegal.has(c.oracleId) ? findADeck : null;
        const row = (
        <PreviewButton
          key={c.oracleId}
          imageUri={c.imageUri}
          foil={c.imageUri ? c.foil : undefined}
          type="button"
          onClick={(e) => !pending && onOpen(c.oracleId, e.currentTarget)}
          // Never `disabled`, for the reason CardDetailTrigger states: disabling
          // the focused row blurs it, and the modal's focus-return would then
          // have nothing to hand focus back to on close.
          {...waiting(pending)}
          style={reveal.style}
          // The FULL printed name, both faces of a two-faced card included — the
          // visible caption below is the front face and may clip, and this is a
          // real button, so the whole string is spoken here.
          // Every fact the cells draw silently is spoken here too: `collectionRowSpoken` below.
          aria-label={collectionRowSpoken(c, spokenPrice)}
          // §Row Container: grid template columns, gap 10/16px, padding 10px 12px / 12px 18px, radius 7px, bg --surface, border 1px --border
          // Background and border are utilities, not inline style: inline values
          // outrank the hover: variants and neither hover state ever lands.
          className={`${ROW_SHELL_GRID} ${door ? "max-md:rounded-b-none md:min-w-0 md:flex-1" : ""} text-left gap-[10px] md:gap-[16px] py-[10px] md:py-[12px] px-[12px] md:px-[18px] md:cursor-pointer bg-[color:var(--surface)] hover:bg-[color:var(--surface-raised)] [--row-bg:var(--surface)] hover:[--row-bg:var(--surface-raised)] ${border} ${overRing} [grid-template-columns:38px_1fr_76px_auto] md:[grid-template-columns:52px_1fr_90px_150px_92px_18px] ${setIcons ? "lg:[grid-template-columns:52px_1fr_90px_150px_100px_76px_18px]" : ""} ${reveal.className ?? ""}`}
        >
          <CollectionRowCells card={c} showPrice={showPrice} showAdded={showAdded} setIcons={setIcons} />
          {/* The desktop chevron, the row's last column. */}
          <span className="hidden md:block text-[14px]" style={{ color: "var(--fg-faint)" }}>
            ›
          </span>
        </PreviewButton>
        );
        if (!door) return row;
        // Free alone (tool discovery call 1, R4 Q8 A): a sibling of the row, never nested in it. On a phone the
        // strip sits under the row inside its outline; from md the button sits 6px beside it at its height.
        const name = printedNameOf(c);
        return (
          <div key={c.oracleId} data-find-a-deck-row="" className="flex flex-col md:flex-row md:gap-[6px]">
            {row}
            <FindADeckButton place="strip" cardName={name} onPress={(el) => door.onPress(c.oracleId, el, "strip")} />
            <FindADeckButton place="side" cardName={name} onPress={(el) => door.onPress(c.oracleId, el, "side")} />
          </div>
        );
      })}

      {cards.length < totalCards && (
        <GhostButton
          type="button"
          onClick={busy ? undefined : onShowMore}
          aria-busy={busy || undefined}
          className={`${TOUCH_HIT} mt-[6px] mx-auto text-[13px] px-[16px] py-[9px]`}
        >
          {collectionPlaceCopy.showMore(totalCards - cards.length)}
        </GhostButton>
      )}
    </div>
  );
});

function foilSpokenOf(c: BrowseListCard): string {
  const t = foilTallyOf(c);
  return t ? foilSpoken(t.finish, t.part) : "";
}

/**
 * What a collection row says aloud: the cells (`CollectionRowCells`) draw cost pips, bracket marks, the rarity dot
 * and the availability marker SILENTLY, so whichever control hosts them speaks this. `/collection` makes it the row
 * button's name; Settings' Kept back row (a div with a ✕) makes it the ✕'s description. One definition, so the two
 * cannot drift. `spokenPrice` is the price (or the sorted-by figure), spoken last, or null.
 */
export function collectionRowSpoken(c: BrowseListCard, spokenPrice: string | null = null): string {
  return availabilityCopy.collection.rowAria(
    // The finish rides the name, so it is heard straight after the card it describes.
    printedNameOf(c) + foilSpokenOf(c),
    c.typeLine,
    c.quantity,
    // The pips are `aria-hidden`, so without this clause a screen-reader user
    // gets no cost at all. `spokenManaCost` speaks every symbol of the front
    // face, never capped, and answers `no mana cost` for a land — which is the
    // honest reading of the empty cell, where the old land branch said nothing
    // and left silence indistinguishable from a missing label.
    `${c.primarySetCode}, ${c.printedRarity ?? c.rarity}, ${spokenManaCost(c.manaCost)}`,
    // Clause lands LAST, and only when there is one — a free card
    // produces today's exact string, unchanged.
    (c.availability ? markerAria(c.availability, { nameless: true }) : null) ?? undefined,
    // The facts, spoken once, in the place the reading order wants them. The
    // glyphs beside the name are aria-hidden so this is the only voicing.
    // The `!` (banned mark handoff, C1) is spoken ahead of the facts, as it is drawn ahead of them.
    c.notLegal || c.facts?.length
      ? cardMarkCopy.rowAria([...(c.notLegal ? [deckNoticesCopy.card.spoken] : []), ...(c.facts ?? []).map(cardFactName)])
      : null,
    // THE COMBO CLAUSE IS SPOKEN HERE and nowhere else: the glyph is aria-hidden and
    // the visible sentence replaces the type line, which a screen reader would
    // otherwise simply lose. Spoken in FULL — `you own both` rather than the phone's
    // `both yours` — because the shortening is about pixels and nothing here has any.
    c.comboPartner ? comboClauseSpoken(c.comboPartner.name, "ownBoth") : null,
  // The price, last: only while sorted by it, or always with `setIcons`. The drawn figure is aria-hidden.
  ) + (spokenPrice ? `, ${spokenPrice}` : "");
}

/**
 * The collection row's cells (quantity, name and marks, cost, set and type), without its button or its trailing column:
 * the ONE drawing of a collection row's content, used by `/collection` (with the chevron) and by Settings' Kept back
 * (with a ✕ to let the card go), so the two rows are the same component, not a copy.
 */
export function CollectionRowCells({ card: c, showPrice = false, showAdded = false, setIcons = null }: { card: BrowseListCard; showPrice?: boolean; showAdded?: boolean; setIcons?: Readonly<Record<string, string>> | null }) {
  const tally = foilTallyOf(c);
  return (
    <>
      {/* Quantity — §Row: Quantity Column: mono 13px mobile / 14px desktop, --accent-text, font-weight 500 */}
      <span className={`flex items-center gap-[4px] whitespace-nowrap font-mono text-[13px] md:text-[14px] font-medium${tally && c.quantity >= (tally.part ? 10 : 1000) ? " max-md:flex-wrap" : ""}`} style={{ color: "var(--accent-text)" }}>
        ×{c.quantity}
        {/* The foil glint in the count column, after `×N` (foil mark addendum): no new column, so every name
            keeps its full width. The phone column is 38px and the cell does not wrap, so `×10` to `×99` with a glint
            run up to ~9px past it, into the 10px gap before the name, and so do three digits. A part-foil tally (glint plus count) is wider,
            so it wraps under the count on the phone from `×10`; the glint alone wraps from `×1000` (the cap is far higher), so the name
            column is never reached. */}
        {tally && <FoilTally tally={tally} />}
      </span>

      {/* Name column — §Row: Name Column Container: min-width 0 */}
      <span className="min-w-0">
        {/* Name + availability marker share the line; Addendum 2 §1 puts the
            marker inline after the name, inside the existing 1fr cell, so
            neither grid template changes. */}
        <span className="flex items-center gap-[7px] md:gap-[9px] min-w-0">
          {/* §Row: Card Name — 14/15px 600, --fg, ellipsis. The name printed
              on the copy the player owns, front face only, single line.
              The `title` that used to carry the full string is gone: it is
              pointer-only recovery on a phone-first surface, and it would
              hover a stale oracle name over a printed one. The whole string
              rides the row button's own `aria-label` above — a real control
              — and the modal is the recovery path for the clip. */}
          <span
            className="truncate min-w-0 text-[14px] md:text-[15px] font-semibold"
            style={{ color: "var(--fg)" }}
          >
            {printedFaceName(c)}
          </span>
          {/* A token in Cards says so, first after its name. */}
          {c.kind === "token" && <TokenTag className="self-center" />}
          {/* The standing bracket facts, AFTER the name and BEFORE the availability
              marker. Both already live inline in this same `min-w-0` cell, so the
              order is the reading order: what the card is, then what this player's
              copies are doing. `shrink-0` on the mark and `truncate` on the name
              above means the name gives way and the glyph never does.

              aria-hidden here, unlike the decklist row, because THIS row composes
              its own accessible name on the button above — the fact clause is
              placed there explicitly, after the card's name, rather than being
              spoken twice out of order. */}
          {/* Not legal in Commander (banned mark handoff, B3): first after the name, ahead of the facts. Spoken by the
              row button's label above. */}
          {c.notLegal ? <NotLegalMark ground="--surface" /> : null}
          {(c.facts ?? []).map((fact) => (
            <FactTooltip key={fact} fact={fact}>
              <CardFactMark fact={fact} silent />
            </FactTooltip>
          ))}
          {/* THE COMBO MARK JOINS THE CLUSTER, last, after Round 1's fixed order. One more
              16px glyph in a row built for them — the row's height, grid and every column
              are unchanged, and nothing yields for it. */}
          {c.comboPartner && (
            <ComboMark
              partnerName={c.comboPartner.name}
              otherPartners={c.comboOtherPartners ?? 0}
            />
          )}
          {c.availability && (
            // `nameless` — /collection is the count-only vantage. No
            // `selfExcluded`: there is no deck to stand in here.
            //
            // Row density deliberately sets no family or size, because on a
            // decklist it rides a mono meta line (row 3.4). This cell is not
            // that: it is the sans name cell, so row 13.3's own typography
            // has to be supplied here or the label paints as body-size sans.
            //
            // Seam per row 13.4 — the over glyph's hairline has to be the
            // colour actually behind it, and that is the row surface, not
            // the page canvas the marker defaults to. --row-bg rather than a
            // fixed colour so it tracks the hover swap, as the decklist row
            // already does; pinned, it paints a hairline on hover.
            <AvailabilityMarker
              availability={c.availability}
              density="row"
              nameless
              seam="var(--row-bg)"
              className="shrink-0 font-mono text-[8.5px] font-semibold tracking-[0.02em]"
            />
          )}
        </span>
        {/* Mobile type line — §Row: Type Line (mobile): 11.5px, --fg-faint, truncate.
            UNTOUCHED by combo awareness: `/collection` draws a 16px marker in the cluster
            rather than a sentence, so nothing yields and this line stays as it was. */}
        {(setIcons && c.kind !== "token") || showPrice || showAdded ? (
          // Sorted by price or date added (or always, with `setIcons`), the figure leads the line and never truncates; the type gives way.
          <span className="flex md:hidden min-w-0 items-baseline gap-[6px]">
            {setIcons || showPrice ? (
              <PriceFigure code={setIcons && c.kind === "token" ? undefined : c.price} className="font-mono text-[11px] font-medium" />
            ) : (
              <DateFigure card={c} className="font-mono text-[11px] font-medium" />
            )}
            <span className="min-w-0 truncate text-[11.5px]" style={{ color: "var(--fg-faint)" }}>
              {c.typeLine}
            </span>
          </span>
        ) : (
          <span className="block md:hidden truncate text-[11.5px]" style={{ color: "var(--fg-faint)" }}>
            {c.typeLine}
          </span>
        )}
      </span>

      {/* §1b's cost track, now drawn by the app's ONE cost component.
          §1b said "every other card row in the app states mana cost" and then
          stated a mana value beside COLOUR IDENTITY instead — and identity
          folds in every hybrid symbol a card's abilities cost, so `Abzan
          Monument`, whose cost is `{2}` and whose ability costs `{1}{W}{B}{G}`,
          drew a 2 followed by three coloured pips and read as a four-colour
          two-drop. `CostPips` draws the card's own cost and nothing else.

          ONE element with a responsive width, never a desktop copy beside a
          phone copy: a duplicated subtree doubles the pips in the accessibility
          tree and reads as correct to a verifier looking at either width alone.
          A land carries no cost, so the cell is empty — the grid template fixes
          its width, so nothing ragged-edges and there is no disc to keep. */}
      <span className="flex w-[76px] md:w-[90px] items-center justify-end">
        {hasFrontFaceCost(c.manaCost) ? (
          <CostPips cost={c.manaCost} size={COST_PIP_SIZE} cap={COST_PIP_CAP} />
        ) : null}
      </span>
      {setIcons ? <SetPriceColumns card={c} icons={setIcons} /> : <SetRarityColumn card={c} showPrice={showPrice} showAdded={showAdded} />}
    </>
  );
}

/** The set and price columns, the same on every sort. */
function SetPriceColumns({ card, icons }: { card: BrowseListCard; icons: Readonly<Record<string, string>> }) {
  // A token has no price here.
  const price = card.kind === "token" ? undefined : card.price;
  return (
    <>
      {/* Phone: the symbol centered over its code, in one fixed 28px column, so both line up down the list. */}
      <span className="flex md:hidden w-[28px] flex-col items-center gap-[3px]">
        <SetSymbol card={card} icons={icons} />
        <span className="font-mono text-[10.5px] leading-none tracking-[0.04em]" style={{ color: "var(--fg-faint)" }}>
          {card.primarySetCode}
        </span>
      </span>

      {/* From md the price leads the type; from lg it has a right-aligned column of its own. */}
      <span className="hidden md:flex min-w-0 items-baseline gap-[8px]">
        <span className="contents lg:hidden">
          <PriceFigure code={price} className="font-mono text-[11.5px] font-medium" />
        </span>
        <span className="min-w-0 truncate font-sans text-[12.5px]" style={{ color: "var(--fg-muted)" }}>
          {card.typeLine}
        </span>
      </span>
      <span className="hidden lg:flex justify-end whitespace-nowrap">
        <PriceFigure code={price} className="font-mono text-[12.5px] font-medium" />
      </span>
      <span className="hidden md:flex items-center gap-[8px]">
        <SetSymbol card={card} icons={icons} />
        <span className="font-mono text-[11px]" style={{ color: "var(--fg-faint)" }}>
          {card.primarySetCode}
        </span>
      </span>
    </>
  );
}

function SetRarityColumn({ card, showPrice, showAdded }: { card: BrowseListCard; showPrice: boolean; showAdded: boolean }) {
  return (
    <>
      {/* Mobile: single trailing set code — §Row: Set Code (mobile): mono 10.5px, --fg-faint, letter-spacing 0.04em */}
      <span
        className="md:hidden font-mono text-[10.5px] tracking-[0.04em] text-right"
        style={{ color: "var(--fg-faint)" }}
      >
        {card.primarySetCode}
      </span>

      {/* Desktop-only trailing spans — displayed only ≥md */}
      {showPrice || showAdded ? (
        <span className="hidden md:flex min-w-0 items-baseline gap-[8px]">
          {showPrice ? (
            <PriceFigure code={card.price} className="font-mono text-[11.5px] font-medium" />
          ) : (
            <DateFigure card={card} className="font-mono text-[11.5px] font-medium" />
          )}
          <span className="min-w-0 truncate font-sans text-[12.5px]" style={{ color: "var(--fg-muted)" }}>
            {card.typeLine}
          </span>
        </span>
      ) : (
        <span
          className="hidden md:block truncate font-sans text-[12.5px]"
          style={{ color: "var(--fg-muted)" }}
        >
          {card.typeLine}
        </span>
      )}
      <span className="hidden md:flex items-center gap-[8px]">
        <span
          aria-hidden
          className="w-[7px] h-[7px] rounded-full block"
          style={{ background: RARITY_DOT[card.rarity] }}
        />
        <span className="font-mono text-[11px]" style={{ color: "var(--fg-faint)" }}>
          {card.primarySetCode}
        </span>
      </span>
    </>
  );
}
