import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  ComboLoopMark,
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

  it.each(MARKS)("%s draws in theme tokens only, never a literal colour", (_name, Mark) => {
    const { container } = render(<Mark />);
    for (const el of container.querySelectorAll("svg *")) {
      for (const attr of ["fill", "stroke"]) {
        const value = el.getAttribute(attr);
        if (value && value !== "none") expect(value).toMatch(/var\(--/);
      }
    }
  });

  it("the Shopping mark is decorative and drawn in tokens", () => {
    const { container } = render(<ShoppingMark size={64} />);
    const svg = container.querySelector("svg[data-shopping-mark]")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    for (const el of container.querySelectorAll("svg *")) {
      const fill = el.getAttribute("fill");
      if (fill && fill !== "none") expect(fill).toMatch(/var\(--/);
    }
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
