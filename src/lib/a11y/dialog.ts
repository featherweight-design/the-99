"use client";
// useDialogA11y — shared focus-trap + Escape + focus-return hook.
// Consumers: every role="dialog" surface — CardModal, Issue Inspector, the
// export dialog, ConfirmModal, and the account menu.

import { type RefObject, useEffect, useRef } from "react";
import { noteAppScroll } from "../ui/reveal";

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const NON_TEXT_INPUT = /^(button|checkbox|radio|submit|reset|image|file|range|color)$/;
/** A control the reader types into: a text-like input, a textarea, a select or a contenteditable. */
function takesText(el: HTMLElement): boolean {
  if (el instanceof HTMLInputElement) return !NON_TEXT_INPUT.test(el.type);
  return el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || el.isContentEditable;
}

// Consumers render parallel mobile/desktop trees and hide one via display:none
// (e.g. ExportDialog) — hidden elements have no client rects and must not
// receive focus or participate in Tab wrapping.
// Also filter out elements that opted OUT of keyboard focus: the FOCUSABLE
// selector's `button:not([disabled])` clause matches buttons with
// `tabindex="-1"`, which are usually intentionally excluded (e.g. the Issue
// Inspector's clear ✕ when its input is empty and it's aria-hidden).
// And filter out anything under an `inert` ancestor. A dialog that covers part of
// itself — the card modal's zoom is the first — leaves the covered controls mounted
// for layout and marks them inert, which stops the browser focusing them but not
// `querySelectorAll` finding them. Left in the list they break the trap in both
// directions: Tab from the last control tries to focus an inert first element and
// lands nowhere, and Shift+Tab from the first is never wrapped, so focus escapes the
// dialog entirely.
export function visibleFocusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) =>
      el.getClientRects().length > 0 &&
      el.tabIndex >= 0 &&
      el.getAttribute("aria-hidden") !== "true" &&
      el.closest("[inert]") === null,
  );
}

// Module-level because the lock is a property of the page, not of any one
// dialog: every hook instance has to see the same count.
let scrollLocks = 0;
const scrollLockListeners = new Set<() => void>();

/**
 * How many surfaces hold the page right now, and a subscription to its changes. A moment (discovery R1) never arrives
 * while a sheet or dialog is open over the page, and this counter is the one place every such surface already reports
 * to (`lib/moments/hold.ts`).
 */
export function scrollLockCount(): number {
  return scrollLocks;
}

export function subscribeScrollLock(listener: () => void): () => void {
  scrollLockListeners.add(listener);
  return () => {
    scrollLockListeners.delete(listener);
  };
}

function scrollLockMoved() {
  for (const listener of scrollLockListeners) listener();
}
let overflowBeforeLock = "";

/** Whether any dialog holds the page's scroll now (quick return freezes the phone header under one). */
export function scrollLocked(): boolean {
  return scrollLocks > 0;
}

/** Fired on `window` when the page's scroll lock is taken or released, which moves no scroll of its own. */
export const SCROLL_LOCK_EVENT = "the99:scroll-lock";

// Every mounted dialog's root, in mount order (H23 PR 2's pre-open review). Ownership of a
// key is settled by DOM containment (`closest('[role="dialog"]')`) whenever focus is inside
// one — the stack below decides only the AMBIGUOUS case, focus on neither dialog's subtree,
// which the desktop carousel's neighbor plates made reachable for the first time: they are
// siblings of the dialog, not descendants, so paging via one and then pressing Escape left
// `document.activeElement` outside every `[role="dialog"]`. Before that, every mounted hook
// read the same ambiguous state as "mine", and a card opened over a receipt or a Stand-ins
// sheet closed both layers on one Escape. The topmost (most recently mounted) dialog is the
// one a reader is actually looking at, so it is the one ambiguous focus belongs to.
const dialogStack: HTMLElement[] = [];

/** The dialogs up now, bottom first (a copy). For a late reply deciding whether the reader has opened a dialog since
 *  (Home's answer sheet, `answer-sheet.tsx`, opens nothing over one). */
export function dialogsUp(): readonly HTMLElement[] {
  return [...dialogStack];
}

/**
 * While locked, true unless the wheel/touchmove's own target sits inside a region that
 * can genuinely scroll — a sheet's own options list, or a row of tiles that scrolls sideways.
 * Walking up rather than checking the event's own target alone: the target is usually some
 * inner span or row, not the scrollable element itself.
 *
 * BOTH AXES, matched to the gesture's direction. It first looked at the vertical axis alone, so a
 * sideways row (printing tiles) inside a dialog whose own content fits was "not scrollable", and its
 * touchmove and wheel were cancelled: the Bought modal's printing row would not scroll. Measured: the
 * same row scrolled once the viewport was short enough for the dialog to overflow vertically, because
 * the walk then found the dialog. Direction matters the other way too: a vertical drag over a
 * sideways-only row has nothing to scroll and must still be held, or the page behind the dialog moves.
 */
type Axis = "x" | "y" | "either";

