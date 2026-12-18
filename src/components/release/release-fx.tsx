"use client";

// A release's look, E (Set release R12; readiness C25–C26): the set's ambient layer, its particles and its border light,
// drawn over the release page's hero and Home's release card. Two parts, because they sit at two depths in the box: the
// BACK (ambient, rays, particles, foot glow) goes right after the box's backdrop art, under the text and the cards; the
// RING (the border light) goes last, over everything, and is only ever its 3px edge.
//
// The motion is CSS (`app/release-fx.css`), all of it compositor-only (G7) and all of it inside
// `prefers-reduced-motion: no-preference`, so a reader who asked for less motion sees the still frame. The places and
// clocks of the particles come from a seeded generator, so the server and the browser draw the same layers. The back
// part measures its box (the border light's size, the particles' climb, the dial's centre on the fan) and pauses the
// whole box while it is off screen or the tab is hidden.

import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { releaseTheme, seeded, seedOf, type ReleaseTheme, type ReleaseThemeId } from "../../lib/releases/themes";

type Vars = CSSProperties & Record<`--${string}`, string | number>;

/** The fan the dial centres on: the release hero's or Home's release card's. */
const FAN = "[data-release-fan], [data-release-lead-fan]";

/** The ring's custom properties: the theme's four conic stops. */
const ringVars = (t: ReleaseTheme): Vars => ({ "--rfx-r0": t.ring[0], "--rfx-r1": t.ring[1], "--rfx-r2": t.ring[2], "--rfx-r3": t.ring[3] });

export function ReleaseFxRing({ theme }: { theme: ReleaseThemeId | null }) {
  const t = releaseTheme(theme);
  return (
    <>
      <div aria-hidden data-rfx-ring="" className={`rfx-l rfx-ring${t.flicker ? " rfx-flicker" : ""}`} style={ringVars(t)} />
      <div aria-hidden className="rfx-l rfx-ring rfx-ring-b" style={ringVars(t)} />
    </>
  );
}

// Nauctis' caustics: one tileable texture, drawn once per page into a data URL, then two copies drift across each other
// on the compositor. No per-frame drawing.
const causticUrls = new Map<string, string>();
function causticTile(light: readonly [number, number, number]): string | null {
  const key = light.join(",");
  const known = causticUrls.get(key);
  if (known) return known;
  const N = 220;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = N;
  const g = canvas.getContext("2d");
  if (!g) return null;
  const img = g.createImageData(N, N);
  const px = img.data;
  const TAU = Math.PI * 2;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const px0 = (x / N) * TAU - 250;
      const py0 = (y / N) * TAU - 250;
      let ix = px0;
      let iy = py0;
      let c = 1;
      for (let n = 0; n < 5; n++) {
        const tt = 24.4 * (1 - 3.5 / (n + 1));
        const nx = px0 + Math.cos(tt - ix) + Math.sin(tt + iy);
        const ny = py0 + Math.sin(tt - iy) + Math.cos(tt + ix);
        ix = nx;
        iy = ny;
        c += 1 / Math.hypot(px0 / (Math.sin(ix + tt) / 0.005), py0 / (Math.cos(iy + tt) / 0.005));
      }
      c /= 5;
      c = 1.17 - Math.pow(c, 1.4);
      const k = Math.min(1, Math.pow(Math.abs(c), 10) * 1.3);
      const o = (y * N + x) * 4;
      px[o] = light[0] + (255 - light[0]) * k * 0.6;
      px[o + 1] = light[1] + (255 - light[1]) * k * 0.4;
      px[o + 2] = light[2];
      px[o + 3] = 255 * k;
    }
  }
  g.putImageData(img, 0, 0);
  const url = canvas.toDataURL();
  causticUrls.set(key, url);
  return url;
}

const RUNES = "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ";

type Layer = { key: string; className: string; style: Vars; text?: string };

