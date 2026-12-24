"use client";
// The frame `/friends` opens its modals in (Social R1 PR C). PR C1 opens one, the commander picker; the Add a
// friend dialog arrives with the friends list (PR C2). A dialog at desktop and the shipped bottom sheet at phone (grabber, 20px top corners, the scrim
// over the tab bar), one markup that CSS turns at md, as the admin's setting dialog does. `steady`
// holds one height from open to close (docs/agents/sheet-height.md).
//
// Portalled into `<main>` (`useSheetHost`), so a head's stacking context never puts the tab bar over it, and
// focus, Escape and the scroll lock are `useDialogA11y`'s. The ✕ is in the header, and takes focus on open
// unless the caller names another control (the picker opens on its search). Closing returns focus to the opener,
// or to `returnFocusRef` when the opener may be gone by then (a pick removes `Choose your commander`).
//
// A modal with more than one screen (Add a friend's chooser and its two paths, invites PR 4) names the one it shows
// as `screen` and passes `onBack` on every screen but the first: a ‹ sits left of the title, and the title (and so
// the dialog's name) follows the screen. A screen change moves focus to the ‹, or to the ✕ when there is none, since
// the press that changed it is gone with the screen it was on, and a new screen opens at its top, while Back returns to
// the last one where it was left (`useScreenScroll`). Escape and ✕ close from any screen.

import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { useInertWhileOpen } from "../../lib/a11y/inert-page";
import { createPortal } from "react-dom";
import { useDialogA11y } from "../../lib/a11y/dialog";
import { PersonText, type PersonParts } from "../../lib/person-name";
import { useSheetDrag } from "../ui/sheet-drag";
import { useScreenScroll } from "../ui/scroll-reset";
import { SheetGrabber } from "../ui/sheet-grabber";
import { CardMissSlot } from "../ui/card-miss-slot";
import { useTallest, type TallestFloor } from "../ui/tallest";
import { useSheetHost } from "../ui/sheet-host";
import { useVisualViewportFrame, VV_FRAME } from "../ui/visual-viewport";