function hasScrollableAncestor(target: EventTarget | null, axis: Axis): boolean {
  let node = target as HTMLElement | null;
  while (node && node !== document.body) {
    const style = getComputedStyle(node);
    const canScrollY = /(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight;
    const canScrollX = /(auto|scroll)/.test(style.overflowX) && node.scrollWidth > node.clientWidth;
    if (axis === "y" ? canScrollY : axis === "x" ? canScrollX : canScrollY || canScrollX) return true;
    node = node.parentElement;
  }
  return false;
}

/** Where the current touch began, to read its direction from the first moves. */
let touchStart: { x: number; y: number } | null = null;
function rememberTouchStart(e: Event) {
  const t = (e as TouchEvent).touches?.[0];
  touchStart = t ? { x: t.clientX, y: t.clientY } : null;
}

/** The axis a wheel or touch moves along. Unknown (no delta yet, or no start) is `either`. */
function gestureAxis(e: Event): Axis {
  let dx = 0;
  let dy = 0;
  if (e instanceof WheelEvent) {
    dx = e.deltaX;
    dy = e.deltaY;
    // A plain mouse's Shift+wheel scrolls sideways but reports the motion as `deltaY` alone.
    if (e.shiftKey && dx === 0) {
      dx = dy;
      dy = 0;
    }
  } else {
    const t = (e as TouchEvent).touches?.[0];
    if (t && touchStart) {
      dx = t.clientX - touchStart.x;
      dy = t.clientY - touchStart.y;
    }
  }
  if (dx === 0 && dy === 0) return "either";
  return Math.abs(dx) > Math.abs(dy) ? "x" : "y";
}

/**
 * A pinch-to-zoom gesture, not a scroll — never block it. Trackpad pinch arrives as a
 * `wheel` with `ctrlKey` set (the browser's own synthesis, unrelated to the Control key
 * itself), and a touch pinch carries more than one active touch point. Blocking either
 * made zoom unreachable over any non-scrolling part of an open dialog, card art included.
 */
function isZoomGesture(e: Event): boolean {
  if (e instanceof WheelEvent) return e.ctrlKey;
  if ("touches" in e) return (e as TouchEvent).touches.length > 1;
  return false;
}

function blockUnlessScrollable(e: Event) {
  if (isZoomGesture(e)) return;
  if (!hasScrollableAncestor(e.target, gestureAxis(e))) e.preventDefault();
}

/**
 * Hold the page still while a surface is up, and let go when the last one closes.
 *
 * Counted rather than saved-and-restored per caller. Two surfaces can be up at
 * once — the deck builder's add sheet and export dialog are independent flags —
 * and whichever unmounts first would otherwise restore the overflow it captured
 * and free a page the other one still needs held. The count releases only on the
 * last unlock, and the original value is captured once, by the first locker.
 *
 * Exported because two sheets trap focus themselves and cannot take
 * `useDialogA11y` wholesale: the rack's sheet owns its own Escape and drag
 * dismissal, and `FilterPanel` keeps DOM focus on its search field by design, so
 * a hook that moves focus to the first focusable would break its one rule. They
 * still have to hold the page — an `aria-modal` sheet over a page that scrolls
 * behind it reads as broken — so the lock is the part they share.
 *
 * `overflow: hidden` on `body` ALONE does not hold the page in every engine. Reported
 * on `/collection` (Hugh, desktop Firefox, a narrow window): scroll down, open a filter
 * sheet, and the page behind ends up somewhere else once the sheet closes. Confirmed
 * with Playwright-firefox at 390 and 700px, real clicks: a wheel/trackpad gesture over
 * the sheet's own scrim scrolls the page behind it — Firefox chains the wheel event past
 * a fixed, non-scrollable overlay to the page's real scroll, and `body`'s `overflow:
 * hidden` makes no difference, since `html` is the actual scrolling element and this
 * line never touched it. The reader never sees the scroll happen — the sheet covers it
 * — only that the page is somewhere else once it closes.
 *
 * TWO THINGS THAT LOOKED LIKE FIXES AND WERE NOT, each confirmed in a real browser
 * before being dropped: pinning `body` with `position: fixed` (stops the wheel, but
 * `position: sticky` descendants — the collection pinned head — compute their stuck
 * offset against the nearest scrolling ancestor, and Firefox recomputes that wrong the
 * moment an ancestor's scrollability changes, so the head itself jumped off-screen and
 * back — the exact symptom this fix exists to remove, from the fix); and adding
 * `overflow: hidden` to `html` alongside `body`, with no position change at all (same
 * head jump, so it is the ancestor's scrollability changing at all that breaks `sticky`
 * in Firefox, not `position: fixed` specifically).
 *
 * So the ancestor's own `overflow` and `position` are left exactly as this line already
 * sets them — `hidden`, nothing else — and the wheel/touchmove event is stopped
 * directly instead: a non-passive listener, while locked, that lets the event through
 * only when it targets something that can genuinely scroll (a sheet's own list), and
 * blocks it otherwise. A target with nothing scrollable above it — the scrim, or any
 * non-scrolling part of the dialog — never reaches the page. This also covers iOS
 * Safari's touch-driven rubber-band failure of the same `overflow: hidden`, by the
 * same mechanism: `touchmove` is listened for too.
 */
export function useScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    if (scrollLocks === 0) {
      overflowBeforeLock = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      window.addEventListener("wheel", blockUnlessScrollable, { passive: false });
      window.addEventListener("touchstart", rememberTouchStart, { passive: true });
      window.addEventListener("touchmove", blockUnlessScrollable, { passive: false });
    }
    scrollLocks += 1;
    scrollLockMoved();
    window.dispatchEvent(new Event(SCROLL_LOCK_EVENT));
    return () => {
      scrollLocks -= 1;
      window.dispatchEvent(new Event(SCROLL_LOCK_EVENT));
      if (scrollLocks === 0) {
        document.body.style.overflow = overflowBeforeLock;
        window.removeEventListener("wheel", blockUnlessScrollable);
        window.removeEventListener("touchstart", rememberTouchStart);
        window.removeEventListener("touchmove", blockUnlessScrollable);
      }
      scrollLockMoved();
    };
  }, [locked]);
}

