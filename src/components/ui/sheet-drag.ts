"use client";
// The drag-to-dismiss gesture of a phone bottom sheet, once.
//
// It began inside `Sheet`, and three other surfaces carried a copy of it: the commander rack's filter sheet,
// `FilterPanel`'s sheet, and (without the gesture at all) every sheet that drew a handle by itself. A handle that
// does nothing is the defect this exists to end, so a surface that draws a handle takes its handlers from here.
//
// TWO WAYS IN, ONE GESTURE (Hugh, 2026-12-22: every phone sheet answers a swipe as the card details do).
// - The HANDLE (and a head that asks): pointer events, any pointer, wherever the body is scrolled.
// - The SHEET ITSELF: a touch that starts anywhere on it and moves down, while everything under the finger is
//   scrolled to its top. There a scroll has nowhere to go, so the swipe is the sheet's. Anything else (up, sideways,
//   or part way down a list) is the content's own scroll. `docs/agents/sheet-swipe.md` holds the rule.
// A surface asks for neither separately: the handle's `ref` finds the sheet it sits in and listens there, so a sheet
// that draws a working handle swipes. Where the handle is not drawn (`md:hidden`), nothing listens to a touch.
//
// WHAT IT OWNS: the gesture, the live offset, the spring back, the slide away, and what counts as a dismissal: 80px of
// travel, or a flick. It does not draw the handle, and it does not own the scroll lock or focus (the top of `sheet.tsx`).
//
// The gesture has an identity. The first finger down owns it until it ends, so a second touch is not a new drag and
// cannot move the origin; a sheet closed mid-drag forgets the pointer, so the same finger's move after a reopening
// belongs to no gesture. A cancel is the gesture being taken away (a scroll claiming it), not a drag completing, so
// it snaps back and never dismisses.
//
// The offset is written to the sheet's own style, never through state: a drag that re-rendered the sheet on every move
// re-rendered its whole list with it.
//
// The entrance animation plays once, on arrival. The instant a reader drags the sheet it has arrived, so `style`
// carries `animation: none` from then until the sheet is drawn afresh: a CSS animation outranks an inline transform, and
// replaying it on release restarts the keyframe on the way back to zero.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type RefCallback } from "react";
import { prefersReducedMotion } from "../../lib/ui/motion";

/** Travel past which a release dismisses rather than snapping back. */
export const DRAG_DISMISS_PX = 80;

/** A shorter drag dismisses when it was thrown: the card sheet's flick speed (`SHEET.flickPxPerMs`), over at least this far. */
export const FLICK = { pxPerMs: 0.5, minPx: 48, windowMs: 100, minMs: 24 } as const;

/** How far a swipe on the sheet travels before it is the sheet's: the card sheet's axis lock (`SWIPE.lockPx`). */
const LOCK_PX = 10;

/** `--motion-quick` and `--motion-ease-out`, the card sheet's own release (`sheet-drag.test.tsx` holds them to the tokens). */
const SPRING_MS = 200;
const SPRING_EASE = "cubic-bezier(0.2, 0.7, 0.2, 1)";

/**
 * What a header drag leaves alone: a press inside any of these belongs to the control, not the gesture.
 * `data-sheet-nodrag` marks a subtree a caller wants treated the same way without it being one of the listed elements.
 */
const NO_DRAG = 'button, a, input, textarea, select, label, [role="tab"], [role="button"], [data-sheet-nodrag]';

/** What a swipe on the sheet leaves alone. Not a button or a link: a sheet of cards is all buttons, and a swipe that moves presses none. */
const NO_SWIPE = 'input[type="range"], [contenteditable="true"], [data-sheet-nodrag]';

/** The sheet a handle or a touch belongs to. `data-sheet-panel` marks the box where the dialog is a wrapper around it. */
const PANEL = '[data-sheet-panel], [role="dialog"], [role="alertdialog"]';

function startsOnControl(target: EventTarget, within: Element): boolean {
  if (!(target instanceof Element)) return false;
  const hit = target.closest(NO_DRAG);
  return hit !== null && within.contains(hit);
}

/** Whether a swipe down that starts on `target` is the sheet's: nothing between it and the sheet is scrolled off its top. */
export function swipeIsSheets(target: EventTarget | null, panel: HTMLElement): boolean {
  // A sheet or a panel opened over this one can sit inside it in the document: its touches are its own.
  if (!(target instanceof Element) || target.closest(PANEL) !== panel) return false;
  if (target.closest(NO_SWIPE)) return false;
  for (let el: Element | null = target; el && el !== panel.parentElement; el = el.parentElement) if (el.scrollTop > 0) return false;
  // Words someone is writing are not lost to a swipe meant as a scroll: the handle and the ✕ still close.
  const fields = [...panel.querySelectorAll<HTMLElement>('textarea:not([readonly]), [contenteditable="true"]')];
  return !fields.some((f) => (f instanceof HTMLTextAreaElement ? f.value : (f.textContent ?? "")).trim() !== "");
}

