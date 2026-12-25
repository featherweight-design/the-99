// The overview check's *See which →* in the credit note's slot (deck notices HANDOFF §6). The note
// is the press's `aria-describedby` target, so the description must read the note's words alone
// and never the control after them; and a blocked press (F13) draws neither.
import { act, fireEvent, render as rtlRender, type RenderOptions, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../app/cards/tag-actions", () => ({
  searchTagCards: async () => [{ oracleId: "c0ffee00-0000-4000-8000-000000000001", name: "Sol Ring", typeLine: "Artifact", imageUri: null, commanderLegal: true, flavorName: null }],
}));

import { AnalysisEmpty } from "./analysis-empty";
import { searchDescriptionCards } from "../cards/description-tag-search";
import { DeckRowWiringProvider, type DeckRowWiring } from "./deck-row-wiring";
import { deckDescriptionCopy } from "../../lib/copy/deck-description";
import { howDeckWinsCopy } from "../../lib/copy/how-deck-wins";
import { deckNoticesCopy } from "../../lib/copy/notices";

// The description box's `[[` lookup comes through the deck wiring, as the builder shell mounts it: only that member is real here.
const wiring = { searchDescriptionCards } as unknown as DeckRowWiring;
const render = (ui: React.ReactElement, options?: Omit<RenderOptions, "wrapper">) =>
  rtlRender(ui, { wrapper: ({ children }) => <DeckRowWiringProvider value={wiring}>{children}</DeckRowWiringProvider>, ...options });

const NOTE = deckNoticesCopy.check.note;

describe("AnalysisEmpty's check note", () => {
  it("describes the press by the note's text alone, and See which opens Notices", () => {
    const onSee = vi.fn();
    render(<AnalysisEmpty phase="idle" onRequest={() => {}} note={NOTE} see={{ label: deckNoticesCopy.check.seeWhich, onPress: onSee }} />);
    const press = screen.getByRole("button", { name: "Analyze" });
    const id = press.getAttribute("aria-describedby");
    expect(id).toBeTruthy();
    expect(document.getElementById(id!)?.textContent).toBe(NOTE);
    fireEvent.click(screen.getByRole("button", { name: /See which/ }));
    expect(onSee).toHaveBeenCalledOnce();
  });

  it("draws no note and no See which over a blocked press (F13)", () => {
    render(<AnalysisEmpty phase="idle" onRequest={() => {}} blocked="Add 3 cards to analyze this deck." note={NOTE} see={{ label: deckNoticesCopy.check.seeWhich, onPress: () => {} }} />);
    expect(screen.queryByTestId("press-note")).toBeNull();
    expect(screen.queryByRole("button", { name: /See which/ })).toBeNull();
  });
});

// THE NOTE'S FRAME IS RESERVED WHILE ITS READ IS OUT (Hugh, 2026-10-15): the note landing moved the
// Tuning hub under the block 56px at 1300 and 35px at 390. jsdom computes no layout, so this pins the
// reservation's two halves: the frame is drawn, with its height class, before the note arrives, and it
// is the SAME element the note's words land in. `probe:overview-hold` measures the hub in a browser.
describe("AnalysisEmpty's credit note frame", () => {
  const CREDIT = "Also writes the overview, using a credit. 4 of 5 left · reset at 3:45 PM.";

  it("holds the note's frame, at two of its lines, before the note arrives, and the note lands in it", () => {
    const { rerender } = render(<AnalysisEmpty phase="idle" onRequest={() => {}} notePending />);
    const slot = screen.getByTestId("press-note-slot");
    expect(slot.className).toContain("min-h-[2lh]");
    // Its width too, from md up: an empty frame with none fit beside Analyze where the note wraps (#1844).
    expect(slot.className).toContain("md:w-[340px]");
    expect(slot.getAttribute("aria-hidden")).toBe("true");
    expect(slot.textContent).toBe("");
    // The row already takes the with-note layout: the opener on its own line under the pair.
    expect(slot.nextElementSibling?.className).toContain("md:basis-full");
    expect(screen.getByRole("button", { name: "Analyze" }).getAttribute("aria-describedby")).toBeNull();

    rerender(<AnalysisEmpty phase="idle" onRequest={() => {}} note={CREDIT} />);
    const note = screen.getByTestId("press-note");
    expect(note).toBe(slot);
    expect(note.className).toContain("min-h-[2lh]");
    expect(note.className).toContain("md:w-[340px]");
    expect(note.hasAttribute("aria-hidden")).toBe(false);
    expect(note.textContent).toBe(CREDIT);
    expect(note.nextElementSibling?.className).toContain("md:basis-full");
  });

  it("takes the frame away when the read settles with no note (2a), and draws none over a blocked press", () => {
    const { rerender } = render(<AnalysisEmpty phase="idle" onRequest={() => {}} notePending />);
    rerender(<AnalysisEmpty phase="idle" onRequest={() => {}} />);
    expect(screen.queryByTestId("press-note-slot")).toBeNull();
    expect(screen.queryByTestId("press-note")).toBeNull();
    rerender(<AnalysisEmpty phase="idle" onRequest={() => {}} blocked="Add 3 cards to analyze this deck." notePending />);
    expect(screen.queryByTestId("press-note-slot")).toBeNull();
  });
});