// ── The back button ────────────────────────────────────────────────────────────
//
// Android's hardware back, and a browser's own Back, used to leave the ROUTE with
// a sheet still open over it (#155). A dialog now puts one history entry under
// itself while it is up, at the same URL, so Back lands on that entry's
// predecessor and closes the dialog instead of navigating.
//
// The rules, each a way it would otherwise break:
//
// 1. Back does what Escape does. A dialog whose Escape steps down a rung — the card
//    modal's zoom, then its printing region — steps down one rung per Back, and gets
//    a fresh entry while it is still up. One that refuses Escape (a confirm whose
//    replace is running) refuses Back and takes its entry back.
// 2. A dialog closed any OTHER way — its ✕, Escape, the scrim — takes its own entry
//    back off, or the next Back would do nothing visible. Only while that entry is
//    still the current one and the route has not moved: a link inside the dialog
//    that navigated has put a newer entry on top, and stepping back would undo it.
//    That entry is remembered instead, and a traversal that lands on it steps past.
// 3. The URL a sheet wrote while open survives the pop. Filter sheets and the card
//    modal mirror their state into the query string with `replaceState`, which
//    rewrites the dialog's entry, not its predecessor. The URL is put back after the
//    pop: a back() this module issues knows what it left, and a hardware Back reads
//    it off the Navigation API's `navigate` event.
// 4. Nested dialogs close one per Back, and a pop this module caused closes nothing.
//
// Where there is no Navigation API (Firefox, today) an entry cannot be told apart
// from its neighbours: rule 2 then decides on the path alone, a hardware Back cannot
// keep a URL written while the sheet was up, and no entry is skipped.

type BackEntry = {
  close: () => void;
  /** False while the dialog refuses to close — the same moments it refuses Escape. */
  canClose: () => boolean;
  /** Offered first on a Back: true = it stepped the dialog back (a wizard's previous step) and the dialog stays up. */
  stepBack: (() => boolean) | null;
  /** The Navigation API key of the entry under this dialog, or null without one. */
  key: string | null;
  path: string;
  /** Whether the entry is still in the session history, unpopped. */
  onHistory: boolean;
  /** A release waiting one task, so a remount in the same tick can reclaim the entry. */
  release: ReturnType<typeof setTimeout> | null;
  /** Closed by a press that is navigating away; see `leaveDialogsForNavigation`. */
  leaving: boolean;
  /** When the entry last went on `backStack` (`performance.now()`), so a pop that began before it is not taken as its Back. */
  stoodAt?: number;
};
const backStack: BackEntry[] = [];
/** Entries a dialog left under a navigation it made; a traversal onto one steps past. */
const orphans = new Set<string>();
let selfPops = 0;
/**
 * When the pops this module is still owed stop being believed. A `back()` that
 * produces no pop — there was nothing to go back to — would otherwise leave the
 * count standing, and it would swallow the reader's next real Back.
 */
let selfPopsUntil = 0;
let pendingRestore: string | null = null;
/**
 * The scroll offset to pin back after a dialog's own self-pop, captured the moment
 * before that `back()` is issued.
 *
 * A self-pop is a real history traversal — it exists only so the hardware/gesture
 * Back closes a dialog instead of leaving the route — and a real traversal runs the
 * browser's own scroll restoration, which recalls whatever `scrollY` was at the time
 * THIS entry's `pushState` ran. That is correct when nothing under the dialog
 * changed. It is wrong the moment it did: `/collection`'s filter sheet lets a filter
 * edit re-home the page while it's open (decision 6, `filter-bar.tsx`), and the
 * entry's remembered offset is now a pixel count into a list that no longer has
 * that many rows — so the self-pop's restoration lands the reader somewhere in the
 * MIDDLE of the new, shorter list instead of leaving them where the edit put them
 * (Hugh, Firefox, phone width, 2026-10-03). Pinning the pre-`back()` offset back
 * afterward undoes exactly that: when nothing changed it is a same-value no-op, and
 * when the page moved under the open dialog it holds the dialog's own landing spot
 * rather than the browser's stale one.
 */
let pendingScrollY: number | null = null;
/**
 * Entries whose dialog unmounted this task and are waiting out their release. A dialog that
 * mounts in the same task adopts one rather than pushing a fresh entry: the card modal is keyed
 * per card and remounts on every Prev/Next, and a push per page left one dead entry per page
 * under the route, each costing the reader an extra Back to leave (Hugh, 2026-10-12, on an open
 * precon). One dialog giving way to the next in a single commit is still one dialog to the reader.
 */
const releasing = new Set<BackEntry>();
/**
 * The releasing entry a new dialog may take: one still on top of the history, on the page it was
 * made for, and not closed by a navigation (its release then orphans it rather than popping it, and
 * a dialog adopting it would close onto the old route's entry). With the Navigation API only the
 * entry on top can match; without it, the most recent release. A stacked pair giving way to ONE
 * dialog in a single commit would leave the lower pair's entry under the adopter, costing one extra
 * Back; no surface unmounts a stack that way (the card modal pages alone).
 */