export type Turn = 0 | 90 | 180 | -90;

/** A point on the screen in a turned sheet's own axes: `y` runs down the sheet, `x` across it. */
export function inSheet(x: number, y: number, turn: Turn): { x: number; y: number } {
  if (turn === 90) return { x: y, y: -x };
  if (turn === -90) return { x: -y, y: x };
  return turn === 180 ? { x: -x, y: -y } : { x, y };
}

type Sample = { t: number; y: number };

/** Whether a release dismisses: far enough and not on its way back up, or thrown. */
export function dismisses(travelled: number, samples: readonly Sample[]): boolean {
  const last = samples[samples.length - 1];
  const first = last && samples.find((s) => s.t >= last.t - FLICK.windowMs);
  // A finger takes a frame or two to cross 48px: less is a jump, not a speed anyone's finger had.
  const v = last && first && last.t - first.t >= FLICK.minMs ? (last.y - first.y) / (last.t - first.t) : 0;
  if (travelled >= DRAG_DISMISS_PX) return v > -FLICK.pxPerMs;
  return travelled >= FLICK.minPx && v >= FLICK.pxPerMs;
}

export type SheetDragHandlers = {
  onPointerDown: (e: PointerEvent) => void;
  onPointerMove: (e: PointerEvent) => void;
  onPointerUp: (e: PointerEvent) => void;
  onPointerCancel: (e: PointerEvent) => void;
};

export type SheetDrag = {
  /** Spread on the handle. Its `ref` is what makes the sheet around it answer a swipe, so it goes on the handle and nowhere else. */
  handle: SheetDragHandlers & { ref: RefCallback<HTMLElement> };
  /** Spread on a wrapper around the head: a press on a control inside it (a ✕, a tab, a field) stays that control's. */
  head: SheetDragHandlers;
  /** The panel's inline style once the sheet has been dragged: no entrance animation. */
  style: CSSProperties | undefined;
};

type Gesture = { id: number; panel: HTMLElement | null; startY: number; offset: number; samples: Sample[] };

/**
 * @param open       Whether the sheet is showing. Closed, the gesture is forgotten.
 * @param onDismiss  Called once when a release dismisses.
 * @param leaves     False while `onDismiss` may keep the sheet open (a "Discard?" to answer): it is then called
 *                   at once and the sheet springs back, rather than sliding away first. A control on the sheet that is
 *                   `aria-busy` does the same without being asked.
 * @param turn       How far the sheet is turned on the screen (the life tracker's seats), so down is the sheet's own down.
 */