describe("AnalysisEmpty's description field (H35, STATES §1)", () => {
  // Round 6: giving this span `role="status"` unconditionally planted a second, always-present
  // status region beside `AnalysisPanel`'s own (for the reading-settled announcement) on every
  // render, not only the one right after a description save — breaking any caller that queries
  // by role rather than by this component's own `screen` instance.
  it("carries no status role until there is something to announce", () => {
    render(<AnalysisEmpty phase="loading" onRequest={() => {}} description={null} />);
    expect(screen.queryByRole("status")).toBeNull();
  });

  // Round 8: `aria-live` must already be on the span's FIRST render, empty or not — a screen
  // reader that has not yet registered a region as live can miss the very update that turns
  // it live, so the live-ness can never arrive in the same render as the text it announces.
  it("is already a live region on its very first render, before anything is announced", () => {
    render(<AnalysisEmpty phase="idle" onRequest={() => {}} description={null} />);
    const region = screen.getByTestId("description-save-announce");
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toHaveAttribute("aria-atomic", "true");
    expect(region).toHaveTextContent("");
  });

  it("draws the field only while idle, never during loading", () => {
    const { rerender } = render(<AnalysisEmpty phase="idle" onRequest={() => {}} description={null} />);
    expect(screen.getByLabelText(deckDescriptionCopy.description.label)).toBeInTheDocument();
    rerender(<AnalysisEmpty phase="loading" onRequest={() => {}} description={null} />);
    expect(screen.queryByLabelText(deckDescriptionCopy.description.label)).toBeNull();
  });

  it("awaits the save before the press reads", async () => {
    const order: string[] = [];
    let resolveSave!: (r: { ok: true }) => void;
    const onSaveDescription = vi.fn(() => new Promise<{ ok: true }>((r) => { resolveSave = r; }));
    const onRequest = vi.fn(() => { order.push("request"); });
    render(<AnalysisEmpty phase="idle" onRequest={onRequest} description={null} onSaveDescription={onSaveDescription} />);
    fireEvent.change(screen.getByLabelText(deckDescriptionCopy.description.label), { target: { value: "Grind it out." } });
    fireEvent.click(screen.getByRole("button", { name: "Analyze" }));
    expect(onRequest).not.toHaveBeenCalled();
    // The callback is deferred through one microtask (round 5: a callback that throws
    // synchronously must still suspend at `await`), so it has not run yet at this point.
    await act(async () => { await Promise.resolve(); });
    order.push("save-called");
    resolveSave({ ok: true });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(onSaveDescription).toHaveBeenCalledWith("Grind it out.");
    expect(onRequest).toHaveBeenCalledOnce();
    expect(order).toEqual(["save-called", "request"]);
  });

  it("saves nothing when the text is unchanged", () => {
    const onSaveDescription = vi.fn();
    render(<AnalysisEmpty phase="idle" onRequest={() => {}} description="Same." onSaveDescription={onSaveDescription} />);
    fireEvent.blur(screen.getByLabelText(deckDescriptionCopy.description.label));
    expect(onSaveDescription).not.toHaveBeenCalled();
  });

  // Card tags: the draft holds `[[id|Name]]` while the stored description holds the name as plain words, so "unchanged"
  // compares what is drawn. Reading the raw draft would save the same words again on every blur and Analyze press.
  it("saves nothing, and reads at once, when a tagged draft draws the stored description", async () => {
    const onSaveDescription = vi.fn(async () => ({ ok: true as const }));
    const onRequest = vi.fn();
    render(<AnalysisEmpty phase="idle" onRequest={onRequest} description="Rocks: Sol Ring" onSaveDescription={onSaveDescription} />);
    const box = screen.getByLabelText(deckDescriptionCopy.description.label);
    fireEvent.change(box, { target: { value: "Rocks: [[Sol" } });
    fireEvent.mouseDown(await screen.findByRole("option", { name: /Sol Ring/ }));
    fireEvent.blur(box);
    fireEvent.click(screen.getByRole("button", { name: "Analyze" }));
    expect(onSaveDescription).not.toHaveBeenCalled();
    expect(onRequest).toHaveBeenCalledOnce();
  });

  // Pre-open review: a refused or thrown save must never read, and must not leave the field
  // stuck looking busy.
  it("does not read, and shows the refusal, when the save is refused", async () => {
    const onSaveDescription = vi.fn(async () => ({ ok: false as const, message: "That did not save. Try again." }));
    const onRequest = vi.fn();
    render(<AnalysisEmpty phase="idle" onRequest={onRequest} description={null} onSaveDescription={onSaveDescription} />);
    fireEvent.change(screen.getByLabelText(deckDescriptionCopy.description.label), { target: { value: "Grind it out." } });
    fireEvent.click(screen.getByRole("button", { name: "Analyze" }));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(onRequest).not.toHaveBeenCalled();
    expect(screen.getByText("That did not save. Try again.")).toBeInTheDocument();
    expect(screen.getByLabelText(deckDescriptionCopy.description.label)).not.toHaveAttribute("readonly");
  });

  it("does not read, and resets the saving state, when the save rejects", async () => {
    const onSaveDescription = vi.fn(async () => { throw new Error("network"); });
    const onRequest = vi.fn();
    render(<AnalysisEmpty phase="idle" onRequest={onRequest} description={null} onSaveDescription={onSaveDescription} />);
    fireEvent.change(screen.getByLabelText(deckDescriptionCopy.description.label), { target: { value: "Grind it out." } });
    fireEvent.click(screen.getByRole("button", { name: "Analyze" }));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(onRequest).not.toHaveBeenCalled();
    expect(screen.getByLabelText(deckDescriptionCopy.description.label)).not.toHaveAttribute("readonly");
  });

  // A callback that THROWS SYNCHRONOUSLY rather than returning a rejected promise — the shape
  // a careless caller is more likely to write than an async rejection. Without deferring it
  // through a microtask, the in-flight-promise guard's own `finally` ran before the ref was
  // ever set to the promise, leaving it stuck and every later save a silent no-op.
  it("can retry after a save callback that throws synchronously, not just one that rejects", async () => {
    let calls = 0;
    const onSaveDescription = vi.fn(() => {
      calls += 1;
      if (calls === 1) throw new Error("sync boom");
      return Promise.resolve({ ok: true as const });
    });
    const onRequest = vi.fn();
    render(<AnalysisEmpty phase="idle" onRequest={onRequest} description={null} onSaveDescription={onSaveDescription} />);
    const field = screen.getByLabelText(deckDescriptionCopy.description.label);
    fireEvent.change(field, { target: { value: "Grind it out." } });
    fireEvent.click(screen.getByRole("button", { name: "Analyze" }));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    expect(onRequest).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Analyze" }));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    expect(onSaveDescription).toHaveBeenCalledTimes(2);
    expect(onRequest).toHaveBeenCalledOnce();
  });

  // Pre-open review: a revalidated description must not clobber an unsaved, in-progress edit.
  it("keeps an unsaved edit across a revalidation that brings a different description", () => {
    const { rerender } = render(<AnalysisEmpty phase="idle" onRequest={() => {}} description={null} />);
    fireEvent.change(screen.getByLabelText(deckDescriptionCopy.description.label), { target: { value: "Still typing…" } });
    rerender(<AnalysisEmpty phase="idle" onRequest={() => {}} description="Saved from the header." />);
    expect(screen.getByLabelText(deckDescriptionCopy.description.label)).toHaveValue("Still typing…");
  });

  // Pre-open review round 2: a successful save on blur announces itself through a status region.
  it("announces a successful save", async () => {
    const onSaveDescription = vi.fn(async () => ({ ok: true as const }));
    render(<AnalysisEmpty phase="idle" onRequest={() => {}} description={null} onSaveDescription={onSaveDescription} />);
    fireEvent.change(screen.getByLabelText(deckDescriptionCopy.description.label), { target: { value: "Grind it out." } });
    await act(async () => {
      fireEvent.blur(screen.getByLabelText(deckDescriptionCopy.description.label));
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByRole("status")).toHaveTextContent(deckDescriptionCopy.announce.descriptionSaved);
  });

  // Round 6: Analyze's own success callback calls `onRequest`, which can flip the panel to
  // `loading` immediately — and the status region used to live only inside the idle-only
  // block, so it unmounted (taking the announcement with it) before a screen reader read it.
  it("keeps the save announcement live even once Analyze switches the panel to loading", async () => {
    const onSaveDescription = vi.fn(async () => ({ ok: true as const }));
    const onRequest = vi.fn();
    const { rerender } = render(
      <AnalysisEmpty phase="idle" onRequest={onRequest} description={null} onSaveDescription={onSaveDescription} />,
    );
    fireEvent.change(screen.getByLabelText(deckDescriptionCopy.description.label), { target: { value: "Grind it out." } });
    fireEvent.click(screen.getByRole("button", { name: "Analyze" }));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    expect(onRequest).toHaveBeenCalledOnce();
    // The caller's real `onRequest` would switch `phase` to "loading" about now.
    rerender(<AnalysisEmpty phase="loading" onRequest={onRequest} description="Grind it out." onSaveDescription={onSaveDescription} />);
    expect(screen.getByRole("status")).toHaveTextContent(deckDescriptionCopy.announce.descriptionSaved);
  });

  // Pre-open review round 2: blur starts a save, then an Analyze click a moment later must join
  // that SAME save rather than firing a second one that could race it.
  it("joins a save already started by blur rather than starting a second one", async () => {
    let calls = 0;
    const onSaveDescription = vi.fn(async () => {
      calls += 1;
      await Promise.resolve();
      return { ok: true as const };
    });
    const onRequest = vi.fn();
    render(<AnalysisEmpty phase="idle" onRequest={onRequest} description={null} onSaveDescription={onSaveDescription} />);
    const field = screen.getByLabelText(deckDescriptionCopy.description.label);
    fireEvent.change(field, { target: { value: "Grind it out." } });
    fireEvent.blur(field);
    fireEvent.click(screen.getByRole("button", { name: "Analyze" }));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    expect(calls).toBe(1);
    expect(onRequest).toHaveBeenCalledOnce();
  });
});

// Hugh, 2026-10-14: once Analyze is pressed the block holds its idle height, so what sits below it does
// not jump up when the field and the second paragraph leave. jsdom lays nothing out, so the height is
// given.
describe("AnalysisEmpty holds its height through the press", () => {
  const section = () => screen.getByTestId("analysis-empty") as HTMLElement;
  const withHeight = (px: number, run: () => void) => {
    const real = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")!;
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: () => px });
    try { run(); } finally { Object.defineProperty(HTMLElement.prototype, "offsetHeight", real); }
  };

  it("keeps the idle height as its floor while loading and failed, and lets go back at idle", () => {
    withHeight(412, () => {
      const { rerender } = render(<AnalysisEmpty phase="idle" onRequest={() => {}} />);
      expect(section().style.minHeight).toBe("");
      rerender(<AnalysisEmpty phase="loading" onRequest={() => {}} />);
      expect(section().style.minHeight).toBe("412px");
      rerender(<AnalysisEmpty phase="loading" stage="writing" onRequest={() => {}} />);
      expect(section().style.minHeight).toBe("412px");
      rerender(<AnalysisEmpty phase="failed" onRequest={() => {}} />);
      expect(section().style.minHeight).toBe("412px");
      rerender(<AnalysisEmpty phase="idle" onRequest={() => {}} />);
      expect(section().style.minHeight).toBe("");
    });
  });

  // Copilot, PR #1809: a resize changes the idle height with no render here; the press must hold
  // the height the block has NOW, not the one its last render read.
  it("holds the height a resize left it at, not the last render's", () => {
    const observers: { cb: () => void; on: boolean }[] = [];
    const RealObserver = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      private entry: { cb: () => void; on: boolean };
      constructor(cb: () => void) { this.entry = { cb, on: false }; observers.push(this.entry); }
      observe() { this.entry.on = true; }
      unobserve() {}
      disconnect() { this.entry.on = false; }
    } as unknown as typeof ResizeObserver;
    let height = 412;
    const real = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")!;
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: () => height });
    try {
      const { rerender } = render(<AnalysisEmpty phase="idle" onRequest={() => {}} />);
      // The phone rotates: the block is taller now, and nothing here re-rendered.
      height = 530;
      act(() => { for (const o of observers) if (o.on) o.cb(); });
      rerender(<AnalysisEmpty phase="loading" onRequest={() => {}} />);
      expect(section().style.minHeight).toBe("530px");
      // Loading no longer listens: a resize now leaves the floor where the press set it.
      height = 300;
      act(() => { for (const o of observers) if (o.on) o.cb(); });
      rerender(<AnalysisEmpty phase="loading" stage="writing" onRequest={() => {}} />);
      expect(section().style.minHeight).toBe("530px");
    } finally {
      Object.defineProperty(HTMLElement.prototype, "offsetHeight", real);
      globalThis.ResizeObserver = RealObserver;
    }
  });

  it("holds nothing when it was never idle", () => {
    withHeight(412, () => {
      render(<AnalysisEmpty phase="loading" onRequest={() => {}} />);
      expect(section().style.minHeight).toBe("");
    });
  });
});