/** Every back layer for a theme, placed by the seeded generator: the same list on the server and in the browser. */
export function backLayers(t: ReleaseTheme, seed: number, size: "hero" | "card"): Layer[] {
  const rnd = seeded(seed);
  const r = (a: number, b: number) => a + rnd() * (b - a);
  const out: Layer[] = [];
  const rgba = (a: number) => `rgba(${t.light[0]},${t.light[1]},${t.light[2]},${a})`;
  if (t.ambient === "caustics") {
    out.push({ key: "caus-a", className: "rfx-caus", style: { "--rfx-t": "340px", "--rfx-cd": "26s", opacity: 0.26 } });
    out.push({ key: "caus-b", className: "rfx-caus", style: { "--rfx-t": "460px", "--rfx-cd": "38s", opacity: 0.18, animationDirection: "reverse" } });
  } else if (t.ambient === "smoke") {
    for (let i = 0; i < 6; i++) {
      const w = r(35, 60);
      out.push({
        key: `smoke-${i}`,
        className: "rfx-smoke",
        style: {
          left: `${r(-10, 80).toFixed(1)}%`, top: `${r(-30, 50).toFixed(1)}%`, width: `${w.toFixed(1)}%`, aspectRatio: "5 / 3",
          "--rfx-dx": `${r(-80, 80).toFixed(0)}px`, "--rfx-dy": `${r(-30, 30).toFixed(0)}px`, "--rfx-pd": `${r(12, 20).toFixed(1)}s`, "--rfx-pw": `${r(-20, 0).toFixed(1)}s`,
          background: `radial-gradient(closest-side, ${i % 2 ? "rgba(210,25,55,.32)" : "rgba(90,0,30,.45)"}, transparent)`,
        },
      });
    }
  } else if (t.ambient === "rain") {
    out.push({ key: "scan", className: "rfx-scan", style: {} });
    out.push({ key: "neon", className: "rfx-neon", style: {} });
    for (let i = 0; i < 26; i++) {
      const c = i % 3 ? "rgba(90,235,255,.55)" : "rgba(255,80,220,.55)";
      out.push({
        key: `drop-${i}`,
        className: "rfx-drop",
        style: { left: `${r(0, 100).toFixed(1)}%`, height: `${r(18, 46).toFixed(0)}px`, background: `linear-gradient(${c}, transparent)`, "--rfx-pd": `${r(0.7, 1.4).toFixed(2)}s`, "--rfx-pw": `${r(-1.4, 0).toFixed(2)}s` },
      });
    }
  } else if (t.ambient === "dial") {
    out.push({ key: "dial", className: "rfx-dial", style: {} });
    [0, -2.4, -4.8].forEach((w, i) => out.push({ key: `tring-${i}`, className: "rfx-tring", style: { "--rfx-pw": `${w}s` } }));
  }
  if (t.runes) {
    for (let i = 0; i < 9; i++) {
      out.push({
        key: `rune-${i}`,
        className: "rfx-rune",
        style: { left: `${r(5, 92).toFixed(1)}%`, fontSize: `${r(12, 22).toFixed(0)}px`, "--rfx-pd": `${r(9, 15).toFixed(1)}s`, "--rfx-pw": `${r(-14, 0).toFixed(1)}s`, "--rfx-sx": `${r(-20, 20).toFixed(0)}px` },
        text: RUNES[Math.floor(r(0, RUNES.length))],
      });
    }
  }
  if (t.rays) {
    [12, 38, 64].forEach((l, i) => out.push({
      key: `ray-${i}`,
      className: "rfx-ray",
      style: { left: `${l}%`, "--rfx-pd": `${7 + i * 1.7}s`, "--rfx-pw": `${-i * 2}s`, background: `linear-gradient(to bottom, ${rgba(0.16)}, ${rgba(0.05)} 55%, transparent)` },
    }));
  }
  if (t.particle) {
    const n = size === "hero" ? 10 : 6;
    for (let i = 0; i < n; i++) {
      // Bubbles vary from 3 to 8px; embers, sparks and motes are points of light, 2 to 4px.
      const s = t.particle === "bubble" ? r(3, 8) : r(2, 4);
      out.push({
        key: `p-${i}`,
        className: `rfx-p rfx-${t.particle}`,
        style: { left: `${r(4, 96).toFixed(1)}%`, width: `${s.toFixed(1)}px`, height: `${s.toFixed(1)}px`, "--rfx-pd": `${r(8, 16).toFixed(1)}s`, "--rfx-pw": `${r(-15, 0).toFixed(1)}s`, "--rfx-sx": `${r(-12, 12).toFixed(0)}px` },
      });
    }
  }
  if (t.foot) out.push({ key: "foot", className: "rfx-foot", style: { background: t.foot, "--rfx-fd": t.flicker ? "1.8s" : "4.2s" } });
  return out;
}

