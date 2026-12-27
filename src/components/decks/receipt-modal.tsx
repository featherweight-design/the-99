"use client";

import { useEffect, useId, useRef } from "react";

import { comboModal, type ComboModal } from "../../lib/bracket/combo-modal";
import type { Finding } from "../../lib/bracket/findings";
import { SPELLBOOK_SOURCE } from "../../lib/bracket/sources";
import { deckAnalysisCopy } from "../../lib/copy/deck-analysis";
import { useDialogA11y } from "../../lib/a11y/dialog";
import { inertExemptProps, useInertWhileOpen } from "../../lib/a11y/inert-page";
import type { CardRef, ComboLive } from "../../lib/profile/types";
import { RulesLine } from "../cards/oracle-text";
import { CardDetailTrigger, useCardDetailActionsIfAny, useCardDetailSelectIfAny, type SheetFooter, type Sibling } from "../cards/card-detail-context";
import { CostPips } from "../ui/cost-pips";
import { useMinWidth } from "../ui/use-min-width";
import { FindingMark } from "./finding-mark";
import { ArtLayer } from "../ui/art-layer";
import { ArrivalOrder } from "../ui/arrival-queue";
import { ComboGlyph } from "../cards/combo-glyph";
import { CardFactMark } from "../cards/card-fact-mark";
import { FactTooltip } from "../cards/fact-tooltip";
import { combosCloseCopy } from "../../lib/copy/combos-close";
import { producesInfiniteTurns } from "../../lib/spellbook/combo-features";
import { LinkOutLabel } from "../ui/link-out-icon";
import { SheetGrabber } from "../ui/sheet-grabber";
import { CardMissSlot } from "../ui/card-miss-slot";
import { useSheetDrag, type SheetDrag } from "../ui/sheet-drag";
import { useTallest, type TallestFloor } from "../ui/tallest";
import { FLOOR_PHONE, HELD_NARROW, HELD_WIDE } from "../ui/held-height";
import type { FindingArt } from "../../lib/decks/builder-figures";
import { cardSheetCopy } from "../../lib/copy/card-carousel";

/** What a receipt tile draws for a card: defined beside the function that builds it (`findingArtOf`). */
export type { FindingArt };

const copy = deckAnalysisCopy;

/**
 * The receipt: one chrome, two bodies — a tile grid for a list of cards, and the pair with its
 * steps for a combo.
 *
 * THE CARD MODAL STACKS ON IT (verdict addendum, ruling 1). A tile opens the card and this sheet
 * stays: dismissing the card lands on the receipt, dismissing the receipt lands on the tab, in the
 * order they were opened. Three pieces make that true, and each is somewhere else:
 *
 * - `useDialogA11y` ignores a key pressed inside another dialog, so Escape in the card modal
 *   closes that modal and not this one.
 * - The card modal mounts AFTER the provider's children at the same `z-50`, so it paints above
 *   this sheet without either one naming a z-index for the other.
 * - `registerSheet` tells the provider this sheet is underneath, and the card modal then drops
 *   its backdrop and, on a phone, starts lower so this sheet's header stays in view.
 *
 * DEPTH STOPS AT TWO. Nothing in this sheet but a card opens anything, and nothing in the card
 * modal opens a third sheet. The Spellbook link leaves the app, which is a different action.
 *
 * NO FACT MARK ON A TILE (ruling 2). The header already names the fact, so the same glyph on all
 * five members of a homogeneous set would carry nothing.
 */
export function ReceiptModal({
  finding,
  art,
  onClose,
}: {
  finding: Finding;
  art: FindingArt;
  onClose: () => void;
}) {
  const label = copy.findings.labels[finding.id];
  const siblings = finding.cards.map((c) => {
    const drawn = art.get(c.oracleId);
    return { oracleId: c.oracleId, name: drawn?.name ?? c.name, imageUri: drawn?.imageUri ?? null };
  });
  return (
    <ModalChrome
      mark={<FindingMark id={finding.id} />}
      backKind={cardSheetCopy.back.kinds.findings}
      width={760}
      title={label}
      aside={finding.count}
      closeLabel={copy.receipt.closeAria(label)}
      onClose={onClose}
    >
      {/* One reading order for the whole receipt, every combo and tile (`ArrivalOrder`). */}
      <ArrivalOrder>{finding.combos ? (
        <>
          {finding.combos.map((combo) => (
            <ComboBody key={combo.variantId} combo={comboModal(combo)} art={art} live={combo.live} />
          ))}
          {/* NOT LIVE (combo needs R1): after the combos that count, under their own heading, so the
              sheet's count and its first pairs agree. */}
          {finding.notLive.length > 0 ? (
            <>
              <div data-testid="receipt-not-live" className="flex flex-col gap-[4px] border-b border-b-[color:var(--border)] px-[16px] pt-[16px] pb-[12px] md:px-[18px]" style={{ backgroundColor: "var(--surface-rail)" }}>
                <h3 className="m-0 flex items-baseline gap-[8px] font-mono text-[10px] font-normal uppercase tracking-[0.14em]" style={{ color: "var(--fg-muted)" }}>
                  {copy.receipt.notLiveHeading}
                  <span style={{ color: "var(--fg-faint)" }}>{finding.notLive.length}</span>
                </h3>
                <p className="m-0 text-[12.5px] leading-[1.5]" style={{ color: "var(--fg-body)" }}>{copy.receipt.notLiveNote}</p>
              </div>
              {finding.notLive.map((combo) => (
                <ComboBody key={combo.variantId} combo={comboModal(combo)} art={art} live={combo.live} notLive />
              ))}
            </>
          ) : null}
        </>
      ) : (
        <ul
          // `content-start`: the sheet's body grows its only child to the phone sheet's height, and a grid's auto rows
          // would stretch to share that height out between them.
          className="m-0 list-none grid content-start grid-cols-2 md:grid-cols-4 gap-x-[11px] gap-y-[14px] md:gap-x-[12px] md:gap-y-[18px] px-[16px] py-[14px] md:px-[20px] md:pt-[18px] md:pb-[22px]"
          data-testid="receipt-grid"
        >
          {finding.cards.map((card) => (
            <li key={card.oracleId} className="min-w-0">
              <ReceiptTile card={card} art={art} siblings={siblings} />
            </li>
          ))}
        </ul>
      )}</ArrivalOrder>
    </ModalChrome>
  );
}

