"use client";
// The toast's shared frame: the frame itself (`ToastFrame`), its clock (`useToastClock`), the announce and arm events and the
// helpers every toast uses. `CollectionEditToast`, the one that carries an Edit copies Undo and writes through
// `settleCollectionWrite`, is in `edit-toast.tsx`, which re-exports these. This file imports no action, so the deck toasts
// and the Suggested changes run can draw a toast without it.
//
// The frame and its clock are shared: I got it's receipt on a deck page (`got-it-receipt.tsx`) is
// this toast with a detail line, a body, History and an in-toast Undo, held on hover and focus.

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { deckToastStack } from "../decks/deck-toast-stack";
import { cartToastStack, useCartStacked } from "../decks/cart/cart-toast-stack";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { useMomentHold } from "../../lib/moments/hold";
import { dropReads } from "../../lib/session/session-reads";
import { isUuid } from "../../lib/uuid";
import { ArtLayer } from "../ui/art-layer";
import { PRIMARY } from "../ui/button";
import { GRAB_AREA, SheetGrabber } from "../ui/sheet-grabber";
import { FLOOR_PHONE } from "../ui/held-height";
import { useSheetDrag } from "../ui/sheet-drag";
import { useDialogA11y } from "../../lib/a11y/dialog";
import { useInertWhileOpen } from "../../lib/a11y/inert-page";

/** The toast lasts this long, unless a revert is being decided or the reader holds it. R2 §D set eight seconds; #3570 cut it to
 *  five (the Undo stays reachable: hover and focus still stop the clock, and the close button ends it early). */
export const TOAST_MS = 5000;
/** A got-it receipt announces itself with this when it enters the deck stack, and a refusal there leaves (that press is
 *  older news). The failed search stays: its field still holds the query (small items 3, item 8). */
export const DECK_TOAST_CLAIM = "the99:deck-toast-claim";
export const TICK_MS = 250;
export const EVENT = "collection-edit-toast";
export const ARM = "collection-edit-toast-arm";
export const SAVED = "collection-edit-saved";

export type EditToast = {
  text: string;
  entryId: string;
  removed: boolean;
  /** No Undo: the revert already went through. */
  done?: boolean;
  /**
   * Drawn in the deck toast stack (add a card from anywhere, READINESS errata E5). Never announced: the toast decides
   * it from the page it lands on (`onDeckPage`), which every card details on that page shares, whichever provider
   * opened it (the deck's own, the search layer's, a review screen's).
   */
  deck?: boolean;
};

/**
 * A deck's own pages (`/decks/<id>` and below): the deck toast stack's floor there stands above the quick-add dock, so
 * a toast in the centre slot would cover the dock on a phone.
 */
export function onDeckPage(pathname: string): boolean {
  const [, first, id] = pathname.split("/");
  return first === "decks" && isUuid(id);
}

export function announceEditToast(toast: EditToast) {
  window.dispatchEvent(new CustomEvent<EditToast>(EVENT, { detail: toast }));
}

/** The place head re-reads its totals and its History tab when a save has settled. */
export const COLLECTION_SAVED_EVENT = SAVED;
export function announceCollectionSaved() {
  // What the session kept says which copies are owned and spare, and those just moved.
  for (const prefix of ["combo:", "stand-ins:", "trade-sheet:"]) dropReads(prefix);
  window.dispatchEvent(new Event(SAVED));
}

/**
 * The sheet that saved has closed and its page is inert no more: the countdown starts now, not when
 * the toast was announced, or a slow settle would spend the Undo window while nothing could be pressed.
 */
export function armEditToast() {
  window.dispatchEvent(new Event(ARM));
}

/**
 * The toast's window: `TOAST_MS` unless it `lasts` longer, counted only while `running` and while the toast can be pressed.
 * Only a success expires (walkthrough 12.11, R4): a frame drawn `role="alert"` is an error or a warning, and it stays
 * until the reader closes it, so the clock never runs out on one.
 * Another sheet over the page makes its subtree inert, and a window spent behind that is one the
 * reader never had. What is left survives a pause; `restart` starts it over.
 */
export function useToastClock(ref: RefObject<HTMLElement | null>, running: boolean, onExpire: () => void, lasts: number = TOAST_MS) {
  const left = useRef(lasts);
  const expire = useRef(onExpire);
  useEffect(() => {
    expire.current = onExpire;
  }, [onExpire]);
  useEffect(() => {
    if (!running) return;
    const tick = setInterval(() => {
      if (ref.current?.closest("[inert]") || ref.current?.getAttribute("role") === "alert") return;
      left.current -= TICK_MS;
      if (left.current <= 0) expire.current();
    }, TICK_MS);
    return () => clearInterval(tick);
  }, [running, ref]);
  const restart = useCallback(() => {
    left.current = lasts;
  }, [lasts]);
  return { restart };
}