function adoptable(): BackEntry | null {
  const current = currentKey();
  const fits = [...releasing].filter((e) =>
    e.onHistory && e.release != null && !e.leaving
    && (e.key === null || e.key === current) && window.location.pathname === e.path);
  return fits.at(-1) ?? null;
}
let hrefBeforeTraverse: string | null = null;
let traversingBack = true;
let listening = false;

type NavigationLike = {
  currentEntry: { key: string; index: number } | null;
  entries: () => { key: string; url: string | null }[];
  addEventListener: (
    type: string,
    listener: (e: { navigationType?: string; destination?: { index: number } }) => void,
  ) => void;
};
function navigationApi(): NavigationLike | null {
  return (window as unknown as { navigation?: NavigationLike }).navigation ?? null;
}
const currentKey = () => navigationApi()?.currentEntry?.key ?? null;

/** Put back the URL the page held before the pop, when the pop moved it. */
function restoreHref(href: string | null) {
  if (href && href !== window.location.href) window.history.replaceState(null, "", href);
}

/**
 * Put back a scroll offset over up to 30 frames — the same count, and the same
 * cancel-on-input rule, as `filter-bar.tsx`'s own rest-offset reassert: a single
 * `scrollTo` loses a race against the browser's own post-traversal restoration in
 * Firefox, which does not reliably land within the same task as `popstate`, and
 * 30 frames (~500ms) is what that sibling case measured as the margin that wins
 * it. Found by Copilot's round-1 review: the dialog closing does not stop the
 * reader from scrolling in the following half-second, so a loop with no
 * cancel-on-input fights a real wheel/touch/key the same way it fights the
 * browser's own restoration — the exact feel `filter-bar.tsx`'s own comment
 * calls out and the reason that loop cancels too.
 */
function pinScrollY(y: number | null) {
  if (y == null) return;
  const offset = y;
  pinning += 1;
  let stopped = false;
  // A link click during the reassert window fires none of the three events below
  // — found by Copilot's round-2 review — so the loop would otherwise keep
  // applying the OLD route's offset onto the route the click just committed.
  // Checked every frame rather than via its own listener: `popstate` already
  // fires for a history navigation, and a push/replace triggers no event this
  // module could listen for at all.
  const startHref = window.location.href;
  let frames = 0;
  let rafId = requestAnimationFrame(reassert);
  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener("wheel", stop);
    window.removeEventListener("touchstart", stop);
    window.removeEventListener("keydown", stop);
    pinning -= 1;
    if (pinning > 0) return;
    const waiting = [...afterPin];
    afterPin.clear();
    for (const then of waiting) then();
  };
  window.addEventListener("wheel", stop, { passive: true });
  window.addEventListener("touchstart", stop, { passive: true });
  window.addEventListener("keydown", stop);
  function reassert() {
    if (window.location.href !== startHref) {
      stop();
      return;
    }
    // Instant, not `reveal`: a restore puts back where the reader was, and must not be seen to move. The app's
    // scroll, not the reader's: quick return must not read it as travel.
    noteAppScroll();
    if (window.scrollY !== offset) window.scrollTo(0, offset);
    frames += 1;
    if (frames < 30) rafId = requestAnimationFrame(reassert);
    else stop();
  }
}

/** Scroll restorations running now (`pinScrollY`), and what waits for the last of them to end. */
let pinning = 0;
const afterPin = new Set<() => void>();

/**
 * Runs `then` once no scroll restoration is running: at once when none is, else when the last ends (its 30 frames
 * out, the reader's own scroll, or the URL moving). For a move the app makes to the page right after a dialog's
 * release (Show me's reveal), which the restoration would otherwise put straight back where the dialog opened. Wait
 * for `afterDialogsReleased` first: the restoration starts with the pop that wait ends on. Returns its own cancel.
 */
export function afterScrollRestored(then: () => void): () => void {
  if (pinning === 0) {
    then();
    return () => {};
  }
  afterPin.add(then);
  return () => {
    afterPin.delete(then);
  };
}

/**
 * The history state a dialog writes (with `mirrorUrl`) when it puts its own state in the address bar, so the entry it leaves
 * under a navigation is a stop of its own rather than a duplicate to step past.
 */
export const KEEP_ON_BACK = { keepOnBack: true } as const;
const hasKeepMark = (state: unknown) =>
  typeof state === "object" && state !== null && (state as { keepOnBack?: unknown }).keepOnBack === true;

/**
 * Whether the reader has pressed anything on this page yet. Chrome (Android) treats a `pushState` made with no user activation as
 * an entry Back may skip, so a dialog that opens by itself (the first-run tour, a push's card details, an arrival receipt)
 * stands on its entry only after the first gesture. A browser with no `navigator.userActivation` has no such skipping and is
 * always "yes", which keeps its behaviour as it was.
 */
