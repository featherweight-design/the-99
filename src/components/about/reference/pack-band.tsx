import type { CSSProperties } from "react";
import { testerNoteCopy } from "../../../lib/copy/tester-note";

// The tester note's band: a PLAYTEST BOOSTER pack zooms in, tears open, five cards fan out and The 99's crowned card
// settles with a foil shine. Markup only; the motion is `.tb` in globals.css (every piece runs off `--t`, so reduced
// motion draws the settled frame). Decorative, so hidden from assistive tech.

// Confetti: x, y (end, before the fall), rotation, colour, shape.
const WHITE_MIX = "color-mix(in oklab,var(--accent) 50%,white)";
const CONFETTI = [
  [-126, -10, 260, "var(--accent)", "dm"], [-104, -40, -180, "var(--fg)", "st"], [-80, -58, 320, "var(--accent)", "dm"], [-52, -70, 140, WHITE_MIX, "st"],
  [-24, -78, -220, "var(--accent-dim)", "dm"], [6, -82, 200, "var(--fg)", "dm"], [30, -74, -160, "var(--accent)", "st"], [56, -66, 300, WHITE_MIX, "dm"],
  [82, -52, -240, "var(--accent)", "dm"], [108, -32, 180, "var(--fg)", "st"], [130, -6, -300, "var(--accent-dim)", "dm"], [-140, 14, 220, "var(--accent)", "st"],
  [-64, -30, -120, "var(--fg-muted)", "dm"], [70, -26, 140, "var(--fg-muted)", "st"], [-10, -48, 90, "var(--accent)", "st"], [100, -70, -90, "var(--accent)", "dm"],
  [-112, -66, 160, WHITE_MIX, "dm"], [22, -40, -60, "var(--fg)", "st"], [142, 20, 60, "var(--accent)", "dm"], [-38, -84, -30, "var(--fg)", "st"],
  [46, -88, 110, "var(--accent-dim)", "st"], [-92, -20, 70, WHITE_MIX, "dm"], [118, -48, -150, "var(--fg-muted)", "dm"], [-150, -36, 200, "var(--accent)", "st"],
] as const;

// Sparkles once settled: left, top, start second.
const SPARKLES = [[34, 20, 4.0], [262, 14, 4.4], [62, 98, 4.9], [240, 92, 4.2], [208, 6, 5.2], [88, 8, 4.7]] as const;

function Crown() {
  return (
    <span className="cr">
      <i />
      <i />
      <i />
    </span>
  );
}

function Card({ n }: { n: 1 | 2 | 3 | 4 }) {
  return (
    <span className={`c c${n} a`}>
      <span className="face">
        <b>
          <i className="nm" />
          <i className="art" />
          <i className="ty" />
          <i className="tx" />
        </b>
      </span>
    </span>
  );
}

/** `pack`: the words on the wrapper. The launch note prints its own on the same pack. */
export function PackBand({ pack = testerNoteCopy.pack }: { pack?: { line1: string; line2: string; numeral: string } }) {
  return (
    <div aria-hidden className="tb">
      <div className="s">
        <span className="rays a" />
        <span className="glow a" />
        {SPARKLES.map(([x, y, d]) => (
          <span key={`${x}-${y}`} className="sp a" style={{ left: x, top: y, "--d": `${d}s` } as CSSProperties} />
        ))}
        <div className="pk a">
          <span className="back" />
          <span className="inside" />
        </div>
        <Card n={1} />
        <Card n={2} />
        <Card n={3} />
        <Card n={4} />
        <span className="c c5 a">
          <span className="fl a">
            <span className="cglow a" />
            <span className="face">
              <b>
                <i className="nm" />
                <i className="art">
                  <i className="mk">
                    <Crown />
                    <i className="nn">{pack.numeral}</i>
                  </i>
                </i>
                <i className="ty" />
                <i className="tx" />
                <i className="hl a" />
                <i className="sheen a" />
              </b>
            </span>
          </span>
        </span>
        <div className="pk a" style={{ zIndex: 6 }}>
          <span className="front">
            <span className="panel">
              <span className="mk" style={{ fontSize: 24 }}>
                <Crown />
                <span className="nn">{pack.numeral}</span>
              </span>
              <span className="lbl">
                {pack.line1}
                <br />
                {pack.line2}
              </span>
            </span>
          </span>
          <span className="strip a" />
        </div>
        <span className="pop a" style={{ zIndex: 7 }} />
        <div className="burst" style={{ zIndex: 7 }}>
          {CONFETTI.map(([x, y, r, c, shape], i) => (
            <span key={i} className={`k ${shape} a`} style={{ "--x": `${x}px`, "--y": `${y}px`, "--r": `${r}deg`, "--k": c } as CSSProperties} />
          ))}
        </div>
      </div>
    </div>
  );
}
