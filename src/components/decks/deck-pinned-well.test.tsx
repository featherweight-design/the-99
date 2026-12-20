import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { PinnedDeckWell, type PinnedWellValue } from "./deck-pinned-well";
import { DeckBarPanel } from "./group-toggle";
import { deckStatsCopy } from "../../lib/copy/deck-stats";
import { deckNotesCopy } from "../../lib/copy/deck-notes";
import { landOnTabSwitch } from "./reveal-tab";

vi.mock("./reveal-tab", async (orig) => ({ ...(await orig<typeof import("./reveal-tab")>()), landOnTabSwitch: vi.fn() }));

const base = { value: "shopping" as const, allCount: 42, shoppingCount: 8, notesCount: 0, onChange: () => {} };

// R4 D1: the deck's one All · Shopping · Stats · Notes switch lives in the tab bar.
describe("PinnedDeckWell", () => {
  it("draws All, Shopping, Stats and Notes as ONE tablist with one divider, and marks the selected segment", () => {
    const { container } = render(<PinnedDeckWell {...base} />);
    const groups = container.querySelectorAll("[data-pinned-toolbar-group]");
    expect(groups).toHaveLength(1);
    const group = groups[0] as HTMLElement;
    expect(group).toHaveAttribute("role", "tablist");
    const buttons = Array.from(group.querySelectorAll("button"));
    expect(buttons.map((b) => b.textContent)).toEqual([
      expect.stringMatching(/^All \d+$/),
      expect.stringMatching(/^Shopping \d+$/),
      deckStatsCopy.segment.stats,
      deckNotesCopy.head.segment,
    ]);
    // The divider sits between Shopping and Stats, inside the same container.
    const divider = group.querySelector("[data-switch-divider]") as HTMLElement;
    expect(group.children[2]).toBe(divider);
    expect(group.children[3]).toBe(buttons[2]);
    expect(buttons.map((b) => b.getAttribute("aria-selected"))).toEqual(["false", "true", "false", "false"]);
    // Shopping keeps its warm ink and the marker the receipt and the probes find it by.
    expect(buttons[1].style.getPropertyValue("--seg-ink")).toBe("var(--warning)");
    expect(buttons[1]).toHaveAttribute("data-shopping-filter");
  });

  it("reports a press on each segment", () => {
    const onChange = vi.fn();
    render(<PinnedDeckWell {...base} onChange={onChange} />);
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    expect(onChange).toHaveBeenLastCalledWith("stats");
    fireEvent.click(screen.getByRole("tab", { name: /^All/ }));
    expect(onChange).toHaveBeenLastCalledWith("all");
  });

  it("counts open notes only above zero, in the name and the badge", () => {
    const { rerender } = render(<PinnedDeckWell {...base} />);
    expect(screen.getByRole("tab", { name: deckNotesCopy.head.segmentAriaNone })).toBeInTheDocument();
    rerender(<PinnedDeckWell {...base} notesCount={3} />);
    expect(screen.getByRole("tab", { name: deckNotesCopy.head.segmentAria("3") })).toBeInTheDocument();
  });

  it("names the page's DeckBarPanel from the chosen tab", () => {
    render(
      <>
        <PinnedDeckWell {...base} value="all" />
        <DeckBarPanel value="all">list</DeckBarPanel>
      </>,
    );
    expect(screen.getByRole("tab", { name: /^All/ }).getAttribute("aria-controls")).toBe("deck-bar-panel-all");
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe("deck-bar-tab-all");
  });

  // Hugh, 2026-12-20: from part way down Your deck, Shopping, Stats and Notes opened mid-scroll.
  it("lands every switch to another body on the deck tab's top, and a press on the chosen one does nothing", () => {
    const land = vi.mocked(landOnTabSwitch);
    land.mockClear();
    function Harness() {
      const [value, setValue] = useState<PinnedWellValue>("all");
      return <PinnedDeckWell {...base} value={value} onChange={setValue} />;
    }
    render(<Harness />);
    fireEvent.click(screen.getByRole("tab", { name: /^All/ }));
    expect(land).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("tab", { name: /^Shopping/ }));
    expect(land).toHaveBeenCalledTimes(1);
    expect(land).toHaveBeenLastCalledWith("panel-deck");
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    expect(land).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("tab", { name: deckNotesCopy.head.segmentAriaNone }));
    expect(land).toHaveBeenCalledTimes(3);
    fireEvent.click(screen.getByRole("tab", { name: deckNotesCopy.head.segmentAriaNone }));
    expect(land).toHaveBeenCalledTimes(3);
    fireEvent.click(screen.getByRole("tab", { name: /^All/ }));
    expect(land).toHaveBeenCalledTimes(4);
  });
});
