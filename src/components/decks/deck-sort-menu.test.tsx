import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { DeckSortMenu } from "./deck-sort-menu";
import { DECK_SORT_LABELS, type DeckSort } from "../../lib/decks/sort";
import { refreshCopy } from "../../lib/copy/refresh";

function open(sort: DeckSort = "lastPlayed", arrange?: { label: string; count: number; onSelect: () => void }) {
  const onChange = vi.fn();
  render(<DeckSortMenu sort={sort} onChange={onChange} arrange={arrange} />);
  fireEvent.click(screen.getByRole("button", { name: /^Sort · / }));
  return { onChange, options: () => screen.getAllByRole("menuitemradio") };
}

describe("DeckSortMenu", () => {
  it("opens onto the order already in force, not the first row", () => {
    const { options } = open("newest");
    expect(options()[2]).toHaveFocus();
  });

  // `role="menu"` promises the ARIA menu keyboard model. Exactly one option is
  // tabbable at a time and the arrows move between them, or the roles are
  // making a promise the keyboard does not keep.
  it("moves between options on the arrows, and wraps", () => {
    const { options } = open();
    expect(options()[0]).toHaveFocus();
    fireEvent.keyDown(options()[0], { key: "ArrowDown" });
    expect(options()[1]).toHaveFocus();
    fireEvent.keyDown(options()[1], { key: "ArrowUp" });
    expect(options()[0]).toHaveFocus();
    fireEvent.keyDown(options()[0], { key: "ArrowUp" });
    expect(options()[4]).toHaveFocus();
  });

  it("jumps to either end on Home and End", () => {
    const { options } = open();
    fireEvent.keyDown(options()[0], { key: "End" });
    expect(options()[4]).toHaveFocus();
    fireEvent.keyDown(options()[4], { key: "Home" });
    expect(options()[0]).toHaveFocus();
  });

  it("keeps exactly one option tabbable", () => {
    const { options } = open();
    fireEvent.keyDown(options()[0], { key: "ArrowDown" });
    expect(options().map((o) => o.getAttribute("tabindex"))).toEqual(["-1", "0", "-1", "-1", "-1"]);
  });

  it("hands focus back to the trigger on a choice", () => {
    const { onChange, options } = open();
    fireEvent.click(options()[1]);
    expect(onChange).toHaveBeenCalledWith("name");
    expect(screen.getByRole("button", { name: /^Sort · / })).toHaveFocus();
  });

  it("lists Bracket after Newest and Custom last", () => {
    const { options } = open("custom");
    expect(options().map((o) => o.textContent)).toEqual([DECK_SORT_LABELS.lastPlayed, "Name", "Newest", "Bracket", "Custom"]);
    expect(options()[4]).toHaveAttribute("aria-checked", "true");
  });

  describe("the Bracket row (both directions on one row)", () => {
    it("draws the direction beside the check and reads it after a comma, in either direction", () => {
      const dir = refreshCopy.decks.sortBracketDirection;
      for (const [sort, words] of [["bracket", dir.desc], ["bracketAsc", dir.asc]] as const) {
        const { options } = open(sort);
        expect(options()[3]).toHaveAttribute("aria-checked", "true");
        expect(options()[3]).toHaveTextContent(`Bracket, ${words}`);
        // The menu opens onto the Bracket row for either value.
        expect(options()[3]).toHaveFocus();
        expect(screen.getByRole("button", { name: `Sort · Bracket · ${words}` })).toBeInTheDocument();
        document.body.innerHTML = "";
      }
    });

    it("picks Highest first from another order", () => {
      const { options, onChange } = open("name");
      expect(options()[3]).toHaveTextContent(/^Bracket$/);
      fireEvent.click(options()[3]);
      expect(onChange).toHaveBeenCalledWith("bracket");
    });

    it("flips the direction when the chosen Bracket row is pressed again", () => {
      const first = open("bracket");
      fireEvent.click(first.options()[3]);
      expect(first.onChange).toHaveBeenCalledWith("bracketAsc");
      document.body.innerHTML = "";
      const second = open("bracketAsc");
      fireEvent.click(second.options()[3]);
      expect(second.onChange).toHaveBeenCalledWith("bracket");
    });

    it("keeps a row with no direction as it is when pressed again", () => {
      const { options, onChange } = open("name");
      fireEvent.click(options()[1]);
      expect(onChange).toHaveBeenCalledWith("name");
    });
  });

  describe("the Arrange row", () => {
    it("is absent unless a caller passes one", () => {
      open();
      expect(screen.queryByRole("menuitem")).toBeNull();
    });

    it("is a menuitem past the options, with the count, and runs its action", () => {
      const onSelect = vi.fn();
      open("name", { label: "Fixture arrange label", count: 5, onSelect });
      const row = screen.getByRole("menuitem", { name: /Fixture arrange label/ });
      expect(row).toHaveTextContent("5");
      expect(row).not.toHaveAttribute("aria-checked");
      fireEvent.click(row);
      expect(onSelect).toHaveBeenCalledOnce();
      expect(screen.queryByRole("menu")).toBeNull();
    });

    it("joins the roving focus as the last stop", () => {
      const { options } = open("custom", { label: "Fixture arrange label", count: 5, onSelect: vi.fn() });
      fireEvent.keyDown(options()[4], { key: "ArrowDown" });
      expect(screen.getByRole("menuitem")).toHaveFocus();
      fireEvent.keyDown(screen.getByRole("menuitem"), { key: "ArrowDown" });
      expect(options()[0]).toHaveFocus();
    });
  });
});
