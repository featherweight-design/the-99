"use client";

// A screen, step or list that opens is read from its top (docs/agents/open-at-top.md). React keeps the DOM node when only
// what is inside it changes, and the node keeps its offset, so each swap in place owes the move back by hand.
//
//   useDiscardedScroll  a scroll box whose steps or lists replace each other
//   useScreenScroll     a sheet with screens and a Back: a new screen opens at its top, Back returns to where it was
//   useWindowTop        a page whose steps replace each other under the window's own scroll
//   startInView         a card on someone else's page whose own steps replace each other
//   startUnder          a list under a pinned bar, when the bar's own switch or field changes what is listed
//
// The first of them, for every list that becomes a scroll box when it opens:
//
// A collapse does not discard a scroll position. The element is the same DOM
// node across every open and close — same id, same place in the tree — so the
// offset it was left at survives while the box is unscrollable and the browser
// hands it straight back the moment `maxHeight`/`overflowY` return. A reader who
// scrolls a list to its foot, closes it, and opens it again is looking at the
// bottom of a list they never scrolled this time.
//
// Measured on the commander page: a 40-row role list closed at offset 1752 and
// reopened at 1752, with `scrollTop` reading 0 in between — the zero is the box
// being unscrollable, not the offset being gone.
//
// A LAYOUT effect, not an effect: the reset has to land before paint, or the old
// offset is drawn for a frame first.

import { useLayoutEffect, useRef, type RefObject } from "react";
import { noteAppScroll } from "../../lib/ui/reveal";

/**
 * A ref for the scroll box, whose offset is discarded whenever `keys` change.
 *
 * `keys` are the transitions that owe the discard — the disclosure's own state,
 * and anything that changes WHICH list is in the box. Its length must be stable
 * across renders, as React requires of any dependency list.
 */
export function useDiscardedScroll<T extends HTMLElement>(keys: unknown[]) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
    // The caller's keys ARE the dependency list; the linter cannot see through
    // the parameter to check it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, keys);
  return ref;
}

/**
 * For a sheet that shows one `screen` at a time in the same scroll box. A screen not yet passed through opens at its top;
 * returning to one behind the reader puts back the offset it was left at. `mounted` is false while the box is not drawn.
 */
export function useScreenScroll(ref: RefObject<HTMLElement | null>, screen: string | undefined, mounted = true) {
  const trail = useRef([{ screen, top: 0 }]);
  // Kept from the box's own scroll events: by the time a new screen commits, a shorter one has already clamped the offset.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!mounted || !el) return;
    const note = () => { trail.current[trail.current.length - 1].top = el.scrollTop; };
    el.addEventListener("scroll", note, { passive: true });
    return () => el.removeEventListener("scroll", note);
  }, [ref, mounted]);
  useLayoutEffect(() => {
    const t = trail.current;
    if (t[t.length - 1].screen === screen) return;
    const behind = t.findIndex((s) => s.screen === screen);
    if (behind === -1) t.push({ screen, top: 0 });
    else t.length = behind + 1;
    if (ref.current) ref.current.scrollTop = t[t.length - 1].top;
  }, [ref, screen]);
}

/** Returns the window to the page's top when `step` changes, never on mount. `on` is false where the step is not the page's own. */
export function useWindowTop(step: string, on = true) {
  const shown = useRef(step);
  useLayoutEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    if (on) windowToTop();
  }, [step, on]);
}

/** A jump, not a glide: what was on screen is gone, so there is nothing to scroll past. */
export function windowToTop() {
  if (window.scrollY === 0) return;
  noteAppScroll();
  window.scrollTo(0, 0);
}

/** Puts a list's start directly under the bar pinned over it, when the list has been scrolled beneath the bar. */
export function startUnder(start: HTMLElement | null, bar: HTMLElement | null) {
  if (!start || !bar) return;
  if (start.getBoundingClientRect().top >= bar.getBoundingClientRect().bottom) return;
  start.style.scrollMarginTop = `${bar.offsetHeight}px`;
  noteAppScroll();
  start.scrollIntoView({ block: "start" });
}

/** Brings a card whose contents were swapped back to its own top, when the window has scrolled past it. */
export function startInView(el: HTMLElement | null) {
  if (!el) return;
  // What the phone's header covers is not in view: the page's own scroll padding, which the scroll below lands under.
  const covered = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  if (el.getBoundingClientRect().top >= covered) return;
  noteAppScroll();
  el.scrollIntoView({ block: "start" });
}
