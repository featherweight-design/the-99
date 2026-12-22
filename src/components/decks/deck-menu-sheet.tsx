"use client";

// The deck ⋯ menu on a phone (decks addendum `addendum-phone-menu-sheet`, C1–C10): the same rows the
// desktop dropdown draws, in a bottom sheet. This file is the sheet's chrome only — the box, the head that
// names the deck, a step's head with its ‹, and the capped, fading scroller. The rows, the steps' bodies and
// every action stay in `DeckCardOverflow`, so the two widths cannot drift apart in what they offer.
//
// Mounted only while open, so `useDialogA11y` holds focus, Escape, Back and the scroll lock exactly as long
// as the sheet is up. Focus lands on the first row (the hook's first-focusable fallback: the head draws no
// control in the rows view) and goes back to the ⋯ on close (`returnFocusRef`).

import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useDialogA11y } from "../../lib/a11y/dialog";
import { refreshCopy } from "../../lib/copy/refresh";
import { useScreenScroll } from "../ui/scroll-reset";
import { Sheet } from "../ui/sheet";
import { VV_BOTTOM } from "../ui/visual-viewport";

/** C2: `--surface`, a `--border-strong` top rule, 20px top radius, 20px sides; held to 78% of the visible window (C5). */
const PANEL =
  `fixed inset-x-0 bottom-0 ${VV_BOTTOM} z-50 flex flex-col max-h-[min(78dvh,calc(var(--vv-h,100dvh)*0.78))] rounded-t-[20px] border-x-0 border-b-0 border-t border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] px-[20px] shadow-[0_-20px_50px_rgba(0,0,0,0.5)] anim-sheet-up`;
/** z-45, the account sheet's: the tab bar is z-40 and paints later, so an equal layer would leave it over the scrim. */
const SCRIM = "fixed inset-0 z-[45] bg-[color-mix(in_oklab,var(--bg)_72%,transparent)] anim-backdrop-in";
/** The grabber: 40×4 at radius 2, 20px from the box's top and 20px above the head. The padding is the drag's hit. */
const HANDLE = "flex touch-none justify-center pt-[20px] pb-[20px]";
/** Shared with New deck's build sheet, which takes this sheet's chassis. */
export const HANDLE_BAR = "h-[4px] w-[40px] rounded-[2px] bg-[color:var(--border-strong)]";

/** One sheet row, flush and divided by `--border` hairlines inside its group (C4). */
export const SHEET_ROW =
  "flex min-h-[50px] w-full items-center gap-[12px] border-x-0 border-b-0 border-t border-solid border-t-[color:var(--border)] px-[6px] text-left font-sans text-[15px] leading-[20px] first:border-t-0";

/** What a step (Move to, Rename, Delete) puts in the head in place of the deck's name. */
export interface SheetStep {
  title: ReactNode;
  onBack: () => void;
}

/**
 * C5's cap. The rows scroll under a pinned grabber and head, and a list taller than 78% of the window is cut
 * through the middle of its last visible row, so the cut itself says there is more. The midpoint is measured
 * because the rows' heights are not fixed (Hidden by your rules is three of them, one two lines tall).
 * Owns the body's and foot's refs, and returns them with whether the body is capped and the fade's two states.
 */
function useCappedBody(remeasure: unknown) {
  const body = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const [capped, setCapped] = useState(false);
  const [fade, setFade] = useState<"none" | "foot" | "top">("none");

  useLayoutEffect(() => {
    const el = body.current;
    const footEl = foot.current;
    if (!el || !footEl) return;
    const readFade = () => {
      const over = el.scrollHeight > el.clientHeight + 1;
      const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
      setFade(!over ? "none" : atEnd ? "top" : "foot");
    };
    const measure = () => {
      el.style.maxHeight = "";
      const windowH = Math.min(window.innerHeight, window.visualViewport?.height ?? window.innerHeight);
      const cap = windowH * 0.78;
      // The foot is 26px over the safe area at rest and 12px over it capped (C2, C5): the safe area is what is left.
      const safe = Math.max(0, footEl.getBoundingClientRect().height - (footEl.dataset.capped === "true" ? 12 : 26));
      const top = el.offsetTop;
      if (top + el.scrollHeight + 26 + safe <= cap) {
        setCapped(false);
      } else {
        const room = cap - top - (12 + safe);
        const rows = Array.from(el.querySelectorAll<HTMLElement>("[data-sheet-row]"));
        const base = el.getBoundingClientRect().top - el.scrollTop;
        let cut = 0;
        for (const row of rows) {
          const r = row.getBoundingClientRect();
          const mid = r.top - base + r.height / 2;
          if (mid <= room && mid > cut) cut = mid;
        }
        // Never cut shorter than the sheet's minimum (`FLOOR_PHONE`), or the difference would show under the foot.
        const least = Math.min(360, windowH * 0.75) - top - (12 + safe);
        el.style.maxHeight = `${Math.max(0, Math.floor(cut || room), Math.ceil(least))}px`;
        setCapped(true);
      }
      readFade();
    };
    measure();
    // The body is the Sheet's own scroller, so its scroll is listened to here rather than through a prop.
    el.addEventListener("scroll", readFade, { passive: true });
    const vv = window.visualViewport;
    vv?.addEventListener("resize", measure);
    window.addEventListener("resize", measure);
    return () => {
      el.removeEventListener("scroll", readFade);
      vv?.removeEventListener("resize", measure);
      window.removeEventListener("resize", measure);
    };
  }, [remeasure]);

  return { body, foot, capped, fade };
}

