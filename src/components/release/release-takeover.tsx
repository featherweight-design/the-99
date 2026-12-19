"use client";

// The release-day takeover (Set release R13, rules T1–T6; readiness C25–C28): a full-screen moment over whatever page the
// reader opened, once per release. The set's one big moment (D) plays, then it settles IN PLACE into the set's resting
// look (E, the hero's), and waits: it never leaves by itself (T2). *See the release ›* opens the release page; ✕ or Esc
// closes it and the reader is where they were going, since it sits over the page already loaded (T3). With reduced
// motion it opens already settled (T5).
//
// Ported from the approved prototype (`prototype/fx.js` big + takeover) under G7: every moving layer moves by transform
// or opacity. The wash is a cover sliding away behind its crest (not a clip-path), Darkhold's ink is a circle scaling to
// a point, a card's sheen is a band translated across it. The handoff to E fades ONE container (T4).

import Link from "next/link";
import { createPortal } from "react-dom";
import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { leaveDialogsForNavigation, useDialogA11y } from "../../lib/a11y/dialog";
import { useInertWhileOpen } from "../../lib/a11y/inert-page";
import { releaseCopy } from "../../lib/copy/release";
import type { ReleaseTakeoverView } from "../../lib/releases/takeover";
import { releaseTheme, seeded, seedOf, type ReleaseTheme } from "../../lib/releases/themes";
import { ArtLayer } from "../ui/art-layer";
import { PendingReporter } from "../shell/pending-reporter";
import { ReleaseFxBack, ReleaseFxRing } from "./release-fx";

const c = releaseCopy.takeover;

/** The big moment's sweep (the wash, the sun, the ink, the footfall). Pinned equal to `--motion-release-sweep`. */
export const RELEASE_SWEEP_MS = 1500;
/** E's layers fading in as the moment ends (T4). Pinned equal to `--motion-release-settle`. */
export const RELEASE_SETTLE_MS = 1100;
/** When E starts under the end of D, so the two cross-fade: later for Darkhold, whose ink takes longer to drink back. */
export const settleAt = (t: ReleaseTheme): number => (t.big === null ? 0 : t.big === "ink" ? 1450 : 1250);

const EASE = "cubic-bezier(.45,0,.35,1)";
const EASE_OUT = "cubic-bezier(.2,.7,.2,1)";

function reducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// The crests are static drawings (no reader text), set as markup on the moment's layer.
const WAVE_CREST = `<svg viewBox="0 0 240 100" preserveAspectRatio="none" width="100%" height="100%"><defs><linearGradient id="rtk-wave" x1="0" x2="1"><stop offset="0" stop-color="rgba(30,110,150,0)"/><stop offset=".55" stop-color="rgba(40,140,180,.75)"/><stop offset=".9" stop-color="rgba(150,225,240,.95)"/><stop offset="1" stop-color="#f4ffff"/></linearGradient></defs><path d="M0 0 L180 0 C215 10 232 22 222 36 C210 50 238 62 230 78 C224 90 236 96 232 100 L0 100 Z" fill="url(#rtk-wave)"/><path d="M180 0 C215 10 232 22 222 36 C210 50 238 62 230 78 C224 90 236 96 232 100" fill="none" stroke="#fff" stroke-width="2.5" stroke-opacity=".85" vector-effect="non-scaling-stroke"/></svg>`;
const SUN_CREST = `<div style="width:100%;height:100%;background:linear-gradient(90deg, transparent, rgba(255,210,120,.25) 45%, rgba(255,235,180,.9) 82%, #fffbe8 90%, transparent)"></div>`;

/** Where the fan's middle is, in the overlay's own coordinates. */
function fanCentre(box: HTMLElement): { x: number; y: number; w: number } {
  const fan = box.querySelector("[data-release-fan]");
  const bb = box.getBoundingClientRect();
  if (!fan) return { x: bb.width / 2, y: bb.height / 3, w: 200 };
  const fb = fan.getBoundingClientRect();
  return { x: fb.left - bb.left + fb.width / 2, y: fb.top - bb.top + fb.height / 2, w: fb.width };
}

/** A transient layer for the moment: added to the overlay, removed when its animation ends. */
function layer(box: HTMLElement, style: Partial<CSSStyleDeclaration>, className = ""): HTMLDivElement {
  const el = document.createElement("div");
  el.className = `rfx-l ${className}`.trim();
  el.setAttribute("data-rtk-moment", "");
  Object.assign(el.style, style);
  box.appendChild(el);
  return el;
}

