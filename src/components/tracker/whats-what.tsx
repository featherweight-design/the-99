"use client";

// What's what (addendum What's what, and its every-seat-count round): one screen over the board that names every control
// at once. A 66% scrim with a cutout and the halo ring around each control. The strip's controls (and End turn when it is
// on someone else's panel) carry a numbered pin and are named in one list card, which also holds the title and the close
// button; the controls on your own panel keep a callout each, with a leader. The card takes the free side of the strip
// away from your panel, so it never covers a cutout; callouts place after it and keep clear of every label, pin and
// leader. The board is inert while it shows; a tap anywhere, the close button or Esc takes it away.

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { trackerCopy } from "../../lib/copy/tracker";
import { centre, edgePoint, freeRun, placeLabels, type Box, type Placing, type Pt } from "../../lib/tracker/guide-place";
import type { Device } from "../../lib/tracker/layouts";
import { useYieldMoment } from "../moments/moments-context";

const copy = trackerCopy.whatsWhat;

type Id = "round" | "monarch" | "initiative" | "dayNight" | "dice" | "undo" | "menu" | "endTurn" | "sheet" | "badges" | "life";
type Target = { id: Id; box: Box; round: boolean; ringOnly?: boolean; panel?: Box; own?: boolean };

const STRIP: readonly [Id, string][] = [
  ["round", "strip-round"],
  ["monarch", "strip-monarch"],
  ["initiative", "strip-initiative"],
  ["dayNight", "strip-day"],
  ["dice", "strip-dice"],
  ["undo", "strip-undo"],
  ["menu", "strip-menu"],
];
/** Rows the card can hold, and callouts your panel can hold. End turn is either: a callout on your panel, a row elsewhere. */
const ROWS: readonly Id[] = ["round", "monarch", "initiative", "dayNight", "dice", "undo", "menu", "endTurn", "sheet", "badges", "life"];
const CALLOUTS: readonly Id[] = ["life", "endTurn", "sheet", "badges"];

/** The ring stands this far off a control; a label keeps this far from a ring; the card keeps this far from a pin. */
const RING = 5;
const CLEAR = 10;
const EDGE = 6;
const GAP = 8;

type Pin = { id: Id; n: number; at: Pt };
type Card = { box: Box; rows: Id[]; title: boolean; intro: boolean; cols: 1 | 2 | 3; dense: boolean; scroll?: boolean };
type Plan = { cards: Card[]; pins: Pin[]; labels: Map<Id, Box>; targets: Target[]; leaders: { from: Pt; to: Pt }[] };

const grow = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, w: b.w + by * 2, h: b.h + by * 2 });
const union = (bs: Box[]): Box => {
  const x = Math.min(...bs.map((b) => b.x));
  const y = Math.min(...bs.map((b) => b.y));
  return { x, y, w: Math.max(...bs.map((b) => b.x + b.w)) - x, h: Math.max(...bs.map((b) => b.y + b.h)) - y };
};
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const segBox = (a: Pt, b: Pt, pad: number): Box => ({ x: Math.min(a.x, b.x) - pad, y: Math.min(a.y, b.y) - pad, w: Math.abs(a.x - b.x) + pad * 2, h: Math.abs(a.y - b.y) + pad * 2 });

/** The card's box model, shared by the measure and the render. */
const card = (tablet: boolean) => ({ padX: tablet ? 16 : 12, padTop: 4, padBottom: 12, gapY: 10, gapX: 20, maxW: tablet ? 340 : 360 });

