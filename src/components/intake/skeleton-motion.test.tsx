import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TOO_NARROW_BELOW } from "../../lib/intake/vocabulary";
import { HeldResults, ResultsSkeleton } from "./choose-results";

// The skeleton breathes (Hugh, 2026-10-12). One wrapper carries the class, so its parts pulse
// together rather than each on its own clock.
describe("Help me choose's searching skeleton", () => {
  it("breathes on the one wrapper that holds its cards and rows", () => {
    const { container } = render(<ResultsSkeleton />);
    const breathing = container.querySelectorAll(".anim-skeleton");
    expect(breathing).toHaveLength(1);
    expect(breathing[0].getAttribute("aria-hidden")).toBe("true");
    expect(breathing[0].querySelectorAll("li")).toHaveLength(6);
  });

  it("holds room for as many figures as the answers give a result", () => {
    const bars = (figures: number) => render(<ResultsSkeleton figures={figures} />).container.querySelectorAll("li > span span span").length;
    expect(bars(3)).toBeGreaterThan(bars(1));
  });

  it("stands in the shape of the results: three best fits over rows, or rows alone for a pool too small for best fits", () => {
    const lists = (c: HTMLElement) => [...c.querySelectorAll("ol")].map((l) => l.children.length);
    expect(lists(render(<ResultsSkeleton />).container)).toEqual([3, 3]);
    expect(lists(render(<HeldResults total={TOO_NARROW_BELOW} />).container)).toEqual([3, 3]);
    expect(lists(render(<HeldResults total={TOO_NARROW_BELOW - 1} />).container)).toEqual([TOO_NARROW_BELOW - 1]);
  });
});
