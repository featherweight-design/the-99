import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SearchField, TextField } from "./text-field";
import { searchFieldCopy } from "../../lib/copy/search-field";

describe("TextField", () => {
  it("merges a caller className rather than letting it replace the chrome", () => {
    render(<TextField aria-label="Name" className="p-[12px_14px]" />);
    const el = screen.getByLabelText("Name");
    expect(el.className).toContain("p-[12px_14px]");
    expect(el.className).toContain("bg-[color:var(--surface-sunken)]");
  });

  // The border is three longhand utilities precisely so this can happen. As a
  // [border:…] shorthand it outranked the caller and three fields silently lost
  // the color their design table specifies.
  it("lets a caller override the border color", () => {
    render(<TextField aria-label="Name" className="border-[color:var(--danger)]" />);
    const el = screen.getByLabelText("Name");
    expect(el.className).toContain("border-[color:var(--danger)]");
    expect(el.className).not.toContain("border-[color:var(--border-strong)]");
  });

  it("drops a style smuggled in past the type ban", () => {
    const props = { style: { border: "1px solid red" } } as Record<string, unknown>;
    render(<TextField aria-label="Name" {...props} />);
    expect(screen.getByLabelText("Name").getAttribute("style")).toBeNull();
  });

  it("keeps the default border color when the caller overrides only at a breakpoint", () => {
    render(<TextField aria-label="Name" className="md:border-[color:var(--accent)]" />);
    const el = screen.getByLabelText("Name");
    expect(el.className).toContain("border-[color:var(--border-strong)]");
    expect(el.className).toContain("md:border-[color:var(--accent)]");
  });
});

describe("SearchField", () => {
  it("keeps a phone's keyboard from correcting names, and labels its Enter key Search", () => {
    render(<SearchField aria-label="Search" />);
    const el = screen.getByLabelText("Search");
    expect(el).toHaveAttribute("autocorrect", "off");
    expect(el).toHaveAttribute("autocapitalize", "none");
    expect(el).toHaveAttribute("spellcheck", "false");
    expect(el).toHaveAttribute("enterkeyhint", "search");
  });

  it("lets a field whose Enter presses a row name the key itself", () => {
    render(<SearchField aria-label="Search" enterKeyHint="go" />);
    expect(screen.getByLabelText("Search")).toHaveAttribute("enterkeyhint", "go");
  });

  describe("the Search key", () => {
    const touch = (on: boolean) =>
      vi.stubGlobal("matchMedia", (q: string) => ({ matches: on && q === "(hover: none)", addEventListener: () => {}, removeEventListener: () => {} }));
    afterEach(() => vi.unstubAllGlobals());
    const press = (props: Partial<React.ComponentProps<typeof SearchField>> = {}) => {
      render(<SearchField aria-label="Search" {...props} />);
      const el = screen.getByLabelText("Search");
      el.focus();
      fireEvent.keyDown(el, { key: "Enter" });
      return el;
    };

    it("puts a phone's keyboard away", () => {
      touch(true);
      expect(press()).not.toHaveFocus();
    });

    it("keeps the field where Enter pressed a row", () => {
      touch(true);
      const onKeyDown = vi.fn((e: React.KeyboardEvent) => e.preventDefault());
      expect(press({ onKeyDown })).toHaveFocus();
      expect(onKeyDown).toHaveBeenCalledOnce();
    });

    it("keeps the field beside a mouse", () => {
      touch(false);
      expect(press()).toHaveFocus();
    });
  });

  // A div wrapper makes the icon and the box's padding dead space: the field
  // looks clickable across its whole width but only the input focuses.
  it("wraps the input in a label so the icon and chrome focus it", () => {
    render(<SearchField aria-label="Fixture search" />);
    const input = screen.getByLabelText("Fixture search");
    expect(input.closest("label")).not.toBeNull();
  });

  // `??` read a deliberate `null` as an absent prop and put the magnifier back.
  it("renders no leading element when the caller asks for none", () => {
    const { container } = render(<SearchField aria-label="Fixture search" leading={null} />);
    expect(container.textContent).not.toContain("⌕");
  });

  it("renders the trailing slot inside the box", () => {
    render(<SearchField aria-label="Fixture search" trailing={<button type="button">Clear</button>} />);
    const input = screen.getByLabelText("Fixture search");
    const clear = screen.getByRole("button", { name: "Clear" });
    expect(input.closest("label")?.contains(clear)).toBe(true);
  });

  it("drops a style smuggled in past the type ban", () => {
    const props = { style: { background: "red" } } as Record<string, unknown>;
    render(<SearchField aria-label="Fixture search" {...props} />);
    expect(screen.getByLabelText("Fixture search").getAttribute("style")).toBeNull();
  });

  // The caller styles the box, not the input — a className meant for the input
  // must not end up on the container and vice versa.
  it("routes containerClassName to the box and className to the input", () => {
    render(
      <SearchField
        aria-label="Fixture search"
        containerClassName="p-[11px_13px]"
        className="text-[15px]"
      />,
    );
    const input = screen.getByLabelText("Fixture search");
    expect(input.className).toContain("text-[15px]");
    expect(input.className).not.toContain("p-[11px_13px]");
    expect(input.closest("label")?.className).toContain("p-[11px_13px]");
  });
});