export function SocialModal({
  title,
  sub,
  closeLabel,
  onClose,
  initialFocusRef,
  returnFocusRef,
  steady = false,
  tallest,
  width = 440,
  onBack,
  backLabel,
  screen,
  overlay,
  footer,
  raised = false,
  children,
}: {
  title: string | PersonParts;
  sub?: string | PersonParts;
  closeLabel: string;
  onClose: () => void;
  /** Where focus lands at open. Unset, the sheet's heading (never the ✕), as `ModalChrome` does; a sheet that opens to type passes its field. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  returnFocusRef?: RefObject<HTMLElement | null>;
  /** One height from open to close, for a sheet whose content can change (Who's playing, Rule 0's setup, the signature picker): 86% of the visible window on the phone and min(640px, 80dvh) on desktop, so a short list leaves room and a long one scrolls inside. */
  steady?: boolean;
  /** A sheet that swaps one state for another keeps the greatest height it has reached; a number, or `[phone, desktop]`, is
   *  the height it opens at when a later screen is the tallest (docs/agents/sheet-height.md, S4). Not with `steady`. */
  tallest?: true | TallestFloor;
  /** The desktop dialog's width: 420 for a pod's Add friends, 440 for Add a friend, 520 for the picker, 640 for Rule 0's setup. */
  width?: 420 | 440 | 520 | 640;
  /** A ‹ before the title, returning to the previous screen. */
  onBack?: () => void;
  backLabel?: string;
  /** The screen shown, in a modal that has more than one: its change moves focus (above). */
  screen?: string;
  /** Drawn inside the dialog after its body (a toast raised while it is open), so its controls stay in the Tab trap. */
  overlay?: ReactNode;
  /** A bar under the scrolling body, its top ruled (Rule 0's setup: the count and the step's button). */
  footer?: ReactNode;
  /** Opened over another open modal (Add a friend over Rule 0's setup): a layer above it. */
  raised?: boolean;
  children: ReactNode;
}) {
  const host = useSheetHost(true);
  const inertHost = useInertWhileOpen(true);
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const id = useId();
  const shownScreen = useRef(screen);
  useEffect(() => {
    if (shownScreen.current === screen) return;
    shownScreen.current = screen;
    (back.current ?? close.current)?.focus();
  }, [screen]);
  useScreenScroll(body, screen, host !== null);
  useTallest(panel, tallest !== undefined, tallest === true ? 0 : tallest);
  useDialogA11y(panel, onClose, { initialFocusRef: initialFocusRef ?? heading, returnFocusRef });
  const drag = useSheetDrag(true, onClose);
  // The phone sheet frames the VISIBLE window, which a keyboard shrinks (ui/visual-viewport.ts).
  const visible = useVisualViewportFrame();
  // Rule 0's setup (640) keeps its board's rhythm: 24px sides from md, lined up with its footer, and its own gaps.
  const setup = width === 640;

  // The desktop box sits under the frame's 10dvh top pad, so its cap is what is left less a 24px foot: the pad plus
  // the cap stays inside 100dvh and the footer is never under the fold (92vh under 10vh was 102vh). The phone is
  // capped against the visual viewport, which the keyboard shrinks. modals.test.tsx asserts the sum.
  const frame = (
    <div
      ref={inertHost}
      role="presentation"
      data-social-modal-frame=""
      style={visible}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-0 ${raised ? "z-[60]" : "z-50"} flex items-end ${VV_FRAME} justify-center bg-[color-mix(in_oklab,var(--bg)_72%,transparent)] md:items-start md:pt-[10dvh]`}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        data-social-modal=""
        tabIndex={-1}
        style={drag.style}
        className={`flex w-full flex-col overflow-hidden rounded-[20px_20px_0_0] bg-[color:var(--surface-raised)] outline-none [border-top:1px_solid_var(--border-strong)] shadow-[0_-20px_50px_rgba(0,0,0,0.5)] anim-sheet-in-phone md:rounded-[14px] md:[border:1px_solid_var(--border-strong)] md:shadow-[0_30px_70px_rgba(0,0,0,0.6)] ${steady ? "max-md:h-[calc(var(--vv-h,100dvh)*0.86)] md:h-[min(640px,80dvh)]" : "max-md:max-h-[calc(var(--vv-h,100dvh)*0.92)] max-md:min-h-[min(max(360px,var(--sheet-min,0px)),calc(var(--vv-h,100dvh)*0.92))] md:max-h-[calc(90dvh-24px)] md:min-h-[min(max(360px,var(--sheet-min,0px)),calc(90dvh-24px))]"} ${width === 640 ? "md:w-[640px]" : width === 520 ? "md:w-[520px]" : width === 420 ? "md:w-[420px]" : "md:w-[440px]"}`}
      >
        <SheetGrabber handlers={drag.handle} className="touch-none cursor-grab" />
        <div className={`flex items-center gap-[4px] px-[18px] md:pt-[12px] ${setup ? "md:px-[24px]" : "md:px-[20px]"}`}>
          {onBack ? (
            <button
              ref={back}
              type="button"
              aria-label={backLabel}
              onClick={onBack}
              className="-ml-[12px] flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center border-0 bg-transparent p-0 pb-[3px] text-[22px] leading-none text-[color:var(--fg)] md:-ml-[10px] md:w-[36px]"
            >
              {"‹"}
            </button>
          ) : null}
          <h2 ref={heading} id={`${id}-title`} tabIndex={-1} className="m-0 min-w-0 flex-1 outline-none font-display text-[18px] font-bold md:text-[19px] text-[color:var(--fg)]">
            <PersonText text={title} />
          </h2>
          <button
            ref={close}
            type="button"
            aria-label={closeLabel}
            onClick={onClose}
            className="-mr-[10px] flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-[15px] text-[color:var(--fg-muted)]"
          >
            {"✕"}
          </button>
        </div>
        {sub ? (
          <p className={`mx-[18px] mt-0 text-[13px] text-[color:var(--fg-muted)] ${setup ? "mb-[12px] leading-[1.55] md:mx-[24px] md:mb-[16px]" : "mb-[14px] leading-[1.5] md:mx-[20px]"}`}><PersonText text={sub} /></p>
        ) : null}
        <div ref={body} data-social-modal-body="" className={`flex min-h-0 flex-1 flex-col overflow-y-auto px-[18px] ${setup ? "pb-[18px] md:px-[24px] md:pb-[22px]" : "pb-[24px] md:px-[20px] md:pb-[18px]"}`}>{children}</div>
        <CardMissSlot />
        {footer ? (
          <div data-social-modal-footer="" className="flex flex-none items-center justify-between gap-[12px] border-t border-t-[color:var(--border)] px-[24px] pb-[18px] pt-[14px]">
            {footer}
          </div>
        ) : null}
        {overlay}
      </div>
    </div>
  );
  return host ? createPortal(frame, host) : null;
}
