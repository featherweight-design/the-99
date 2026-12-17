"use client";
// Delete tag's receipt (per-deck card tags T7, W4): the tag came off every card and its group went, so nothing is left
// on screen to hold a line and the page's toast says it, with Undo. A receipt in the deck stack, the shape the token
// receipt has (`token-held-toast.tsx`). Undo is Instant: the tag is drawn back on its cards at the press and the toast
// goes; a refused Undo is the provider's own alert, naming the tag. Held on hover and focus.

import { useEffect, useRef, useState } from "react";
import { deckCardTagsCopy as c } from "../../lib/copy/deck-card-tags";
import { ToastFrame, useToastClock } from "../collection/edit-toast";

export function TagDeletedToast({ tag, count, onUndo, onDone }: {
  tag: string;
  count: number;
  onUndo: () => void;
  onDone: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  useToastClock(ref, !hover && !focus, onDone);
  // The group's ⋮ went with the group: a keyboard reader lands on Undo rather than on the page's top (READINESS a11y).
  const undoRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const at = document.activeElement;
    if (at === null || at === document.body) undoRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <ToastFrame
      onDismiss={onDone}
      frameRef={ref}
      role="status"
      placement="deck"
      kind="receipt"
      title={c.removed(tag, count)}
      onHold={(kind, on) => (kind === "hover" ? setHover : setFocus)(on)}
      actions={
        <button
          ref={undoRef}
          type="button"
          data-tag-undo=""
          onClick={onUndo}
          className="min-h-[44px] cursor-pointer border-0 bg-transparent px-[12px] text-[13.5px] font-semibold text-[color:var(--accent-text)] underline underline-offset-2"
        >
          {c.undo}
        </button>
      }
    />
  );
}
