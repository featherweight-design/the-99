"use client";
// Where an added copy goes, from I got it's receipt (handoff IG5): the shipped chooser in the app's
// modal, 520 wide from `md`, and the bottom sheet on a phone. A toast cannot hold a list, so the
// receipt's Change opens this rather than unfolding in place; the toast's clock holds while it is
// open (the receipt passes it as in flight).
//
// A pick here is the chooser's own write (`assignCopy`), optimistic on the tap; `onCard` hands the
// card each write read back to the receipt, which redraws its sentence from it and remembers the
// pick its Undo has to drop.

import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useDialogA11y } from "../../lib/a11y/dialog";
import { useInertWhileOpen } from "../../lib/a11y/inert-page";
import type { ContestedCard } from "../../lib/collection/summary-read";
import { gotItCopy } from "../../lib/copy/i-got-it";
import { ContestedCardRow } from "./contested-card-row";
import { GhostButton } from "../ui/button";
import { LineShape, LoadingShapes } from "../ui/loading-shapes";
import { MutationError } from "../ui/mutation-error";
import { useSheetDrag } from "../ui/sheet-drag";
import { GRAB_AREA, SheetGrabber } from "../ui/sheet-grabber";
import { HELD_NARROW, HELD_PHONE } from "../ui/held-height";
import { useTallest } from "../ui/tallest";

const c = gotItCopy.receipt;

/** The row while it is read, in its own box: the card and its count, then a deck per line, as the options stand (52px, 44px from `md`). */
function ChooserLoading() {
  return (
    <LoadingShapes label={c.loadingDecks}>
      <div className="rounded-[11px] bg-[color:var(--surface)] p-[12px_13px] [border:1px_solid_var(--border)]">
      <span className="flex items-center justify-between gap-[10px]"><LineShape w={96} h={10} line={20} /><LineShape w={128} h={8} line={16} /></span>
      <LineShape w={92} h={7} line={15} className="mb-[7px] mt-[9px]" />
      <div className="flex flex-col gap-[4px]">
        {[46, 62, 38].map((w) => (
          <span key={w} className="flex min-h-[52px] items-center gap-[11px] rounded-[7px] bg-[color:var(--bg)] px-[8px] py-[6px] md:min-h-[44px]">
            <span className="h-[18px] w-[18px] flex-none rounded-full [border:1px_solid_var(--fg-faint)] md:h-[16px] md:w-[16px]" />
            <span className="flex min-w-0 flex-1"><LineShape w={`${w}%`} h={9} line={20} className="w-full" /></span>
            <LineShape w={52} h={8} line={16} />
          </span>
        ))}
      </div>
      </div>
    </LoadingShapes>
  );
}

export function CopyChooserDialog({
  card, cardName, thisDeckId, sub, title, below, externalPick, onBeforePick, writesOut, failed, onRetry, onCard, onWrite, onPending, onUnknown, onClose,
}: {
  /** Null while it is read (card details opens it at the press): the decks' shapes stand in for the row. */
  card: ContestedCard | null;
  /** The read failed: said where the row would be, with `onRetry`. */
  failed?: string | null;
  onRetry?: () => void;
  cardName: string;
  /** The deck the copy was bought for: tagged `this deck` in the chooser, never promoted. */
  thisDeckId?: string;
  /** The line under the title. Default: the receipt's `<card> · added just now`; card details passes `×N in your collection`. */
  sub?: string;
  /** The title. Default: the receipt's `Where this copy goes`. */
  title?: string;
  /** Under the row, inside the scroller: card details' Other decks group (Move a copy, #2980). */
  below?: ReactNode;
  /** The row's one-choice-across-both-groups state (see `ContestedCardRow`). */
  externalPick?: boolean;
  onBeforePick?: () => void;
  /** A write from an earlier chooser is still out (the row's `writesOut`). */
  writesOut?: boolean;
  /** The card a write read back; null when it settled with none (the last copy went elsewhere). */
  onCard: (card: ContestedCard | null) => void;
  /** A write that landed: whether it left a pick on `deckId` (the row's `onWrite`). */
  onWrite?: (deckId: string, picked: boolean, createdAt?: string) => void;
  /** Each write as it starts and settles (the row's `onPending`). */
  onPending?: (pending: boolean) => void;
  /** A write whose outcome is unknown (the row's `onUnknown`). */
  onUnknown?: () => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  // Opened before its card is read, it holds one height from the press; opened on its card, it fits and never shrinks.
  const [held] = useState(card === null);
  useTallest(dialogRef, true);
  useDialogA11y(dialogRef, onClose);
  const drag = useSheetDrag(true, onClose);
  const inertRef = useInertWhileOpen(true);
  // ONE object per card: the row adopts a new card prop as a fresh server reading and drops its
  // optimistic pick, so a fresh object every render would undo a tap the moment the receipt redraws.
  const named = useMemo(() => (card ? { ...card, cardName } : null), [card, cardName]);
  return (
    <div
      ref={inertRef}
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[color-mix(in_oklab,var(--bg)_70%,transparent)] md:items-center md:bg-[color-mix(in_oklab,var(--bg)_74%,transparent)]"
      role="presentation"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[88dvh] ${held ? `${HELD_PHONE} ${HELD_NARROW}` : "min-h-[min(max(360px,var(--sheet-min,0px)),88dvh)]"} w-full flex-col overflow-hidden anim-sheet-in-phone rounded-[22px_22px_0_0] p-[12px_22px_26px] outline-none [border-top:1px_solid_var(--border-strong)] shadow-[0_-20px_50px_rgba(0,0,0,.5)] md:w-[520px] md:rounded-2xl md:p-[28px_32px] md:[border:1px_solid_var(--border-strong)] md:shadow-[0_40px_100px_rgba(0,0,0,.7)]`}
        style={{ background: "var(--surface-rail)", ...drag.style }}
      >
        <SheetGrabber handlers={drag.handle} className={GRAB_AREA} barClassName="mb-[16px]" />
        <h2 id={titleId} className="m-0 flex-none font-display text-[20px] font-bold" style={{ color: "var(--fg)" }}>
          {title ?? c.changeTitle}
        </h2>
        <p className="mt-[4px] mb-[14px] flex-none text-[14px]" style={{ color: "var(--fg-body)" }}>{sub ?? c.changeSub(cardName)}</p>
        {/* The row is the body: it scrolls inside the cap, so the title and Done stay in view. The 6px pad and
            its negative margin keep a focus ring inside the scroller's clip. */}
        <div className="-m-[6px] min-h-0 flex-1 overflow-y-auto overscroll-contain p-[6px]">
          {!named ? (failed ? (
            <div className="flex flex-col items-start gap-[12px]">
              <MutationError message={failed} />
              <GhostButton onClick={onRetry} className="px-[14px] py-[9px] text-[13px]">{c.tryAgain}</GhostButton>
            </div>
          ) : <ChooserLoading />) : <ContestedCardRow card={named} thisDeckId={thisDeckId} addedCopy onCard={onCard} onWrite={onWrite} onPending={onPending} onUnknown={onUnknown} externalPick={externalPick} onBeforePick={onBeforePick} writesOut={writesOut} />}
          {below}
        </div>
        <div className="mt-[16px] flex flex-none justify-end">
          <GhostButton onClick={onClose} className="px-[18px] py-[9px] text-[13.5px]">{c.done}</GhostButton>
        </div>
      </div>
    </div>
  );
}
