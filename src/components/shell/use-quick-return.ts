"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { SCROLL_LOCK_EVENT, scrollLocked } from "../../lib/a11y/dialog";
import { appScrolling } from "../../lib/ui/reveal";
import {
  AWAY_MS,
  BACK_MS,
  headerOffset,
  INITIAL,
  quickReturnStep,
  SETTLE_MS,
  type QuickReturnMode,
  type QuickReturnState,
} from "../../lib/ui/quick-return";

/**
 * Runs quick return for the phone header (`lib/ui/quick-return.ts` holds the rules). It publishes two custom
 * properties on `<html>`: `--header-h`, the header's own height, which its spacer in the page holds, and
 * `--header-offset`, the room a returned header takes, which sticky page heads ride under. It also keeps
 * `data-field-focus` on `<html>` while a text field in the page has focus, which the rules read.
 *
 * Scroll is read once a frame. A scroll inside 300ms of a navigation or a history move (a restore) is the app's, as is
 * any `reveal()` for its whole run; both move the reference points and never the header.
 */
export type QuickReturnView = {
  mode: QuickReturnMode;
  /**
   * Whether the header slides into this mode. Only between away and back: arriving away from the page it has already
   * scrolled off, so a slide there would draw it sliding up across the screen.
   */
  slides: boolean;
  /**
   * A scroll lock is held: some sheet or modal is up. The header then drops under every page layer, because a sheet
   * rendered inside a sticky page head (z-[2]) is trapped in that head's stacking context, and a header at its usual
   * z-30 would paint over that sheet's scrim and stay pressable (Copilot round 6, the set page's filter sheet).
   */
  under: boolean;
};

export function slidesInto(next: QuickReturnMode, prev: Pick<QuickReturnView, "mode" | "slides">): boolean {
  return next === "shown" || (next === "away" && (prev.mode === "shown" || (prev.mode === "away" && prev.slides)));
}

