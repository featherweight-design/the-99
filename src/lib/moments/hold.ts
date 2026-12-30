"use client";

import { useEffect } from "react";
import { scrollLockCount, subscribeScrollLock } from "../a11y/dialog";

/**
 * Whether anything is open over the page, for a moment deciding if it may arrive (STATES-moments, "When a moment may
 * not arrive"; plan `2026-10-16-moments.md`, E6). Two sources:
 *
 * - every sheet and dialog, through `dialog.ts`'s scroll-lock counter, which each already holds while it is up;
 * - a surface that does not lock scroll (a menu, a popover, a toast), through `useMomentHold`.
 *
 * Client-only module state, like the counter it reads.
 */
let holds = 0;
let toasts = 0;
const listeners = new Set<() => void>();

function moved() {
  for (const l of listeners) l();
}

export function overPageCount(): { locks: number; holds: number; toasts: number } {
  return { locks: scrollLockCount(), holds, toasts };
}

/** Whether something is open over the page: a redraw or a reload could take it away (a note already marked read, a tour's stop). */
export function somethingOver(): boolean {
  const { locks, holds: held } = overPageCount();
  return locks > 0 || held > 0 || document.querySelector('[aria-modal="true"], [role="dialog"], [role="menu"]') !== null;
}

export function subscribeOverPage(listener: () => void): () => void {
  listeners.add(listener);
  const off = subscribeScrollLock(listener);
  return () => {
    listeners.delete(listener);
    off();
  };
}

/**
 * Holds every moment off while `active`: for a menu, popover or toast that is open over the page without locking it.
 * A `toast` hold only keeps a moment from arriving: a bubble already showing stays through it, because a toast sits
 * beside the bubble rather than over what it points at (walkthrough 8.4, 12.10). Any other hold closes a showing bubble.
 */
export function useMomentHold(active: boolean, kind: "surface" | "toast" = "surface") {
  useEffect(() => {
    if (!active) return;
    if (kind === "toast") toasts += 1;
    else holds += 1;
    moved();
    return () => {
      if (kind === "toast") toasts -= 1;
      else holds -= 1;
      moved();
    };
  }, [active, kind]);
}