describe("AnalysisEmpty asking how the deck wins", () => {
  const q = howDeckWinsCopy.question;

  it("asks it in place of the description, and Analyze saves what Guided build carried in before it reads", async () => {
    const onSave = vi.fn(async () => ({ ok: true as const }));
    const onRequest = vi.fn();
    render(<AnalysisEmpty phase="idle" onRequest={onRequest} description={null} onSaveDescription={onSave} asksWin={{ guided: "Win in one big turn." }} />);
    expect((screen.getByLabelText(q.label) as HTMLTextAreaElement).value).toBe("Win in one big turn.");
    expect(screen.getByText(q.helpGuided)).toBeInTheDocument();
    expect(screen.queryByLabelText(deckDescriptionCopy.description.label)).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Analyze" })); });
    expect(onSave).toHaveBeenCalledWith("Win in one big turn.");
    expect(onRequest).toHaveBeenCalledOnce();
  });

  it("saves a cleared Guided build answer as empty, and does not bring the words back over it", async () => {
    const onSave = vi.fn(async () => ({ ok: true as const }));
    const { unmount } = render(<AnalysisEmpty phase="idle" onRequest={() => {}} description={null} onSaveDescription={onSave} asksWin={{ guided: "Guided words." }} />);
    fireEvent.change(screen.getByLabelText(q.label), { target: { value: "" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Analyze" })); });
    expect(onSave).toHaveBeenCalledWith("");
    unmount();
    render(<AnalysisEmpty phase="idle" onRequest={() => {}} description="" asksWin={{ guided: "Guided words." }} />);
    expect((screen.getByLabelText(q.label) as HTMLTextAreaElement).value).toBe("");
  });

  it("gives way to a note saved in another tab while Guided build's words stand untouched", async () => {
    const onSave = vi.fn(async () => ({ ok: true as const }));
    const { rerender } = render(<AnalysisEmpty phase="idle" onRequest={() => {}} description={null} onSaveDescription={onSave} asksWin={{ guided: "Guided words." }} />);
    rerender(<AnalysisEmpty phase="idle" onRequest={() => {}} description="Newer note." onSaveDescription={onSave} asksWin={{ guided: "Guided words." }} />);
    expect((screen.getByLabelText(q.label) as HTMLTextAreaElement).value).toBe("Newer note.");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Analyze" })); });
    expect(onSave).not.toHaveBeenCalled();
  });

  it("starts with the note the deck already has, and blank when there is neither", () => {
    const { unmount } = render(<AnalysisEmpty phase="idle" onRequest={() => {}} description="My note." asksWin={{ guided: "Guided words." }} />);
    expect((screen.getByLabelText(q.label) as HTMLTextAreaElement).value).toBe("My note.");
    unmount();
    render(<AnalysisEmpty phase="idle" onRequest={() => {}} description={null} asksWin={{ guided: null }} />);
    expect((screen.getByLabelText(q.label) as HTMLTextAreaElement).value).toBe("");
    expect(screen.getByText(q.help)).toBeInTheDocument();
  });
});
