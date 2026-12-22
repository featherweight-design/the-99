"use client";

// AutoMenu — `12 auto ▾` in the group toolbar: the bulk keep and the sweep.
// SweepReceipt — the one-strip receipt that persists until the player undoes or navigates.
//
// R4 D3: the menu sits first in the toolbar's act cluster, left of Lock cards.

import { useEffect, useId, useState } from "react";

import { recommendationsCopy } from "../../lib/copy/recommendations";
import { ANCHORED_PANEL_CLASS, useAnchoredPanel } from "../ui/anchored-panel";
import { useIsDesktop } from "../ui/use-is-desktop";
import { DeckMenuSheet, SHEET_ROW } from "./deck-menu-sheet";
import { useLockCards } from "./lock-cards";

// ── AutoMenu ──────────────────────────────────────────────────────────────────

interface AutoMenuProps {
  /** The number of untouched auto cards remaining. Absent (not rendered) at 0. */
  count: number;
  onClear: () => void;
  pending: boolean;
  onKeepAll: () => void;
  keepAllPending: boolean;
  /** Locked (L3): the auto COPIES a sweep leaves because their card is locked (T3). Keep all
      still counts them; Clear does not. 0 with the switch off. */
  lockedCount?: number;
  /** The Lock cards mode is on: the trigger stays in place, disabled (addendum F3). */
  lockMode?: boolean;
}

/** The toolbar's one resting box for the auto trigger and for Lock cards, so the two read as a pair.
 *  `min-h-[44px]` only below md, where the box is a phone target. */
export const BULK_BUTTON_BASE =
  "font-mono text-[12px] bg-transparent border rounded-[8px] px-[12px] min-h-[44px] md:min-h-0 py-[6px] cursor-pointer disabled:opacity-50 disabled:cursor-default";
/** The base in its resting ink. Split so Lock cards can take the same box in `--accent` as
 *  `Done` without two text colours on one element fighting over the cascade. */
export const BULK_BUTTON_CLASS = `${BULK_BUTTON_BASE} text-fg-body border-border-strong`;

/** The panel's width, and the wider one while Keep all asks (design D3). */
const PANEL_WIDTH = 200;
const PANEL_ASK_WIDTH = 300;

/** A panel row, as the deck ⋯ menu's: flush 38px rows divided by hairlines. */
const PANEL_ROW =
  "flex h-[38px] w-full cursor-pointer items-center border-x-0 border-b-0 border-t border-solid border-t-[color:var(--elevated)] bg-transparent px-[13px] text-left font-sans text-[13px] text-[color:var(--fg)] transition-colors first:border-t-0 hover:bg-[color:var(--elevated)] disabled:cursor-default disabled:opacity-50";
const SHEET_BUTTON = `${SHEET_ROW} cursor-pointer bg-transparent text-[color:var(--fg)]`;

/** `12 auto ▾`: one trigger for the auto cards' two bulk answers, in the deck ⋯ menu's own panel at
 *  desktop and its bottom sheet on a phone (R4 D3). Absent entirely at zero rather than shown
 *  disabled, because a disabled "0 auto" is a control offering nothing. It renders disabled while
 *  its own write is in flight, in Lock cards mode and while any lock write settles.
 *
 *  Clear acts at once and ships a receipt with a real undo. Keep all asks first, inside the menu,
 *  because it cannot be undone: its inverse would write `auto = true` back across forty rows, the
 *  app re-claiming as its own the cards the player has just declared theirs. Confirm where there is
 *  no undo, receipt where there is. */