/** A swipe claims the gesture only once the horizontal travel dominates, so a vertical page scroll is never fought. */
const SWIPE_CLAIM_PX = 10;
/** Travel past which a release dismisses the toast; under it the toast springs back. */
const SWIPE_DISMISS_PX = 80;
const SWIPE_EXIT_MS = 160;

/**
 * Swipe to dismiss, on touch only (a mouse has the close button). The frame follows the finger once the gesture is
 * horizontal; a release past `SWIPE_DISMISS_PX` slides it off and calls `onDismiss`, a shorter one springs it back.
 * Under reduced motion the toast just closes, with no slide.
 */
export function useSwipeDismiss(onDismiss: () => void) {
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ id: number; x: number; y: number; claimed: boolean } | null>(null);
  const exit = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (exit.current) clearTimeout(exit.current);
  }, []);

  const down = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType !== "touch" || leaving) return;
    start.current = { id: e.pointerId, x: e.clientX, y: e.clientY, claimed: false };
  };
  const move = (e: ReactPointerEvent<HTMLElement>) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const mx = e.clientX - s.x;
    const my = e.clientY - s.y;
    if (!s.claimed) {
      if (Math.abs(my) > SWIPE_CLAIM_PX && Math.abs(my) >= Math.abs(mx)) {
        start.current = null;
        return;
      }
      if (Math.abs(mx) < SWIPE_CLAIM_PX || Math.abs(mx) <= Math.abs(my)) return;
      s.claimed = true;
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    setDx(mx);
  };
  const up = (e: ReactPointerEvent<HTMLElement>) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    start.current = null;
    setDragging(false);
    if (!s.claimed) return;
    if (Math.abs(dx) < SWIPE_DISMISS_PX) {
      setDx(0);
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onDismiss();
      return;
    }
    setLeaving(true);
    setDx(dx > 0 ? window.innerWidth : -window.innerWidth);
    exit.current = setTimeout(onDismiss, SWIPE_EXIT_MS);
  };
  const cancel = () => {
    start.current = null;
    setDragging(false);
    if (!leaving) setDx(0);
  };

  const style: CSSProperties = {
    touchAction: "pan-y",
    transform: dx === 0 ? undefined : `translateX(${dx}px)`,
    opacity: leaving ? 0 : undefined,
    transition: leaving ? `transform ${SWIPE_EXIT_MS}ms ease-in, opacity ${SWIPE_EXIT_MS}ms ease-in` : dragging ? "none" : "transform 140ms ease-out",
  };
  return { handlers: { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: cancel }, style };
}

/** The close control: 44px square, named, in the tab order, and never focused by the toast appearing. */
function CloseButton({ onDismiss }: { onDismiss: () => void }) {
  return (
    <button
      type="button"
      onClick={onDismiss}
      aria-label={collectionEditCopy.toast.dismiss}
      className="flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-[color:var(--fg-muted)] hover:text-[color:var(--fg)]"
    >
      <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M2 2l8 8M10 2l-8 8" />
      </svg>
    </button>
  );
}

/**
 * The toast itself. `center` is the app-wide slot (/collection, /credits), bottom center of the window.
 * `deck` is the deck page's: drawn into the deck toast stack (`deck-toast-stack.tsx`), whose floor stands above the quick-add dock,
 * with the receipt's three lines (`title`, a mono `detail`, a `body` sentence) as IGI Toast draws
 * them. The receipt (`kind="receipt"`) keeps the floor; an alert (any other kind) sits above it.
 * `inline` is that deck toast drawn in flow, for /about's specimen: same look, no fixed slot.
 * The role is the caller's: `status` for a receipt, `alert` for a failure, and never an
 * explicit `aria-live`, which would override `alert` (audit errata 2).
 */
