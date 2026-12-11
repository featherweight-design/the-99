"use client";

// The tours' one card and the run under it (walkthroughs plan `2026-11-29-walkthroughs.md`, decisions 1, 9 and 23).
// Home's first-run tour drew both inline; every page tour (Collection, a deck, Friends, a friend's page) draws the same
// card over the same scrim, so they live here once and each tour is a definition: its stops, its copy, what it adds to
// a stop's card.
//
// `useTourRun` owns what every run shares: the host under <body> with the app inert beside it, the lit control's box
// read every frame, the card's measure, focus, Esc, the crossfade, the room a docked card needs at 390, and the moment
// hold. `TourCard` draws the scrim with its one cutout (one SVG mask, not a box shadow: discovery plan decision 5), the
// halo ring and the dialog.
//
// Lone mode (decision 23) is a mode of this card, never a second component: a catch-up stop playing alone, or a run of
// one stop. Its kicker has no count, its ✕ is labelled `Close to skip`, the diamond row is hidden but keeps its `Step 1 of 1`
// label, and Finish stands alone.

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useDialogA11y } from "../../lib/a11y/dialog";
import { useInertPage } from "../../lib/a11y/inert-page";
import { tourCopy } from "../../lib/copy/discovery";
import { toursCopy } from "../../lib/copy/tours";
import type { TargetId } from "../../lib/discovery/targets";
import { CARD_W, FRAME, cutoutFor, placeCard, type Box, type CutoutKind, type Placement } from "../../lib/discovery/tour-steps";
import { useMomentHold } from "../../lib/moments/hold";
import { prefersReducedMotion } from "../../lib/ui/motion";
import { useTargets } from "../discovery/targets-provider";
import { COVERED_WITH_MAIN } from "../shell/covered-layer";

const SCRIM = "rgba(6,5,8,.66)";

/**
 * What the run needs of a stop: the control it lights, the cutout's shape, and where the card sits from md up. `dock`,
 * when set, is this stop's own phone dock in place of the run's.
 */
export type TourStop = { key: string; target: TargetId; kind: CutoutKind; place: Placement; dock?: number };

export const sameBox = (a: Box | null, b: Box | null) => a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h);

/**
 * One run of a tour over `stops`, fixed for the run. `dock`: the phone card's distance above the screen's foot, for every
 * stop that sets none of its own. `onEscape`: Esc, which ends the run as ✕ does.
 */
export function useTourRun<S extends TourStop>({
  stops,
  desktop,
  dock: runDock,
  onEscape,
}: {
  stops: readonly S[];
  desktop: boolean;
  dock: number;
  onEscape: () => void;
}): TourRunState<S> {
  const targets = useTargets();
  const [index, setIndex] = useState(0);
  // Set by the first move, so the live region announces each new stop and never the opening (the dialog's label does).
  const [moved, setMoved] = useState(false);
  const go = (i: number) => {
    setMoved(true);
    setIndex(i);
  };
  const stop = stops[index];
  const dock = stop.dock ?? runDock;

  // The card and the scrim live in their own host under <body>, so the app beside it can be inert as a whole.
  const [host] = useState(() => {
    const el = document.createElement("div");
    el.dataset.tour = "";
    // A tour lights its own page's controls: a Back under it starts a navigation the tour cannot see, so it goes inert
    // with <main> under that navigation's screen (`COVERED_WITH_MAIN`).
    el.setAttribute(COVERED_WITH_MAIN, "");
    return el;
  });
  useLayoutEffect(() => {
    document.body.appendChild(host);
    return () => host.remove();
  }, [host]);
  // Where focus was before the tour, read during the first render: the page goes inert in a layout effect, before the
  // dialog hook's own capture runs, and an inert control has already lost focus by then.
  const [returnTo] = useState<{ current: HTMLElement | null }>(() => ({
    current: document.activeElement instanceof HTMLElement ? document.activeElement : null,
  }));
  useInertPage(host, true);

  // The lit control's box, read every frame: the page scrolls, the rail settles, a theme changes the type.
  const [rect, setRect] = useState<Box | null>(null);
  const [frame, setFrame] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const r = targets?.targetRect(stop.target) ?? null;
      const next = r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
      setRect((prev) => (sameBox(prev, next) ? prev : next));
      setFrame((prev) => (prev.w === window.innerWidth && prev.h === window.innerHeight ? prev : { w: window.innerWidth, h: window.innerHeight }));
      raf = window.requestAnimationFrame(tick);
    };
    tick();
    return () => window.cancelAnimationFrame(raf);
  }, [targets, stop.target]);

  const cardRef = useRef<HTMLElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  // Esc ends the run. The tour scrolls the page itself, so the body is never locked.
  useDialogA11y(cardRef, onEscape, { initialFocusRef: nextRef, lockScroll: false, returnFocusRef: returnTo });

  // Null until the card has been measured once; it is hidden only until then. The card is measured, and the dialog hook
  // bound, on the run's mount, so a page renders its `TourCard` in the same render as `useTourRun`, never later.
  const [cardH, setCardH] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCardH(el.offsetHeight));
    ro.observe(el);
    setCardH(el.offsetHeight);
    return () => ro.disconnect();
  }, []);

  // Focus stays in the card. It is hidden until measured, and a browser ignores focus on a hidden control, so the
  // dialog's own first focus can land while Next is still invisible; and Back pressed on step 2 is gone on step 1.
  // So once the card shows, and on every step, focus Next when focus is not in the card already.
  const shown = cardH !== null;
  useEffect(() => {
    if (shown && !cardRef.current?.contains(document.activeElement)) nextRef.current?.focus({ preventScroll: true });
  }, [shown, index]);
  // A card scrolled to its foot on a short screen opens the next step from its top.
  useLayoutEffect(() => {
    if (cardRef.current) cardRef.current.scrollTop = 0;
  }, [index]);
  // While it runs, nothing else arrives over the page.
  useMomentHold(true);

  // At 390 the docked card covers the page's foot, so the page gets that much room to scroll under it while the tour
  // runs: a short page could not otherwise bring a stop's controls clear of the card. Restored on the way out.
  useLayoutEffect(() => {
    if (desktop) return;
    const body = document.body;
    const was = body.style.paddingBottom;
    body.style.paddingBottom = `${dock + (cardH ?? 0)}px`;
    return () => {
      body.style.paddingBottom = was;
    };
  }, [desktop, cardH, dock]);

  // Between steps only the card's content crossfades: the card itself stays opaque, so the page under it never shows
  // through. Reduced motion cuts.
  const contentRef = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!prefersReducedMotion()) contentRef.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
  }, [index]);

  return { stops, stop, index, go, moved, host, rect, frame, cardRef, contentRef, nextRef, cardH, desktop, dock };
}