function measure(root: HTMLElement, canvas: HTMLElement, tablet: boolean): Plan | null {
  const o = root.getBoundingClientRect();
  const rel = (el: Element): Box => {
    const r = el.getBoundingClientRect();
    return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
  };
  // The guide covers the whole board, letterbox included: a short screen's bars are room for the card and the callouts.
  const bounds: Box = { x: 0, y: 0, w: o.width, h: o.height };
  const targets: Target[] = [];
  for (const [id, tid] of STRIP) {
    const el = canvas.querySelector(`[data-testid="${tid}"]`);
    if (el) targets.push({ id, box: rel(el), round: true });
  }
  const panelEl = canvas.querySelector('[data-testid="tracker-panel"][data-pane="foot"]') ?? canvas.querySelector('[data-testid="tracker-panel"]');
  const panel = panelEl ? rel(panelEl) : undefined;
  const live = (el: Element | null): el is Element => !!el && !el.closest('[data-testid="panel-front"]')?.hasAttribute("inert");
  if (panelEl) {
    const minus = panelEl.querySelector('[data-testid="half-minus"] > span:last-child');
    const plus = panelEl.querySelector('[data-testid="half-plus"] > span:last-child');
    if (live(minus)) targets.push({ id: "life", box: rel(minus), round: false, panel, own: true });
    if (live(plus)) targets.push({ id: "life", box: rel(plus), round: false, ringOnly: true, panel, own: true });
    const sheet = panelEl.querySelector('[data-testid="panel-sheet"]');
    if (live(sheet)) targets.push({ id: "sheet", box: rel(sheet), round: true, panel, own: true });
    const badges = panelEl.querySelector('[data-testid="panel-badges"]');
    if (live(badges) && badges.childElementCount > 0) targets.push({ id: "badges", box: rel(badges), round: false, panel, own: true });
  }
  const end = canvas.querySelector('[data-testid="end-turn"]');
  if (end && live(end)) {
    const p = end.closest('[data-testid="tracker-panel"]');
    targets.push({ id: "endTurn", box: rel(end), round: false, panel: p ? rel(p) : undefined, own: !!panelEl && p === panelEl });
  }

  const strip = targets.filter((t) => STRIP.some(([id]) => id === t.id));
  if (strip.length === 0) return null;
  const stripBox = union(strip.map((t) => grow(t.box, RING + 3)));
  const column = stripBox.h > stripBox.w;
  const pinR = tablet ? 13 : 11;
  // The strip plus room for a pin either side: no callout and no card goes in it.
  const stripZone = column ? { ...stripBox, x: stripBox.x - pinR - 4, w: stripBox.w + (pinR + 4) * 2 } : { ...stripBox, y: stripBox.y - pinR - 4, h: stripBox.h + (pinR + 4) * 2 };
  // G3 · Your panel's controls take a callout each, in this order, while one fits inside your panel clear of every
  // cutout, the strip's zone, the callouts already placed and their leaders. A control whose callout does not fit is pinned.
  const q = (id: string) => root.querySelector<HTMLElement>(`[data-ww="${id}"]`);
  const tagged = [...targets.map((t) => ({ t, box: grow(t.box, RING + CLEAR) })), { t: null, box: stripZone }];
  const callAvoid = tagged.map((a) => a.box);
  const labels = new Map<Id, Box>();
  const leaders: Plan["leaders"] = [];
  const legs: [Pt, Pt][] = [];
  const crosses = (a: Pt, b: Pt, r: Box) => {
    // Sampled: a leader is short, so 24 steps find any box it passes through.
    for (let i = 1; i < 24; i++) {
      const x = a.x + ((b.x - a.x) * i) / 24;
      const y = a.y + ((b.y - a.y) * i) / 24;
      if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) return true;
    }
    return false;
  };
  const leaderTo = (t: Target, lb: Box): { from: Pt; to: Pt } => {
    const c = centre(t.box);
    const ring = grow(t.box, RING);
    const lc = centre(lb);
    const d = Math.hypot(lc.x - c.x, lc.y - c.y) || 1;
    const r = Math.max(ring.w, ring.h) / 2;
    const to = t.round ? { x: c.x + ((lc.x - c.x) / d) * r, y: c.y + ((lc.y - c.y) / d) * r } : edgePoint(ring, lc);
    return { from: edgePoint(lb, c), to };
  };
  const ownPinned: Target[] = [];
  for (const id of CALLOUTS) {
    const t = targets.find((x) => x.id === id && !x.ringOnly && x.own);
    if (!t) continue;
    const el = q(id);
    const s = { w: el?.offsetWidth ?? 0, h: el?.offsetHeight ?? 0 };
    const c = centre(t.box);
    const home = grow(t.panel ?? bounds, 8);
    const pc = centre(home);
    const d = Math.hypot(pc.x - c.x, pc.y - c.y) || 1;
    const reach = Math.max(s.w, s.h) / 2 + 16;
    const it: Placing = { id, size: s, ideal: { x: c.x + ((pc.x - c.x) / d) * reach, y: c.y + ((pc.y - c.y) / d) * reach }, home, to: c };
    const taken = [...labels.values()];
    const lb = placeLabels(home, [...callAvoid, ...taken], [it], legs).get(id)!;
    const leg = leaderTo(t, lb);
    const ok =
      [...callAvoid, ...taken].every((a) => !overlaps(lb, a)) &&
      legs.every(([a, b]) => !crosses(a, b, lb)) &&
      tagged.every((a) => a.t === t || !crosses(leg.from, leg.to, a.box)) &&
      taken.every((b) => !crosses(leg.from, leg.to, b));
    if (ok) {
      labels.set(id, lb);
      leaders.push(leg);
      legs.push([leg.from, leg.to]);
    } else ownPinned.push(t);
  }

  // G1 · Pinned: the strip in its drawn order, then End turn on another panel, then any of yours without a callout.
  const byPlace = (a: Target, b: Target) => (column ? a.box.y - b.box.y || a.box.x - b.box.x : a.box.x - b.box.x || a.box.y - b.box.y);
  const elsewhere = targets.filter((t) => t.id === "endTurn" && !t.own);
  const pinned = [...[...strip].sort(byPlace), ...elsewhere, ...ownPinned];
  const rowIds = pinned.map((t) => t.id);

  // G2 · The list card: on the side of the strip away from your panel, in the longest free run beside it. Rows that do
  // not fit there in one column take two columns (a row strip) or split, the rest going to the other side (a column).
  const K = card(tablet);
  const m = q("measure")!;
  let dense = false;
  const heights = (contentW: number) => {
    m.style.width = `${contentW}px`;
    const rows = new Map<Id, number>();
    for (const id of rowIds) rows.set(id, q(`m-${dense ? "dense" : "row"}-${id}`)?.offsetHeight ?? 0);
    return { title: q("m-title")!.offsetHeight, intro: q("m-intro")!.offsetHeight, rows };
  };
  const cardH = (w: number, ids: Id[], title: boolean, intro: boolean, cols: 1 | 2 | 3) => {
    const inner = w - K.padX * 2;
    const hs = heights((inner - K.gapX * (cols - 1)) / cols);
    const colH = (part: Id[]) => part.reduce((s, id) => s + hs.rows.get(id)!, 0) + (dense ? 8 : K.gapY) * Math.max(0, part.length - 1);
    const per = Math.ceil(ids.length / cols);
    const body = Math.max(...[...Array(cols).keys()].map((c) => colH(ids.slice(c * per, (c + 1) * per))));
    return K.padTop + (title ? hs.title : 8) + body + (intro ? hs.intro : 0) + K.padBottom;
  };
  const blocks: Box[] = [...targets.filter((t) => !strip.includes(t)).map((t) => grow(t.box, pinned.includes(t) ? RING + pinR * 2 + 4 : RING + CLEAR)), ...[...labels.values()].map((b) => grow(b, GAP)), ...leaders.map((l) => segBox(l.from, l.to, 6))];
  const foot = panel ? centre(panel) : { x: bounds.w / 2, y: bounds.h };
  const stripC = centre(stripBox);
  type Side = { sd: -1 | 1; lo: number; hi: number; away: boolean };
  const sides: Side[] = ([-1, 1] as const).map((sd) => {
    const lo = column ? (sd === -1 ? EDGE : stripZone.x + stripZone.w) : sd === -1 ? EDGE : stripZone.y + stripZone.h;
    const hi = column ? (sd === -1 ? stripZone.x : bounds.w - EDGE) : sd === -1 ? stripZone.y : bounds.h - EDGE;
    const fc = column ? foot.x : foot.y;
    const sc = column ? stripC.x : stripC.y;
    return { sd, lo, hi, away: sd === -1 ? fc >= sc - 40 : fc < sc - 40 };
  });
  sides.sort((a, b) => Number(b.away) - Number(a.away));
  /** One card on a side: its box if the rows fit in the free run beside the strip, else null. */
  const fit = (side: Side, ids: Id[], title: boolean, intro: boolean, cols: 1 | 2 | 3): Card | null => {
    const span = side.hi - side.lo;
    if (span < 120) return null;
    const along = (t: Target) => (column ? centre(t.box).y : centre(t.box).x);
    const want = ids.map((id) => along(pinned.find((t) => t.id === id)!)).reduce((s, v) => s + v, 0) / ids.length;
    if (column) {
      const w = Math.min(span, K.maxW * cols);
      if (w / cols < 130) return null;
      const x = side.sd === -1 ? side.hi - w : side.lo;
      const [y0, y1] = freeRun(EDGE, bounds.h - EDGE, blocks.filter((b) => b.x < x + w && b.x + b.w > x).map((b): [number, number] => [b.y, b.y + b.h]));
      const h = cardH(w, ids, title, intro, cols);
      if (h > y1 - y0) return null;
      return { box: { x, y: Math.min(Math.max(want - h / 2, y0), y1 - h), w, h }, rows: ids, title, intro, cols, dense };
    }
    const [x0, x1] = freeRun(EDGE, bounds.w - EDGE, blocks.filter((b) => b.y < side.hi && b.y + b.h > side.lo).map((b): [number, number] => [b.x, b.x + b.w]));
    const w = Math.min(x1 - x0, K.maxW * cols);
    const h = cardH(w, ids, title, intro, cols);
    if (h > span) return null;
    return { box: { x: Math.min(Math.max(want - w / 2, x0), x1 - w), y: side.sd === -1 ? side.hi - h : side.lo, w, h }, rows: ids, title, intro, cols, dense };
  };
  let cards: Card[] | null = null;
  const n = rowIds.length;
  const half = Math.ceil(n / 2);
  const ks = [...Array(Math.max(0, n - 1)).keys()].map((i) => i + 1).sort((x, y) => Math.abs(x - half) - Math.abs(y - half));
  const one = (c: Card | null) => (c ? [c] : []);
  const tries: (() => Card[])[] = [];
  const [first, second] = [...sides].sort((x, y) => x.sd - y.sd);
  // Roomiest first: one card with the intro, one without, two cards; then the same with dense rows (name and line run on).
  for (const d of [false, true]) {
    const set = (f: () => Card[]) => tries.push(() => ((dense = d), f()));
    for (const intro of [true, false]) {
      for (const side of sides) set(() => one(fit(side, rowIds, true, intro, 1)));
      for (const cols of [2, 3] as const) for (const side of sides) set(() => one(fit(side, rowIds, true, intro, cols)));
    }
    // Split: rows 1 to k on the left (or above), the rest on the other side, so the list still reads in order. The
    // title goes on whichever card has room for it; the intro, last, only if it fits.
    for (const intro of [true, false])
      for (const k of ks)
        for (const titleFirst of [true, false])
          set(() => {
            const a = fit(first, rowIds.slice(0, k), titleFirst, false, 1);
            const b = a && fit(second, rowIds.slice(k), !titleFirst, intro, 1);
            return a && b ? [a, b] : [];
          });
  }
  // Last: the list flows through every free run beside the strip, in reading order (down the left, then down the right;
  // across above, then below), one card per run, as many rows as each holds.
  if (column) {
    const runs: { side: Side; y0: number; y1: number }[] = [];
    for (const side of [first, second]) {
      const w = Math.min(side.hi - side.lo, K.maxW);
      if (w < 120) continue;
      const x = side.sd === -1 ? side.hi - w : side.lo;
      const bl = blocks.filter((b) => b.x < x + w && b.x + b.w > x).map((b): [number, number] => [b.y, b.y + b.h]).sort((p, q) => p[0] - q[0]);
      let at = EDGE;
      for (const [b0, b1] of [...bl, [bounds.h - EDGE, bounds.h] as [number, number]]) {
        if (b0 - at >= 90) runs.push({ side, y0: at, y1: b0 });
        at = Math.max(at, b1);
      }
    }
    tries.push(() => {
      dense = true;
      const out: Card[] = [];
      let i = 0;
      for (const r of runs) {
        if (i >= n) break;
        const w = Math.min(r.side.hi - r.side.lo, K.maxW);
        const x = r.side.sd === -1 ? r.side.hi - w : r.side.lo;
        let k = 0;
        while (i + k < n && cardH(w, rowIds.slice(i, i + k + 1), out.length === 0, false, 1) <= r.y1 - r.y0) k++;
        if (k === 0) continue;
        const h = cardH(w, rowIds.slice(i, i + k), out.length === 0, false, 1);
        out.push({ box: { x, y: r.y0, w, h }, rows: rowIds.slice(i, i + k), title: out.length === 0, intro: false, cols: 1, dense: true });
        i += k;
      }
      return i >= n ? out : [];
    });
  }
  // Nothing fits (a phone shorter than about 600px): one dense card in the tallest free run, and its list scrolls.
  tries.push(() => {
    dense = true;
    let best: Card | null = null;
    for (const side of sides) {
      const span = side.hi - side.lo;
      if (span < 120) continue;
      if (column) {
        const w = Math.min(span, K.maxW);
        const x = side.sd === -1 ? side.hi - w : side.lo;
        const [y0, y1] = freeRun(EDGE, bounds.h - EDGE, blocks.filter((b) => b.x < x + w && b.x + b.w > x).map((b): [number, number] => [b.y, b.y + b.h]));
        if (!best || y1 - y0 > best.box.h) best = { box: { x, y: y0, w, h: y1 - y0 }, rows: rowIds, title: true, intro: false, cols: 1, dense: true, scroll: true };
      } else {
        const [x0, x1] = freeRun(EDGE, bounds.w - EDGE, blocks.filter((b) => b.y < side.hi && b.y + b.h > side.lo).map((b): [number, number] => [b.x, b.x + b.w]));
        const w = Math.min(x1 - x0, K.maxW * 3);
        if (!best || span > best.box.h) best = { box: { x: x0, y: side.lo, w, h: span }, rows: rowIds, title: true, intro: false, cols: w >= 3 * 220 ? 3 : w >= 440 ? 2 : 1, dense: true, scroll: true };
      }
    }
    return best ? [best] : [];
  });
  for (const t of tries) {
    const got = t();
    if (got.length > 0) {
      cards = got;
      break;
    }
  }
  if (!cards) {
    return null;
  }

  // Each pin sits on its control's ring, facing the card that names it: on a strip button, straight toward the card;
  // elsewhere, the point of eight round the ring nearest the card that clears every other ring and pin.
  const pins: Pin[] = [];
  const rings = targets.map((t) => ({ t, box: grow(t.box, RING + 3) }));
  pinned.forEach((t, i) => {
    const holder = cards!.find((c) => c.rows.includes(t.id))!;
    const cc = centre(holder.box);
    const c = centre(t.box);
    const ring = grow(t.box, RING + 1);
    const r = Math.max(ring.w, ring.h) / 2;
    let at: Pt;
    if (strip.includes(t)) at = column ? { x: c.x + Math.sign(cc.x - c.x) * r, y: c.y } : { x: c.x, y: c.y + Math.sign(cc.y - c.y) * r };
    else {
      const spots = [...Array(8).keys()].map((k) => {
        const a = (k * Math.PI) / 4;
        return edgePoint(ring, { x: c.x + Math.cos(a) * 1000, y: c.y + Math.sin(a) * 1000 });
      });
      const box = (p: Pt): Box => ({ x: p.x - pinR - 2, y: p.y - pinR - 2, w: pinR * 2 + 4, h: pinR * 2 + 4 });
      const clear = (p: Pt) =>
        rings.every((g) => g.t.id === t.id || !overlaps(box(p), g.box)) &&
        pins.every((q) => Math.hypot(q.at.x - p.x, q.at.y - p.y) > pinR * 2 + 4) &&
        [...cards!.map((k) => k.box), ...labels.values()].every((b) => !overlaps(box(p), b)) &&
        p.x - pinR >= 0 && p.y - pinR >= 0 && p.x + pinR <= bounds.w && p.y + pinR <= bounds.h;
      const byNear = [...spots].sort((p, q) => Math.hypot(p.x - cc.x, p.y - cc.y) - Math.hypot(q.x - cc.x, q.y - cc.y));
      at = byNear.find(clear) ?? byNear[0];
    }
    pins.push({ id: t.id, n: i + 1, at });
  });
  return { cards, pins, labels, targets, leaders };
}

