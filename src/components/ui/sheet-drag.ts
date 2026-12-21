"use client";
// The drag-to-dismiss gesture of a phone bottom sheet, once.
//
// It began inside `Sheet`, and three other surfaces carried a copy of it: the commander rack's filter sheet,
// `FilterPanel`'s sheet, and (without the gesture at all) every sheet that drew a handle by itself. A handle that
// does nothing is the defect this exists to end, so a surface that draws a handle takes its handlers from here.
//
// WHAT IT OWNS: the pointer gesture, the live offset, and the 80px travel past which a release dismisses. It does
// not draw the handle, and it does not own the scroll lock or focus (see the note at the top of `sheet.tsx`).
//
// The gesture has an identity. The first finger down owns it until it ends, so a second touch is not a new drag and
// cannot move the origin; a sheet closed mid-drag forgets the pointer, so the same finger's move after a reopening
// belongs to no gesture. A cancel is the gesture being taken away (a scroll claiming it), not a drag completing, so
// it snaps back and never dismisses.
//
// The entrance animation plays once, on arrival. The instant a reader puts a finger on the sheet it has arrived, so
// `style` carries `animation: none` from first touch until the sheet closes: a CSS animation outranks an inline
// transform, and replaying it on release restarts the keyframe on the way back to zero.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";

/** Travel past which the handle drag dismisses rather than snapping back. */
export const DRAG_DISMISS_PX = 80;

/**
 * What a header drag leaves alone: a press inside any of these belongs to the control, not the gesture.
 * `data-sheet-nodrag` marks a subtree a caller wants treated the same way without it being one of the listed elements.
 */
const NO_DRAG = 'button, a, input, textarea, select, label, [role="tab"], [role="button"], [data-sheet-nodrag]';

function startsOnControl(target: EventTarget, within: Element): boolean {
  if (!(target instanceof Element)) return false;
  const hit = target.closest(NO_DRAG);
  return hit !== null && within.contains(hit);
}

export type SheetDragHandlers = {
  onPointerDown: (e: PointerEvent) => void;
  onPointerMove: (e: PointerEvent) => void;
  onPointerUp: (e: PointerEvent) => void;
  onPointerCancel: (e: PointerEvent) => void;
};

export type SheetDrag = {
  /** Spread on the handle (and on anything else that starts a drag wherever it is pressed). */
  handle: SheetDragHandlers;
  /** Spread on a wrapper around the head: a press on a control inside it (a ✕, a tab, a field) stays that control's. */
  head: SheetDragHandlers;
  /** The panel's inline style while the sheet has been touched: the live offset and no entrance animation. */
  style: CSSProperties | undefined;
  /** Whether the sheet has been touched since it opened. */
  gestured: boolean;
  /** Forget a gesture in progress: a caller that closes the sheet by another path calls this. */
  reset: () => void;
};

/**
 * @param open       Whether the sheet is showing. Closed, the gesture is forgotten.
 * @param onDismiss  Called once when a release has travelled `DRAG_DISMISS_PX` or more.
 */
export function useSheetDrag(open: boolean, onDismiss: () => void): SheetDrag {
  // Live offset under a drag, in px. 0 when not dragging.
  const [dragY, setDragY] = useState(0);
  const [gestured, setGestured] = useState(false);
  const startY = useRef<number | null>(null);
  const activePointer = useRef<number | null>(null);

  // A ref cannot be written during render, so the refs are forgotten in an effect.
  useEffect(() => {
    if (open) return;
    startY.current = null;
    activePointer.current = null;
  }, [open]);

  // A sheet kept mounted and closed mid-drag must not reopen to a stale offset. Adjusted during render rather than
  // in an effect, so nothing paints with the stale value.
  if (!open) {
    if (dragY !== 0) setDragY(0);
    if (gestured) setGestured(false);
  }

  const reset = () => {
    startY.current = null;
    activePointer.current = null;
    setDragY(0);
  };

  const down = (e: PointerEvent) => {
    if (activePointer.current !== null) return;
    activePointer.current = e.pointerId;
    startY.current = e.clientY;
    setGestured(true);
    // Captured, so the gesture still reports once the finger leaves a 4px handle.
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== activePointer.current || startY.current === null) return;
    setDragY(Math.max(0, e.clientY - startY.current));
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== activePointer.current || startY.current === null) return;
    const travelled = Math.max(0, e.clientY - startY.current);
    reset();
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    if (travelled >= DRAG_DISMISS_PX) onDismiss();
  };
  // No release here: `pointercancel` is the user agent ending the pointer, so capture is already gone and asking again throws.
  const cancel = (e: PointerEvent) => {
    if (e.pointerId !== activePointer.current) return;
    reset();
  };

  const handle: SheetDragHandlers = { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: cancel };
  const head: SheetDragHandlers = {
    ...handle,
    onPointerDown: (e) => {
      if (startsOnControl(e.target, e.currentTarget)) return;
      down(e);
    },
  };

  return {
    handle,
    head,
    gestured,
    reset,
    // At rest the transform is `none`, not a zero offset: any transform makes the panel the box a fixed sheet inside it is held to.
    style: gestured ? { transform: dragY > 0 ? `translateY(${dragY}px)` : "none", animation: "none" } : undefined,
  };
}