export type TourRunState<S extends TourStop = TourStop> = {
  stops: readonly S[];
  stop: S;
  index: number;
  go: (i: number) => void;
  /** Set by the first move: the live region announces each new stop, never the opening. */
  moved: boolean;
  host: HTMLElement;
  /** The lit control's box this frame, or null when it is not drawn. */
  rect: Box | null;
  frame: { w: number; h: number };
  cardRef: RefObject<HTMLElement | null>;
  /** Everything the card draws but `after`: what crossfades between steps. */
  contentRef: RefObject<HTMLDivElement | null>;
  nextRef: RefObject<HTMLButtonElement | null>;
  /** Null until the card has been measured once. */
  cardH: number | null;
  desktop: boolean;
  dock: number;
};

/**
 * The card for the run's current stop. `title` and `body` are elements, so a stop can name a friend (`PersonName`)
 * without the name ever becoming a string; the live region is built from the same elements. `lit`: what the cutout
 * lights, for the dialog's description, or null when nothing is lit. `body` null drops the body. `catchUp`: a catch-up
 * stop (always a run of one), whose lone card reads `New · place`; any other run of one stop reads the place alone. `children`
 * draws between the body and the foot row, `after` after it, in the card's own focus cycle.
 */
export function TourCard({
  run,
  place,
  title,
  body,
  lit,
  catchUp = false,
  onEnd,
  children,
  after,
}: {
  run: TourRunState;
  place: string;
  title: ReactNode;
  body: ReactNode | null;
  lit: string | null;
  catchUp?: boolean;
  onEnd: () => void;
  children?: ReactNode;
  after?: ReactNode;
}) {
  const { stops, stop, index, go, moved, host, rect, frame, cardRef, contentRef, nextRef, cardH, desktop, dock } = run;
  const count = stops.length;
  const last = index === count - 1;
  // A catch-up is always one stop (CATCH-UP.md), so the card is lone exactly when the run has one stop; `catchUp` only
  // changes the kicker.
  const lone = count === 1;
  const kicker = lone ? (catchUp ? toursCopy.lone.kicker(place) : place) : tourCopy.kicker(index + 1, count, place);

  const maskId = useId();
  const titleId = useId();
  const bodyId = useId();
  const litId = useId();
  const cut = rect ? cutoutFor(rect, stop.kind, !desktop, frame.w) : null;
  // Nothing to light: the card stands centred. A stop whose control left mid-stop keeps its own placement (its tour
  // passes a `lit` while it still has one to name).
  const fallback = lit === null;
  const placed = desktop ? placeCard(stop.place, rect, { w: CARD_W, h: cardH ?? 0 }, frame) : null;
  // The card never runs past the screen: on a short viewport (a phone on its side) its content scrolls inside it.
  const maxHeight = frame.h - FRAME * 2 - (!desktop && !fallback ? dock - FRAME : 0);
  const visibility: CSSProperties["visibility"] = cardH === null ? "hidden" : "visible";
  const glide = "transition-[x,y,width,height,rx] duration-[240ms] ease-[var(--motion-ease-out)] motion-reduce:transition-none";

  return createPortal(
    <>
      <svg aria-hidden data-tour-scrim className="fixed inset-0 z-[70] h-full w-full">
        <defs>
          <mask id={maskId}>
            <rect width="100%" height="100%" fill="white" />
            {cut && <rect className={glide} style={{ x: cut.x, y: cut.y, width: cut.w, height: cut.h, rx: cut.r }} fill="black" />}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill={SCRIM} mask={`url(#${maskId})`} />
      </svg>
      {cut && (
        <div
          aria-hidden
          data-tour-ring
          className="pointer-events-none fixed z-[70] shadow-[0_0_0_2px_color-mix(in_oklab,var(--accent)_75%,transparent),0_0_0_6px_color-mix(in_oklab,var(--accent)_20%,transparent)] transition-[left,top,width,height,border-radius] duration-[240ms] ease-[var(--motion-ease-out)] motion-reduce:transition-none"
          style={{ left: cut.x, top: cut.y, width: cut.w, height: cut.h, borderRadius: cut.r }}
        />
      )}
      <section
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={fallback ? undefined : body === null ? litId : `${bodyId} ${litId}`}
        data-tour-card={stop.key}
        data-tour-lone={lone ? "" : undefined}
        className="fixed z-[71] flex flex-col overflow-y-auto overscroll-contain rounded-[14px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-raised)] p-[14px_16px_16px] text-left text-[color:var(--fg-body)] shadow-[0_24px_60px_rgba(0,0,0,.55)] max-md:left-[16px] max-md:right-[16px] md:w-[340px] md:p-[14px_16px_14px_18px]"
        style={{
          maxHeight,
          ...(placed
            ? { left: placed.x, top: placed.y, visibility }
            : // At 390 the card is docked above the tab bar, or centred when there is nothing to light (R3 gap 6).
              fallback
              ? { top: Math.max(FRAME, (frame.h - (cardH ?? 0)) / 2), visibility }
              : // The stop's dock: 12 above the tab bar the shell draws (`phoneDock`), or first run's step 1 at `FRAME`.
                { bottom: dock }),
        }}
      >
        <div ref={contentRef} className="flex flex-col">
          <div className="flex items-center justify-between gap-[10px]">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[color:var(--accent-text)]">{kicker}</span>
            <button
              type="button"
              aria-label={tourCopy.skip}
              onClick={onEnd}
              className="-my-[10px] -mr-[12px] h-[44px] w-[44px] flex-none rounded-[8px] text-[15px] text-[color:var(--fg-faint)] focus-visible:text-[color:var(--fg)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[color:var(--accent)] focus-visible:-outline-offset-[6px] md:focus-visible:outline-offset-0 md:-my-[6px] md:-mr-[8px] md:h-[32px] md:w-[32px] md:text-[13px]"
            >
              ✕
            </button>
          </div>
          <h2 id={titleId} className="m-0 mt-[8px] font-display text-[20px] font-semibold leading-[1.2] text-[color:var(--fg)] md:mt-[6px] md:text-[19px]">
            {title}
          </h2>
          {body !== null && (
            <p id={bodyId} className="m-0 mt-[6px] text-pretty text-[14px] leading-[1.55] md:text-[13.5px]">
              {body}
            </p>
          )}
          {lit !== null && <span id={litId} className="sr-only">{tourCopy.litAria(lit)}</span>}
          <span aria-live="polite" aria-atomic="true" className="sr-only" data-tour-announce>
            {moved && (
              <>
                {kicker}. {title}
              </>
            )}
          </span>

          {children}

          <div className="mt-[14px] flex items-center justify-between gap-[12px]">
            {/* The lone card hides the diamonds; the row keeps its label for a screen reader. */}
            <span role="img" aria-label={tourCopy.progressAria(index + 1, count)} className={lone ? "sr-only" : "flex items-center gap-[6px]"}>
              {!lone &&
                stops.map((s, i) => (
                  <span
                    key={s.key}
                    aria-hidden
                    className={`rotate-45 ${i === index ? "h-[8px] w-[8px] bg-[color:var(--accent)]" : i < index ? "h-[6px] w-[6px] bg-[color-mix(in_oklab,var(--accent)_45%,transparent)]" : "h-[6px] w-[6px] bg-[color:var(--border-strong)]"}`}
                  />
                ))}
            </span>
            {/* `ml-auto`: the lone card's sr-only label leaves the flow, so the presses would start at the left. */}
            <span className="ml-auto flex flex-none gap-[8px]">
              {index > 0 && (
                <button
                  type="button"
                  onClick={() => go(index - 1)}
                  className="h-[44px] rounded-[10px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[16px] text-[14px] text-[color:var(--fg)] md:h-[32px] md:rounded-[8px] md:px-[12px] md:text-[12.5px]"
                >
                  {tourCopy.back}
                </button>
              )}
              <button
                ref={nextRef}
                type="button"
                onClick={() => (last ? onEnd() : go(index + 1))}
                className="h-[44px] rounded-[10px] border-0 bg-[color:var(--fg)] px-[20px] text-[14px] font-semibold text-[color:var(--bg)] md:h-[32px] md:rounded-[8px] md:px-[14px] md:text-[12.5px]"
              >
                {last ? tourCopy.finish : tourCopy.next}
              </button>
            </span>
          </div>
        </div>
        {after}
      </section>
    </>,
    host,
  );
}