export function ToastFrame({
  frameRef, role = "status", placement = "center", lift = 0, kind, marks, title, detail, body, actions, onHold, onDismiss, art, doneLabel,
}: {
  frameRef: RefObject<HTMLDivElement | null>;
  role?: "status" | "alert";
  /** `modal` (8.14): the answer drawn in the modal the press was made in, kept until Done, never on a clock. */
  placement?: "center" | "deck" | "cart" | "inline" | "modal";
  /** `modal` only: the card the answer is about, at card shape beside it. */
  art?: string | null;
  /** `modal` only: the foot's closing press. */
  doneLabel?: string;
  /** `center` only: draw this many px above the slot, over a page's own sticky bar (the precon pick's foot). A deck
   *  toast is never lifted: the stack it is drawn into stands above the dock and above the receipt. */
  lift?: number;
  /** The toast's kind (`data-toast-kind`). In the deck stack `receipt` keeps the floor and every other kind is an alert,
   *  drawn above it. */
  kind?: string;
  /** Attributes for the frame itself, which a portal has taken out of its owner's DOM (quick-add's `useSearchDismiss`
   *  mark: a press on the toast is not a press outside the bar). */
  marks?: Record<string, string>;
  title: ReactNode;
  detail?: ReactNode;
  body?: ReactNode;
  actions?: ReactNode;
  /**
   * Hover and focus hold the window (call 5), reported apart so the caller can end one (a focused
   * control the toast unmounts fires no blur) and leave the other standing.
   */
  onHold?: (kind: "hover" | "focus", on: boolean) => void;
  /** Ends the toast now: the close button and a touch swipe call it (#3570). Every toast takes it, so none can be stuck. */
  onDismiss: () => void;
}) {
  const swipe = useSwipeDismiss(onDismiss);
  // A toast up over the page keeps every moment off it until it closes (moments plan, E6); the specimen does not.
  useMomentHold(placement !== "inline", "toast");
  // The cart's toasts stand in the phone stack (`cart-toast-stack.tsx`) below 1224px; from there each keeps its fixed slot.
  const cartStacked = useCartStacked();
  const holds = onHold
    ? {
        onPointerEnter: () => onHold("hover", true),
        onPointerLeave: () => onHold("hover", false),
        onFocus: () => onHold("focus", true),
        onBlur: (e: React.FocusEvent<HTMLDivElement>) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onHold("focus", false);
        },
      }
    : {};
  if (placement === "modal") {
    // 8.14: the confirm's own chrome (got-it-confirm.tsx), so Add turns the modal into its answer in place rather than
    // closing it on a toast in the page's corner that leaves on its own. Done (or the bare ✕, or the scrim) closes it.
    return <ModalFrame frameRef={frameRef} role={role} kind={kind} holds={holds} art={art} doneLabel={doneLabel} title={title} detail={detail} body={body} actions={actions} onDismiss={onDismiss} />;
  }
  if (placement === "center") {
    return (
      <div
        ref={frameRef}
        role={role}
        {...holds}
        {...swipe.handlers}
        style={{ ...swipe.style, ...(lift > 0 ? { translate: `-50% -${lift}px` } : null) }}
        data-toast="center"
        data-toast-kind={kind}
        className="fixed bottom-[calc(var(--tabbar-h,0px)+16px)] left-1/2 z-[60] flex w-[calc(100%-32px)] max-w-[420px] -translate-x-1/2 items-center gap-[14px] rounded-[10px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--elevated)] py-[4px] pl-[16px] pr-[6px] shadow-[0_12px_40px_rgba(0,0,0,0.5)] md:bottom-[24px]"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-[3px] py-[8px]">
          <span className="text-[13.5px] text-[color:var(--fg)]">{title}</span>
          {detail ? <span className="font-mono text-[11px] text-[color:var(--fg-muted)]">{detail}</span> : null}
        </span>
        {actions}
        <CloseButton onDismiss={onDismiss} />
      </div>
    );
  }
  // The all-decks cart's toast (`cart`): bottom right at 380 on desktop; on the phone it stands in the cart's toast
  // stack (`decks/cart/cart-toast-stack.tsx`), above the tab bar over the foot of the cart's list, the receipt on the
  // floor and a failed ask 10px above it.
  const slot =
    placement === "inline" ? "w-full max-w-[440px]"
      : placement === "cart"
        ? (cartStacked ? `pointer-events-auto ${kind === "receipt" ? "order-2" : "order-1"}` : `fixed bottom-[22px] right-[22px] z-[60] w-[380px]`)
          // In the stack: the receipt last (the floor), an alert first (above it); a press takes the toast, never the gap.
          : `pointer-events-auto ${kind === "receipt" ? "order-2" : "order-1"}`;
  const frame = (
    <div
      ref={frameRef}
      role={role}
      {...holds}
      {...swipe.handlers}
      style={swipe.style}
      {...marks}
      data-toast={placement}
      data-toast-kind={kind}
      className={`${slot} flex min-h-[52px] items-center gap-[10px] rounded-[10px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--elevated)] pl-[14px] pr-[6px] shadow-[0_12px_30px_rgba(0,0,0,0.45)]`}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-[3px] py-[10px]">
        <span className="text-[13.5px] leading-[1.35] text-[color:var(--fg)]">{title}</span>
        {detail ? <span className="font-mono text-[11px] text-[color:var(--fg-muted)]">{detail}</span> : null}
        {body ? <span className="text-[12.5px] leading-[1.45] text-[color:var(--fg-body)] [text-wrap:pretty]">{body}</span> : null}
      </span>
      {actions ? <span className="flex flex-none items-center gap-[2px] self-center">{actions}</span> : null}
      <span className="flex flex-none self-center"><CloseButton onDismiss={onDismiss} /></span>
    </div>
  );
  // A deck toast only ever mounts from a press, in the browser.
  if (placement === "cart" && cartStacked) return createPortal(frame, cartToastStack());
  return placement === "deck" ? createPortal(frame, deckToastStack()) : frame;
}