function userHasActed(): boolean {
  if (typeof navigator === "undefined") return true;
  const activation = (navigator as { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return activation ? activation.hasBeenActive : true;
}

/** Runs `then` on the reader's next press or key (capture phase, so before the press's own handlers); returns its cancel. */
function afterFirstGesture(then: () => void): () => void {
  // The events Chrome grants activation on: a mouse or key press at its start, a touch at its end (`pointerup`, `touchend`; a
  // `touchstart` grants none, so an entry pushed there would still be skippable), and a click for anything synthesised. A
  // key that grants none (Escape, a bare modifier) leaves `hasBeenActive` false: the wait goes on.
  const events = ["pointerdown", "pointerup", "touchend", "keydown", "click"] as const;
  const stop = () => events.forEach((e) => window.removeEventListener(e, fire, true));
  function fire() {
    if (!userHasActed()) return;
    stop();
    then();
  }
  events.forEach((e) => window.addEventListener(e, fire, { capture: true, passive: true }));
  return stop;
}

/** Put the dialog's entry on `backStack`, stamped with when. */
function stand(entry: BackEntry) {
  entry.stoodAt = performance.now();
  backStack.push(entry);
}

/** Stand the dialog on a fresh entry at the current URL. */
function arm(entry: BackEntry) {
  window.history.pushState(null, "");
  entry.key = currentKey();
  entry.path = window.location.pathname;
  entry.onHistory = true;
  stand(entry);
}

/**
 * A forward traversal `reArm` issued that has not landed yet: the key of the entry it goes to. Set while it is in flight,
 * so the release of a dialog that closed meanwhile waits for it (see `whenForwardLands`).
 */
let forwardTo: string | null = null;
let forwardWaiters: (() => void)[] = [];
let forwardFallback: ReturnType<typeof setTimeout> | null = null;

function forwardLanded() {
  forwardTo = null;
  if (forwardFallback !== null) clearTimeout(forwardFallback);
  forwardFallback = null;
  const waiters = forwardWaiters;
  forwardWaiters = [];
  waiters.forEach((run) => run());
}

/** Runs `run` at once, or once the forward traversal in flight has landed (a pop that never lands gives way after a second). */
function whenForwardLands(run: () => void) {
  if (forwardTo === null) run();
  else forwardWaiters.push(run);
}

/**
 * Stand the dialog on its entry again after a Back popped it. Chrome (Android) marks a `pushState` made with no user
 * activation as an entry Back may skip, and a push made inside `popstate` has none: a dialog that stayed up (the phone's
 * full sheet stepping down to its teaser) then cost the reader the entry under it, and Back left one entry early. The
 * entry the Back came off is still there, one step forward, when the browser keeps its entries and the next one is the dialog's
 * own (same key, same path): go forward onto it instead of pushing a new one. A traversal is not a push, so nothing is marked.
 * Without the Navigation API (Firefox) no entry can be told apart from another, and it pushes as before.
 */
function reArm(entry: BackEntry) {
  const nav = navigationApi();
  const index = nav?.currentEntry?.index;
  const ahead = nav && index != null ? nav.entries()[index + 1] : undefined;
  if (
    entry.key === null || !ahead || ahead.key !== entry.key
    || (ahead.url !== null && new URL(ahead.url).pathname !== entry.path)
  ) {
    arm(entry);
    return;
  }
  selfPops += 1;
  selfPopsUntil = Date.now() + 1_000;
  forwardTo = entry.key;
  if (forwardFallback !== null) clearTimeout(forwardFallback);
  forwardFallback = setTimeout(() => {
    // The forward never landed: the pop it was owed must not swallow the reader's next Back.
    if (forwardTo !== null && selfPops > 0) selfPops -= 1;
    forwardLanded();
  }, 1_000);
  entry.onHistory = true;
  stand(entry);
  window.history.forward();
}

function onPopState(event: PopStateEvent) {
  const left = hrefBeforeTraverse;
  hrefBeforeTraverse = null;
  if (selfPops > 0 && Date.now() > selfPopsUntil) selfPops = 0;
  const landed = currentKey();
  if (selfPops > 0) {
    selfPops -= 1;
    restoreHref(pendingRestore);
    pendingRestore = null;
    pinScrollY(pendingScrollY);
    pendingScrollY = null;
    // After the restore above: a release that was waiting sets its own for the pop it issues here.
    if (forwardTo !== null && landed === forwardTo) forwardLanded();
    return;
  }
  // Only with no dialog up: an open dialog's own entry is what this pop belongs to,
  // and skipping past it would strand that dialog with its entry ahead in history.
  if (landed !== null && orphans.has(landed) && backStack.length === 0) {
    orphans.delete(landed);
    // A dialog that put its own state in the address (`KEEP_ON_BACK`: Try it's `?demo=<step>`) left an entry that is NOT the
    // same URL as its predecessor: landing here is a Back that did something, and the page reads the address to put the
    // dialog back where it was. Stop here.
    if (hasKeepMark(window.history.state)) return;
    // A dialog's entry left under a navigation it made: the same URL as its
    // predecessor, so landing here would be a Back that did nothing. Keep going.
    selfPops += 1;
    selfPopsUntil = Date.now() + 1_000;
    if (traversingBack) window.history.back();
    else window.history.forward();
    return;
  }
  // A dialog that opened while this same pop was being handled (the page's router ran first, and the page it put back opened a
  // dialog from its address: Try it's `?demo=<step>`) went on the stack after the pop began: the Back was not its own.
  const above = backStack[backStack.length - 1];
  if (above?.stoodAt !== undefined && above.stoodAt >= event.timeStamp) return;
  const top = backStack.pop();
  if (!top) return;
  top.onHistory = false;
  // A step back inside the dialog (Try it's previous step): the entry landed on keeps its own address, since the dialog is
  // not leaving, and the dialog stands on a fresh entry again.
  if (top.canClose() && top.stepBack?.()) {
    arm(top);
    return;
  }
  restoreHref(left);
  if (!top.canClose()) {
    arm(top);
    return;
  }
  top.close();
  // Re-armed at once, before React has committed the close, because until then no
  // one can tell a rung from the whole dialog: the card modal's Escape closes its
  // zoom and stays up. Waiting to find out left a window in which a second Back
  // found no entry and left the route with the dialog still drawn. A dialog that
  // DID close is cleaned up moments later, sees its entry still on the history,
  // and takes it off by the same self-pop as any other close.
  reArm(top);
}

function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener("popstate", onPopState);
  navigationApi()?.addEventListener("navigate", (e) => {
    if (e.navigationType !== "traverse") return;
    hrefBeforeTraverse = window.location.href;
    const from = navigationApi()?.currentEntry?.index;
    traversingBack = e.destination == null || from == null || e.destination.index < from;
  });
}

/**
 * Called by a press that closes its dialog AND navigates, before it closes: every open dialog's
 * entry is then left under the new route, as rule 2 leaves one under a link's navigation, rather
 * than taken back off. The route has not moved yet when the release runs, because a navigation
 * commits only once its payload arrives, so the release would otherwise read "closed some other
 * way" and its `back()` would cancel the navigation before it landed.
 */
export function leaveDialogsForNavigation() {
  for (const entry of backStack) entry.leaving = true;
}

/** Undoes `leaveDialogsForNavigation` for a navigation that never committed: the dialogs are still on their own entries. */
export function stayInDialogs() {
  for (const entry of backStack) entry.leaving = false;
}

/**
 * Runs `then` once a dialog that just closed has taken its entry back off the history: after the release's one-task
 * wait, and after the `back()` it issued has landed. Card search hands over to card details this way (plan
 * `2026-10-16-card-search.md`, resolution 3): the card pushes its own entry only once the search's is gone, so the
 * two never stand together and the card cannot adopt an entry still on its way out. Call it after the closing commit
 * (from an effect), so the release is already queued ahead of this wait. A pop that never lands (a test with no real
 * history, or a browser that drops it) gives way after a second, the same window the self-pop itself is given.
 */
export function afterDialogsReleased(then: () => void): () => void {
  let done = false;
  let fallback: ReturnType<typeof setTimeout> | null = null;
  const finish = () => {
    if (done) return;
    done = true;
    window.removeEventListener("popstate", finish);
    if (fallback !== null) clearTimeout(fallback);
    then();
  };
  const wait = setTimeout(() => {
    if (selfPops === 0) {
      finish();
      return;
    }
    // Registered after `onPopState`, which counts the pop off first.
    window.addEventListener("popstate", finish);
    fallback = setTimeout(finish, 1_000);
  }, 0);
  return () => {
    done = true;
    clearTimeout(wait);
    if (fallback !== null) clearTimeout(fallback);
    window.removeEventListener("popstate", finish);
  };
}

/**
 * Give an open dialog a history entry, so Back closes it rather than the route.
 *
 * The release waits one task, and that is for React rather than for the browser:
 * StrictMode runs every effect's cleanup and setup again straight after mounting,
 * and a `back()` issued in that cleanup lands AFTER the setup's fresh push —
 * leaving the dialog open over an entry that is no longer its own. A remount inside
 * the same task reclaims the entry instead.
 */
export function useBackDismiss(open: boolean, onClose: () => void, canClose: () => boolean = () => true, stepBack: (() => boolean) | null = null) {
  const closeRef = useRef(onClose);
  const canCloseRef = useRef(canClose);
  const stepBackRef = useRef(stepBack);
  useEffect(() => {
    closeRef.current = onClose;
    canCloseRef.current = canClose;
    stepBackRef.current = stepBack;
  }, [onClose, canClose, stepBack]);
  const held = useRef<BackEntry | null>(null);

  useEffect(() => {
    if (!open) return;
    listen();
    let waiting: (() => void) | null = null;
    // Its own entry back (a StrictMode remount), else one another dialog just let go of.
    const adopted = held.current?.release != null ? held.current : adoptable();
    let entry: BackEntry;
    if (adopted?.release != null) {
      clearTimeout(adopted.release);
      adopted.release = null;
      releasing.delete(adopted);
      entry = adopted;
      entry.close = () => closeRef.current();
      entry.canClose = () => canCloseRef.current();
      entry.stepBack = () => stepBackRef.current?.() ?? false;
      held.current = entry;
      if (entry.onHistory) stand(entry);
    } else {
      entry = {
        close: () => closeRef.current(),
        canClose: () => canCloseRef.current(),
        stepBack: () => stepBackRef.current?.() ?? false,
        key: null,
        path: "",
        onHistory: false,
        release: null,
        leaving: false,
      };
      held.current = entry;
      if (userHasActed()) arm(entry);
      else waiting = afterFirstGesture(() => {
        // Still up, and not stood yet: the dialog may have closed, or been given an entry by a remount, in the meantime.
        if (held.current === entry && !entry.onHistory) arm(entry);
      });
    }
    return () => {
      waiting?.();
      const i = backStack.indexOf(entry);
      if (i !== -1) backStack.splice(i, 1);
      if (!entry.onHistory) {
        held.current = null;
        return;
      }
      releasing.add(entry);
      entry.release = setTimeout(() => {
        entry.release = null;
        releasing.delete(entry);
        held.current = null;
        // This timer is the unmount's own work — the self-pop, and the one-task wait
        // that lets a StrictMode remount reclaim the entry — so it has to outlive the
        // component and cannot be cleared by it. It can outlive the DOCUMENT too: a
        // test file's environment is torn down with the timer still queued, and the
        // reads below then raise on a window that no longer exists.
        if (typeof window === "undefined") return;
        // A forward traversal `reArm` issued is still on its way onto this entry: taking the entry off first would
        // read the page one step short of it, and the `back()` would land one entry too low.
        whenForwardLands(() => {
          if (!entry.onHistory) return;
          entry.onHistory = false;
          const current = currentKey();
          const ours = entry.key === null || current === entry.key;
          if (entry.leaving || !ours || window.location.pathname !== entry.path) {
            // A link inside the dialog navigated. Its entry stays under the new route,
            // and a traversal back onto it steps past (rule 2). Only when no other
            // dialog is still up: a lower dialog closing under an open one is not
            // reachable from the page — the one above is aria-modal over a scrim — and
            // an orphan made there would sit under a live entry.
            if (entry.key !== null && backStack.length === 0) orphans.add(entry.key);
            return;
          }
          pendingRestore = window.location.href;
          pendingScrollY = window.scrollY;
          selfPops += 1;
          selfPopsUntil = Date.now() + 1_000;
          window.history.back();
        });
      }, 0);
    };
  }, [open]);
}

export function useDialogA11y(
  dialogRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  options?: {
    initialFocusRef?: RefObject<HTMLElement | null>;
    /**
     * Hold the body at overflow:hidden while the dialog is up. On by default:
     * a modal that lets the page scroll behind it reads as broken, and every
     * consumer that opted in individually was really just correcting the
     * default. Consumers that stay mounted while closed pass their open flag
     * here rather than a literal, so the lock tracks the dialog rather than the
     * component's lifetime.
     */
    lockScroll?: boolean;
    /**
     * Let Escape dismiss the dialog. On by default. ConfirmModal passes false
     * while its replace is in flight: the work is already running and
     * un-undoable, so closing would only hide it.
     */
    closeOnEscape?: boolean;
    /**
     * Offered first when the browser's Back reaches this dialog (never Escape or a close button): return true after stepping
     * the dialog back (a wizard's previous step) and it stays up; false closes it as usual.
     */
    onBackStep?: () => boolean;
    /**
     * Hold Tab inside the dialog. On by default, as an `aria-modal` surface must. A NON-MODAL panel passes false:
     * the page beside it stays usable (the ? panel at 1280, discovery R2·8 row 26), so Tab walks out of the panel
     * into the page and back, and a Tab pressed in the page is the page's. Without it, the hook's ambiguous-focus
     * rule below read a focused page control as "on neither dialog" and pulled it into the panel on every Tab.
     */
    trapTab?: boolean;
    /**
     * Where focus goes on close, when the caller knows better than
     * `document.activeElement` did at mount.
     *
     * The capture below reads the active element in the dialog's OWN mount
     * effect, which is after the commit that rendered it — so a dialog opened
     * from a control the same commit marks `inert` records `body` instead, and
     * closing drops the reader at the top of the document. `/collection`'s set
     * panel is exactly that: pressing the Set row opens the panel and makes the
     * sheet around the row inert in one render.
     */
    returnFocusRef?: RefObject<HTMLElement | null>;
    /**
     * One control outside the dialog that its Tab cycle takes as an extra stop after its last control, read at each
     * press (null: none). Card details passes the ? it lifts over its backdrop (discovery R2·9, readiness gap 5), so
     * the dialog stays `aria-modal` and Tab still never reaches the page behind it.
     */
    extraStop?: () => HTMLElement | null;
    /**
     * The dialog is being drawn as a STATIC SPECIMEN rather than opened, so
     * every behaviour this hook adds is suppressed: no scroll lock, no focus
     * capture or restore, no initial focus, no key listener.
     *
     * The one caller is `/about`, which draws the export dialog as a figure.
     * A dialog rendered into a reference page would otherwise write
     * `document.body.style.overflow`, locking that page's own scroll, and trap
     * the reader's Tab inside a picture — both real regressions on a real
     * route, and the scroll one is what `probe:scroll-lock` exists to catch.
     *
     * Not a general escape hatch. The figure is already `inert` and
     * `pointer-events: none` at its root, so the dialog beneath it cannot be
     * focused or pressed; this option stops the hook reaching OUT of that
     * subtree to the document. Any other caller wanting it is asking for a
     * dialog that is not a dialog.
     */
    inert?: boolean;
  },
) {
  const triggerRef = useRef<HTMLElement | null>(null);
  const initialFocusRef = options?.initialFocusRef;
  const returnFocusRef = options?.returnFocusRef;
  const lockScroll = options?.lockScroll ?? true;
  const closeOnEscape = options?.closeOnEscape ?? true;
  const trapTab = options?.trapTab ?? true;
  const inert = options?.inert ?? false;
  const extraStop = options?.extraStop;

  // Remember what had focus before the dialog opened; return it on close.
  useEffect(() => {
    if (inert) return;
    triggerRef.current = document.activeElement as HTMLElement | null;
    return () => {
      // An explicit target beats the capture, which may have read `body` — see
      // `returnFocusRef`. Never both: focusing the capture first and the target
      // second would move focus twice and announce the wrong control on the way.
      //
      // Read AT CLEANUP on purpose, which is what the rule below warns about and
      // what this needs: the caller's control may have been re-mounted, or may
      // have arrived after this effect ran. Copying it into a variable inside
      // the effect — the rule's own suggestion — would pin whatever the ref held
      // when the dialog opened, which for a control the same commit marks
      // `inert` is the null this option exists to route around.
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the value at cleanup is the point
      (returnFocusRef?.current ?? triggerRef.current)?.focus();
    };
  }, [returnFocusRef, inert]);

  // Focus initialFocusRef when provided (avoids a visible focus flash on the
  // first DOM-order focusable); otherwise fall back to the first visible child that is
  // not a text-entry control. Only a search field (and New folder's name) may take focus on its own, and it
  // names itself with `initialFocusRef`; the fallback never lands in a field.
  useEffect(() => {
    if (inert) return;
    if (initialFocusRef?.current) {
      initialFocusRef.current.focus();
      return;
    }
    if (!dialogRef.current) return;
    visibleFocusables(dialogRef.current).find((el) => !takesText(el))?.focus();
  }, [dialogRef, initialFocusRef, inert]);

  useScrollLock(lockScroll && !inert);

  // Back closes the dialog rather than the route (#155). Keyed on the same flag as
  // the lock: a consumer that stays mounted while closed passes its open flag as
  // `lockScroll`, and one that passes a literal false is a popover rather than a
  // modal, which Back is not for.
  useBackDismiss(lockScroll && !inert, onClose, () => closeOnEscape, options?.onBackStep ?? null);

  // Registers this dialog's root on the module-level stack while it is up, in mount order —
  // the tiebreaker the key guard below reaches for when focus is ambiguous.
  useEffect(() => {
    if (inert) return;
    const root = dialogRef.current;
    if (!root) return;
    dialogStack.push(root);
    return () => {
      const i = dialogStack.indexOf(root);
      if (i !== -1) dialogStack.splice(i, 1);
    };
  }, [dialogRef, inert]);

  // Escape closes; Tab wraps within the dialog.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // No-op while no dialog is mounted (consumer rendered closed/null), and
      // while this one is a specimen rather than an open dialog.
      if (inert) return;
      const root = dialogRef.current;
      if (!root) return;
      // A dialog under a navigation's screen (inert with <main>, `COVERED_WITH_MAIN`) has no reachable control, so
      // its trap would swallow every Tab pressed in the live shell. Its keys wait until the screen lifts.
      if (root.closest("[inert]")) return;

      // Another dialog's key is not this one's business. The listener is on
      // `window`, so EVERY mounted hook sees every key — and two dialogs can be
      // up together, which the scroll-lock counting above exists for. This
      // guard covers Escape as much as Tab: without it, Escape pressed inside
      // the foreground dialog also closed the one behind it, and Tab had the
      // background dialog yank focus into itself.
      const active = document.activeElement as HTMLElement | null;
      const activeDialog = active?.closest('[role="dialog"]') ?? null;
      if (activeDialog !== null && activeDialog !== root) return;
      // Focus is on NEITHER dialog's subtree — the desktop carousel's neighbor plates are
      // the case (pre-open review, round 2): siblings of the dialog, not descendants. Every
      // mounted hook reads this the same way, so the tiebreaker is the stack: only the
      // topmost (most recently mounted) dialog may treat ambiguous focus as its own. A dialog
      // opened over an existing sheet mounts after it, so it is topmost, and the sheet
      // beneath it correctly defers.
      if (activeDialog === null && dialogStack[dialogStack.length - 1] !== root) return;

      if (e.key === "Escape") {
        // Escape while an IME is composing cancels its candidate (a search or a name typed in
        // Japanese, say), never the dialog: it is the field's, so it is not swallowed either.
        if (e.isComposing) return;
        // Swallowed either way: a dialog that refuses Escape should still stop
        // the key reaching whatever is behind it.
        e.preventDefault();
        if (closeOnEscape) onClose();
        return;
      }
      if (e.key !== "Tab" || !trapTab) return;
      const focusables = visibleFocusables(root);
      const extra = extraStop?.() ?? null;
      const stepped = extra !== null && !root.contains(extra);
      if (stepped) focusables.push(extra);
      // A modal whose every control is disabled (the replace confirm while it writes) has
      // nowhere to send focus, and letting Tab through would walk out of an `aria-modal`
      // surface into the page behind. Hold it where it is instead.
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      // A dialog that took initial focus on ITS OWN root holds focus on an
      // element the trap cannot see: the root carries `tabIndex={-1}` so it is
      // deliberately excluded from `visibleFocusables`, and it is therefore
      // neither `first` nor `last`. Both branches below then missed, and the
      // very first Shift+Tab after opening walked out of an `aria-modal`
      // surface into the page behind it. Anything not in the list — the root,
      // or a child that opted out — moves to the next control after it in document
      // order (Shift+Tab: the last one before it), wrapping at the ends. For the
      // root that is the first control (or, backwards, the last), as before; for a
      // child focused by script (a stand-in's taken row, which replaced the row the
      // reader was on) it is the control the reader would expect next, its own Undo,
      // where entering at an end threw them back to the dialog's first control.
      const inTrap = active !== null && focusables.includes(active);
      if (!inTrap) {
        e.preventDefault();
        const follows = (el: HTMLElement) =>
          active !== null && (active.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
        const target = e.shiftKey
          ? [...focusables].reverse().find((el) => active !== null && !follows(el) && !el.contains(active)) ?? last
          : focusables.find(follows) ?? first;
        target.focus();
        return;
      }
      // The extra stop sits wherever it is in the document, so the browser's own Tab would not land on it from the
      // dialog's last control: every press steps through the list itself.
      if (stepped) {
        e.preventDefault();
        const i = focusables.indexOf(active);
        focusables[(i + (e.shiftKey ? focusables.length - 1 : 1)) % focusables.length].focus();
        return;
      }
      if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialogRef, onClose, closeOnEscape, trapTab, inert, extraStop]);
}
