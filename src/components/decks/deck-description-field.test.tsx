import { fireEvent, render as rtlRender, type RenderOptions, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

const search = vi.hoisted(() => vi.fn(async (surface: string, query: string) => {
  void surface; void query;
  return [{ oracleId: "c0ffee00-0000-4000-8000-000000000001", name: "Sol Ring", typeLine: "Artifact", imageUri: null, commanderLegal: true, flavorName: null }];
}));
vi.mock("../../app/cards/tag-actions", () => ({ searchTagCards: search }));

import { DeckDescriptionField } from "./deck-description-field";
import { searchDescriptionCards } from "../cards/description-tag-search";
import { DeckRowWiringProvider, type DeckRowWiring } from "./deck-row-wiring";
import { TAG_A_CARD_WORDS } from "../../lib/copy/card-tags";
import { deckDescriptionCopy } from "../../lib/copy/deck-description";

// The description box's `[[` lookup comes through the deck wiring, as the builder shell mounts it: only that member is real here.
const wiring = { searchDescriptionCards } as unknown as DeckRowWiring;
const render = (ui: React.ReactElement, options?: Omit<RenderOptions, "wrapper">) =>
  rtlRender(ui, { wrapper: ({ children }) => <DeckRowWiringProvider value={wiring}>{children}</DeckRowWiringProvider>, ...options });

describe("DeckDescriptionField (STATES-deck-description.md §1)", () => {
  it("always draws the counter, at 0 / 240 when empty", () => {
    render(<DeckDescriptionField value="" onChange={() => {}} onBlur={() => {}} saving={false} refused={null} />);
    expect(screen.getByText("0 / 240")).toBeInTheDocument();
  });

  it("draws the counter in the frame's foot, warning from 220 and danger past 240", () => {
    const { rerender } = render(<DeckDescriptionField value={"a".repeat(219)} onChange={() => {}} onBlur={() => {}} saving={false} refused={null} />);
    expect(screen.getByText("219 / 240").closest("[data-framed-box]")).not.toBeNull();
    expect(screen.getByText("219 / 240")).toHaveStyle({ color: "var(--fg-faint)" });
    rerender(<DeckDescriptionField value={"a".repeat(220)} onChange={() => {}} onBlur={() => {}} saving={false} refused={null} />);
    expect(screen.getByText("220 / 240")).toHaveStyle({ color: "var(--warning)" });
  });

  it("keeps a 72 floor, and draws the danger frame when the value is past the cap", () => {
    const { rerender } = render(<DeckDescriptionField value="" onChange={() => {}} onBlur={() => {}} saving={false} refused={null} />);
    expect(screen.getByRole("combobox").style.minHeight).toBe("72px");
    const frame = () => screen.getByRole("combobox").closest("[data-framed-box]")!;
    expect(frame().className).not.toContain("border-[color:var(--danger)]");
    rerender(<DeckDescriptionField value={"a".repeat(241)} onChange={() => {}} onBlur={() => {}} saving={false} refused={null} />);
    expect(frame().className).toContain("border-[color:var(--danger)]");
  });

  it("grows with its words past the two-row floor (Tag-Places a)", () => {
    const tall = vi.spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get").mockReturnValue(86);
    render(<DeckDescriptionField value={"A deck built to flip the commander into his transformed state, by utilizing fire, water, earth, and air bending."} onChange={() => {}} onBlur={() => {}} saving={false} refused={null} />);
    expect(screen.getByRole("combobox").style.height).toBe("86px");
    expect(screen.getByRole("combobox").className.split(/\s+/)).toContain("overflow-hidden");
    tall.mockRestore();
  });

  // Round 5: an `aria-label` here used to override the visible `<label htmlFor>` with
  // different words ("Deck description" vs. "Describe your deck"), so a voice-control user
  // reading the label on screen could not target the field by it.
  it("takes its accessible name from the visible label, not a hidden override", () => {
    render(<DeckDescriptionField value="" onChange={() => {}} onBlur={() => {}} saving={false} refused={null} />);
    // `getByLabelText` alone does not catch this: it matches ANY association strategy
    // (an aria-label included), so the real test is the ARIA accessible-name computation,
    // which prefers aria-label over an associated <label> when both are present.
    expect(screen.getByRole("combobox")).toHaveAccessibleName(deckDescriptionCopy.description.label);
  });

  it("counts what is typed and calls onChange", () => {
    const onChange = vi.fn();
    render(<DeckDescriptionField value="" onChange={onChange} onBlur={() => {}} saving={false} refused={null} />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "Grind it out." } });
    expect(onChange).toHaveBeenCalledWith("Grind it out.");
  });

  it("refuses a change past the 240 cap", () => {
    const onChange = vi.fn();
    render(<DeckDescriptionField value="" onChange={onChange} onBlur={() => {}} saving={false} refused={null} />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "a".repeat(241) } });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("saves on blur", () => {
    const onBlur = vi.fn();
    render(<DeckDescriptionField value="x" onChange={() => {}} onBlur={onBlur} saving={false} refused={null} />);
    fireEvent.blur(screen.getByRole("combobox"));
    expect(onBlur).toHaveBeenCalledOnce();
  });

  it("draws the refusal when the save failed", () => {
    render(<DeckDescriptionField value="x" onChange={() => {}} onBlur={() => {}} saving={false} refused="That did not save. Try again." />);
    expect(screen.getByText("That did not save. Try again.")).toBeInTheDocument();
  });

  describe("card tags", () => {
    const ID = "c0ffee00-0000-4000-8000-000000000001";
    function Owner({ start, onBody }: { start: string; onBody: (b: string) => void }) {
      const [value, setValue] = useState(start);
      return <DeckDescriptionField value={value} onChange={(b) => { onBody(b); setValue(b); }} onBlur={() => {}} saving={false} refused={null} />;
    }

    it("looks a typed [[ up as the description surface, and a pick sends the stored tag up as the body", async () => {
      const seen = vi.fn();
      render(<Owner start="Fast mana, " onBody={seen} />);
      fireEvent.change(screen.getByRole("combobox"), { target: { value: "Fast mana, [[Sol" } });
      const option = await screen.findByRole("option", { name: /Sol Ring/ });
      expect(search).toHaveBeenCalledWith("description", "Sol");
      fireEvent.mouseDown(option);
      expect(seen).toHaveBeenLastCalledWith(`Fast mana, [[${ID}|Sol Ring]] `);
    });

    it("counts a stored tag as the name it draws, not the id it carries", () => {
      render(<DeckDescriptionField value={`tutor for [[${ID}|Sol Ring]]`} onChange={() => {}} onBlur={() => {}} saving={false} refused={null} />);
      expect(screen.getByText("18 / 240")).toBeInTheDocument();
      expect((screen.getByRole("combobox") as HTMLTextAreaElement).value).not.toContain(ID);
    });

    // The field is read-only while its save is out; a list left open would still take a pick and change what was saved.
    it("draws no tag list while its save is out", async () => {
      const { rerender } = render(<DeckDescriptionField value="" onChange={() => {}} onBlur={() => {}} saving={false} refused={null} />);
      fireEvent.change(screen.getByRole("combobox"), { target: { value: "Rocks: [[Sol" } });
      await screen.findByRole("option", { name: /Sol Ring/ });
      rerender(<DeckDescriptionField value="" onChange={() => {}} onBlur={() => {}} saving refused={null} />);
      expect(screen.queryByRole("listbox")).toBeNull();
    });

    it("closes its own list on Escape, and never the sheet it stands in", async () => {
      const sheet = vi.fn();
      const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") sheet(); };
      window.addEventListener("keydown", onKey);
      const Held = () => { const [v, set] = useState(""); return <DeckDescriptionField value={v} onChange={set} onBlur={() => {}} saving={false} refused={null} inBox />; };
      const { container } = render(<Held />);
      fireEvent.change(screen.getByRole("combobox"), { target: { value: "Rocks: [[Sol" } });
      await screen.findByRole("option", { name: /Sol Ring/ });
      // In the sheet's own tree: a list on the body would be inert under it.
      expect(container.contains(screen.getByRole("listbox"))).toBe(true);
      fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
      expect(screen.queryByRole("listbox")).toBeNull();
      expect(sheet).not.toHaveBeenCalled();
      fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
      expect(sheet).toHaveBeenCalledTimes(1);
      window.removeEventListener("keydown", onKey);
    });

    it("changes nothing from the [[ ]] button or typing while its save is out", () => {
      const onChange = vi.fn();
      render(<DeckDescriptionField value="Keep" onChange={onChange} onBlur={() => {}} saving refused={null} />);
      fireEvent.click(screen.getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria }));
      fireEvent.change(screen.getByRole("combobox"), { target: { value: "Keep more" } });
      expect(onChange).not.toHaveBeenCalled();
    });

    it("draws the [[ ]] key and its words in the frame's foot, and the card-tags tip beside the label", () => {
      render(<DeckDescriptionField value="" onChange={() => {}} onBlur={() => {}} saving={false} refused={null} />);
      const frame = screen.getByRole("combobox").closest("[data-framed-box]")!;
      expect(frame.contains(screen.getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria }))).toBe(true);
      expect(frame.contains(screen.getByText(TAG_A_CARD_WORDS))).toBe(true);
      const tip = screen.getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.infoAria });
      expect(frame.contains(tip)).toBe(false);
      expect(document.querySelector('label[for="deck-description-field"]')!.parentElement!.contains(tip)).toBe(true);
    });

    it("does not blur the pair when the key is pressed", () => {
      render(<DeckDescriptionField value="" onChange={() => {}} onBlur={() => {}} saving={false} refused={null} />);
      expect(fireEvent.mouseDown(screen.getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria }))).toBe(false);
    });
  });
});