export function AutoMenu({
  count,
  onClear,
  pending,
  onKeepAll,
  keepAllPending,
  lockedCount = 0,
  lockMode = false,
}: AutoMenuProps) {
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const isDesktop = useIsDesktop();
  const panelId = useId();
  const headId = useId();
  const questionId = useId();
  const { at, place, triggerRef, panelRef } = useAnchoredPanel({
    open: open && isDesktop,
    width: asking ? PANEL_ASK_WIDTH : PANEL_WIDTH,
    remeasure: asking,
  });

  // Read before the early return below: a hook runs on every render or not at all.
  const lockWriting = (useLockCards()?.pending.size ?? 0) > 0;
  // Any write in flight disables the trigger. Both answers read the same count and act on the same
  // rows, so a second one chosen would be deciding the fate of cards the first has already spoken
  // for. The Lock cards mode disables it too, in place (addendum F3): the row's ✕ is a lock while
  // it is on, and a bulk removal beside a list of locks would be a second answer to one question.
  // And so does any lock write still in flight: a sweep that reached the deck row first would take
  // a card the client already draws as locked.
  const busy = pending || keepAllPending || lockMode || lockWriting;

  // The count reaching 0 (a row's own keep can take the last auto card) or a write starting takes
  // the menu with it. Adjusted during render so a stale menu never paints.
  if ((count === 0 || busy) && (open || asking)) {
    setOpen(false);
    setAsking(false);
  }
  // A window resized across 768px swaps the panel for the sheet (or the reverse) with the other one
  // never placed, so the menu closes on the crossing.
  const [drawnDesktop, setDrawnDesktop] = useState(isDesktop);
  if (drawnDesktop !== isDesktop) {
    setDrawnDesktop(isDesktop);
    if (open) {
      setOpen(false);
      setAsking(false);
    }
  }

  // Desktop panel only (the sheet has `useDialogA11y`): Escape closes and returns focus to the
  // trigger, and a press outside closes.
  useEffect(() => {
    if (!open || !isDesktop) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      setAsking(false);
      triggerRef.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
      setAsking(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open, isDesktop, panelRef, triggerRef]);
  // Focus lands on the first row on open, and on the first answer when the question replaces them.
  useEffect(() => {
    if (!open || !isDesktop) return;
    panelRef.current?.querySelector<HTMLElement>("button:not([disabled])")?.focus();
  }, [open, isDesktop, asking, panelRef]);

  if (count === 0) return null;

  // What a sweep can actually take (L3): a locked auto card can be kept but never cleared. They
  // count DIFFERENT SETS on purpose (audit T5): Keep counts every auto card, and Clear only the
  // copies it can take, auto less locked auto. When every one left is locked Clear is absent and
  // Keep stays.
  const clearable = Math.max(0, count - lockedCount);
  const label = recommendationsCopy.auto.groupCount(String(count));

  function toggle() {
    if (busy) return;
    if (!open && isDesktop) place();
    setOpen((o) => !o);
    setAsking(false);
  }

  const rows = (sheet: boolean) => {
    const row = sheet ? SHEET_BUTTON : PANEL_ROW;
    if (asking) {
      return (
        <div className={sheet ? "flex grow flex-col" : undefined}>
          {/* Both answers point back at the question, so a screen reader hears what it is answering. */}
          <p
            id={questionId}
            className={`m-0 text-fg-body ${
              sheet ? "px-[6px] pb-[12px] pt-[8px] text-[15px] leading-[20px]" : "px-[13px] pb-[8px] pt-[10px] text-[12px] leading-[1.5]"
            }`}
          >
            {recommendationsCopy.auto.keepAllConfirm(String(count))}
          </p>
          <button
            type="button"
            data-sheet-row=""
            disabled={busy}
            aria-describedby={questionId}
            onClick={() => {
              setOpen(false);
              setAsking(false);
              triggerRef.current?.focus();
              onKeepAll();
            }}
            className={sheet ? `${row} mt-auto` : row}
          >
            {recommendationsCopy.auto.keepAllConfirmYes}
          </button>
          <button
            type="button"
            data-sheet-row=""
            disabled={busy}
            aria-describedby={questionId}
            onClick={() => setAsking(false)}
            className={row}
          >
            {recommendationsCopy.auto.keepAllConfirmNo}
          </button>
        </div>
      );
    }
    return (
      <>
        <button
          type="button"
          data-sheet-row=""
          disabled={busy}
          onClick={() => setAsking(true)}
          aria-label={recommendationsCopy.auto.keepAllAria(String(count))}
          className={row}
        >
          {recommendationsCopy.auto.keepAll(String(count))}
        </button>
        {clearable > 0 && (
          <button
            type="button"
            data-sheet-row=""
            disabled={busy}
            onClick={() => {
              setOpen(false);
              triggerRef.current?.focus();
              onClear();
            }}
            aria-label={
              lockedCount > 0
                ? recommendationsCopy.auto.clearAllAriaLocked(String(clearable), String(lockedCount))
                : recommendationsCopy.auto.clearAllAria(String(clearable))
            }
            className={row}
          >
            {recommendationsCopy.auto.clearAll(String(clearable))}
          </button>
        )}
      </>
    );
  };

  return (
    <span className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        disabled={busy}
        // No aria-haspopup, as the deck ⋯ trigger: every value names a menu pattern (role="menu",
        // arrow keys) this panel does not implement. Expanded and controls say the rest.
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={`${BULK_BUTTON_CLASS} ${open ? "bg-[color:var(--elevated)]" : ""}`}
      >
        {label} <span aria-hidden>▾</span>
      </button>
      {open && isDesktop && (
        <div
          id={panelId}
          ref={panelRef}
          style={{
            width: asking ? PANEL_ASK_WIDTH : PANEL_WIDTH,
            ...(at ? { position: "fixed", top: at.top, left: at.left, marginTop: 0, maxHeight: at.maxHeight } : {}),
          }}
          className={`absolute left-0 top-full mt-[4px] flex flex-col ${ANCHORED_PANEL_CLASS}`}
        >
          <div className="min-h-0 overflow-y-auto">{rows(false)}</div>
        </div>
      )}
      {open && !isDesktop && (
        <DeckMenuSheet
          panelId={panelId}
          headId={headId}
          // The head is the trigger's own words, with no sub-line (D3).
          deckName={label}
          commanderName={null}
          step={null}
          busy={busy}
          onClose={() => {
            setOpen(false);
            setAsking(false);
          }}
          // Back inside the question returns to the rows; a second Back closes.
          onBackStep={() => {
            if (!asking) return false;
            setAsking(false);
            return true;
          }}
          returnFocusRef={triggerRef}
          mode={asking ? "ask" : "menu"}
          fills={asking}
        >
          {rows(true)}
        </DeckMenuSheet>
      )}
    </span>
  );
}

// ── SweepReceipt ──────────────────────────────────────────────────────────────

interface SweepReceiptProps {
  /** Cards removed, counted in copies rather than rows — a swept basic-land
   *  stack contributes 37. The receipt reads "{n} auto cards removed". */
  removed: number;
  /** Locked auto copies the sweep left (L3, T3). A second clause at 1 or more; none at 0. */
  stayed?: number;
  onUndo: () => void;
}

/** One strip, not one per row. Lifetime is decklist state, matching PR #204. */
export function SweepReceipt({ removed, stayed = 0, onUndo }: SweepReceiptProps) {
  return (
    <div className="flex items-center gap-[10px] px-[13px] py-[10px] mb-[16px] bg-surface-sunken border border-dashed border-border-strong rounded-[8px]">
      <span className="flex-1 font-mono text-[11px] md:text-[12px] text-fg-locked">
        {/* Each clause `whitespace-nowrap`, the separator INSIDE the second (audit T2): at 390 with
            two-digit counts the pair is wider than the slot, and the line must break at the middot
            rather than inside `stayed`, with no separator stranded at a line's end. */}
        <span className="whitespace-nowrap">{recommendationsCopy.auto.swept(String(removed))}</span>
        {stayed > 0 && (
          <>
            {" "}
            <span className="whitespace-nowrap" data-testid="sweep-receipt-locked">
              {"· "}
              {recommendationsCopy.auto.sweptLeftLocked(String(stayed))}
            </span>
          </>
        )}
      </span>
      {/* Undo — matches decklist-row.tsx Undo treatment: sans 12.5px semibold,
          accent coloured, border-bottom underline in accent-shadow. */}
      <button
        type="button"
        onClick={onUndo}
        aria-label={recommendationsCopy.auto.sweptUndoAria(String(removed))}
        className="flex-none flex items-center bg-transparent border-0 border-b border-b-accent-shadow border-accent-shadow p-0
          text-[12.5px] font-semibold leading-[1.4]
          text-accent-text cursor-pointer"
      >
        {recommendationsCopy.auto.sweptUndo}
      </button>
    </div>
  );
}
