"use client";
// What's new's Show all sheet: whether it is open, and the way back to it from a combo, an answer, an ask or a trade. Such a row's press closes the sheet (what it
// opens is a page-level dialog and the sheet holds the page inert, #3371), so the sheet has to leave its place behind: the row
// that was pressed, how far the list had scrolled, which chip was on. When the reader closes the combo, the sheet opens again there.
// The place is kept in a ref and spent by the return, and anything else that opens or closes the sheet, or the page leaving, forgets it,
// so the sheet never comes back over a page it was not left from.

import { useCallback, useEffect, useRef, useState } from "react";
import { afterDialogsReleased } from "../../lib/a11y/dialog";
import type { FeedKind } from "../../lib/feed/kinds";

/** Where the sheet was left: the pressed row's key, the list's scrollTop and the chip's kind (null: All). */
export type SheetPlace = { key: string; scroll: number; kind: FeedKind | null };

export function useFeedSheet() {
  const [open, setOpen] = useState(false);
  // The place the open sheet draws itself at: set by the return, so the sheet's first render has it.
  const [place, setPlace] = useState<SheetPlace | null>(null);
  const left = useRef<SheetPlace | null>(null);
  // What opens in the sheet's place, once the sheet has gone and taken its history entry with it.
  const next = useRef<(() => void) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settle = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };
  // A page that unmounts this (Home left) takes the place with it, and the pending hand-over with it.
  useEffect(() => () => {
    settle();
    left.current = null;
  }, []);
  const show = useCallback(() => {
    settle();
    left.current = null;
    next.current = null;
    setPlace(null);
    setOpen(true);
  }, []);
  const close = useCallback(() => {
    settle();
    left.current = null;
    next.current = null;
    setPlace(null);
    setOpen(false);
  }, []);
  useEffect(() => {
    if (open || !next.current) return;
    const then = next.current;
    next.current = null;
    // Two dialogs never stand together: the one that opens would sit on the sheet's entry (a dead Back) and find the page inert.
    return afterDialogsReleased(then);
  }, [open]);
  /** A row that opens a sheet over the page was pressed: the sheet closes a tick later (never unmounting a row inside its own click), keeps `at`, then runs `then`. */
  const giveWay = useCallback((at: SheetPlace, then: () => void) => {
    settle();
    left.current = at;
    next.current = then;
    timer.current = setTimeout(() => {
      timer.current = null;
      setOpen(false);
    }, 0);
  }, []);
  /** The reader closed what opened: the sheet opens again where it was left, a tick later so the combo's own teardown is done. A close with no place is nothing. */
  const comboClosed = useCallback(() => {
    const at = left.current;
    if (!at) return;
    left.current = null;
    settle();
    timer.current = setTimeout(() => {
      timer.current = null;
      setPlace(at);
      setOpen(true);
    }, 0);
  }, []);
  return { open, place, show, close, giveWay, comboClosed };
}