export function useSheetDrag(open: boolean, onDismiss: () => void, { leaves = true, turn = 0 }: { leaves?: boolean; turn?: Turn } = {}): SheetDrag {
  const [gestured, setGestured] = useState(false);
  const gesture = useRef<Gesture | null>(null);
  const latest = useRef({ open, onDismiss, leaves, turn });
  useEffect(() => {
    latest.current = { open, onDismiss, leaves, turn };
  });

  // A ref cannot be written during render, so the gesture is forgotten in an effect.
  useEffect(() => {
    if (!open) gesture.current = null;
  }, [open]);

  const begin = useCallback((id: number, panel: HTMLElement | null, y: number, t: number) => {
    gesture.current = { id, panel, startY: y, offset: 0, samples: [{ t, y }] };
    setGestured(true);
    if (panel) panel.style.transition = "none";
  }, []);

  const follow = useCallback((y: number, t: number) => {
    const g = gesture.current;
    if (!g) return;
    g.samples.push({ t, y });
    if (g.samples.length > 32) g.samples.splice(0, g.samples.length - 32);
    g.offset = Math.max(0, y - g.startY);
    // At rest there is no transform, not a zero offset: any transform makes the panel the box a fixed sheet inside it is held to.
    if (g.panel) g.panel.style.transform = g.offset > 0 ? `translateY(${g.offset}px)` : "";
  }, []);

  /** The gesture is over. `released` is null when it was taken away, which never dismisses. */
  const finish = useCallback((released: { y: number; t: number } | null) => {
    const g = gesture.current;
    if (!g) return;
    if (released) follow(released.y, released.t);
    gesture.current = null;
    const { panel, offset } = g;
    const animated = panel !== null && offset > 0 && typeof panel.animate === "function" && !prefersReducedMotion();
    if (released && dismisses(offset, g.samples)) {
      // A press still waiting on the sheet (`waiting()` marks it) may have its close refused, whoever owns the sheet.
      const leaving = latest.current.leaves && panel?.querySelector('[aria-busy="true"]') === null;
      if (animated && leaving) {
        // Out from under the finger, then closed. A sheet closed some other way meanwhile is not closed twice.
        const away = panel.animate([{ transform: `translateY(${offset}px)` }, { transform: "translateY(100%)" }], { duration: SPRING_MS, easing: SPRING_EASE, fill: "forwards" });
        away.onfinish = () => {
          if (!panel.isConnected) return;
          latest.current.onDismiss();
          // Closed, the panel is gone by the next frames. One its owner kept comes back.
          requestAnimationFrame(() => requestAnimationFrame(() => {
            if (!panel.isConnected) return;
            away.cancel();
            panel.style.transform = "";
            panel.style.transition = "";
          }));
        };
        return;
      }
      latest.current.onDismiss();
    }
    if (!panel) return;
    panel.style.transform = "";
    panel.style.transition = "";
    if (animated) panel.animate([{ transform: `translateY(${offset}px)` }, { transform: "none" }], { duration: SPRING_MS, easing: SPRING_EASE });
  }, [follow]);

  const at = (e: { clientX: number; clientY: number }) => inSheet(e.clientX, e.clientY, latest.current.turn);

  const down = (e: PointerEvent) => {
    if (gesture.current !== null) return;
    begin(e.pointerId, e.currentTarget.closest<HTMLElement>(PANEL), at(e).y, e.timeStamp);
    // Captured, so the gesture still reports once the finger leaves a 4px handle.
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId === gesture.current?.id) follow(at(e).y, e.timeStamp);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== gesture.current?.id) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    finish({ y: at(e).y, t: e.timeStamp });
  };
  // No release here: `pointercancel` is the user agent ending the pointer, so capture is already gone and asking again throws.
  const cancel = (e: PointerEvent) => {
    if (e.pointerId === gesture.current?.id) finish(null);
  };

  // THE SWIPE ON THE SHEET. Touch events, not pointer events: a body that scrolls takes a touch the moment it moves and
  // cancels the pointer stream, and only a non-passive `touchmove` can hold it back.
  const ref = useCallback((handle: HTMLElement | null) => {
    const panel = handle?.closest<HTMLElement>(PANEL);
    if (!handle || !panel) return;
    // A panel drawn afresh arrives with its entrance. One that stayed up while `open` was false (a question over it) does
    // not play it again, so this is where the last drag is forgotten, not at the close.
    setGestured(false);
    /** A touch that may become a swipe: where it began, until it picks a direction. */
    let armed: { id: number; x: number; y: number; t: number } | null = null;
    let swiping = false;

    const at = (t: Touch) => inSheet(t.clientX, t.clientY, latest.current.turn);
    const drop = () => {
      armed = null;
      if (!swiping) return;
      swiping = false;
      finish(null);
    };
    const onStart = (e: TouchEvent) => {
      // A second finger is a pinch, which is never held back: the swipe is dropped whole.
      if (e.touches.length > 1) return drop();
      // Closed or covered, the handle's own pointer has it already, or the handle is not drawn at this width.
      if (!latest.current.open || gesture.current !== null || getComputedStyle(handle).display === "none") return;
      const t = e.touches[0];
      armed = t && swipeIsSheets(e.target, panel) ? { id: t.identifier, ...at(t), t: e.timeStamp } : null;
    };
    const onMove = (e: TouchEvent) => {
      const t = [...e.touches].find((x) => x.identifier === armed?.id);
      if (!armed || !t) return;
      if (!swiping) {
        const now = at(t);
        const dx = Math.abs(now.x - armed.x);
        const dy = now.y - armed.y;
        // Up is a scroll, sideways is a strip's, and a move that cannot be held back is one the browser has already taken.
        if (dy < 0 || !e.cancelable || (dx > dy && dx >= LOCK_PX)) return drop();
        if (dx > dy) return;
        e.preventDefault();
        if (dy < LOCK_PX) return;
        swiping = true;
        // Only the lock's own travel is spent on picking a direction, however far the first move jumped.
        begin(armed.id, panel, armed.y + LOCK_PX, armed.t);
      }
      if (e.cancelable) e.preventDefault();
      follow(at(t).y, e.timeStamp);
    };
    const onEnd = (e: TouchEvent) => {
      const t = [...e.changedTouches].find((x) => x.identifier === armed?.id);
      if (!t) return;
      armed = null;
      if (!swiping) return;
      swiping = false;
      finish({ y: at(t).y, t: e.timeStamp });
    };

    panel.addEventListener("touchstart", onStart, { passive: true });
    panel.addEventListener("touchmove", onMove, { passive: false });
    panel.addEventListener("touchend", onEnd);
    panel.addEventListener("touchcancel", drop);
    return () => {
      panel.removeEventListener("touchstart", onStart);
      panel.removeEventListener("touchmove", onMove);
      panel.removeEventListener("touchend", onEnd);
      panel.removeEventListener("touchcancel", drop);
    };
  }, [begin, follow, finish]);

  const pointers: SheetDragHandlers = { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: cancel };
  const head: SheetDragHandlers = {
    ...pointers,
    onPointerDown: (e) => {
      if (startsOnControl(e.target, e.currentTarget)) return;
      down(e);
    },
  };

  return { handle: { ...pointers, ref }, head, style: gestured ? { animation: "none" } : undefined };
}
