import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { ReleaseFxBack, ReleaseFxRing, backLayers } from "./release-fx";
import { RELEASE_THEMES, RELEASE_THEME_IDS, releaseTheme, seedOf } from "../../lib/releases/themes";
import { RELEASES } from "../../lib/releases/records";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../app/release-fx.css"), "utf8");
const MOTION_AT = CSS.indexOf("@media (prefers-reduced-motion: no-preference)");
// The block ends at the first closing brace in column 0 after it opens.
const MOTION_END = CSS.indexOf("\n}\n", MOTION_AT);

/** Each keyframes block's body, by counting braces, so a block over several lines is read whole. */
function keyframes(css: string): string[] {
  const out: string[] = [];
  for (const m of css.matchAll(/@keyframes [\w-]+ \{/g)) {
    let depth = 1;
    let i = m.index! + m[0].length;
    const start = i;
    for (; i < css.length && depth > 0; i++) depth += css[i] === "{" ? 1 : css[i] === "}" ? -1 : 0;
    out.push(css.slice(start, i - 1));
  }
  return out;
}

describe("a release's look, E (Set release R12, readiness C25–C26)", () => {
  it("gives every theme id a theme, and every release a theme on file", () => {
    for (const id of RELEASE_THEME_IDS) expect(RELEASE_THEMES[id].id).toBe(id);
    for (const r of RELEASES) expect(RELEASE_THEME_IDS).toContain(r.theme);
    expect(releaseTheme(null).id).toBe("plain");
  });

  it("places the same layers for the same release, so the server and the browser agree", () => {
    const t = releaseTheme("nauctis");
    expect(backLayers(t, seedOf("nau"), "hero")).toEqual(backLayers(t, seedOf("nau"), "hero"));
    expect(backLayers(t, seedOf("nau"), "hero")).not.toEqual(backLayers(t, seedOf("mdd"), "hero"));
  });

  it("draws each set's own ambient layer: Nauctis' caustics, Darkhold's smoke and glyphs, Kamigawa's rain, Zhalfir's dial", () => {
    const kinds = (id: Parameters<typeof releaseTheme>[0]) => new Set(backLayers(releaseTheme(id), 1, "hero").map((l) => l.className.split(" ").at(-1)));
    expect([...kinds("nauctis")]).toEqual(expect.arrayContaining(["rfx-caus", "rfx-ray", "rfx-bubble"]));
    expect(kinds("nauctis").has("rfx-foot")).toBe(false);
    expect([...kinds("darkhold")]).toEqual(expect.arrayContaining(["rfx-smoke", "rfx-rune", "rfx-ember", "rfx-foot"]));
    expect([...kinds("kamigawa")]).toEqual(expect.arrayContaining(["rfx-scan", "rfx-neon", "rfx-drop", "rfx-foot"]));
    expect([...kinds("zhalfir")]).toEqual(expect.arrayContaining(["rfx-dial", "rfx-tring", "rfx-ray", "rfx-mote"]));
    // G6: a release with no theme of its own wears the border light alone.
    expect(backLayers(releaseTheme("plain"), 1, "hero")).toEqual([]);
  });

  it("marks its box while mounted, so the cards float, and gives the ring the theme's stops", () => {
    const { container, unmount } = render(
      <section data-testid="box">
        <ReleaseFxBack theme="darkhold" code="mdd" size="card" />
        <ReleaseFxRing theme="darkhold" />
      </section>,
    );
    const box = container.querySelector("section")!;
    expect(box.getAttribute("data-rfx")).toBe("darkhold");
    expect((box.querySelector("[data-rfx-ring]") as HTMLElement).style.getPropertyValue("--rfx-r1")).toBe(RELEASE_THEMES.darkhold.ring[1]);
    expect(box.querySelectorAll(".rfx-rune")).toHaveLength(9);
    unmount();
    expect(box.hasAttribute("data-rfx")).toBe(false);
  });

  it("moves nothing outside prefers-reduced-motion: no-preference (C26): a reader who asked for less sees the still frame", () => {
    expect(MOTION_AT).toBeGreaterThan(0);
    const outside = CSS.slice(0, MOTION_AT) + CSS.slice(MOTION_END);
    expect(outside).not.toMatch(/\banimation(-name)?\s*:/);
    expect(CSS.slice(MOTION_AT, MOTION_END)).toMatch(/\.rfx-ring::before \{ animation: rfx-rot/);
  });

  it("moves only by transform and opacity, with no blur or blend on any layer (G7)", () => {
    expect(CSS).not.toMatch(/\bfilter\s*:|mix-blend-mode|@property/);
    const blocks = keyframes(CSS);
    expect(blocks.length).toBeGreaterThanOrEqual(12);
    for (const body of blocks) {
      for (const [, prop] of body.matchAll(/([a-z-]+)\s*:/g)) expect(["transform", "opacity"]).toContain(prop);
    }
  });

  it("reads every frame of a keyframes block, one line or many", () => {
    const sample = "@keyframes a { from { opacity: 0; } to { opacity: 1; } }\n@keyframes b {\n  0% { opacity: 0; }\n  50% { left: 2px; }\n}\n";
    expect(keyframes(sample)).toHaveLength(2);
    expect(keyframes(sample)[1]).toContain("left: 2px");
  });

  it("pauses its box off screen and in a hidden tab (C25)", () => {
    let report: (entries: { isIntersecting: boolean }[]) => void = () => {};
    vi.stubGlobal("IntersectionObserver", class { constructor(cb: typeof report) { report = cb; } observe() {} disconnect() {} });
    const { container } = render(<section><ReleaseFxBack theme="nauctis" code="nau" size="hero" /></section>);
    const box = container.querySelector("section")!;
    expect(box.hasAttribute("data-rfx-paused")).toBe(false);
    act(() => report([{ isIntersecting: true }, { isIntersecting: false }]));
    expect(box.hasAttribute("data-rfx-paused")).toBe(true);
    act(() => report([{ isIntersecting: true }]));
    expect(box.hasAttribute("data-rfx-paused")).toBe(false);
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(box.hasAttribute("data-rfx-paused")).toBe(true);
    hidden.mockRestore();
    expect(CSS.slice(MOTION_AT, MOTION_END)).toMatch(/\[data-rfx-paused\] \.rfx-l::before[^{]*\{\s*animation-play-state: paused/);
  });

  it("keeps a plain release's cards still: only a themed box floats them", () => {
    expect(CSS.slice(MOTION_AT, MOTION_END)).toContain('[data-rfx]:not([data-rfx="plain"]) [data-hero-card]');
  });
});
