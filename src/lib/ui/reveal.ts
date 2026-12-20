import { MOTION, prefersReducedMotion } from "./motion";

/**
 * Bring an element into view the way the app moves a reader to something they asked for: a beat
 * (`MOTION.delayMs`), then an eased scroll of its nearest scrollable ancestor (or the window) whose
 * length grows with the distance, capped; a jump under `prefers-reduced-motion: reduce` (Hugh,
 * 2026-10-11: picking a tool jumped; 2026-10-12: motion waits a beat, then eases). Any wheel, touch,
 * key or pointer press from the reader stops it where it is, so it never fights their own scroll.
 * Only `scrollTop`/`scrollLeft` move, one frame at a time: nothing is laid out again.
 *
 * `inline` moves the nearest sideways scroller too (a row of tiles); without it only the vertical
 * axis moves. A later reveal cancels one still running. Returns its own cancel. `glide` caps the eased stretch:
 * a longer trip jumps most of the way first.
 */
export type RevealBlock = "start" | "center" | "nearest";
export type RevealInline = "center" | "nearest";

/** What one axis of a scroller and the target measure, in that scroller's coordinates. */
export type AxisGeometry = {
  /** The scroller's offset now. */
  current: number;
  /** The furthest it can scroll. */
  max: number;
  /** Where its visible box starts on screen, and how long it is. */
  viewStart: number;
  viewSize: number;
  /** Where the target starts on screen (scroll margin included), and how long it is. */
  elStart: number;
  elSize: number;
};

/** The offset that puts the target where `mode` asks, clamped to what the scroller can reach. */
export function scrollTarget(g: AxisGeometry, mode: RevealBlock): number {
  const delta = g.elStart - g.viewStart;
  let to: number;
  if (mode === "start") to = g.current + delta;
  else if (mode === "center") to = g.current + delta - (g.viewSize - g.elSize) / 2;
  else if (delta < 0 || g.elSize > g.viewSize) to = g.current + delta;
  else if (delta + g.elSize > g.viewSize) to = g.current + delta + g.elSize - g.viewSize;
  else to = g.current;
  return Math.round(Math.min(Math.max(to, 0), Math.max(g.max, 0)));
}

/** Milliseconds per pixel past the floor: about 1,500px reaches the cap. */
export const SCROLL_MS_PER_PX = 0.25;

/** A scroll's length: the motion duration, plus a little per pixel, never past the cap. */
export function scrollDuration(distance: number): number {
  return Math.min(MOTION.scrollMaxMs, MOTION.durationMs + Math.abs(distance) * SCROLL_MS_PER_PX);
}

/** Where a glide capped at `glide` px starts: `from` when the trip is that short already, else `glide` px short of `to`
 *  on the side it comes from. The rest of the trip is a jump. */
export function glideFrom(from: number, to: number, glide: number): number {
  if (Math.abs(to - from) <= glide) return from;
  return to + Math.sign(from - to) * glide;
}

/** Where a scroll stands at `elapsed` ms into `duration`, on the motion curve. */
export function scrollAt(from: number, to: number, elapsed: number, duration: number): number {
  const p = duration <= 0 ? 1 : Math.min(Math.max(elapsed / duration, 0), 1);
  return from + (to - from) * MOTION.ease(p);
}

/** The reader's own input, any of which stops a reveal in flight. */
export const CANCEL_EVENTS = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

type Axis = "x" | "y";
/** A scroller on one axis; `null` is the window. */
type Track = { node: Element | null; axis: Axis; from: number; to: number };

function isRoot(n: Element): boolean {
  return n === document.documentElement || n === document.body;
}

function scrollerOf(el: Element, axis: Axis): Element | null | undefined {
  for (let n = el.parentElement; n && !isRoot(n); n = n.parentElement) {
    const s = getComputedStyle(n);
    const overflow = axis === "y" ? s.overflowY : s.overflowX;
    if (!/(auto|scroll|overlay)/.test(overflow)) continue;
    if (axis === "y" ? n.scrollHeight > n.clientHeight : n.scrollWidth > n.clientWidth) return n;
  }
  // The window scrolls the page vertically; nothing in this app scrolls the page sideways.
  return axis === "y" ? null : undefined;
}

