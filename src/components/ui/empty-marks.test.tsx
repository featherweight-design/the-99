import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  ComboLoopMark,
  FanMark,
  LoreMark,
  MatchupsMark,
  PageMark,
  PanelMark,
  PeopleMark,
  PodMark,
  RunsMark,
  SetGemMark,
  ShelfMark,
  UploadMark,
} from "./empty-marks";
import { ShoppingMark } from "../decks/shopping-mark";

// Empty states with a graphic (Hugh 2026-12-20): one family of decorative marks drawn from theme tokens only.
const MARKS = [
  ["runs", RunsMark],
  ["combo", ComboLoopMark],
  ["set", SetGemMark],
  ["upload", UploadMark],
  ["people", PeopleMark],
  ["pod", PodMark],
  ["matchups", MatchupsMark],
  ["lore", LoreMark],
  ["shelf", ShelfMark],
  ["fan", FanMark],
] as const;

describe("empty-state marks", () => {
  it.each(MARKS)("%s is decorative and scales its 120 x 100 grid to size", (name, Mark) => {
    const { container } = render(<Mark size={64} />);
    const svg = container.querySelector(`svg[data-empty-mark="${name}"]`)!;
    expect(svg).not.toBeNull();
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("viewBox")).toBe("0 0 120 100");
    expect(Number(svg.getAttribute("width"))).toBeCloseTo(76.8);
    expect(Number(svg.getAttribute("height"))).toBeCloseTo(64);
  });

  // A literal colour anywhere in a value (even inside a color-mix beside a token) fails.
  const tokensOnly = (root: Element) => {
    for (const el of root.querySelectorAll("svg *")) {
      for (const attr of ["fill", "stroke"]) {
        const value = el.getAttribute(attr);
        if (!value || value === "none") continue;
        expect(value).toMatch(/var\(--/);
        expect(value).not.toMatch(/#[0-9a-f]{3}|rgba?\(|hsla?\(|\b(white|black)\b/i);
      }
    }
  };

  it.each(MARKS)("%s draws in theme tokens only, never a literal colour", (_name, Mark) => {
    tokensOnly(render(<Mark />).container);
  });

  it("the Shopping mark is decorative and drawn in tokens", () => {
    const { container } = render(<ShoppingMark size={64} />);
    const svg = container.querySelector("svg[data-shopping-mark]")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    tokensOnly(container);
  });

  it("a panel mark draws 64 on phones and 80 from md; a page mark 64 and 100", () => {
    const sizes: number[] = [];
    render(<PanelMark mark={(s) => (sizes.push(s), <RunsMark size={s} />)} />);
    expect(sizes).toEqual([64, 80]);
    sizes.length = 0;
    render(<PageMark mark={(s) => (sizes.push(s), <RunsMark size={s} />)} />);
    expect(sizes).toEqual([64, 100]);
  });
});