const DIAL_TICKS = Array.from({ length: 60 }, (_, i) => {
  const a = (i / 60) * Math.PI * 2;
  const l = i % 5 ? 4 : 10;
  return { x1: 100 + Math.cos(a) * 96, y1: 100 + Math.sin(a) * 96, x2: 100 + Math.cos(a) * (96 - l), y2: 100 + Math.sin(a) * (96 - l) };
});

function Dial() {
  return (
    <svg viewBox="0 0 200 200" width="100%" height="100%">
      <g stroke="rgba(255,215,130,.55)" strokeWidth="1" fill="none">
        <circle cx="100" cy="100" r="97" />
        <circle cx="100" cy="100" r="70" strokeDasharray="2 6" />
        {DIAL_TICKS.map((d, i) => <line key={i} x1={d.x1.toFixed(2)} y1={d.y1.toFixed(2)} x2={d.x2.toFixed(2)} y2={d.y2.toFixed(2)} />)}
      </g>
    </svg>
  );
}

/**
 * The back layers. Put it right after the box's backdrop art. It marks its box `data-rfx` (the cards' float reads it),
 * measures it, and pauses it off screen or in a hidden tab.
 */
export function ReleaseFxBack({ theme, code, size, box: boxEl = null }: {
  theme: ReleaseThemeId | null;
  code: string;
  size: "hero" | "card";
  /** The box the look belongs to, when it is not this layer's parent (the takeover fades E in inside a wrapper). */
  box?: HTMLElement | null;
}) {
  const t = releaseTheme(theme);
  const ref = useRef<HTMLDivElement>(null);
  const layers = useMemo(() => backLayers(t, seedOf(code), size), [t, code, size]);

  useEffect(() => {
    const back = ref.current;
    const box = boxEl ?? back?.parentElement;
    if (!back || !box) return;
    box.setAttribute("data-rfx", t.id);
    if (t.ambient === "caustics") {
      const url = causticTile(t.light);
      if (url) back.style.setProperty("--rfx-caustic", `url(${url})`);
    }
    // The ring's turning layer must cover the box's diagonal; the particles climb its height; the dial sits on the fan.
    const measure = () => {
      const w = box.clientWidth;
      const h = box.clientHeight;
      box.style.setProperty("--rfx-d", `${Math.ceil(Math.hypot(w, h)) + 4}px`);
      box.style.setProperty("--rfx-h", `${h + 30}px`);
      const fan = box.querySelector(FAN);
      if (fan) {
        const bb = box.getBoundingClientRect();
        const fb = fan.getBoundingClientRect();
        back.style.setProperty("--rfx-cx", `${fb.left - bb.left + fb.width / 2}px`);
        back.style.setProperty("--rfx-cy", `${fb.top - bb.top + fb.height / 2}px`);
        back.style.setProperty("--rfx-r", `${Math.max(fb.width, fb.height) * 0.75}px`);
      }
    };
    measure();
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    sizes?.observe(box);
    // Off screen or in a hidden tab, nothing moves (C25).
    let onScreen = true;
    const pause = () => box.toggleAttribute("data-rfx-paused", !onScreen || document.hidden);
    const seen = typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver((entries) => { onScreen = entries[entries.length - 1].isIntersecting; pause(); });
    seen?.observe(box);
    document.addEventListener("visibilitychange", pause);
    pause();
    return () => {
      sizes?.disconnect();
      seen?.disconnect();
      document.removeEventListener("visibilitychange", pause);
      box.removeAttribute("data-rfx");
      box.removeAttribute("data-rfx-paused");
    };
  }, [t, boxEl]);

  return (
    <div ref={ref} aria-hidden data-rfx-back={t.id} className="rfx-l rfx-back">
      {layers.map((l) => (
        <div key={l.key} className={`rfx-l ${l.className}`} style={l.style}>
          {l.className === "rfx-dial" ? <Dial /> : l.text}
        </div>
      ))}
    </div>
  );
}