/** Points of light or debris thrown from (x, y). Transform and opacity only. */
function burst(box: HTMLElement, rnd: () => number, x: number, y: number, spread: number, n: number, colour: string, up: boolean) {
  for (let i = 0; i < n; i++) {
    const s = 2 + rnd() * 4;
    const p = layer(box, { left: `${x + (rnd() * 2 - 1) * spread}px`, top: `${y}px`, width: `${s}px`, height: `${s}px`, borderRadius: "50%", background: colour, boxShadow: `0 0 8px ${colour}`, opacity: "0", zIndex: "5" });
    p.animate(
      [{ transform: "translate(0,0)", opacity: 0 }, { opacity: 0.95, offset: 0.2 }, { transform: `translate(${(rnd() * 2 - 1) * 40}px,${up ? -(90 + rnd() * 110) : (rnd() * 2 - 1) * 80}px)`, opacity: 0 }],
      { duration: 900 + rnd() * 600, delay: 150 + rnd() * 650, easing: "cubic-bezier(.3,.6,.4,1)", fill: "both" },
    ).onfinish = () => p.remove();
  }
}

/** The moment itself (D), played once on the overlay. Returns a stop that removes whatever is still running. */
function playBig(box: HTMLElement, t: ReleaseTheme, code: string): () => void {
  const rnd = seeded(seedOf(code) ^ 0x5eed);
  const W = box.clientWidth;
  const H = box.clientHeight;
  const { x: fx, y: fy, w: fw } = fanCentre(box);
  const timers: number[] = [];
  const cardSheen = (tint: string, from: number, to: number) => {
    box.querySelectorAll<HTMLElement>("[data-release-fan] > span").forEach((card) => {
      const cb = card.getBoundingClientRect();
      const at = Math.max(0.02, (cb.left - box.getBoundingClientRect().left + cb.width / 2 - from) / (to - from));
      const sh = document.createElement("div");
      sh.className = "rfx-l";
      sh.setAttribute("data-rtk-moment", "");
      Object.assign(sh.style, { inset: "0", background: `linear-gradient(105deg, transparent 38%, ${tint} 50%, transparent 62%)`, transform: "translateX(-100%)" });
      card.appendChild(sh);
      sh.animate([{ transform: "translateX(-100%)", opacity: 1 }, { transform: "translateX(100%)", opacity: 1, offset: 0.85 }, { transform: "translateX(100%)", opacity: 0 }], {
        duration: 760, delay: Math.max(0, RELEASE_SWEEP_MS * at - 120), easing: EASE, fill: "both",
      }).onfinish = () => sh.remove();
    });
  };

  if (t.big === "wave" || t.big === "sun") {
    // A crest at the left of a cover that slides off to the right: the page is uncovered behind the crest as it passes.
    const crestW = 240;
    const sweep = layer(box, { left: "0", top: "-10%", height: "120%", width: `${W + crestW + 40}px`, zIndex: "4", display: "flex", transform: `translateX(${-crestW - 20}px)` });
    const crest = document.createElement("div");
    Object.assign(crest.style, { width: `${crestW}px`, height: "100%", flex: "none" });
    const cover = document.createElement("div");
    Object.assign(cover.style, { flex: "1", background: `linear-gradient(160deg, ${t.deep[1]}, ${t.deep[0]})` });
    sweep.append(crest, cover);
    crest.setAttribute("data-rtk-crest", t.big);
    crest.innerHTML = t.big === "wave" ? WAVE_CREST : SUN_CREST;
    sweep.animate([{ transform: `translateX(${-crestW - 20}px)` }, { transform: `translateX(${W + 40}px)` }], { duration: RELEASE_SWEEP_MS, easing: EASE, fill: "both" }).onfinish = () => sweep.remove();
    cardSheen(t.big === "wave" ? "rgba(200,248,255,.7)" : "rgba(255,236,175,.75)", -20, W + 40 + crestW);
    // Spray off the crest.
    for (let i = 0; i < 30; i++) {
      const p = 0.08 + rnd() * 0.87;
      const s = 2 + rnd() * 3;
      const d = layer(box, { left: `${-20 + (W + 60) * p}px`, top: `${(0.05 + rnd() * 0.9) * H}px`, width: `${s}px`, height: `${s}px`, borderRadius: "50%", opacity: "0", zIndex: "5",
        background: t.big === "wave" ? "rgba(225,250,255,.9)" : "#ffe7a8", boxShadow: t.big === "wave" ? "none" : "0 0 6px #ffcc66" });
      d.animate([{ transform: "translate(0,0)", opacity: 0.95 }, { transform: `translate(${10 + rnd() * 36}px,${-(14 + rnd() * 26)}px)`, opacity: 0.9, offset: 0.45 }, { transform: `translate(${40 + rnd() * 30}px,${10 + rnd() * 20}px)`, opacity: 0 }],
        { duration: 450 + rnd() * 300, delay: RELEASE_SWEEP_MS * p, easing: "ease-out", fill: "both" }).onfinish = () => d.remove();
    }
  } else if (t.big === "ink") {
    // The screen starts drowned in ink; the book drinks it back to the fan, red at its edge; embers fly out.
    const R = Math.hypot(Math.max(fx, W - fx), Math.max(fy, H - fy)) + 40;
    const ink = layer(box, { left: `${fx - R}px`, top: `${fy - R}px`, width: `${2 * R}px`, height: `${2 * R}px`, borderRadius: "50%", background: "#060103", boxShadow: "0 0 0 3px #ff2a4a, 0 0 30px 8px rgba(255,30,60,.8)", zIndex: "4" });
    ink.animate([{ transform: "scale(1)" }, { transform: "scale(1)", offset: 0.2 }, { transform: "scale(0)" }], { duration: RELEASE_SWEEP_MS, easing: "cubic-bezier(.6,0,.3,1)", fill: "both" }).onfinish = () => ink.remove();
    // Past the screen's corners the circle leaves its edge showing: a full cover underneath until the circle is inside it.
    const cover = layer(box, { inset: "0", background: "#060103", zIndex: "4" });
    cover.animate([{ opacity: 1 }, { opacity: 1, offset: 0.2 }, { opacity: 0, offset: 0.35 }], { duration: RELEASE_SWEEP_MS, fill: "both" }).onfinish = () => cover.remove();
    burst(box, rnd, fx, fy, fw * 0.3, 26, "#ff4a5e", false);
  } else if (t.big === "footfall") {
    // A titan's footfall: dark, a jolt, a shockwave along the ground, debris, then the neon flickers on.
    const cover = layer(box, { inset: "0", background: "#05030c", zIndex: "4" });
    cover.animate([{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0.6, offset: 0.4 }, { opacity: 1, offset: 0.45 }, { opacity: 0.2, offset: 0.55 }, { opacity: 0.8, offset: 0.6 }, { opacity: 0 }], { duration: RELEASE_SWEEP_MS, fill: "both" }).onfinish = () => cover.remove();
    timers.push(window.setTimeout(() => {
      const stage = box.querySelector<HTMLElement>("[data-rtk-stage]");
      stage?.animate([{ transform: "translateY(0)" }, { transform: "translateY(10px)" }, { transform: "translate(-6px,-4px)" }, { transform: "translate(5px,3px)" }, { transform: "translate(-3px,-2px)" }, { transform: "none" }], { duration: 520, easing: "ease-out" });
      const sw = layer(box, { left: `${fx - 80}px`, top: `${H - 40}px`, width: "160px", height: "40px", borderRadius: "50%", border: "2px solid rgba(255,80,220,.9)", zIndex: "5" });
      sw.animate([{ transform: "scale(.2)", opacity: 1 }, { transform: "scale(9,3)", opacity: 0 }], { duration: 900, easing: EASE_OUT, fill: "both" }).onfinish = () => sw.remove();
      for (let i = 0; i < 24; i++) {
        const s = 3 + rnd() * 4;
        const d = layer(box, { left: `${rnd() * W}px`, top: `${H - 10}px`, width: `${s}px`, height: `${s}px`, borderRadius: "1px", background: i % 2 ? "#5ae8ff" : "#ff5adc", zIndex: "5" });
        d.animate([{ transform: "translate(0,0) rotate(0)", opacity: 1 }, { transform: `translate(${(rnd() * 2 - 1) * 40}px,${-(60 + rnd() * H * 0.6)}px) rotate(${90 + rnd() * 270}deg)`, opacity: 1, offset: 0.5 }, { transform: `translate(${(rnd() * 2 - 1) * 60}px,0) rotate(${360 + rnd() * 360}deg)`, opacity: 0 }],
          { duration: 800 + rnd() * 400, easing: "cubic-bezier(.2,.6,.6,1)", fill: "both" }).onfinish = () => d.remove();
      }
    }, 380));
  }
  return () => {
    timers.forEach((id) => window.clearTimeout(id));
    box.querySelectorAll("[data-rtk-moment]").forEach((el) => el.remove());
  };
}