/**
 * 8.14's modal answer, a dialog like the confirm it replaces (got-it-confirm.tsx): Escape and Back close it, Tab stays in
 * it, the page behind is inert and holds its scroll, and the phone sheet drags down by its handle. Its own component, so
 * the toast placements never run the dialog hooks.
 */
function ModalFrame({
  frameRef, role, kind, holds, art, doneLabel, title, detail, body, actions, onDismiss,
}: {
  frameRef: RefObject<HTMLDivElement | null>;
  role: "status" | "alert";
  kind?: string;
  holds: React.HTMLAttributes<HTMLDivElement>;
  art?: string | null;
  doneLabel?: string;
  title: ReactNode;
  detail?: ReactNode;
  body?: ReactNode;
  actions?: ReactNode;
  onDismiss: () => void;
}) {
  useDialogA11y(frameRef, onDismiss);
  const inertRef = useInertWhileOpen(true);
  const drag = useSheetDrag(true, onDismiss);
  return (
    <div ref={inertRef} className="fixed inset-0 z-50 flex items-end justify-center bg-[color-mix(in_oklab,var(--bg)_70%,transparent)] md:items-center md:bg-[color-mix(in_oklab,var(--bg)_74%,transparent)]" role="presentation" onClick={onDismiss}>
      <div
        ref={frameRef}
        role={role === "alert" ? "alertdialog" : "dialog"}
        aria-modal="true"
        tabIndex={-1}
        style={drag.style}
        {...holds}
        data-toast="modal"
        data-toast-kind={kind}
        onClick={(e) => e.stopPropagation()}
        className={`anim-sheet-in-phone relative flex w-full ${FLOOR_PHONE} flex-col gap-[18px] rounded-[16px_16px_0_0] bg-[color:var(--surface)] px-[18px] pb-[18px] pt-[10px] [border-top:1px_solid_var(--border-strong)] md:w-[520px] md:rounded-[14px] md:px-[24px] md:pb-[20px] md:pt-[24px] md:[border:1px_solid_var(--border-strong)] md:[box-shadow:var(--modal-shadow)]`}
      >
        <SheetGrabber handlers={drag.handle} className={GRAB_AREA} />
        <button
          type="button"
          aria-label={doneLabel}
          onClick={onDismiss}
          className="absolute right-[18px] top-[18px] hidden h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full border border-solid border-[color:var(--border-strong)] bg-transparent text-[13px] text-[color:var(--fg-muted)] md:flex"
        >
          ✕
        </button>
        <div className="flex items-start gap-[16px] md:pr-[44px]">
          <span aria-hidden className="relative aspect-[63/88] w-[84px] flex-none overflow-hidden rounded-[6px] shadow-[0_10px_24px_-10px_rgba(0,0,0,.7)] [border:1px_solid_var(--border-strong)] md:w-[104px]">
            {art ? <ArtLayer src={art} /> : null}
            <span className="absolute -bottom-px -right-px flex h-[26px] w-[26px] items-center justify-center rounded-[8px_0_6px_0] text-[13px] font-bold text-[color:var(--bg)]" style={{ background: "var(--success)" }}>✓</span>
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-[6px] pt-[2px]">
            <span className="m-0 font-display text-[19px] font-bold leading-[1.25] text-[color:var(--fg)] md:text-[21px]">{title}</span>
            {detail ? <span className="font-mono text-[11px] text-[color:var(--fg-muted)]">{detail}</span> : null}
            {body ? <span className="mt-[4px] text-[13.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty]">{body}</span> : null}
          </span>
        </div>
        <div className="mt-auto flex items-center gap-[6px] border-0 border-t border-solid border-[color:var(--border)] pt-[14px]">
          {actions}
          <button type="button" onClick={onDismiss} className={`ml-auto h-[46px] cursor-pointer rounded-[10px] px-[26px] text-[15px] font-semibold md:h-[40px] md:rounded-[8px] md:text-[14px] ${PRIMARY}`}>
            {doneLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