export function useQuickReturn(header: RefObject<HTMLElement | null>): QuickReturnView {
  const pathname = usePathname();
  const [view, setView] = useState<QuickReturnView>({ mode: "page", slides: false, under: false });
  const state = useRef<QuickReturnState>(INITIAL);
  const height = useRef(0);
  const settleUntil = useRef(0);
  const frame = useRef<number | null>(null);
  // A keyboard reader tabbed into the header while it was away: the next step brings it back.
  const bringBack = useRef(false);

  // Schedules one step for the next frame; set by the listeners' effect, called by the navigation effect too.
  const scheduleRef = useRef<() => void>(() => {});
  // The mode the last commit drew: the offset for a mode change is written there, not in the tick.
  const committedMode = useRef<QuickReturnMode>("page");

  useLayoutEffect(() => {
    const el = header.current;
    if (!el) return;
    const root = document.documentElement;
    const measure = () => {
      height.current = el.offsetHeight;
      root.style.setProperty("--header-h", `${height.current}px`);
      // The offset is the height while the header is back, so it follows it (and goes to 0 when the header is hidden
      // from `md` up): the step this schedules writes it.
      scheduleRef.current();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--header-h");
      root.style.removeProperty("--header-offset");
      root.style.removeProperty("--header-ms");
      root.style.removeProperty("--header-ease");
    };
  }, [header]);

  useEffect(() => {
    const tick = () => {
      frame.current = null;
      const root = document.documentElement;
      // Read from the focus itself, not only kept by the focus events: a focused field that unmounts sends no
      // `focusout`, and focus can be in a field before these listeners attach.
      if (isPageField(document.activeElement)) root.setAttribute("data-field-focus", "");
      else root.removeAttribute("data-field-focus");
      // Clamped to the scrollable range: iOS's rubber band past the bottom reads beyond it, and its rebound would
      // otherwise count as upward travel.
      const max = Math.max(0, root.scrollHeight - window.innerHeight);
      let next = quickReturnStep(state.current, {
        y: Math.min(window.scrollY, max),
        height: height.current,
        locked: scrollLocked(),
        fieldFocus: root.hasAttribute("data-field-focus"),
        programmatic: appScrolling() || performance.now() < settleUntil.current,
      });
      if (bringBack.current) {
        bringBack.current = false;
        if (next.mode === "away") next = { mode: "shown", y: next.y, mark: next.y };
      }
      // Everything below reads the FINAL mode: the step's, with a keyboard return already applied.
      // A change of mode waits for the commit below that gives the header its slide: written here, the heads riding
      // under it would start their `top` transition a frame or more before the header's own `translate`, and the
      // gap between the two edges would show the page. Within a mode (a resize of the header) it is written now.
      // Compared with the COMMITTED mode: `state.current` is already the new one by the next tick, before React commits.
      if (next.mode === committedMode.current) root.style.setProperty("--header-offset", `${headerOffset(next.mode, height.current)}px`);
      // The heads riding under it move on the header's own slide, so their edges stay together both ways.
      if (next.mode !== state.current.mode || !root.style.getPropertyValue("--header-ms")) {
        const away = next.mode === "away";
        root.style.setProperty("--header-ms", away ? `${AWAY_MS}ms` : `${BACK_MS}ms`);
        root.style.setProperty("--header-ease", away ? "cubic-bezier(0.4, 0, 1, 1)" : "var(--motion-ease-out)");
      }
      state.current = next;
      const under = scrollLocked();
      setView((prev) =>
        prev.mode === next.mode && prev.under === under
          ? prev
          : { mode: next.mode, slides: prev.mode === next.mode ? prev.slides : slidesInto(next.mode, prev), under },
      );
    };
    const schedule = () => {
      if (frame.current === null) frame.current = requestAnimationFrame(tick);
    };
    scheduleRef.current = schedule;
    const settle = () => {
      settleUntil.current = performance.now() + SETTLE_MS;
    };
    const root = document.documentElement;
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as Element | null;
      if (isPageField(target)) root.setAttribute("data-field-focus", "");
      // A keyboard reader tabbing into the header while it is away brings it back to where they are.
      // Through the next step, so it slides back on the entrance's own timing like any other return.
      else if (target && header.current?.contains(target)) bringBack.current = true;
      schedule();
    };
    const onFocusOut = (e: FocusEvent) => {
      if (!isPageField(e.relatedTarget as Element | null)) root.removeAttribute("data-field-focus");
      schedule();
    };
    window.addEventListener("scroll", schedule, { passive: true });
    // A link to the fragment already in the address bar scrolls with no `hashchange` (as the old About page's jump mark knew),
    // so a press on any same-page fragment link marks the scroll it starts as the app's.
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href*='#']") as HTMLAnchorElement | null;
      if (link && link.pathname === location.pathname && link.hash) settle();
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener(SCROLL_LOCK_EVENT, schedule);
    window.addEventListener("popstate", settle);
    // An in-page anchor jump is the app's scroll too.
    window.addEventListener("hashchange", settle);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      window.removeEventListener("scroll", schedule);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(SCROLL_LOCK_EVENT, schedule);
      window.removeEventListener("popstate", settle);
      window.removeEventListener("hashchange", settle);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      root.removeAttribute("data-field-focus");
      // Cleared, not only cancelled: a pending id left behind (StrictMode's remount runs this) would read as a frame
      // already scheduled, and no scroll would ever be read again.
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [header]);

  // The room a returned header takes is published in the same commit that gives the header its slide, so the heads
  // riding under it and the header start their transitions in the same frame and stay together.
  useLayoutEffect(() => {
    committedMode.current = view.mode;
    document.documentElement.style.setProperty("--header-offset", `${headerOffset(view.mode, height.current)}px`);
  }, [view.mode]);

  // A new page arrives with the header in place, and its own scroll restore is the app's.
  useEffect(() => {
    settleUntil.current = performance.now() + SETTLE_MS;
    state.current = { mode: "page", y: window.scrollY, mark: window.scrollY };
    scheduleRef.current();
  }, [pathname]);

  return view;
}

const NOT_TEXT = new Set(["button", "checkbox", "radio", "range", "color", "file", "submit", "reset", "image", "hidden"]);

/** A field the phone keyboard rises for, inside the page (`<main>`), never the shell's own controls. */
export function isPageField(el: Element | null): boolean {
  if (!el || !el.closest("main")) return false;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLInputElement) return !NOT_TEXT.has(el.type);
  return el instanceof HTMLElement && el.isContentEditable === true;
}