/**
 * The takeover. `href` is where *See the release ›* goes (the release page); without one (the admin preview's replay)
 * the press only closes it. `onClose` runs for ✕, Esc (and a phone's back) with `close`, and for the press with `see`, so
 * the host counts only a close as a dismissal (C29).
 */
export function ReleaseTakeover({ view, href, onClose }: { view: ReleaseTakeoverView; href: string | null; onClose: (via: "see" | "close") => void }) {
  const t = releaseTheme(view.theme);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const dialog = useRef<HTMLDivElement | null>(null);
  const cta = useRef<HTMLElement | null>(null);
  const settleWrap = useRef<HTMLDivElement>(null);
  const textAfter = useRef<HTMLDivElement>(null);
  // Reduced motion, or a theme with no moment: open already settled (T5, G6).
  const [still] = useState(() => reducedMotion() || t.big === null);
  const [settled, setSettled] = useState(still);
  const inertHost = useInertWhileOpen(true);
  const close = useCallback(() => onClose("close"), [onClose]);
  const see = useCallback(() => onClose("see"), [onClose]);
  useDialogA11y(dialog, close, { initialFocusRef: cta });

  // The moment, then the settle.
  useLayoutEffect(() => {
    if (!box || still) return;
    let stop = () => {};
    const start = window.setTimeout(() => { stop = playBig(box, t, view.code); }, 40);
    const settle = window.setTimeout(() => setSettled(true), settleAt(t));
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(settle);
      stop();
    };
  }, [box, still, t, view.code]);

  // T4: E's layers come in as ONE container's opacity; the line and the press rise in after. Before paint, so nothing
  // shows at full strength for a frame first.
  useLayoutEffect(() => {
    if (!settled || still) return;
    settleWrap.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: RELEASE_SETTLE_MS, easing: EASE, fill: "both" });
    textAfter.current?.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: 250, easing: EASE_OUT, fill: "both" });
  }, [settled, still]);

  const press: ReactNode = href ? (
    <Link ref={(el) => { cta.current = el; }} href={href} onClickCapture={() => leaveDialogsForNavigation()} onClick={see} data-rtk-cta="" className={CTA}>{c.see}<PendingReporter href={href} /></Link>
  ) : (
    <button ref={(el) => { cta.current = el; }} type="button" onClick={see} data-rtk-cta="" className={CTA}>{c.see}</button>
  );

  // Mounted only in the browser (after the host's read, or on the preview's press), so the body is there to portal into.
  return createPortal(
    <div ref={inertHost} className="contents">
      <div
        ref={(el) => { dialog.current = el; setBox(el); }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="release-takeover-title"
        data-release-takeover={view.code}
        data-settled={settled ? "" : undefined}
        className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-[28px] overflow-hidden bg-[color:var(--bg)]"
      >
        {view.art ? (
          <div aria-hidden className="pointer-events-none absolute inset-[-60px] opacity-[.35] [filter:blur(40px)_saturate(1.3)]">
            <ArtLayer src={view.art} />
          </div>
        ) : null}
        {settled ? (
          <div ref={settleWrap} aria-hidden className="rfx-l inset-0" data-rtk-settle="">
            <ReleaseFxBack theme={view.theme} code={view.code} size="hero" box={box} />
            <ReleaseFxRing theme={view.theme} />
          </div>
        ) : null}
        <div data-rtk-stage="" className="relative flex flex-col items-center gap-[28px]">
          {view.cards ? (
            <div aria-hidden data-release-fan="" className="relative h-[min(52vw,340px)] w-[min(70vw,440px)]">
              {[0, 2, 1].map((i) => (
                <span
                  key={i}
                  data-hero-card={i}
                  style={{ "--rfx-i": i } as CSSProperties}
                  className={`absolute top-0 left-1/2 -ml-[min(18vw,115px)] aspect-[63/88] w-[min(36vw,230px)] overflow-hidden rounded-[10px] shadow-[0_20px_44px_rgba(0,0,0,.7)] ${i === 0 ? "translate-x-[-42%] translate-y-[6%] -rotate-[10deg]" : i === 2 ? "translate-x-[42%] translate-y-[6%] rotate-[10deg]" : ""}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- a card at card size */}
                  <img src={view.cards![i].image} alt="" className="block h-full w-full object-cover" />
                </span>
              ))}
            </div>
          ) : null}
          <div className="relative px-[20px] text-center">
            <p className="m-0 mb-[8px] font-mono text-[12px] font-medium tracking-[.14em] text-[color:var(--accent-text)] uppercase">{c.kicker}</p>
            <h2 id="release-takeover-title" className="m-0 font-display text-[clamp(30px,5vw,56px)] leading-[1.08] font-bold text-[color:var(--fg)]">{view.name}</h2>
            <div ref={textAfter} style={settled ? undefined : { opacity: 0 }}>
              <p className="mx-auto mt-[12px] mb-0 max-w-[440px] font-sans text-[15px] leading-[1.5] text-[color:var(--fg-body)]">{view.line}</p>
              <div className="mt-[22px]">{press}</div>
            </div>
          </div>
        </div>
        <button type="button" onClick={close} aria-label={c.close} data-rtk-close="" className="absolute top-[14px] right-[14px] z-[7] h-[44px] w-[44px] rounded-full border border-solid border-[rgba(255,255,255,.25)] bg-[rgba(0,0,0,.35)] font-sans text-[18px] text-[color:var(--fg)]">
          ✕
        </button>
      </div>
    </div>,
    document.body,
  );
}

const CTA = "inline-flex h-[44px] items-center rounded-[8px] bg-[color:var(--accent)] px-[20px] font-sans text-[15px] font-semibold text-[color:var(--bg)] no-underline";
