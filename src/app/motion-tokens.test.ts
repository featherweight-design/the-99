import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { STACK_DROP_EASE, STACK_DROP_MS } from "../components/cards/card-modal-shared";
import { OVERLAY_OUT_MS } from "../components/shell/pending-overlay";
import { RELEASE_SETTLE_MS, RELEASE_SWEEP_MS } from "../components/release/release-takeover";

// import.meta.url, not __dirname: Vitest runs tests as ESM.
const CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "globals.css"), "utf8");

const read = (...parts: string[]) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), ...parts), "utf8");
const REDUCED_AT = CSS.indexOf("@media (prefers-reduced-motion: reduce)");
// The block ends at the first closing brace in column 0 after it opens.
const REDUCED_END = CSS.indexOf("\n}\n", REDUCED_AT);

/** The declaration of one class, outside the reduced-motion block (the first rule of that selector). */
const rule = (selector: string): string => {
  const m = new RegExp(`^${selector.replace(/[.[\]]/g, "\\$&")}\\s*\\{([^}]*)\\}`, "m").exec(CSS);
  if (!m) throw new Error(`no rule for ${selector}`);
  return m[1].replace(/\s+/g, " ").trim();
};

const token = (name: string) => new RegExp(`--${name}:\\s*([^;]+);`).exec(CSS)?.[1].trim();

const QUICK = "var(--motion-quick)";
const DURATION = "var(--motion-duration)";
const EASE = "var(--motion-ease)";
const OUT = "var(--motion-ease-out)";
const DELAY = "var(--motion-delay)";