export function WhatsWhat({ canvas, device, rules = false, onClose }: { canvas: React.RefObject<HTMLElement | null>; device: Device; /** Rules (the stack guide) is in the Menu, so its line says so. */ rules?: boolean; onClose: () => void }) {
  const tablet = device === "tablet";
  const root = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const maskId = useId();
  const closing = useRef(false);

  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ease = () => getComputedStyle(root.current!).getPropertyValue("--motion-ease-out").trim() || "ease-out";
  useLayoutEffect(() => {
    if (!reduced()) root.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: ease() });
  }, []);

  useLayoutEffect(() => {
    const run = () => {
      if (root.current && canvas.current) setPlan(measure(root.current, canvas.current, tablet));
    };
    run();
    const ro = new ResizeObserver(run);
    if (canvas.current) ro.observe(canvas.current);
    window.addEventListener("resize", run);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", run);
    };
  }, [canvas, tablet]);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    const el = root.current;
    if (!el || reduced()) return onClose();
    const ms = parseFloat(getComputedStyle(el).getPropertyValue("--motion-exit-quick")) || 140;
    const a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: "linear", fill: "forwards" });
    a.onfinish = onClose;
    a.oncancel = onClose;
  };

  const yieldMoment = useYieldMoment();
  useEffect(() => yieldMoment(), [yieldMoment]);

  const drawn = plan !== null;
  useEffect(() => {
    if (drawn) closeButton.current?.focus();
  }, [drawn]);

  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "Tab") {
        e.preventDefault();
        closeButton.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- close reads refs and the first onClose only

  // Arm's length on a table: 15/13 on a phone, 16/14 on a tablet, in the card and the callouts alike.
  const nameSize = tablet ? "text-[16px]" : "text-[15px]";
  const lineSize = tablet ? "text-[14px] leading-[1.35]" : "text-[13px] leading-[1.35]";
  const surface = "absolute rounded-[10px] bg-[color:var(--elevated)] shadow-[0_12px_30px_rgba(0,0,0,.45),inset_0_0_0_1px_var(--border-strong)]";
  const words = (id: Id) => (rules && id === "menu" ? copy.menuRules : copy[id]);
  const pick = (id: Id) => words(id)[tablet ? 1 : 2];
  const pinCls = (tablet ? "size-[26px] text-[14px]" : "size-[22px] text-[12px]") + " grid shrink-0 place-items-center rounded-full bg-[color:var(--accent)] font-mono font-semibold text-[color:var(--bg)] shadow-[0_0_0_2px_var(--elevated)]";

  const K = card(tablet);
  const titleRow = (live: boolean, pinned = false) => (
    <div className={"relative flex min-h-11 items-center pr-6" + (pinned ? " sticky top-0 z-10 bg-inherit" : "")}>
      <span className={"font-semibold text-[color:var(--fg)] " + (tablet ? "text-[18px]" : "text-[16px]")}>{copy.title}</span>
      <button
        ref={live ? closeButton : undefined}
        type="button"
        tabIndex={live ? undefined : -1}
        aria-label={copy.close}
        onClick={(e) => {
          e.stopPropagation();
          close();
        }}
        className="absolute top-0 -right-3 grid size-11 place-items-center rounded-full text-[color:var(--fg)] outline-offset-2"
        data-testid={live ? "whats-what-close" : undefined}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
  // A row: the pin and the name on one line, the line under them at the card's full width (the card is narrow on a phone).
  const row = (id: Id, n: number) => (
    <>
      <span className="flex items-center gap-2">
        <span aria-hidden className={pinCls}>
          {n}
        </span>
        <span className={"font-semibold text-[color:var(--fg)] " + nameSize}>{words(id)[0]}</span>
      </span>
      <span className={"mt-1 block text-[color:var(--fg-body)] " + lineSize}>{pick(id)}</span>
    </>
  );
  // Dense: where the roomy rows do not fit (a short phone at five or six seats), the name runs into its line beside the pin.
  const denseRow = (id: Id, n: number) => (
    <span className={"block text-[color:var(--fg-body)] " + lineSize}>
      <span aria-hidden className={pinCls + " float-left mr-2 mt-px"}>
        {n}
      </span>
      <span className="font-semibold text-[color:var(--fg)]">{words(id)[0]}</span> {pick(id)}
    </span>
  );
  const introBlock = (
    <div className="pt-3">
      <p className={"m-0 border-t border-[color:var(--border-strong)] pt-2.5 text-[color:var(--fg-muted)] " + lineSize}>{copy.intro}</p>
    </div>
  );

  return (
    <div ref={root} role="dialog" aria-modal="true" aria-label={copy.title} onClick={close} className="absolute inset-0 z-50 cursor-default" data-testid="whats-what">
      {plan ? (
        <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden>
          <defs>
            <mask id={maskId}>
              <rect width="100%" height="100%" fill="white" />
              {plan.targets.map((t, i) => {
                const b = grow(t.box, RING);
                return <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx={t.round ? Math.min(b.w, b.h) / 2 : 10} fill="black" />;
              })}
            </mask>
          </defs>
          <rect width="100%" height="100%" fill="rgba(0,0,0,.66)" mask={`url(#${maskId})`} />
          {plan.targets.map((t, i) => {
            const b = grow(t.box, RING);
            const rx = t.round ? Math.min(b.w, b.h) / 2 : 10;
            const o = grow(b, 3);
            const n = grow(b, 1);
            return (
              <g key={i} fill="none" style={{ stroke: "var(--accent)" }}>
                <rect x={o.x} y={o.y} width={o.w} height={o.h} rx={rx + 3} strokeWidth={6} strokeOpacity={0.2} />
                <rect x={n.x} y={n.y} width={n.w} height={n.h} rx={rx + 1} strokeWidth={2} strokeOpacity={0.75} />
              </g>
            );
          })}
          {plan.leaders.map((l, i) => (
            <g key={i} style={{ stroke: "var(--accent)", fill: "var(--accent)" }} opacity={0.8}>
              <line x1={l.from.x} y1={l.from.y} x2={l.to.x} y2={l.to.y} strokeWidth={1.5} />
              <circle cx={l.to.x} cy={l.to.y} r={3} stroke="none" />
            </g>
          ))}
        </svg>
      ) : null}

      {plan?.pins.map((p) => (
        <span key={p.id} aria-hidden className={pinCls + " absolute -translate-x-1/2 -translate-y-1/2"} style={{ left: p.at.x, top: p.at.y }} data-testid={`whats-what-pin-${p.id}`}>
          {p.n}
        </span>
      ))}

      {/* The measure: the card's parts at a given width, never seen. */}
      <div data-ww="measure" aria-hidden className="invisible absolute top-0 left-0">
        <div data-ww="m-title">{titleRow(false)}</div>
        {ROWS.map((id) => (
          <div key={id} data-ww={`m-row-${id}`}>
            {row(id, 0)}
          </div>
        ))}
        {ROWS.map((id) => (
          <div key={id} data-ww={`m-dense-${id}`}>
            {denseRow(id, 0)}
          </div>
        ))}
        <div data-ww="m-intro">{introBlock}</div>
      </div>

      {(plan?.cards ?? []).map((c, i) => (
        <div
          key={i}
          className={surface}
          style={{ left: c.box.x, top: c.box.y, width: c.box.w, minHeight: c.scroll ? undefined : c.box.h, height: c.scroll ? c.box.h : undefined, overflowY: c.scroll ? "auto" : undefined, overscrollBehavior: "contain", paddingLeft: K.padX, paddingRight: K.padX, paddingTop: c.title ? K.padTop : K.padTop + 8, paddingBottom: K.padBottom }}
          data-testid={`whats-what-card-${i}`}
        >
          {c.title ? titleRow(true, !!c.scroll) : null}
          <ol
            start={plan!.pins.find((p) => p.id === c.rows[0])?.n}
            className="m-0 grid list-none p-0"
            style={{ gridAutoFlow: "column", gridTemplateColumns: `repeat(${c.cols}, 1fr)`, gridTemplateRows: `repeat(${Math.ceil(c.rows.length / c.cols)}, auto)`, columnGap: K.gapX, rowGap: c.dense ? 8 : K.gapY }}
          >
            {c.rows.map((id) => (
              <li key={id} data-testid={`whats-what-${id}`}>
                {(c.dense ? denseRow : row)(id, plan!.pins.find((p) => p.id === id)?.n ?? 0)}
              </li>
            ))}
          </ol>
          {c.intro ? introBlock : null}
        </div>
      ))}

      {CALLOUTS.map((id) => {
        const box = plan?.labels.get(id);
        return (
          <div
            key={id}
            data-ww={id}
            data-testid={`whats-what-callout-${id}`}
            className={surface + " px-3 py-2"}
            style={box ? { left: box.x, top: box.y, width: box.w } : { visibility: "hidden", left: 0, top: 0, width: tablet ? 210 : 150 }}
          >
            <span className={"block font-semibold text-[color:var(--fg)] " + nameSize}>{words(id)[0]}</span>
            <span className={"mt-0.5 block text-[color:var(--fg-body)] " + lineSize}>{pick(id)}</span>
          </div>
        );
      })}
    </div>
  );
}
