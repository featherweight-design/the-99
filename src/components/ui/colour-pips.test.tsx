import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ColourPips } from "./colour-pips";

describe("ColourPips", () => {
  it("draws six pips, WUBRG then Colorless", () => {
    render(<ColourPips value={[]} onToggle={() => {}} form="wide" />);
    const pips = screen.getAllByRole("switch");
    expect(pips).toHaveLength(6);
    expect(pips.map((p) => p.getAttribute("aria-label"))).toEqual([
      "White", "Blue", "Black", "Red", "Green", "Colorless",
    ]);
  });

  it("emits canonical uppercase whatever case it was given", () => {
    const onToggle = vi.fn();
    render(<ColourPips value={["g"]} onToggle={onToggle} form="wide" />);
    fireEvent.click(screen.getByRole("switch", { name: "Green" }));
    expect(onToggle).toHaveBeenCalledWith("G");
  });

  it("presses Colorless as C and lights it from a lowercase value", () => {
    const onToggle = vi.fn();
    render(<ColourPips value={["c"]} onToggle={onToggle} form="wide" />);
    const pip = screen.getByRole("switch", { name: "Colorless" });
    expect(pip.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(pip);
    expect(onToggle).toHaveBeenCalledWith("C");
  });

  it("names the colour, never the hue letter", () => {
    // `color-pip.tsx` shipped `Filter by B`, which reads as a letter.
    render(<ColourPips value={[]} onToggle={() => {}} form="wide" />);
    expect(screen.queryByLabelText(/filter by [wubrg]$/i)).toBeNull();
  });

  it("leaves the lit state to aria-checked rather than saying it twice", () => {
    // The handoff specified `Blue, on` when lit. A `role="switch"` already
    // announces `aria-checked`, so that read "Blue, on … on" while an unlit pip
    // relied on the ARIA state alone.
    render(<ColourPips value={["u"]} onToggle={() => {}} form="wide" />);
    expect(screen.getByRole("switch", { name: "Blue" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("switch", { name: "White" })).toHaveAttribute("aria-checked", "false");
    expect(screen.queryByRole("switch", { name: /, on$/ })).toBeNull();
  });

  it("carries no opacity on either state — decision 7, and the shipped defect", () => {
    // The rack dimmed unlit pips to 0.34 and collection to 0.40, flooring at
    // 1.37:1 and 1.49:1 against their own grounds. Both fail the 3:1 non-text
    // floor. Nothing here may reintroduce a dimmed state.
    const { container } = render(<ColourPips value={["r"]} onToggle={() => {}} form="wide" />);
    for (const pip of container.querySelectorAll("button")) {
      expect(pip.className).not.toMatch(/opacity/);
      expect(pip.getAttribute("style") ?? "").not.toMatch(/opacity/);
    }
  });

  it("lights with a 2px accent ring held 2px off the pip, plus a tick, and no opacity", () => {
    render(<ColourPips value={["g"]} onToggle={() => {}} form="wide" />);
    const green = screen.getByRole("switch", { name: "Green" });
    expect(green.className).toContain("before:-inset-[4px]");
    expect(green.className).toContain("before:border-2");
    expect(green.className).not.toContain("shadow-[0_0_0_2px_var(--accent)]");
    expect(green.querySelector("span[aria-hidden]")?.textContent).toBe("✓");
    // An unlit pip carries neither the ring nor the tick.
    const white = screen.getByRole("switch", { name: "White" });
    expect(white.className).not.toContain("before:-inset-[4px]");
    expect(white.querySelector("span")).toBeNull();
  });

  it("sizes the tick 11px on the wide form and 17px on the sheet", () => {
    const { rerender } = render(<ColourPips value={["g"]} onToggle={() => {}} form="wide" />);
    expect(screen.getByRole("switch", { name: "Green" }).querySelector("span")?.className).toContain("size-[11px]");
    rerender(<ColourPips value={["g"]} onToggle={() => {}} form="sheet" />);
    expect(screen.getByRole("switch", { name: "Green" }).querySelector("span")?.className).toContain("size-[17px]");
  });

  it("spaces the wide form 10px apart, as the sheet form is", () => {
    render(<ColourPips value={[]} onToggle={() => {}} form="wide" />);
    expect(screen.getByRole("group").className).toContain("gap-[10px]");
  });

  it("gives the phone a real 44px target and the desktop 22px", () => {
    const { rerender } = render(<ColourPips value={[]} onToggle={() => {}} form="wide" />);
    expect(screen.getAllByRole("switch")[0].style.width).toBe("22px");
    rerender(<ColourPips value={[]} onToggle={() => {}} form="sheet" />);
    expect(screen.getAllByRole("switch")[0].style.width).toBe("44px");
  });

  it("presses the desktop's 22px pip as 28px, a 3px inset, 4px clear of the next hit across the 10px gap (WCAG 2.5.8)", () => {
    const { rerender } = render(<ColourPips value={[]} onToggle={() => {}} form="wide" />);
    expect(screen.getAllByRole("switch").every((p) => p.className.includes("after:-inset-[3px]") && p.className.includes("relative"))).toBe(true);
    rerender(<ColourPips value={[]} onToggle={() => {}} form="sheet" />);
    expect(screen.getAllByRole("switch").some((p) => p.className.includes("after:-inset-[3px]"))).toBe(false);
  });

  it("never shrinks below its promised size in a compressed row", () => {
    // The pips are flex items in a control row that is allowed to compress.
    // Default `flex-shrink: 1` would take the phone form under its 44px target.
    render(<ColourPips value={[]} onToggle={() => {}} form="sheet" />);
    for (const pip of screen.getAllByRole("switch")) {
      expect(pip.className).toContain("shrink-0");
    }
  });

  it("toggles by hue code", () => {
    const onToggle = vi.fn();
    render(<ColourPips value={[]} onToggle={onToggle} form="wide" />);
    fireEvent.click(screen.getByRole("switch", { name: "Black" }));
    // Uppercase is canonical: /decks and /collection both store colour that
    // way, so emitting "b" against a stored "B" would append a duplicate
    // instead of removing the selection.
    expect(onToggle).toHaveBeenCalledWith("B");
  });

  it("reads a lowercase value too, so the commander rack can mount it unchanged", () => {
    // Asserting existence alone would pass with the normalisation removed —
    // the pips render either way. The lit state is what depends on it.
    render(<ColourPips value={["w", "r"]} onToggle={() => {}} form="wide" />);
    expect(screen.getByRole("switch", { name: "White" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("switch", { name: "Red" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("switch", { name: "Blue" })).toHaveAttribute("aria-checked", "false");
  });
});

describe("chassisCopy.colour", () => {
  it("singularises the exact-colour chip", async () => {
    const { chassisCopy } = await import("../../lib/copy/filter-chassis");
    // `Exactly` can be on with one pip lit, so this branch reaches count 1 —
    // unlike `collapsed`, which only ever draws past one.
    expect(chassisCopy.colour.collapsedExactly(1)).toBe("Exactly 1 color");
    expect(chassisCopy.colour.collapsedExactly(3)).toBe("Exactly 3 colors");
  });

  it("refuses a hue no surviving card carries, and says why", () => {
    // `collection/color-filter.ts` states the contract: a colour with no
    // matches stays listed and disabled. The row it replaces dropped nothing,
    // because the vocabulary is fixed and losing one pip would move the rest.
    const onToggle = vi.fn();
    render(<ColourPips form="wide" value={[]} onToggle={onToggle} unavailable={["B"]} />);
    const black = screen.getByRole("switch", { name: "Black, no matches" });
    expect(black).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(black);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("keeps a lit hue interactive even with nothing left to match", () => {
    // Otherwise the filter that emptied the list is the one filter the reader
    // cannot turn off.
    const onToggle = vi.fn();
    render(<ColourPips form="wide" value={["B"]} onToggle={onToggle} unavailable={["B"]} />);
    const black = screen.getByRole("switch", { name: "Black" });
    expect(black).not.toHaveAttribute("aria-disabled");
    fireEvent.click(black);
    expect(onToggle).toHaveBeenCalledWith("B");
  });


  it("steps the sheet form to 40px pips at 8px gaps under 390px, only when asked", () => {
    const { rerender } = render(<ColourPips value={[]} onToggle={() => {}} form="sheet" narrowStep />);
    for (const pip of screen.getAllByRole("switch")) {
      expect(pip.className).toContain("size-[44px]");
      expect(pip.className).toContain("max-[389px]:size-[40px]");
      expect(pip.style.width).toBe("");
    }
    expect(screen.getByRole("group").className).toContain("gap-[10px] max-[389px]:gap-[8px]");
    rerender(<ColourPips value={[]} onToggle={() => {}} form="sheet" />);
    expect(screen.getAllByRole("switch")[0].style.width).toBe("44px");
    expect(screen.getByRole("group").className).not.toContain("max-[389px]");
    rerender(<ColourPips value={[]} onToggle={() => {}} form="wide" narrowStep />);
    expect(screen.getAllByRole("switch")[0].style.width).toBe("22px");
  });

  it("draws a coarse pointer's 44px slot per pip, with no gap, only when asked", () => {
    const { rerender } = render(<ColourPips value={[]} onToggle={() => {}} form="wide" touchSlots />);
    const slotted = screen.getAllByRole("switch");
    expect(slotted.every((p) => p.className.includes("pointer-coarse:mx-[11px]") && p.className.includes("pointer-coarse:after:w-[max(44px,100%)]"))).toBe(true);
    expect(screen.getByRole("group").className).toContain("pointer-coarse:gap-0");
    rerender(<ColourPips value={[]} onToggle={() => {}} form="wide" />);
    expect(screen.getAllByRole("switch").some((p) => p.className.includes("pointer-coarse"))).toBe(false);
  });

  it("draws the busy edge under the pip the list is still answering, and only that one (K1)", () => {
    const onToggle = vi.fn();
    const { container } = render(<ColourPips value={["R"]} busy="r" onToggle={onToggle} form="sheet" />);
    const red = screen.getByRole("switch", { name: "Red" });
    expect(red).toHaveAttribute("aria-busy", "true");
    expect(red.querySelector("[data-busy-edge]")).not.toBeNull();
    expect(container.querySelectorAll("[data-busy-edge]")).toHaveLength(1);
    // Waiting is never a dim, and the pip stays pressable: a second press simply asks again.
    expect(red.className).not.toMatch(/opacity/);
    fireEvent.click(red);
    expect(onToggle).toHaveBeenCalledWith("R");
  });
});