// Small-polish R2 §3 (E6), one row per class: what it waits, how long it runs and on what curve. The answer to a press
// waits for nothing and takes the quick length; an arrival the reader caused waits a beat and takes the long one.
describe("E6: the ratified motion, retimed onto the tokens", () => {
  it("names the decelerating curve once, and keeps its value", () => {
    expect(token("motion-ease-out")).toBe("cubic-bezier(0.2, 0.7, 0.2, 1)");
    expect(token("motion-exit-quick")).toBe("140ms");
  });

  it.each([
    // [selector, a declaration that says exactly this]
    [".anim-menu-in", `menu-in ${QUICK} ${EASE} both`],
    // The landing's credit tip opening in the flow on a phone (public landing A4): the account menu's entrance, phone only.
    [".anim-tip-in", `menu-in ${QUICK} ${EASE} both`],
    [".anim-zoom-in", `zoom-in ${QUICK} ${EASE} both`],
    [".anim-sheet-up", `sheet-up ${DURATION} ${EASE} both`],
    [".anim-rail-tag", `rail-tag-in ${QUICK} ${EASE} both`],
    [".anim-overlay-in", `overlay-in ${QUICK} ${EASE} both`],
    [".anim-overlay-out", `overlay-out var(--motion-exit-quick) ${EASE} both`],
    [".anim-quickadd-in", `quickadd-in ${QUICK} ${EASE} both`],
    // The account menu's scrim moves with its sheet (`anim-sheet-up`), which waits for nothing.
    [".anim-backdrop-in", `backdrop-in ${DURATION} ${EASE} both`],
    // Arrivals wait a beat.
    [".anim-sheet-in", `filter-sheet-in ${DURATION} ${EASE} ${DELAY} both`],
    [".anim-sheet-in-phone", `filter-sheet-in ${DURATION} ${EASE} ${DELAY} backwards`],
    [".anim-side-sheet-in", `side-sheet-in ${DURATION} ${EASE} ${DELAY} backwards`],
    // The kept curves, on token lengths: the stacked card and the phone card keep the sheet's snap curve.
    [".anim-stack-rise", `stack-rise ${DURATION} ${OUT} ${DELAY} both`],
    // `backwards`: a held end state would own the `scale` and `opacity` the next swipe writes.
    [".anim-phone-card-enter", `phone-card-enter ${DURATION} ${OUT} ${DELAY} backwards`],
    [".anim-phone-peek-enter", `phone-peek-enter ${DURATION} ${OUT} ${DELAY} backwards`],
    [".anim-carousel-prev", `carousel-art-enter-prev ${QUICK} ${OUT} both`],
    [".anim-carousel-next", `carousel-art-enter-next ${QUICK} ${OUT} both`],
  ])("%s runs %s", (selector, animation) => {
    expect(rule(selector)).toBe(`animation: ${animation};`);
  });

  it("lets a swipe's release skip the arrival's beat with its own class, leaving the ratified two as they are", () => {
    expect(rule(".anim-release-enter")).toBe("animation-delay: 0s;");
    // After both, so it wins on equal specificity.
    expect(CSS.indexOf(".anim-release-enter {")).toBeGreaterThan(CSS.indexOf(".anim-phone-peek-enter {"));
    expect(CSS.indexOf(".anim-phone-peek-enter {")).toBeGreaterThan(CSS.indexOf(".anim-phone-card-enter {"));
  });

  it("turns the landing tip's entrance off from 48rem (768px, Tailwind's md), where the tip floats as shipped (public landing A4, call 2)", () => {
    expect(CSS).toMatch(/@media \(min-width: 48rem\) \{\s*\.anim-tip-in \{ animation: none; \}\s*\}/);
  });

  it("turns the phone-only sheet entrance off from 48rem, so a ModalChrome dialog is instant on desktop", () => {
    expect(CSS).toMatch(/@media \(min-width: 48rem\) \{\s*\.anim-sheet-in-phone \{ animation: none; \}\s*\}/);
  });

  it.each([
    [".anim-card-turn", `transition: transform ${DURATION} ${OUT};`],
    [".sheet-snap", `transition: top ${QUICK} ${OUT};`],
    [".band-dim", `transition: opacity ${QUICK} ${OUT};`],
  ])("%s transitions as %s", (selector, transition) => {
    expect(rule(selector)).toBe(transition);
  });

  it("leaves no motion class on a literal length or curve, in any rule outside the reduced-motion block", () => {
    const retimed = [".anim-menu-in", ".anim-tip-in", ".anim-zoom-in", ".anim-sheet-up", ".anim-rail-tag", ".anim-overlay-in", ".anim-overlay-out",
      ".anim-sheet-in", ".anim-sheet-in-phone", ".anim-side-sheet-in", ".anim-backdrop-in", ".anim-stack-rise", ".anim-phone-card-enter", ".anim-phone-peek-enter", ".anim-carousel-prev", ".anim-carousel-next",
      ".anim-card-turn", ".sheet-snap", ".band-dim", ".anim-quickadd-in"];
    for (const selector of retimed) {
      const re = new RegExp(`^\\s*${selector.replace(/[.[\]]/g, "\\$&")}\\s*\\{([^}]*)\\}`, "gm");
      for (const m of CSS.matchAll(re)) {
        // Only the reduced-motion block may state a literal (its fades are 100ms with no wait).
        if (m.index! > REDUCED_AT && m.index! < REDUCED_END) continue;
        expect(m[1], selector).not.toMatch(/cubic-bezier|\d(ms|s)\b/);
      }
    }
  });

  it("holds the JS that waits on a fade to the CSS that draws it", () => {
    // The pending overlay unmounts on a timer matched to its fade out: a timer shorter than the fade cuts it.
    expect(`${OVERLAY_OUT_MS}ms`).toBe(token("motion-exit-quick"));
    // The release-day takeover runs its moment and its settle in the Web Animations API, on these two tokens.
    expect(`${RELEASE_SWEEP_MS}ms`).toBe(token("motion-release-sweep"));
    expect(`${RELEASE_SETTLE_MS}ms`).toBe(token("motion-release-settle"));
  });

  it("drops the stacked card in about two-thirds of its rise, on the curve it rose on", () => {
    const rise = parseInt(token("motion-duration")!, 10);
    expect(STACK_DROP_MS).toBeGreaterThanOrEqual(Math.round(rise * 0.6));
    expect(STACK_DROP_MS).toBeLessThanOrEqual(Math.round(rise * 0.7));
    expect(STACK_DROP_EASE).toBe(token("motion-ease-out"));
    // The constant is what card-modal hands the Web Animations call: the ease-in it replaced must not come back.
    expect(read("..", "components", "cards", "card-modal.tsx")).toMatch(/duration: STACK_DROP_MS, easing: STACK_DROP_EASE/);
  });

  it("gives the band's release spring the sheet snap's length and curve", () => {
    const spring = /const SPRING = "transform (\d+ms) (cubic-bezier\([^)]*\))";/.exec(read("..", "components", "cards", "card-sheet-gesture.ts"));
    expect(spring?.[1]).toBe(token("motion-quick"));
    expect(spring?.[2]).toBe(token("motion-ease-out"));
  });

  it("keeps the overlay's fades under reduced motion, shortened to 100ms with no wait", () => {
    const reduced = CSS.slice(CSS.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toMatch(/\.anim-overlay-in \{ animation: overlay-in 100ms var\(--motion-ease\) both; \}/);
    expect(reduced).toMatch(/\.anim-overlay-out \{ animation: overlay-out 100ms var\(--motion-ease\) both; \}/);
  });
});
