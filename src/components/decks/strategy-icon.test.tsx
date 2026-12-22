import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { JUDGED_THEMES } from "@/lib/labels/judged-themes";
import { THEMES } from "@/lib/labels/types";
import { FIXED_AXES } from "@/lib/strategy/axes";
import { DETECT_SLUGS } from "@/lib/precons/upgrade/detect";
import { STRATEGY_GLYPHS, StrategyIcon, glyphOf } from "./strategy-icon";

describe("StrategyIcon", () => {
  it("gives every theme and type-line axis a glyph of its own, each drawn differently", () => {
    for (const key of [...THEMES, ...JUDGED_THEMES, ...FIXED_AXES]) expect(glyphOf(key)).toBe(key);
    // Distinct drawings: a copy-pasted entry would show one strategy's icon on another's legend row. Only `tribal`
    // shares, deliberately, the spears every creature type draws.
    const drawn = Object.entries(STRATEGY_GLYPHS)
      .filter(([k]) => k !== "tribal")
      .map(([, g]) => renderToStaticMarkup(<svg>{g}</svg>));
    expect(new Set(drawn).size).toBe(drawn.length);
  });

  it("draws every creature type, and the tribal theme, with the shared spears", () => {
    expect(glyphOf("typal:Elf")).toBe("typal");
    expect(glyphOf("typal:Time Lord")).toBe("typal");
    expect(STRATEGY_GLYPHS.tribal).toBe(STRATEGY_GLYPHS.typal);
  });

  it("draws every strategy a guided build or Upgrade offers: each EDHREC slug its own glyph, a creature type the spears (guided polish S1)", () => {
    expect(DETECT_SLUGS.length).toBeGreaterThan(20);
    const drawn = DETECT_SLUGS.map((slug) => ({ slug, glyph: glyphOf(slug as never) }));
    expect(drawn.filter((d) => d.glyph === "fallback" || d.glyph === "typal")).toEqual([]);
    expect(glyphOf("graveyard" as never)).toBe("graveyard");
    expect(glyphOf("elves" as never)).toBe("typal");
    expect(glyphOf("dragons" as never)).toBe("typal");
    // An answered theme no strategy is offered for is no creature type.
    expect(glyphOf("aristocrats" as never)).toBe("deathTrigger");
    expect(glyphOf("devotion" as never)).toBe("fallback");
    expect(glyphOf("overview:1" as never)).toBe("fallback");
    expect(glyphOf("toString" as never)).toBe("fallback");
  });

  it("falls back for a key with no glyph, and draws in the handoff's stroke", () => {
    expect(glyphOf("someLaterTheme" as never)).toBe("fallback");
    const svg = renderToStaticMarkup(<StrategyIcon strategy="tokens" size={16} />);
    expect(svg).toContain('viewBox="0 0 24 24"');
    expect(svg).toContain('stroke="currentColor"');
    expect(svg).toContain('stroke-width="1.6"');
    expect(svg).toContain('aria-hidden="true"');
  });
});