// One clear for every search field (Hugh, 2026-10-13): one tap empties the field and the field keeps focus,
// whether or not the tap's mousedown would have blurred it.
function Controlled({ initial = "", onClear = () => {} }: { initial?: string; onClear?: () => void }) {
  const [q, setQ] = useState(initial);
  return (
    <SearchField
      aria-label="Search"
      value={q}
      onChange={(e) => setQ(e.target.value)}
      onClear={() => { onClear(); setQ(""); }}
    />
  );
}

describe("SearchField's clear", () => {
  it("empties the field in one tap, refuses the mousedown, and leaves focus in the field", () => {
    const onClear = vi.fn();
    render(<Controlled initial="gishath" onClear={onClear} />);
    const input = screen.getByLabelText("Search") as HTMLInputElement;
    const clear = screen.getByRole("button", { name: searchFieldCopy.clear });
    expect(fireEvent.mouseDown(clear)).toBe(false);
    fireEvent.click(clear);
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(input.value).toBe("");
    expect(document.activeElement).toBe(input);
  });

  it("stays mounted but hidden and out of the accessibility tree while the field is empty", () => {
    const { container } = render(<Controlled />);
    expect(screen.queryByRole("button", { name: searchFieldCopy.clear })).toBeNull();
    const hidden = container.querySelector("button")!;
    expect(hidden.style.visibility).toBe("hidden");
    expect(hidden.tabIndex).toBe(-1);
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "a" } });
    expect(container.querySelector("button")!.style.visibility).toBe("visible");
    expect(screen.getByRole("button", { name: searchFieldCopy.clear })).toBeTruthy();
  });

  it("offers the clear for spaces too, so a reader can always empty the box", () => {
    render(<Controlled initial="   " />);
    expect(screen.getByRole("button", { name: searchFieldCopy.clear })).toBeTruthy();
  });

  it("puts the clear after a caller's trailing element", () => {
    const { container } = render(
      <SearchField aria-label="Search" value="x" onChange={() => {}} onClear={() => {}} trailing={<span data-count>3</span>} />,
    );
    const kids = [...container.querySelector("label")!.children].map((c) => (c.hasAttribute("data-count") ? "count" : c.tagName.toLowerCase()));
    expect(kids.slice(-2)).toEqual(["count", "button"]);
  });

  it("does not clear a field the caller has disabled", () => {
    const onClear = vi.fn();
    render(<SearchField aria-label="Search" value="x" disabled onChange={() => {}} onClear={onClear} />);
    const clear = screen.getByRole("button", { name: searchFieldCopy.clear }) as HTMLButtonElement;
    expect(clear.disabled).toBe(true);
    expect(clear.tabIndex).toBe(-1);
    fireEvent.click(clear);
    expect(onClear).not.toHaveBeenCalled();
  });

  it("draws no clear for a field that gives no onClear", () => {
    const { container } = render(<SearchField aria-label="Search" value="x" onChange={() => {}} />);
    expect(container.querySelector("button")).toBeNull();
  });

  it("keeps a callback ref attached across re-renders, and runs its cleanup on unmount", () => {
    const cleanup = vi.fn();
    const ref = vi.fn(() => cleanup);
    const { rerender, unmount } = render(<SearchField aria-label="Search" value="" onChange={() => {}} ref={ref} />);
    rerender(<SearchField aria-label="Search" value="a" onChange={() => {}} ref={ref} />);
    rerender(<SearchField aria-label="Search" value="ab" onChange={() => {}} ref={ref} />);
    expect(ref).toHaveBeenCalledTimes(1);
    expect(cleanup).not.toHaveBeenCalled();
    unmount();
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it("still hands the caller's ref the input", () => {
    const ref = { current: null as HTMLInputElement | null };
    render(<SearchField aria-label="Search" value="" onChange={() => {}} onClear={() => {}} ref={ref} />);
    expect(ref.current).toBe(screen.getByLabelText("Search"));
  });
});