/**
 * The sheet every body the Analysis tab opens is drawn in: the receipt, the reasoning behind a
 * lean, what would have to go, and how we make these decisions. An optional mark, a title, an
 * optional aside (a count, or a qualifier), and close.
 *
 * FOUR WIDTHS, one per body (Analysis tab handoff §3): 760 for the receipt's four tiles across,
 * 700 for the reasoning's two plates and for what would have to go, 560 for how we make these
 * decisions, and 640 for the swap tools' stand-ins sheet (audit F7). `ground` is the reasoning's `--elevated` against everyone else's `--surface-raised`.
 *
 * `backLabel` is what a card stacked on this sheet calls it: `← {backLabel}` in the card's close
 * slot. It defaults to the title, which is right for every sheet but what would have to go,
 * whose title is a sentence and whose way back is the sheet's own name instead, at both widths
 * (Hugh, 2026-10-05 — the bracket name alone read as a place in the climb, not a way back here).
 */
export function ModalChrome({
  mark,
  title,
  aside,
  closeLabel,
  closeHeld,
  mayStay = false,
  onClose,
  width,
  backLabel = title,
  backKind,
  ground = "var(--surface-raised)",
  titleClassName = "truncate leading-tight text-[15px] md:text-[16px]",
  stackFooter,
  overCard,
  pendingName,
  titleNode,
  eyebrow,
  titleAfter,
  lead,
  foot,
  fit = false,
  small = false,
  tallest,
  cap = false,
  stand = false,
  hold = false,
  back,
  initialFocusRef,
  returnFocusRef,
  unstacked = false,
  children,
}: {
  mark?: React.ReactNode;
  title: string;
  /**
   * Where focus lands when the sheet opens. Unset, it is the sheet's heading (focusable by script, never by Tab, and
   * drawn with no ring), so the reader hears the sheet's name and no control is lit at open. Never the ✕, which is
   * the first control in DOM order and where focus used to fall (Hugh, 2026-11-21). A sheet whose first job is
   * typing passes its field.
   */
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  /** Where focus returns on close, when the opener may be gone or is not the last focused control (as `SocialModal`'s). Unset, the opener. */
  returnFocusRef?: React.RefObject<HTMLElement | null>;
  /**
   * The sheet never stands under a card: it registers no sheet with the card in front, so that card keeps drawing as it
   * was (its Find a deck picker stays mounted, and with it the opener whose state holds this sheet). For a sheet with no
   * card to open from it, raised over a surface that is itself under a card (the credits modal, over the picker).
   */
  unstacked?: boolean;
  /** The dialog's name while `title` is empty (a sheet whose title waits on its reads): read, never drawn. */
  pendingName?: string;
  /** The eyebrow header's title when it names another reader (a `PersonText`): drawn in place of `title`, which is then empty. */
  titleNode?: React.ReactNode;
  aside?: React.ReactNode;
  closeLabel: string;
  /** The ✕ is held while an action is in flight (Rule 0 close, C7): dimmed, aria-disabled, and its press does nothing. */
  closeHeld?: boolean;
  /** `onClose` may keep the sheet open (a "Discard?" to answer), so a swipe comes back up rather than leaving. */
  mayStay?: boolean;
  onClose: () => void;
  width: 480 | 520 | 560 | 600 | 640 | 700 | 760 | 900;
  /**
   * The phone sheet sizes to its rows, up to the usual 52px from the top, with the 18px top radius
   * (the credits modal), rather than standing at that full height. Unset, the
   * sheet is as shipped.
   */
  fit?: boolean;
  /**
   * Desktop only: a question with two buttons, or one field, keeps its own size there instead of the 360px every other
   * sheet stands at least (Hugh, 2026-12-22; docs/agents/sheet-height.md, M3). The phone sheet takes the minimum anyway.
   */
  small?: boolean;
  /**
   * A short sheet that swaps one state for another (a form for its thank-you, rows that leave) keeps the greatest height
   * it has reached, at both widths (docs/agents/sheet-height.md, S4). A number, or `[phone, desktop]`, is the height it
   * opens at when a later state is the tallest. For a sheet that fits its content; `hold` and `stand` need none.
   */
  tallest?: true | TallestFloor;
  /**
   * The confirmation's caps (Suggested changes v2, handoff H6 and the Apply board): min(640px, 100dvh − 96px) tall on
   * desktop, and a phone sheet sized to its rows up to 88% of the screen, so a 20 + 20 confirmation scrolls its lists
   * under a head and foot that stay. Not combined with `fit`, `stand` or `overCard`. Unset, the sheet is as shipped.
   */
  cap?: boolean;
  /**
   * Desktop: the sheet stands at its cap (85dvh, or the over-a-card cap) whether its body is loading or loaded, rather
   * than hugging its content, so the answer arriving moves nothing (Hugh, 2026-10-27, the stand-ins sheet: its loader
   * is a fixed block and its answer anything from one sentence to every group). The phone sheet already stands at its
   * full height. Unset, the sheet hugs its content as shipped.
   */
  stand?: boolean;
  /**
   * One height from open to close, for a sheet whose content can change: steps, tabs, a search, folds, a loading list
   * (Hugh, 2026-12-21; docs/agents/sheet-height.md, S1 and S2). Desktop: 760px at 700 wide and up, else 640px, never past
   * 85dvh; over a card it is 640px at every width, inside that cap. Phone: 52px below the top. Wins over `fit`, `cap` and `stand`.
   */
  hold?: boolean;
  /** A mono kicker over the title, and a sentence under it (the pass sheet's head, `Pass Sheet.dc.html`
   *  `.hd2`): the header then grows with them rather than holding the 43px line. */
  eyebrow?: React.ReactNode;
  /** Right beside the eyebrow header's title, outside the heading (the AI icon). */
  titleAfter?: React.ReactNode;
  lead?: React.ReactNode;
  /** Pinned under the scrolling body, outside it (the pass sheet's Undo and Done). */
  foot?: React.ReactNode;
  /**
   * A body pushed inside the sheet (combos close, `.bk2`): the header is `← {label}` and the close,
   * and the title is read, never drawn. The way back is the caller's; Escape and Back still close the sheet.
   */
  back?: SheetBack;
  backLabel?: string;
  /** The short kind a card stacked on this sheet calls it (`combo`): the pill reads `← Back to {kind}`. Absent, `← Back`. */
  backKind?: string;
  ground?: string;
  /**
   * The title's size and how it fits. Every title is one truncated line but what would have to
   * go's, which is a sentence: 14px on a phone and wrapping to a second line inside the pinned
   * 43px header rather than losing its end, as the 390 frame draws it.
   */
  titleClassName?: string;
  /** What a card stacked over this sheet draws in place of its Mana Pool link (the stand-ins' Take). */
  stackFooter?: SheetFooter;
  /**
   * The sheet opened over a card (the swap tools' door, addendum §3). The card stays under it, at
   * full size on the phone (stacked sheets R1, call 7), with this sheet at its usual 52 and 40px down
   * on desktop, over a lighter scrim; its close is the way back to that card, `← {name}` at both
   * widths, named `Back to {name}`.
   */
  overCard?: { name: string; backAria: string };
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  // Outside a CardDetailProvider (the admin's Revoke confirm) no card ever stacks on the sheet.
  const detail = useCardDetailActionsIfAny();
  const registerSheet = detail?.registerSheet;
  const cardUp = useCardDetailSelectIfAny((s) => s.openOracleId !== null, false);
  const revealing = useCardDetailSelectIfAny((s) => s.revealing, false);
  useTallest(ref, tallest !== undefined, tallest === true ? 0 : tallest);
  useDialogA11y(ref, onClose, { initialFocusRef: initialFocusRef ?? headingRef, returnFocusRef });
  const inertRef = useInertWhileOpen(true);
  // The phone sheet's handle and its head drag it down to dismiss. A drag never closes what the ✕ would not: a held
  // sheet (an action in flight) snaps back.
  const drag = useSheetDrag(true, () => {
    if (!closeHeld) onClose();
  }, { leaves: !closeHeld && !mayStay });
  // The footer is read through a ref, so a sheet whose state moves does not re-register itself (and
  // flicker the stacked card's way back) on every render.
  const footerRef = useRef(stackFooter);
  useEffect(() => {
    footerRef.current = stackFooter;
  });
  const hasFooter = stackFooter !== undefined;
  const onCard = overCard !== undefined;
  useEffect(
    () => (unstacked ? undefined : registerSheet?.(backLabel, hasFooter ? (id, layout, priced) => footerRef.current?.(id, layout, priced) ?? null : undefined, onCard, backKind)),
    [registerSheet, backLabel, hasFooter, onCard, backKind, unstacked],
  );

  // The card in front of this one. The sheet steps down a ground behind it, which is the second
  // half of what lets a reader see where a dismissal lands.
  // While the card drops (`revealing`) the sheet already draws as itself, so it fades back at its own
  // ground rather than stepped down and then snapping.
  const behind = cardUp && !revealing;
  // On the phone a card REPLACES this sheet (stacked sheets R1, call 1): the sheet stays mounted
  // with its scroll kept, but it is not drawn, not pressable and not announced while the card is up.
  // Desktop keeps the stepped ground beside the card.
  //
  // NOT `inert`, though the handoff names it. The card closes, and hands focus back to its opener in
  // this sheet, in the commit BEFORE this sheet re-renders without the flag, so an inert sheet
  // refused the focus and it fell to <body> (measured in Chromium and WebKit at 390). The card's own
  // dialog already traps Tab, so `inert` added nothing a keyboard reader could reach.
  const narrow = !useMinWidth("(min-width: 768px)");
  // Covered for assistive technology and presses until the card has really closed (#1268): the card
  // is still the modal dialog while it drops. Only the drawing comes back early.
  const covered = cardUp && narrow;
  const hidden = covered && !revealing;

  return (
    <div
      ref={inertRef}
      className={
        "fixed inset-0 z-50 flex items-end justify-center "
        // Over a card, the sheet's top sits 40px under the card's, which is centred at its own height.
        + (onCard ? "md:items-start md:pt-[calc((100dvh-min(620px,85dvh))/2+40px)]" : "md:items-center")
        // Fading under the card's rise, and back under its drop (stacked sheets R1, motion).
        + (hidden ? " motion-safe:transition-opacity motion-safe:duration-[240ms]" : " motion-safe:transition-opacity motion-safe:duration-200")
      }
      role="presentation"
      onClick={onClose}
      // Covered, it is hidden by the card over it, and stays out of any hold (it is already hidden and takes no press): an inert sheet refuses the focus the card hands back to its opener on close.
      {...(covered ? inertExemptProps : {})}
      aria-hidden={covered || undefined}
      data-hidden-under-card={covered || undefined}
      style={{
        background: `color-mix(in oklab, var(--bg) ${onCard ? 60 : 72}%, transparent)`,
        opacity: hidden ? 0 : undefined,
        pointerEvents: covered ? "none" : undefined,
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="receipt-modal"
        data-behind={behind || undefined}
        onClick={(e) => e.stopPropagation()}
        className={
          // Phone: a sheet from 52px down, over a card too (stacked sheets R1, call 7: the card under
          // it no longer steps down to 52, so neither does this sheet to 96). Desktop: centered.
          "flex flex-col w-full border-t anim-sheet-in-phone "
          + (hold ? "rounded-t-[14px] h-[calc(100%-52px)] " : cap ? "rounded-t-[18px] max-h-[88%] " + FLOOR_PHONE + " " : fit ? "rounded-t-[18px] max-h-[calc(100%-52px)] max-md:min-h-[min(max(360px,var(--sheet-min,0px)),calc(100%-52px))] " : "rounded-t-[14px] h-[calc(100%-52px)] ")
          + "md:rounded-[14px] md:border overflow-hidden "
          // Over a card its top is pushed down, so its height is capped to end 20px above the fold. A sheet that
          // `stand`s is that cap tall; any other hugs its content up to it.
          + (hold ? (onCard ? HELD_OVER_CARD : width >= 700 ? HELD_WIDE : HELD_NARROW) + " "
            : onCard
            ? (stand ? "md:h-[calc((100dvh+min(620px,85dvh))/2-60px)] " : "md:h-auto " + (small ? "" : "md:min-h-[min(360px,calc((100dvh+min(620px,85dvh))/2-60px))] ")) + "md:max-h-[calc((100dvh+min(620px,85dvh))/2-60px)] "
            : cap ? "md:h-auto md:max-h-[min(640px,calc(100dvh-96px))] " + (small ? "" : "md:min-h-[min(360px,calc(100dvh-96px))] ")
            : (stand ? "md:h-[85dvh] " : "md:h-auto " + (small ? "md:min-h-[min(var(--sheet-min,0px),85dvh)] " : "md:min-h-[min(max(360px,var(--sheet-min,0px)),85dvh)] ")) + "md:max-h-[85dvh] ")
          + WIDTH_CLASS[width]
          // Behind a card its edge steps down with its ground, as the addendum's §5a draws it.
          + (behind ? "border-[color:var(--border)]" : "border-[color:var(--border-strong)]")
        }
        style={{
          background: behind ? "var(--surface-sunken)" : ground,
          boxShadow: "var(--modal-shadow)",
          ...drag.style,
        }}
      >
        <ModalPanel
          titleId={titleId}
          headingRef={headingRef}
          title={title}
          pendingName={pendingName}
          titleNode={titleNode}
          mark={mark}
          aside={aside}
          closeLabel={closeLabel}
          closeHeld={closeHeld}
          onClose={onClose}
          overCard={overCard}
          titleClassName={titleClassName}
          behind={behind}
          eyebrow={eyebrow}
          titleAfter={titleAfter}
          lead={lead}
          foot={foot}
          back={back}
          drag={drag}
          headDrag={narrow}
        >
          {children}
        </ModalPanel>
      </div>
    </div>
  );
}

/**
 * The inside of `ModalChrome`'s sheet: its header (mark, title, aside, and the close or the way back to a card) over its
 * scrolling body. Its own component so a figure can draw a sheet IN PLACE (the About entry for friends' spares draws
 * the spares-only modal on the page, inert, inside a box of the sheet's own border and ground), with none of the
 * overlay, the focus trap or the stacked-card wiring `ModalChrome` adds around it.
 */
export function ModalPanel({
  titleId,
  headingRef,
  title,
  pendingName,
  titleNode,
  mark,
  aside,
  closeLabel,
  closeHeld,
  onClose,
  overCard,
  titleClassName = "truncate leading-tight text-[15px] md:text-[16px]",
  behind = false,
  eyebrow,
  titleAfter,
  lead,
  foot,
  back,
  grabber = false,
  drag,
  headDrag = false,
  children,
}: {
  titleId?: string;
  /** The heading `ModalChrome` sends focus to at open. */
  headingRef?: React.Ref<HTMLHeadingElement>;
  title: string;
  pendingName?: string;
  titleNode?: React.ReactNode;
  mark?: React.ReactNode;
  aside?: React.ReactNode;
  closeLabel: string;
  /** The ✕ is held while an action is in flight (Rule 0 close, C7): dimmed, aria-disabled, and its press does nothing. */
  closeHeld?: boolean;
  onClose: () => void;
  overCard?: { name: string; backAria: string };
  titleClassName?: string;
  /** A card stands in front of the sheet: the header and body step down. */
  behind?: boolean;
  eyebrow?: React.ReactNode;
  /** Right beside the eyebrow header's title, outside the heading (the AI icon). */
  titleAfter?: React.ReactNode;
  lead?: React.ReactNode;
  foot?: React.ReactNode;
  back?: SheetBack;
  /** A visual-only handle, for a figure that draws the sheet in place. A sheet with a `drag` draws its own. */
  grabber?: boolean;
  /** The phone sheet's drag-to-dismiss (`ModalChrome`'s): the handle takes it, and the header when `headDrag`. */
  drag?: SheetDrag;
  headDrag?: boolean;
  children: React.ReactNode;
}) {
  const header = (
    <>
      {back !== undefined ? (
        // `.bk2`: the way back to what the body was pushed from, and the close.
        <div
          className="flex flex-none items-center gap-[8px] min-h-[52px] pl-[16px] pr-[8px] border-b border-b-[color:var(--border)] border-[color:var(--border)]"
          style={{ opacity: behind ? 0.55 : undefined }}
        >
          <h2 ref={headingRef} id={titleId} tabIndex={-1} className="sr-only outline-none">{title}</h2>
          <button
            type="button"
            onClick={back.onBack}
            aria-label={back.aria}
            // Where focus lands when the body is pushed (the caller finds it by this).
            data-sheet-back
            className="-ml-[8px] inline-flex min-h-[44px] min-w-0 items-center gap-[8px] rounded-[8px] bg-transparent border-0 px-[8px] cursor-pointer font-sans text-[13.5px] font-medium text-[color:var(--fg)]"
          >
            <span aria-hidden="true" className="text-[16px] text-[color:var(--fg-muted)]">←</span>
            <span className="min-w-0 truncate">{back.label}</span>
          </button>
          <button
            type="button"
            onClick={closeHeld ? undefined : onClose}
            aria-label={closeLabel}
            aria-disabled={closeHeld || undefined}
            className="aria-disabled:cursor-default ml-auto flex flex-none h-[44px] w-[44px] items-center justify-center bg-transparent border-0 font-mono text-[15px] cursor-pointer text-[color:var(--fg-muted)] focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[color:var(--accent)] rounded-[10px]"
          >
            ×
          </button>
        </div>
      ) : eyebrow !== undefined ? (
        // `.hd2`: the eyebrow, the title and the sentence in one column beside the 44px close.
        <div
          className="flex flex-none items-start gap-[10px] py-[10px] pl-[18px] pr-[8px] border-b border-b-[color:var(--border)] border-[color:var(--border)]"
          style={{ opacity: behind ? 0.55 : undefined }}
        >
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="m-0 font-mono text-[9.5px] uppercase tracking-[0.14em] text-[color:var(--accent-text)]">{eyebrow}</p>
            <div className="mt-[4px] flex min-w-0 items-center gap-[9px]">
              <h2
                ref={headingRef}
                id={titleId}
                tabIndex={-1}
                className="m-0 min-w-0 font-display text-[17px] font-bold leading-tight outline-none"
                style={{ color: behind ? "var(--fg-muted)" : "var(--fg)" }}
              >
                {titleNode ?? title}
              </h2>
              {titleAfter}
            </div>
            {lead != null ? <p className="m-0 mt-[4px] text-[12.5px] leading-[1.5] text-[color:var(--fg-body)]">{lead}</p> : null}
          </div>
          <button
            type="button"
            onClick={closeHeld ? undefined : onClose}
            aria-label={closeLabel}
            aria-disabled={closeHeld || undefined}
            className="aria-disabled:cursor-default flex flex-none h-[44px] w-[44px] items-center justify-center bg-transparent border-0 font-mono text-[15px] cursor-pointer text-[color:var(--fg-muted)] focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[color:var(--accent)] rounded-[10px]"
          >
            ×
          </button>
        </div>
      ) : (
      <div
        className="flex flex-none items-center gap-[9px] md:gap-[10px] h-[43px] px-[16px] md:h-auto md:px-[18px] md:py-[14px] border-b border-b-[color:var(--border)] border-[color:var(--border)]"
        style={{ opacity: behind ? 0.55 : undefined }}
      >
        {mark}
        <h2
          ref={headingRef}
          id={titleId}
          // Focusable by script, never by Tab: where the control a reader was on is gone (a
          // stand-in's Take replaces its own row), focus lands on the sheet's name.
          tabIndex={-1}
          // At least one line tall while its title waits (`pendingName`), so the header does not grow 4px when the
          // title lands over a sheet that stands at its height (Hugh, 2026-10-27).
          className={"m-0 min-h-[1lh] min-w-0 font-display font-bold outline-none " + titleClassName}
          style={{ color: behind ? "var(--fg-muted)" : "var(--fg)" }}
        >
          {title || (pendingName ? <span className="sr-only">{pendingName}</span> : null)}
        </h2>
        {aside != null ? (
          <span className="min-w-0 truncate font-mono text-[11.5px] md:text-[12px]" style={{ color: "var(--fg-faint)" }}>
            {aside}
          </span>
        ) : null}
        {/* Over a card, the way back to it is `← {card}` at both widths (stacked sheets R1, call 7),
            in place of the ×. 44px to press: the header is pinned to 43px on the phone, so the
            pill's 32px plate carries an invisible band reaching the full height. */}
        {overCard ? (
          <button
            type="button"
            onClick={onClose}
            aria-label={overCard.backAria}
            className="relative inline-flex ml-auto min-w-0 max-w-[60%] flex-none items-center gap-[6px] h-[32px] px-[12px] rounded-full text-[12.5px] font-semibold leading-none whitespace-nowrap cursor-pointer text-[color:var(--fg)] bg-[color:var(--elevated)] [border:1px_solid_var(--border-strong)] before:absolute before:inset-x-0 before:-inset-y-[6px] before:content-['']"
          >
            <span aria-hidden="true">←</span>
            <span className="min-w-0 truncate">{overCard.name}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={closeHeld ? undefined : onClose}
            aria-label={closeLabel}
            aria-disabled={closeHeld || undefined}
            className="aria-disabled:cursor-default ml-auto -mr-[10px] md:-my-[14px] flex flex-none h-[44px] w-[44px] items-center justify-center bg-transparent border-0 font-mono text-[14px] cursor-pointer text-[color:var(--fg-faint)] focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[color:var(--accent)] rounded-[10px]"
          >
            ×
          </button>
        )}
      </div>
      )}
    </>
  );
  return (
    <>
      {drag ? (
        <SheetGrabber handlers={drag.handle} className="touch-none cursor-grab pt-[10px] pb-[6px]" />
      ) : grabber ? (
        <SheetGrabber />
      ) : null}
      {drag && headDrag ? (
        // NOT aria-hidden, unlike the handle: this wraps the title. A press on a control inside it stays that control's.
        <div {...drag.head} className="flex-none touch-none" data-sheet-drag="header">
          {header}
        </div>
      ) : (
        header
      )}
      {/* Behind a card the body steps down further than the header (0.35 against 0.55): the
          header is the strip that says where a dismissal lands, and the body is only context.
          `overscroll-contain` (Hugh, 2026-10-03) stops a scroll of this body at either end
          from chaining into the page behind the modal.
          A column whose ONE child grows (Hugh, 2026-10-27): on the phone the sheet stands at its full height, so the
          sheet's own column fills the body and a loading block in it (`SheetLoading`, `flex-1`) fills what is left,
          rather than standing at its minimum over empty sheet. The flex chain #2234 continued for a place tab's
          loading screen. A sheet taller than the body still scrolls: growing never shrinks a child below its content. Only
          an only child: a body of several children would otherwise share the free height out between them. */}
      <div className="flex flex-1 min-h-0 flex-col overflow-y-auto overscroll-contain [&>:only-child]:grow" style={{ opacity: behind ? 0.35 : undefined }}>
        {children}
      </div>
      <CardMissSlot />
      {foot != null ? <div className="flex-none" style={{ opacity: behind ? 0.55 : undefined }}>{foot}</div> : null}
    </>
  );
}

/** `ModalChrome`'s `back`: the pushed body's way back, `← {label}`, named `aria`. */
export type SheetBack = {
  label: string;
  aria: string;
  onBack: () => void;
};

/** A held sheet over a card: its top is pushed down, so it also ends 20px above the fold. */
const HELD_OVER_CARD = "md:h-[min(640px,85dvh,calc((100dvh+min(620px,85dvh))/2-60px))]";

// Literal class strings, so Tailwind sees each one.
const WIDTH_CLASS = {
  480: "md:w-[480px] ",
  520: "md:w-[520px] ",
  560: "md:w-[560px] ",
  600: "md:w-[600px] ",
  640: "md:w-[640px] ",
  700: "md:w-[700px] ",
  760: "md:w-[760px] ",
  900: "md:w-[900px] ",
} as const;

/** A card: its art, its name under it, and a press that opens the card modal on top. A tile draws no hover preview (Hugh, 2026-10-16 UTC). */
export function ReceiptTile({
  card,
  art,
  siblings,
  width,
  where,
  missing = false,
  press = true,
  onStill,
  tilt,
}: {
  card: CardRef;
  art: FindingArt;
  siblings: readonly Sibling[];
  /** A fixed plate width, for the combo body. The grid sizes its own. */
  width?: number;
  /**
   * A line under the name saying where this card is for the reader (combos close, `How-It-Works.dc.html`
   * `.pl .ps`): mono 10px, its dot 6px from its words. Unset, the tile is as shipped.
   */
  where?: React.ReactNode;
  /** The piece a combo is missing: its art carries the 1.5px dashed accent outline (`.pl.miss`). */
  missing?: boolean;
  /**
   * The plate opens its card. False for the card a combo was opened FROM (card details' combo, UI-3
   * OPEN-10): it is the card under the sheet, and opening it again would stack it on itself.
   */
  press?: boolean;
  /** With `press` false: what the plate does instead. Every piece of a combo is a press, so the card under the sheet closes the sheet back to it. */
  onStill?: () => void;
  /** Degrees the card art leans (a combo pair). Only the art turns: the name and where-line under it stay level. */
  tilt?: number;
}) {
  const drawn = art.get(card.oracleId);
  const name = drawn?.name ?? card.name;
  // The where-line describes the plate's press, so focusing a plate also says where the card is.
  const whereId = useId();
  // The grid's tiles are the 760 receipt's (3a); the combo body's fixed plates are unchanged.
  const tileClass = "flex w-full flex-col items-stretch text-left " + (width ? "gap-[5px] md:gap-[6px]" : "gap-[6px] md:gap-[7px]");
  const body = (
    <>
      <span
        data-missing-piece={missing || undefined}
        className={
          "relative block w-full overflow-hidden border border-[color:var(--border-strong)] "
          + (width ? "rounded-[6px]" : "rounded-[8px]")
          + (missing ? " [outline:1.5px_dashed_var(--accent)] outline-offset-2" : "")
        }
        style={{
          aspectRatio: "63 / 88",
          backgroundColor: "var(--elevated)",
          // Each card turns about its inner bottom corner (the drawn design's origin), so the pair meets at the + disc.
          ...(tilt ? { transform: `rotate(${tilt}deg)`, transformOrigin: tilt < 0 ? "bottom right" : "bottom left" } : null),
        }}
      >
        {drawn?.imageUri ? <ArtLayer src={drawn.imageUri} /> : null}
      </span>
      {/* 11.5 / 12px in the receipt's grid, where a tile is ~172px at both widths; the combo body's
          fixed 96px plates keep the smaller name, since that body is unchanged. */}
      <span className={(width ? "text-[11px] md:text-[10.5px]" : "text-[11.5px] md:text-[12px]") + " leading-[1.3]"} style={{ color: "var(--fg-body)" }}>
        {name}
      </span>
      {where != null ? (
        <span id={whereId} data-plate-where className="flex items-start gap-[6px] font-mono text-[10px] leading-[14px] text-[color:var(--fg-body)] [&>[data-dot]]:mt-[3px]">
          {where}
        </span>
      ) : null}
    </>
  );
  if (!press && onStill) {
    return (
      <button type="button" onClick={onStill} data-testid="receipt-tile" data-plate-still aria-describedby={where != null ? whereId : undefined} className={tileClass + " cursor-pointer"} style={width ? { width } : undefined}>
        {body}
      </button>
    );
  }
  if (!press) {
    return (
      <div data-testid="receipt-tile" data-plate-still className={tileClass} style={width ? { width } : undefined}>
        {body}
      </div>
    );
  }
  return (
    <CardDetailTrigger
      oracleId={card.oracleId}
      name={name}
      siblings={siblings}
      imageUri={drawn?.imageUri ?? null}
      describedBy={where != null ? whereId : undefined}
      testId="receipt-tile"
      className={tileClass}
      style={width ? { width } : undefined}
    >
      {body}
    </CardDetailTrigger>
  );
}

/**
 * One combo: the pair, what it produces, what it costs to execute, Spellbook's steps, and what
 * must already be true. Every word in the body but the labels is Spellbook's.
 *
 * Shared with the benchmark ledger's win speed (audit build rule 4), which passes `stats` (the
 * line's odds and what finds it, under the chips) and `siblings` (every piece of every line, so a
 * plate's Prev/Next walks the whole ledger).
 *
 * And with combos one piece away (combos close R1 call 4, R1b), which passes `oneAway`: each plate
 * says where that piece is, the missing one is outlined, the title leads with the lemniscate, the
 * body's two columns stand 18 apart from md (`How-It-Works.dc.html` `.md .cbd`), and the foot is its
 * own (`.cft`): the Spellbook link bottom left and the caller's action bottom right, with no
 * "assembled" line. Unset, the receipt and the ledger draw exactly as they shipped.
 */
export function ComboBody({
  combo,
  art,
  stats,
  siblings: allSiblings,
  oneAway,
  untitled = false,
  live,
  notLive = false,
}: {
  combo: ComboModal;
  /** What this deck has for the combo's Needs line (combo needs R1). Absent: drawn as today. */
  live?: ComboLive;
  /** A held combo this deck can't make go off: its foot says it isn't counted. */
  notLive?: boolean;
  art: FindingArt;
  /** The sheet's head already names the pair (the feed's `.hd2`, small items 12 PR 3b): the body drops its own title. */
  untitled?: boolean;
  stats?: React.ReactNode;
  siblings?: readonly Sibling[];
  oneAway?: {
    /** The plates take no press (an Add is in flight): no card may stack on the combo while it lands. */
    platesInert?: boolean;
    /** The plate's where-line for each piece. */
    where: (oracleId: string) => React.ReactNode;
    /** The piece outlined as missing; none for a combo the deck holds whole (card details, UI-3). */
    missingOracleId?: string;
    /** A plate that is not a press: the card the combo was opened from (card details, UI-3 OPEN-10). */
    stillOracleId?: string;
    /** The still plate's press: back to the card under the sheet. */
    onStill?: () => void;
    /** Bottom right of the foot: the compact Add. */
    action: React.ReactNode;
  };
}) {
  const names = combo.cards.map((c) => art.get(c.oracleId)?.name ?? c.name);
  const siblings = allSiblings ?? combo.cards.map((c) => ({ oracleId: c.oracleId, name: art.get(c.oracleId)?.name ?? c.name, imageUri: art.get(c.oracleId)?.imageUri ?? null }));
  // A pair leans as the drawn design does (small items 12, call 1: 2.5 degrees, the first plate counter-clockwise, the second clockwise); three or more stand flat.
  const pair = combo.cards.length === 2;
  return (
    <section className="border-b border-b-[color:var(--border)] border-[color:var(--border)] last:border-b-0" data-testid="receipt-combo">
      <div className="flex flex-col md:flex-row gap-[16px] px-[16px] py-[16px] md:gap-[20px] md:px-[18px] md:py-[18px]">
        {/* The pair leads: two plates at card shape, 150 on the phone and 128 from md, a + disc between. */}
        <div
          className="flex flex-none flex-wrap items-start justify-center gap-[14px] md:w-[288px] md:self-start"
          inert={oneAway?.platesInert || undefined}
          data-plates
        >
          {combo.cards.map((card, i) => (
            <div
              key={card.oracleId}
              data-plate
              // The first plate sits above the second: its + disc hangs over the gap into the next plate. Only the card art leans (ReceiptTile `tilt`); text never tilts.
              className={"relative w-[150px] md:w-[128px]" + (i === 0 ? " z-[1]" : "")}
            >
              <ReceiptTile
                card={card}
                art={art}
                siblings={siblings}
                where={oneAway?.where(card.oracleId)}
                missing={oneAway?.missingOracleId !== undefined && oneAway.missingOracleId === card.oracleId}
                press={oneAway?.stillOracleId !== card.oracleId}
                onStill={oneAway?.onStill}
                tilt={pair ? (i === 0 ? -2.5 : 2.5) : undefined}
              />
              {i < combo.cards.length - 1 ? (
                <span
                  data-plate-plus
                  aria-hidden
                  className="absolute left-[calc(100%-8px)] top-[calc(150px*88/63/2-15px)] md:top-[calc(128px*88/63/2-15px)] z-[1] flex h-[30px] w-[30px] items-center justify-center rounded-full border border-[color:var(--border-strong)] font-mono text-[15px] text-[color:var(--accent-text)]"
                  style={{ backgroundColor: "var(--elevated)" }}
                >
                  +
                </span>
              ) : null}
            </div>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-[12px]">
          {untitled ? null : (
          <h3
            className="m-0 flex flex-wrap items-center gap-x-[8px] font-display font-bold text-[18px] md:text-[19px] leading-[1.25]"
            style={{ color: "var(--fg)" }}
          >
            <span className="inline-flex items-center gap-[5px]">
              <ComboGlyph />
              {/* A combo that loops turns keeps its turn-again mark beside the lemniscate, as on its row. */}
              {producesInfiniteTurns(combo.produces) ? (
                <FactTooltip sentence={combosCloseCopy.sheet.loopMark}>
                  <CardFactMark fact="extraTurns" />
                </FactTooltip>
              ) : null}
            </span>
            {names.map((n, i) => (
              <span key={i}>
                {i > 0 ? <span style={{ color: "var(--fg-faint)", fontWeight: 400 }}> + </span> : null}
                {/* In the benchmarks ledger (which passes its own siblings) each name opens its card
                    too, as the ledger's State Coverage draws it; the receipt keeps plain names. */}
                {allSiblings ? (
                  <CardDetailTrigger
                    oracleId={combo.cards[i].oracleId}
                    name={n}
                    siblings={siblings}
                    imageUri={art.get(combo.cards[i].oracleId)?.imageUri ?? null}
                    preview
                    className="inline cursor-pointer border-b border-dotted border-b-[color:var(--accent)] text-left"
                  >
                    {n}
                  </CardDetailTrigger>
                ) : n}
              </span>
            ))}
          </h3>
          )}
          {combo.produces.length > 0 ? (
            <ul className="m-0 p-0 list-none flex flex-wrap gap-[6px]">
              {combo.produces.map((p) => (
                <li
                  key={p}
                  className="font-mono text-[9.5px] uppercase tracking-[0.1em] rounded-[5px] px-[9px] py-[4px]"
                  style={{ color: "var(--fg-body)", backgroundColor: "var(--elevated)" }}
                >
                  {p}
                </li>
              ))}
            </ul>
          ) : null}
          {stats}
          {/* The facts: what it costs to execute, and what must be true before step 1. With nothing
              needed (36% of combos) the card is Mana needed alone. */}
          <dl
            data-combo-facts
            className="m-0 grid grid-cols-[92px_minmax(0,1fr)] items-baseline gap-x-[10px] gap-y-[8px] rounded-[12px] px-[12px] py-[10px]"
            style={{ backgroundColor: "var(--surface-rail)" }}
          >
            <FactLabel>{copy.receipt.manaNeeded}</FactLabel>
            <dd className="m-0 min-w-0">
              <Mana mana={combo.mana} />
            </dd>
            {combo.prerequisites ? (
              <>
                <FactLabel>{copy.receipt.prerequisites}</FactLabel>
                <dd className="m-0 min-w-0 text-[13px] leading-[1.5]" style={{ color: "var(--fg-body)" }} data-combo-needs>
                  <ManaText text={combo.prerequisites} />
                  {live && live.state !== "sure" ? <LiveLine live={live} art={art} /> : null}
                </dd>
              </>
            ) : null}
          </dl>
          {combo.steps.length > 0 ? (
            <div data-combo-steps className="flex flex-col gap-[8px]">
              <div className="flex items-baseline gap-[8px]">
                <h4 className="m-0 font-mono text-[9px] font-normal uppercase tracking-[0.14em]" style={{ color: "var(--fg-faint)" }}>
                  {copy.receipt.steps}
                </h4>
                <span className="font-mono text-[9px]" style={{ color: "var(--fg-faint)" }} data-steps-count>
                  {combo.steps.length}
                </span>
              </div>
              <ol className="m-0 flex list-none flex-col p-0">
                {combo.steps.map((step, i) => (
                  <li key={i} className="relative grid grid-cols-[22px_minmax(0,1fr)] gap-x-[10px]" data-combo-step>
                    <span
                      aria-hidden
                      className="z-[1] flex h-[22px] w-[22px] items-center justify-center rounded-[6px] border border-[color:var(--border-strong)] font-mono text-[11px] text-[color:var(--accent-text)]"
                      style={{ backgroundColor: "var(--surface-raised)" }}
                    >
                      {i + 1}
                    </span>
                    {i < combo.steps.length - 1 ? (
                      <span aria-hidden className="absolute bottom-0 left-[10.5px] top-[22px] w-px" style={{ backgroundColor: "var(--border)" }} />
                    ) : null}
                    <span
                      className={"pt-[1.5px] text-[13.5px] leading-[1.55] " + (i < combo.steps.length - 1 ? "pb-[12px]" : "")}
                      style={{ color: "var(--fg-body)" }}
                    >
                      <ManaText text={step} />
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </div>
      </div>
      {oneAway ? (
        // `.cft` (R1b): the Spellbook link bottom left, the action bottom right, nothing else.
        <div data-combo-foot="one-away" className="flex items-center gap-[12px] border-t border-[color:var(--border)] px-[16px] pt-[12px] pb-[18px]">
          <a
            href={SPELLBOOK_SOURCE.variantUrl(combo.variantId)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[44px] items-center font-mono text-[10.5px] text-[color:var(--accent-text)] underline decoration-[color:var(--accent-text)] underline-offset-[3px]"
          >
            <LinkOutLabel>{copy.receipt.spellbook}</LinkOutLabel>
          </a>
          <div className="ml-auto flex flex-col items-end">{oneAway.action}</div>
        </div>
      ) : (
      <div className="flex flex-wrap items-center gap-[12px] border-t border-[color:var(--border)] px-[16px] pt-[12px] pb-[14px] md:px-[18px]">
        <span className="font-mono text-[10.5px]" style={{ color: "var(--fg-faint)" }}>
          {notLive ? copy.receipt.notLiveFoot : copy.receipt.assembled}
        </span>
        <a
          href={SPELLBOOK_SOURCE.variantUrl(combo.variantId)}
          target="_blank"
          rel="noreferrer"
          className="ml-auto inline-flex min-h-[44px] items-center font-mono text-[10.5px] no-underline text-[color:var(--accent-text)]"
        >
          <span className="border-b border-b-[color:var(--accent)] border-[color:var(--accent)]"><LinkOutLabel>{copy.receipt.spellbook}</LinkOutLabel></span>
        </a>
      </div>
      )}
    </section>
  );
}

/**
 * The line under a combo's Needs (combo needs R1): what in this deck meets the need, or that
 * nothing does, or that The 99 can't check it. A rule above it separates it from Spellbook's words,
 * which stay as quoted; this line is The 99's own reading of the deck.
 */
function LiveLine({ live, art }: { live: ComboLive; art: FindingArt }) {
  const t = copy.receipt.live;
  const rule = "mt-[8px] block border-t border-[color:var(--border)] pt-[8px] text-[12.5px] leading-[1.5]";
  if (live.state === "met") {
    return (
      <span data-combo-live="met" className={rule} style={{ color: "var(--fg-muted)" }}>
        <span aria-hidden style={{ color: "var(--accent-text)" }}>✓ </span>
        {t.met[live.need]}{" "}
        {/* Three names at most: a deck with fifteen mana creatures needs only to show it has some. */}
        <span style={{ color: "var(--fg)" }}>{live.cards.slice(0, 3).map((c) => art.get(c.oracleId)?.name ?? c.name).join(", ")}</span>
        {live.cards.length > 3 ? ` ${t.metMore(live.cards.length - 3)}` : null}
      </span>
    );
  }
  if (live.state === "missing") {
    const text = live.need === "lifelink" ? t.missing.lifelink(live.subject) : t.missing[live.need];
    return (
      <span data-combo-live="missing" className={rule + " font-medium"} style={{ color: "var(--fg)" }}>
        {text}
      </span>
    );
  }
  return (
    <span data-combo-live="unchecked" className={rule} style={{ color: "var(--fg-muted)" }}>
      {t.unchecked}
    </span>
  );
}

/** A run of mana symbols in prose: `{X}`, `{2}{U}`, hybrids. `RulesLine` draws the other printed ones (`{T}`). */
const MANA_RUN = /((?:\{(?:\d+|[XYZWUBRGCS]|[WUBRG2](?:\/[WUBRGP])+)\})+)/;

/**
 * Spellbook's prose with its mana symbols drawn as the shipped pips, 13px inline (small items 12,
 * call 5). Text without a symbol is returned as it came.
 */
export function ManaText({ text }: { text: string }) {
  const parts = text.split(MANA_RUN);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="mx-[1px] inline-flex translate-y-[2px] items-center" data-mana-run>
            <CostPips cost={part} size={13} spoken className="inline-flex gap-[2px]" />
          </span>
        ) : (
          <RulesLine key={i} text={part} />
        ),
      )}
    </>
  );
}

function FactLabel({ children }: { children: React.ReactNode }) {
  return (
    <dt className="m-0 font-mono text-[9px] uppercase tracking-[0.14em]" style={{ color: "var(--fg-faint)" }}>
      {children}
    </dt>
  );
}

/**
 * The execution cost as a STATE — never a figure with a blank. Zero is the free combo and the
 * alarming one, so it gets words; null is genuinely unknown and says so.
 */
function Mana({ mana }: { mana: ComboModal["mana"] }) {
  const text = "font-mono text-[12px]";
  if (mana.kind === "free") {
    return <span className={text} style={{ color: "var(--fg-body)" }} data-mana="free">{copy.receipt.manaFree}</span>;
  }
  if (mana.kind === "unknown") {
    return <span className={text} style={{ color: "var(--fg-faint)" }} data-mana="unknown">{copy.receipt.manaUnknown}</span>;
  }
  // Pips where Spellbook sent them, the figure where it sent only a value.
  return mana.pips ? (
    <span className="flex" data-mana="costs">
      <CostPips cost={mana.pips} size={14} spoken />
    </span>
  ) : (
    <span className={text} style={{ color: "var(--fg-body)" }} data-mana="costs">{mana.value}</span>
  );
}