export function DeckMenuSheet({
  panelId,
  headId,
  deckName,
  commanderName,
  step,
  busy,
  onClose,
  onBackStep,
  returnFocusRef,
  mode,
  fills = false,
  children,
}: {
  panelId: string;
  headId: string;
  deckName: string;
  commanderName: string | null;
  /** A step's head, or null for the rows. */
  step: SheetStep | null;
  /** Nothing closes the sheet while an action is in flight (C8). */
  busy: boolean;
  onClose: () => void;
  /** Back in a step goes to the rows (C8); true when it stepped. */
  onBackStep: () => boolean;
  returnFocusRef: RefObject<HTMLElement | null>;
  /** The view on show, so the cap is measured again when it changes. */
  mode: string;
  /** A question drawn with no step head: its answers stand at the bottom, as a step's buttons do. */
  fills?: boolean;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogA11y(panelRef, onClose, { closeOnEscape: !busy, onBackStep, returnFocusRef });
  const { body: bodyRef, foot: footRef, capped, fade } = useCappedBody(mode);
  // After the cap, so a step opens at its top and ‹ puts the rows back where they were, inside the height just measured.
  useScreenScroll(bodyRef, mode);

  const head = (
    // The top fade hangs off the head's foot, over the rows, once the list is scrolled to its end (C5).
    <div className="relative">
      {step ? (
        <div className="flex items-center gap-[6px] border-x-0 border-t-0 border-b border-solid border-b-[color:var(--border)] px-[6px] pb-[16px]">
          <button
            type="button"
            onClick={step.onBack}
            aria-label={refreshCopy.decks.menu.backToActions}
            disabled={busy}
            className="-my-[10px] -ml-[12px] flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center border-none bg-transparent p-0 font-sans text-[22px] leading-none text-[color:var(--fg-body)]"
          >
            <span aria-hidden>‹</span>
          </button>
          <div className="min-w-0">
            <div id={headId} className="truncate text-[16px] leading-[20px] font-semibold text-[color:var(--fg)]">
              {step.title}
            </div>
            <div className="mt-[2px] truncate font-mono text-[12px] leading-[16px] text-[color:var(--fg-faint)]">{deckName}</div>
          </div>
        </div>
      ) : (
        <div className="border-x-0 border-t-0 border-b border-solid border-b-[color:var(--border)] px-[6px] pb-[16px]">
          <div id={headId} className="truncate text-[16px] leading-[20px] font-semibold text-[color:var(--fg)]">
            {deckName}
          </div>
          {commanderName ? (
            <div className="mt-[2px] truncate font-mono text-[12px] leading-[16px] text-[color:var(--fg-faint)]">{commanderName}</div>
          ) : null}
        </div>
      )}
      {fade === "top" ? (
        <div
          aria-hidden
          data-sheet-fade="top"
          className="pointer-events-none absolute inset-x-0 top-full z-10 h-[28px] bg-[linear-gradient(var(--surface),transparent)]"
        />
      ) : null}
    </div>
  );

  const foot = (
    <div
      ref={footRef}
      data-capped={capped ? "true" : "false"}
      className="relative flex-none"
      style={{ paddingBottom: `calc(${capped ? 12 : 26}px + env(safe-area-inset-bottom))` }}
    >
      {fade === "foot" ? (
        <div
          aria-hidden
          data-sheet-fade="foot"
          className="pointer-events-none absolute inset-x-0 bottom-full h-[26px] bg-[linear-gradient(transparent,var(--surface)_88%)]"
        />
      ) : null}
    </div>
  );

  return (
    <Sheet
      open
      portal
      id={panelId}
      ariaLabelledBy={headId}
      onDismiss={onClose}
      panelRef={panelRef}
      bodyRef={bodyRef}
      header={head}
      // C8: a drag from the head closes too, not only from the grabber; the step head's ‹ is a button, so `NO_DRAG` leaves it a press.
      headerDrag
      footer={foot}
      panelClassName={PANEL}
      scrimClassName={SCRIM}
      handleClassName={HANDLE}
      handleBarClassName={HANDLE_BAR}
    >
      {/* A BLOCK, not a flex column: a capped flex column shrinks its rows toward their text before it scrolls. A step
          fills the sheet instead, so its buttons stand at the bottom of the minimum height. */}
      <div data-deck-menu-sheet className={step || fills ? "flex grow shrink-0 flex-col pt-[4px] *:shrink-0" : "block pt-[4px]"}>
        {children}
      </div>
    </Sheet>
  );
}