function read(node: Element | null, axis: Axis): number {
  if (node) return axis === "y" ? node.scrollTop : node.scrollLeft;
  return axis === "y" ? window.scrollY : window.scrollX;
}

function write(node: Element | null, axis: Axis, v: number): void {
  if (node) {
    if (axis === "y") node.scrollTop = v;
    else node.scrollLeft = v;
  } else if (axis === "y") window.scrollTo(window.scrollX, v);
  else window.scrollTo(v, window.scrollY);
}

/** The part of the window the reader can see, in window coordinates: what a keyboard or a pinned bar leaves. */
export type RevealView = () => { top: number; bottom: number };

function track(el: Element, axis: Axis, mode: RevealBlock, view?: RevealView): Track | null {
  const node = scrollerOf(el, axis);
  if (node === undefined) return null;
  const r = el.getBoundingClientRect();
  const s = getComputedStyle(el);
  // A caller that names the visible band has already left out whatever covers the window, so the margins a target
  // keeps to clear that chrome (a field's `scroll-mt-[96px]`) would only pull its centre off the band's.
  const margins = !(view && axis === "y");
  const before = (margins && parseFloat(axis === "y" ? s.scrollMarginTop : s.scrollMarginLeft)) || 0;
  const after = (margins && parseFloat(axis === "y" ? s.scrollMarginBottom : s.scrollMarginRight)) || 0;
  let viewStart = 0, viewSize: number, max: number;
  if (node) {
    const b = node.getBoundingClientRect();
    viewStart = axis === "y" ? b.top + node.clientTop : b.left + node.clientLeft;
    viewSize = axis === "y" ? node.clientHeight : node.clientWidth;
    max = axis === "y" ? node.scrollHeight - node.clientHeight : node.scrollWidth - node.clientWidth;
  } else {
    const root = document.documentElement;
    viewSize = axis === "y" ? window.innerHeight : window.innerWidth;
    max = axis === "y" ? root.scrollHeight - viewSize : root.scrollWidth - viewSize;
    // The page's own scroll padding, as a native scroll into view honours it: a returned phone header's room
    // (`--header-offset`) and Collection's pinned head, so a revealed target lands below both.
    const pad = axis === "y" ? parseFloat(getComputedStyle(root).scrollPaddingTop) || 0 : 0;
    viewStart = pad;
    viewSize -= pad;
    // A keyboard shrinks the visual viewport and leaves `innerHeight` alone, so a caller that knows the visible band
    // names it; the band never starts above the scroll padding.
    if (view && axis === "y") {
      const v = view();
      viewStart = Math.max(pad, v.top);
      viewSize = Math.max(0, v.bottom - viewStart);
    }
  }
  const from = read(node, axis);
  const to = scrollTarget(
    {
      current: from,
      max,
      viewStart,
      viewSize,
      elStart: (axis === "y" ? r.top : r.left) - before,
      elSize: (axis === "y" ? r.height : r.width) + before + after,
    },
    mode,
  );
  return { node, axis, from, to };
}

let active: (() => void) | null = null;

/**
 * Until when the page's scroll is the app's, not the reader's (quick return, card search plan PR B): the whole of a
 * running reveal, and a beat after it ends or is cancelled, since the scroll event of its last write lands after it.
 * Quick return reads it so a reveal never brings the header back or sends it away.
 */
const TRAILING_MS = 100;
let appScrollUntil = 0;

/** Whether a reveal is moving the page now, or moved it within the last beat. */
export function appScrolling(now: number = performance.now()): boolean {
  return active !== null || now < appScrollUntil;
}

const settled = () => {
  appScrollUntil = performance.now() + TRAILING_MS;
};

/**
 * Marks a scroll the app makes by hand (`window.scrollTo`, outside `reveal`) as the app's, for a beat after this call.
 * A loop that scrolls over several frames calls it on each one.
 */
export function noteAppScroll(): void {
  settled();
}

/** Keys that come on the way to a character rather than instead of one: a capital's Shift, a
 *  layout's AltGraph, a dead accent key, an IME's composition. */
