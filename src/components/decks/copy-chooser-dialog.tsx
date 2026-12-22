"use client";
// Where an added copy goes, from I got it's receipt (handoff IG5): the shipped chooser in the app's
// modal, 520 wide from `md`, and the bottom sheet on a phone. A toast cannot hold a list, so the
// receipt's Change opens this rather than unfolding in place; the toast's clock holds while it is
// open (the receipt passes it as in flight).
//
// A pick here is the chooser's own write (`assignCopy`), optimistic on the tap; `onCard` hands the
// card each write read back to the receipt, which redraws its sentence from it and remembers the
// pick its Undo has to drop.

import { useId, useMemo, useRef, type ReactNode } from "react";
import { useDialogA11y } from "../../lib/a11y/dialog";
import { useInertWhileOpen } from "../../lib/a11y/inert-page";
import type { ContestedCard } from "../../lib/collection/summary-read";
import { gotItCopy } from "../../lib/copy/i-got-it";
import { ContestedCardRow } from "./contested-card-row";
import { GhostButton } from "../ui/button";
import { useSheetDrag } from "../ui/sheet-drag";
import { GRAB_AREA, SheetGrabber } from "../ui/sheet-grabber";
import { useTallest } from "../ui/tallest";

const c = gotItCopy.receipt;

export function CopyChooserDialog({
  card, cardName, thisDeckId, sub, title, below, externalPick, onBeforePick, writesOut, onCard, onWrite, onPending, onUnknown, onClose,
}: {
  card: ContestedCard;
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
  useTallest(dialogRef, true);
  useDialogA11y(dialogRef, onClose);
  const drag = useSheetDrag(true, onClose);
  const inertRef = useInertWhileOpen(true);
  // ONE object per card: the row adopts a new card prop as a fresh server reading and drops its
  // optimistic pick, so a fresh object every render would undo a tap the moment the receipt redraws.
  const named = useMemo(() => ({ ...card, cardName }), [card, cardName]);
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
        className="flex max-h-[88dvh] min-h-[min(max(360px,var(--sheet-min,0px)),88dvh)] w-full flex-col overflow-hidden anim-sheet-in-phone rounded-[22px_22px_0_0] p-[12px_22px_26px] outline-none [border-top:1px_solid_var(--border-strong)] shadow-[0_-20px_50px_rgba(0,0,0,.5)] md:w-[520px] md:rounded-2xl md:p-[28px_32px] md:[border:1px_solid_var(--border-strong)] md:shadow-[0_40px_100px_rgba(0,0,0,.7)]"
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
          <ContestedCardRow card={named} thisDeckId={thisDeckId} addedCopy onCard={onCard} onWrite={onWrite} onPending={onPending} onUnknown={onUnknown} externalPick={externalPick} onBeforePick={onBeforePick} writesOut={writesOut} />
          {below}
        </div>
        <div className="mt-[16px] flex flex-none justify-end">
          <GhostButton onClick={onClose} className="px-[18px] py-[9px] text-[13.5px]">{c.done}</GhostButton>
        </div>
      </div>
    </div>
  );
}
