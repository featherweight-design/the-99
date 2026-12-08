import { fireEvent, render, screen } from "@testing-library/react";
// `vi` is not imported: the plan's version of this file imported it and never
// used it, which lints as an unused binding. The six assertions are otherwise
// verbatim.
import { describe, expect, it, vi } from "vitest";
import { ColourControl } from "./colour-control";
import { filterCopy } from "../../../lib/copy/lanes";

const noop = () => {};

describe("ColourControl", () => {
  it("presses Colorless in lowercase, putting the colours out", () => {
    const onColorsChange = vi.fn();
    render(<ColourControl colors={["w", "u"]} match="contains" onColorsChange={onColorsChange} onMatchChange={noop} wide />);
    fireEvent.click(screen.getByRole("switch", { name: "Colorless" }));
    expect(onColorsChange).toHaveBeenCalledWith(["c"]);
  });

  it("puts Colorless out when a colour is pressed", () => {
    const onColorsChange = vi.fn();
    render(<ColourControl colors={["c"]} match="contains" onColorsChange={onColorsChange} onMatchChange={noop} wide />);
    fireEvent.click(screen.getByRole("switch", { name: "Green" }));
    expect(onColorsChange).toHaveBeenCalledWith(["g"]);
  });

  it("keeps the modifier inert while only Colorless is lit", () => {
    render(<ColourControl colors={["c"]} match="exactly" onColorsChange={noop} onMatchChange={noop} wide />);
    expect(screen.getByRole("radiogroup", { name: filterCopy.match.legend })).toHaveAttribute("aria-disabled", "true");
  });

  it("renders the colour-match control with no pip lit, greyed rather than absent", () => {
    render(
      <ColourControl
        colors={[]}
        match="contains"
        onColorsChange={noop}
        onMatchChange={noop}
        wide
      />,
    );
    const group = screen.getByRole("radiogroup", { name: filterCopy.match.legend });
    expect(group).toHaveAttribute("aria-disabled", "true");
  });

  it("keeps the greyed control focusable", () => {
    render(
      <ColourControl colors={[]} match="exactly" onColorsChange={noop} onMatchChange={noop} wide />,
    );
    expect(screen.getByRole("radio", { name: filterCopy.match.exactly })).not.toHaveAttribute("disabled");
  });

  it("presses each 22px wide segment as 24px, past its border top and bottom only (WCAG 2.5.8)", () => {
    render(
      <ColourControl colors={[]} match="exactly" onColorsChange={noop} onMatchChange={noop} wide />,
    );
    for (const name of [filterCopy.match.any, filterCopy.match.exactly]) {
      const c = screen.getByRole("radio", { name }).className;
      expect(c).toContain("after:-inset-y-[2px]");
      expect(c).toContain("relative");
    }
  });

  it("draws the chosen Any/Exactly segment as the accent wash with an accent border", () => {
    render(
      <ColourControl colors={["b"]} match="exactly" onColorsChange={noop} onMatchChange={noop} wide />,
    );
    const c = screen.getByRole("radio", { name: filterCopy.match.exactly }).className;
    expect(c).toContain("bg-[color-mix(in_oklab,var(--accent)_16%,transparent)]");
    expect(c).toContain("border-[color:var(--accent)]");
    expect(c).not.toContain("--elevated");
  });

  it("remembers the mode while greyed, so re-lighting a pip restores it", () => {
    render(
      <ColourControl colors={[]} match="exactly" onColorsChange={noop} onMatchChange={noop} wide />,
    );
    expect(screen.getByRole("radio", { name: filterCopy.match.exactly })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("goes live once a pip is lit", () => {
    render(
      <ColourControl colors={["b"]} match="contains" onColorsChange={noop} onMatchChange={noop} wide />,
    );
    expect(screen.getByRole("radiogroup", { name: filterCopy.match.legend })).not.toHaveAttribute(
      "aria-disabled",
    );
  });

  // The explainer is gone at both widths. It only ever rendered while the mode
  // was greyed, so it appeared and vanished on the first pip tap and took the
  // sheet's height with it.
  it("carries no explainer at either width", () => {
    const { rerender } = render(
      <ColourControl colors={[]} match="contains" onColorsChange={noop} onMatchChange={noop} wide={false} />,
    );
    expect(screen.queryByText(/decides how the pips combine/)).not.toBeInTheDocument();
    rerender(
      <ColourControl colors={[]} match="contains" onColorsChange={noop} onMatchChange={noop} wide />,
    );
    expect(screen.queryByText(/decides how the pips combine/)).not.toBeInTheDocument();
  });

  it("does not mount two subtrees at one breakpoint", () => {
    render(
      <ColourControl colors={["b"]} match="contains" onColorsChange={noop} onMatchChange={noop} wide />,
    );
    expect(screen.getAllByRole("radiogroup", { name: filterCopy.match.legend })).toHaveLength(1);
  });

  it("leaves the modifier visible at every width unless a caller opts in", () => {
    const { container, rerender } = render(
      <ColourControl wide colors={["w"]} match="contains" onColorsChange={() => {}} onMatchChange={() => {}} />,
    );
    expect(container.innerHTML).not.toContain("data-set-shy-hides-narrow");
    rerender(
      <ColourControl wide colors={["w"]} match="contains" onColorsChange={() => {}} onMatchChange={() => {}} shyHidesMatch />,
    );
    expect(container.querySelectorAll("[data-set-shy-hides-narrow]")).toHaveLength(2);
    expect(container.querySelector('[role="radiogroup"]')!.hasAttribute("data-set-shy-hides-narrow")).toBe(true);
  });

  // H10, round 3: /collection's filter sheet already draws "Color identity" as the Group's own
  // heading around this control, so the control's matching compact caption would repeat it.
  it("drops its own colour caption when a caller already draws one, keeping the match legend", () => {
    render(
      <ColourControl colors={["w"]} match="contains" onColorsChange={noop} onMatchChange={noop}
        wide={false} hideColourCaption />,
    );
    expect(screen.queryByText(filterCopy.colour.legend)).toBeNull();
    expect(screen.getByText(filterCopy.match.legend)).toBeInTheDocument();
  });

  it("draws its own colour caption by default in the compact form", () => {
    render(
      <ColourControl colors={["w"]} match="contains" onColorsChange={noop} onMatchChange={noop} wide={false} />,
    );
    expect(screen.getByText(filterCopy.colour.legend)).toBeInTheDocument();
  });
});