const ON_THE_WAY = new Set(["Shift", "AltGraph", "CapsLock", "Dead", "Process", "Compose"]);

/** A keypress that edits text in a field: a character, a deletion, or a key on the way to a
 *  character, in an input, a textarea or editable content. A Ctrl, Meta or Alt shortcut is not
 *  (AltGraph, which some layouts report as Ctrl plus Alt, is). */
function isTyping(e: KeyboardEvent): boolean {
  const t = e.target;
  const editable = t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable)
    || (t instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file"].includes(t.type));
  if (!editable) return false;
  if (e.isComposing || ON_THE_WAY.has(e.key)) return true;
  const altGraph = e.getModifierState?.("AltGraph") === true;
  if (e.metaKey || (!altGraph && (e.ctrlKey || e.altKey))) return false;
  return e.key.length === 1 || e.key === "Backspace" || e.key === "Delete";
}

/** How a reveal starts. `beat: false` skips the motion beat (`MOTION.delayMs`) and eases from the next frame: for a
 *  scroll no press of the reader's precedes, so there is nothing of theirs to let lay out first (a Try it landing,
 *  Hugh's ruling 2026-10-29). Every other reveal keeps the beat. Reduced motion jumps either way.
 *  `glide` caps how far the eased part travels: a longer trip jumps to `glide` px short of the target and eases the
 *  rest, so a reader far from where they are going does not watch the whole page stream past (a deck tab switch from
 *  the foot of a long list, Hugh 2026-12-20). */
export type RevealOptions = { beat?: boolean; glide?: number };

export function reveal(
  el: Element | null | undefined,
  block: RevealBlock = "start",
  inline?: RevealInline,
  view?: RevealView,
  { beat = true, glide }: RevealOptions = {},
): () => void {
  if (!el || typeof window === "undefined") return () => {};
  // A hidden instance (the card modal draws its meta twice, one hidden by CSS) has no box to bring.
  if (el.getClientRects().length === 0) return () => {};
  active?.();
  const plan = () =>
    [track(el, "y", block, view), inline ? track(el, "x", inline) : null].filter(
      (t): t is Track => t !== null && t.to !== t.from,
    );

  if (prefersReducedMotion()) {
    for (const t of plan()) write(t.node, t.axis, t.to);
    settled();
    return () => {};
  }

  let timer: ReturnType<typeof setTimeout> | null = null;
  let frame: number | null = null;
  const stop = () => {
    if (timer !== null) clearTimeout(timer);
    if (frame !== null) cancelAnimationFrame(frame);
    timer = frame = null;
    for (const type of CANCEL_EVENTS) window.removeEventListener(type, onInput, true);
    if (active === stop) active = null;
    settled();
  };
  // Typing into a field inside the target is the reader using what was brought to them (the note
  // field whose picker opened the reveal), not the reader going elsewhere, so it lets the scroll run.
  // Any other key (Tab, Enter, an arrow) moves focus or acts, and stops it as before.
  const onInput = (e: Event) => {
    if (e instanceof KeyboardEvent && isTyping(e) && e.target instanceof Node && el.contains(e.target)) return;
    stop();
  };
  for (const type of CANCEL_EVENTS) window.addEventListener(type, onInput, { capture: true, passive: true });
  active = stop;

  // Measured after the beat, not before it: whatever the reader's press drew has laid out by then. With no beat, it
  // is measured now, and the first write lands on the next frame.
  const run = () => {
    timer = null;
    const tracks = plan();
    if (tracks.length === 0) return stop();
    if (glide !== undefined) {
      for (const t of tracks) {
        const start = glideFrom(t.from, t.to, glide);
        if (start !== t.from) write(t.node, t.axis, (t.from = start));
      }
    }
    const duration = scrollDuration(Math.max(...tracks.map((t) => Math.abs(t.to - t.from))));
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      const elapsed = now - start;
      for (const t of tracks) write(t.node, t.axis, scrollAt(t.from, t.to, elapsed, duration));
      if (elapsed >= duration) return stop();
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };
  if (beat) timer = setTimeout(run, MOTION.delayMs);
  else run();
  return stop;
}
