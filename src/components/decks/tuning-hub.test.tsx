import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readTuningHistory, readTuningHub, readTuningPastRun } from "../../app/decks/tuning-hub-actions";
import { strategyIdeasCopy } from "../../lib/copy/strategy-ideas";
import { tuningHubCopy as copy } from "../../lib/copy/tuning-hub";
import type { HubTiles } from "../../lib/tuning/hub-tiles";
import { TuningHub, type HubToolSpec } from "./tuning-hub";
import type { HistoryRow } from "../../lib/tuning/history";
import { useReviewRun } from "./review-run";
import { historyDate, summaryText } from "./tuning-history";
import { noteDeckRoute, resetDeckVisitForTests, visitBaseline } from "../../lib/decks/visit";
import { reveal } from "../../lib/ui/reveal";
import { DECK_TABS_BAR_ATTR } from "./reveal-tab";
import { CutsPanelView, type CutsDeps } from "./cuts-panel";
import type { CutsPanel } from "../../lib/tuning/cuts-state";
import { deckCutsCopy } from "../../lib/copy/deck-cuts";
import { TargetsProvider, useTargets, type Targets } from "../discovery/targets-provider";

vi.mock("../../app/decks/tuning-hub-actions", () => ({ readTuningHub: vi.fn(), readTuningHistory: vi.fn(), readTuningPastRun: vi.fn() }));
// The real Proposed cuts panel is mounted below with injected reads; its server actions never load.
vi.mock("../../app/decks/cuts-actions", () => ({
  cutProposed: vi.fn(), sendProposedCut: vi.fn(), keepProposedCut: vi.fn(), readCutsPanel: vi.fn(),
  restoreProposedCut: vi.fn(), runProposedCuts: vi.fn(), undoProposedCut: vi.fn(),
}));
vi.mock("../cards/card-detail-provider", async () => (await import("../../test/card-detail-mock")).withSplitHooks({ useCardDetail: () => ({ open: vi.fn() }), useCardIntent: () => ({}) }));
const read = vi.mocked(readTuningHub);
const readHistoryPage = vi.mocked(readTuningHistory);
const readPast = vi.mocked(readTuningPastRun);
// The hub brings the opened tool into view through `reveal`; its eased scroll is `reveal`'s own test.
vi.mock("../../lib/ui/reveal", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/ui/reveal")>()),
  reveal: vi.fn(),
}));

const empty: HubTiles = { suggested_changes: null, proposed_cuts: null };
const suggested = (panel: boolean = true): HubToolSpec => ({ tool: "suggested", panel: panel ? <h2 id="tuning-heading">Suggested changes</h2> : null });
const cuts = (over: number, total = 99 + 1 + over): HubToolSpec => ({ tool: "cuts", panel: <h2 id="cuts-heading">Proposed cuts</h2>, over, total });

function tile(tool: string) {
  return document.querySelector(`[data-tool-tile="${tool}"]`) as HTMLElement;
}

// jsdom has no scrollIntoView, and a tile press now scrolls the hub into view. Every test's stub
// (here and in the tests below) is undone after it, so none leaks into another file's spy.
const realScrollIntoView = Element.prototype.scrollIntoView;
afterEach(() => {
  Element.prototype.scrollIntoView = realScrollIntoView;
});

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  read.mockReset();
  read.mockResolvedValue(empty);
});

describe("TuningHub landing", () => {
  it("draws a tile per tool in the fixed order, Proposed cuts offered with the over figure", async () => {
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} />);
    await waitFor(() => expect(read).toHaveBeenCalledWith("d"));
    const tiles = [...document.querySelectorAll("[data-tool-tile]")].map((t) => t.getAttribute("data-tool-tile"));
    expect(tiles).toEqual(["suggested", "cuts"]);
    expect(tile("cuts").tagName).toBe("BUTTON");
    expect(within(tile("cuts")).getAllByText(copy.tools.cuts.over(6)).length).toBeGreaterThan(0);
    expect(tile("cuts").getAttribute("aria-label")).toBe(`${copy.tools.cuts.name}, ${copy.tools.cuts.over(6)}`);
  });

  it("draws the strategy over a bare Tools head that counts the tiles, and hands it the way into Suggested changes", async () => {
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} strategy={(openSuggested) => <button type="button" onClick={openSuggested}>strategy-slot</button>} />);
    await waitFor(() => expect(read).toHaveBeenCalledWith("d"));
    const group = screen.getByRole("group", { name: new RegExp(copy.toolsHead) });
    const headId = group.getAttribute("aria-labelledby") ?? "";
    const head = document.getElementById(headId)?.textContent ?? "";
    expect(head).toContain(copy.toolsHead);
    expect(head.replace(copy.toolsHead, "")).toMatch(/2/);
    const slot = screen.getByText("strategy-slot");
    expect(group.contains(slot)).toBe(false);
    expect(slot.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(screen.getByText("strategy-slot"));
    await waitFor(() => expect(document.querySelector('[data-tuning-tool="suggested"]')).toBeTruthy());
  });

  it("keeps Proposed cuts present and inert at 100: not a button, its reason as the purpose line", () => {
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(0, 100)]} />);
    expect(tile("cuts").tagName).toBe("DIV");
    expect(tile("cuts").hasAttribute("data-inert")).toBe(true);
    expect(tile("cuts").textContent).toContain(copy.tools.cuts.notOffered);
    expect(tile("cuts").textContent).not.toContain(copy.tools.cuts.cost);
  });

  it("keeps Proposed cuts inert at 100 even with a run of it still in flight", async () => {
    read.mockResolvedValue({ suggested_changes: null, proposed_cuts: { kind: "running", startedAt: new Date().toISOString() } });
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(0, 100)]} />);
    await waitFor(() => expect(read).toHaveBeenCalled());
    await act(async () => {});
    expect(tile("cuts").tagName).toBe("DIV");
    expect(tile("cuts").hasAttribute("data-inert")).toBe(true);
  });

  it("draws Refine strategy with what it costs, and opens it", async () => {
    render(<TuningHub deckId="d" drawn tools={[{ tool: "refine", panel: <h3 id="refine-heading">refine-panel</h3> }, suggested(), cuts(4)]} />);
    expect(tile("refine").textContent).toContain(strategyIdeasCopy.refine.cost);
    // Three tiles: the first takes the row, so none is left alone at the end.
    expect(tile("refine").className).toContain("md:col-span-2");
    expect(tile("suggested").className).not.toContain("md:col-span-2");
    fireEvent.click(tile("refine"));
    await waitFor(() => expect(screen.getByText("refine-panel")).toBeInTheDocument());
  });

  it("draws Suggested changes inert, saying why, when the deck has no reading", () => {
    render(<TuningHub deckId="d" drawn tools={[suggested(false), cuts(4)]} />);
    expect(tile("suggested").tagName).toBe("DIV");
    expect(tile("suggested").textContent).toContain(copy.tools.suggested.needsReading);
  });

  it("8.6: the needs-a-reading tile links to the Analysis tab", () => {
    const onAnalysis = vi.fn();
    render(<TuningHub deckId="d" drawn tools={[{ tool: "suggested", panel: null, onAnalysis }, cuts(4)]} />);
    fireEvent.click(tile("suggested").querySelector("[data-tile-link=analysis]")!);
    expect(onAnalysis).toHaveBeenCalledTimes(1);
  });

  it("draws Suggested changes waiting on its purpose, not \"needs a reading\", while the stored reading's peek is pending", () => {
    render(<TuningHub deckId="d" drawn tools={[{ tool: "suggested", panel: null, pending: true }, cuts(4)]} />);
    expect(tile("suggested").hasAttribute("data-inert")).toBe(true);
    expect(tile("suggested").textContent).toContain(copy.tools.suggested.purpose);
    expect(tile("suggested").textContent).not.toContain(copy.tools.suggested.needsReading);
  });

  it("makes each tool's tile its landing target, an inert one too, and History none (discovery R2, E11)", async () => {
    let targets: Targets | null = null;
    function Grab() {
      const t = useTargets();
      useEffect(() => {
        targets = t;
      }, [t]);
      return null;
    }
    render(
      <TargetsProvider>
        <Grab />
        <TuningHub deckId="d" drawn tools={[suggested(false), { tool: "mana", panel: <h2 id="mana-heading">Mana</h2> }, cuts(4), { tool: "history" }]} />
      </TargetsProvider>,
    );
    await waitFor(() => expect(read).toHaveBeenCalled());
    for (const [id, tool] of [["suggested-changes", "suggested"], ["mana-balance", "mana"], ["proposed-cuts", "cuts"]] as const) {
      expect(targets!.haloTarget(id)).toBe(true);
      expect(tile(tool).hasAttribute("data-target-halo")).toBe(true);
    }
    // History is drawn and is no tool's target: no landing haloes it.
    expect(tile("history")).toBeTruthy();
    expect(tile("history").hasAttribute("data-target-halo")).toBe(false);
  });

  it("draws nothing when it is not drawn", () => {
    const { container } = render(<TuningHub deckId="d" drawn={false} tools={[suggested()]} />);
    expect(container.innerHTML).toBe("");
  });

  it("still draws its tiles on a failed read", async () => {
    read.mockRejectedValueOnce(new Error("down"));
    render(<TuningHub deckId="d" drawn tools={[suggested()]} />);
    await waitFor(() => expect(read).toHaveBeenCalled());
    expect(tile("suggested")).not.toBeNull();
  });

  it("shows the last run and what came of it, the outcome on desktop only", async () => {
    read.mockResolvedValue({ suggested_changes: { kind: "ok", at: "2026-10-03T15:00:00Z", total: 5, accepted: 2 }, proposed_cuts: null });
    render(<TuningHub deckId="d" drawn tools={[suggested()]} />);
    // Desktop carries the outcome, the phone's copy of the line drops it (A1b).
    await waitFor(() => expect(tile("suggested").querySelector(".md\\:inline")?.textContent).toBe(copy.lastRun("Oct 3", copy.outcome.applied(2, 5))));
    expect(tile("suggested").querySelector(".md\\:hidden")?.textContent).toBe(copy.lastRun("Oct 3"));
  });

  it("marks a run in flight on its own tile, with the elapsed time ticking", async () => {
    // A fixed clock, advanced by hand: the elapsed time is read off Date.now, so a real clock
    // under a loaded machine would move it by an unknown amount.
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-10-11T12:00:00Z"));
      const start = new Date(Date.now() - 14_000).toISOString();
      read.mockResolvedValue({ suggested_changes: { kind: "running", startedAt: start }, proposed_cuts: null });
      render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} />);
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(tile("suggested").hasAttribute("data-running")).toBe(true);
      expect(tile("suggested").textContent).toContain(copy.running(copy.runningWords.suggested, "0:14"));
      await act(async () => { vi.advanceTimersByTime(3000); await Promise.resolve(); });
      expect(tile("suggested").textContent).toContain(copy.running(copy.runningWords.suggested, "0:17"));
      // Re-read at the tools' cadence while it runs; the other tile is untouched.
      expect(read.mock.calls.length).toBeGreaterThan(1);
      expect(tile("cuts").hasAttribute("data-running")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("TuningHub opening a tool", () => {
  it("draws Mana Balance second, free, with its last count's date and never a running or inert state", async () => {
    read.mockResolvedValue({ ...empty, mana: "2026-10-07T12:00:00.000Z" });
    const mana: HubToolSpec = { tool: "mana", panel: <h2 id="mana-heading">Mana Balance</h2> };
    render(<TuningHub deckId="d" drawn tools={[suggested(), mana, cuts(6), { tool: "history" }]} />);
    await waitFor(() => expect(tile("mana").textContent).toContain(copy.lastRun("Oct 7")));
    const tiles = [...document.querySelectorAll("[data-tool-tile]")].map((t) => t.getAttribute("data-tool-tile"));
    expect(tiles).toEqual(["suggested", "mana", "cuts", "history"]);
    expect(tile("mana").tagName).toBe("BUTTON");
    expect(tile("mana").textContent).toContain(copy.tools.mana.cost);
    fireEvent.click(tile("mana"));
    const heading = await screen.findByRole("heading", { name: copy.tools.mana.name });
    await waitFor(() => expect(document.activeElement).toBe(heading));
  });

  it("draws the Mana Balance tile with no status before its first count", async () => {
    read.mockResolvedValue({ ...empty, mana: null });
    render(<TuningHub deckId="d" drawn tools={[suggested(), { tool: "mana", panel: null }]} />);
    await waitFor(() => expect(read).toHaveBeenCalled());
    await act(async () => {});
    expect(tile("mana").getAttribute("aria-label")).toBe(copy.tools.mana.name);
  });

  // Bug batch 2026-10-12: the tool arrives on the shared gentle motion, and so do the tiles coming
  // back; a tab press remounts the panel so the new tool arrives gently too.
  it("draws the opened tool, and the tiles it returns to, on the shared gentle motion", async () => {
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} />);
    // The landing's wrapper carries the motion: the Strategy box and the Tools group sit inside it, over the tile grid.
    expect(tile("cuts").closest(".anim-gentle-in")).not.toBeNull();
    fireEvent.click(tile("cuts"));
    await screen.findByRole("heading", { name: copy.tools.cuts.name });
    const panel = () => document.getElementById("tuning-tool-panel")!;
    // On the gentle motion, or holding for it until its content lands (jsdom lays out nothing, so a
    // ResizeObserver there reads the box as empty; the arrival itself is the test below).
    expect(panel().className.split(/\s+/).some((c) => c === "anim-gentle-in" || c === "gentle-hold")).toBe(true);
    // The opened tool's chrome arrives with it: the desktop tab row and the phone header.
    // The row holds the tablist and Consider's sort beside it (tool discovery B2), so the motion is on the row.
    expect(screen.getByRole("tablist").parentElement!.className.split(/\s+/)).toContain("anim-gentle-in");
    const phoneHead = document.querySelector("[data-tool-picker]")!.parentElement!;
    expect(phoneHead.className.split(/\s+/)).toEqual(expect.arrayContaining(["anim-gentle-in", "md:hidden"]));
    const first = panel();
    fireEvent.click(within(screen.getByRole("tablist")).getByRole("tab", { name: copy.tools.suggested.name }));
    await screen.findByRole("heading", { name: copy.tools.suggested.name });
    expect(panel()).not.toBe(first);
  });

  // Hugh, 2026-12-23: a tool that draws its own shape while it reads shows it at the press, never held transparent.
  it("shows a tool that draws its own waiting shape at once", async () => {
    const waiting = { ...suggested(), panel: <section data-tool-waiting="" aria-busy="true"><h2>{copy.tools.suggested.name}</h2></section> };
    render(<TuningHub deckId="d" drawn tools={[waiting, cuts(6)]} />);
    fireEvent.click(tile("suggested"));
    // Pressed before the hub's own read answers, so the shape mounts into a box already held empty.
    const panel = document.getElementById("tuning-tool-panel")!;
    expect(panel.classList.contains("gentle-hold")).toBe(true);
    await waitFor(() => expect(panel.querySelector("[data-tool-waiting]")).not.toBeNull());
    await waitFor(() => expect(panel.classList.contains("gentle-hold")).toBe(false));
  });

  // Hugh, 2026-10-12: a tab press from one tool to another snapped in, because the arrival ran on an
  // empty box before the tool's first read landed. The panel now holds until its content is there.
  it("holds a tool that arrives empty, and plays its arrival when its content lands, on every switch", async () => {
    const observers: (() => void)[] = [];
    const RealRO = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      cb: () => void;
      constructor(cb: () => void) { this.cb = cb; observers.push(() => this.cb()); }
      observe() {}
      disconnect() {}
      unobserve() {}
    } as unknown as typeof ResizeObserver;
    try {
      render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} />);
      fireEvent.click(tile("cuts"));
      await screen.findByRole("heading", { name: copy.tools.cuts.name });
      const panel = () => document.getElementById("tuning-tool-panel")!;
      // jsdom lays nothing out, so the box reads 0px: still reading.
      expect(panel().classList.contains("gentle-hold")).toBe(true);
      expect(panel().classList.contains("anim-gentle-in")).toBe(false);
      const tall = vi.spyOn(panel(), "getBoundingClientRect").mockReturnValue({ height: 500 } as DOMRect);
      // Tall but still drawing a loading state: History's empty placeholder, and Proposed cuts'
      // counting shell (a non-empty `aria-busy` section, as `cuts-panel.tsx` draws it).
      const placeholder = document.createElement("div");
      placeholder.setAttribute("aria-busy", "true");
      panel().append(placeholder);
      act(() => observers.at(-1)!());
      expect(panel().classList.contains("gentle-hold")).toBe(true);
      placeholder.remove();
      const shell = document.createElement("section");
      shell.setAttribute("aria-busy", "true");
      shell.innerHTML = "<h2>Proposed cuts</h2>";
      panel().append(shell);
      act(() => observers.at(-1)!());
      expect(panel().classList.contains("gentle-hold")).toBe(true);
      // The shell giving way to content of the same height: no resize, so the MUTATION observer is
      // what notices. Nothing calls the resize callback here.
      await act(async () => { shell.remove(); await Promise.resolve(); });
      expect(panel().classList.contains("gentle-hold")).toBe(false);
      expect(panel().classList.contains("anim-gentle-in")).toBe(true);
      tall.mockRestore();
      // A busy panel holding a control (a running tool's Stop) is shown at once, never held.
      fireEvent.click(within(screen.getByRole("tablist")).getByRole("tab", { name: copy.tools.suggested.name }));
      await screen.findByRole("heading", { name: copy.tools.suggested.name });
      const tall2 = vi.spyOn(panel(), "getBoundingClientRect").mockReturnValue({ height: 500 } as DOMRect);
      const busy = document.createElement("section");
      busy.setAttribute("aria-busy", "true");
      busy.innerHTML = "<button>Stop</button>";
      await act(async () => { panel().append(busy); await Promise.resolve(); });
      expect(panel().classList.contains("gentle-hold")).toBe(false);
      tall2.mockRestore();
      // A tab press is a new arrival: the new tool's panel holds again until its own content lands.
      fireEvent.click(within(screen.getByRole("tablist")).getByRole("tab", { name: copy.tools.cuts.name }));
      await screen.findByRole("heading", { name: copy.tools.cuts.name });
      expect(panel().classList.contains("gentle-hold")).toBe(true);
    } finally {
      globalThis.ResizeObserver = RealRO;
    }
  });

  it("opens a tool in place of the tiles, focuses its heading, and All tools returns to the landing", async () => {
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} />);
    fireEvent.click(tile("cuts"));
    expect(document.querySelector("[data-tool-tile]")).toBeNull();
    const heading = await screen.findByRole("heading", { name: copy.tools.cuts.name });
    await waitFor(() => expect(document.activeElement).toBe(heading));
    const tabs = screen.getByRole("tablist");
    expect(within(tabs).getAllByRole("tab").map((t) => t.textContent)).toEqual([copy.allTools, copy.tools.suggested.name, copy.tools.cuts.name]);
    expect(within(tabs).getByRole("tab", { name: copy.tools.cuts.name }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(within(tabs).getByRole("tab", { name: copy.allTools }));
    expect(tile("cuts")).not.toBeNull();
    // Focus comes back to the tile of the tool just left, not to nothing.
    await waitFor(() => expect(document.activeElement).toBe(tile("cuts")));
  });

  it("focuses a tool's heading that only draws once the tool's own read lands", async () => {
    function LatePanel() {
      const [ready, setReady] = useState(false);
      useEffect(() => { const t = setTimeout(() => setReady(true), 30); return () => clearTimeout(t); }, []);
      // A temporary heading while the read is pending, then the tool's own: focus must land on the
      // second, which replaces the first.
      return ready ? <section><h2 id="cuts-heading">Proposed cuts</h2></section> : <div><h2>Counting</h2></div>;
    }
    render(<TuningHub deckId="d" drawn tools={[suggested(), { tool: "cuts", panel: <LatePanel />, over: 6, total: 106 }]} />);
    const scroll = vi.mocked(reveal);
    scroll.mockClear();
    fireEvent.click(tile("cuts"));
    // The page moves with the press, while only the temporary heading is drawn, and not again when the tool lands.
    await waitFor(() => expect(screen.getByRole("heading", { name: "Counting" })).toBeTruthy());
    expect(scroll).toHaveBeenCalledWith(document.querySelector("[data-tuning-hub]"), "start");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: copy.tools.cuts.name })));
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it("reads again a moment after returning to the tiles, catching a run the tool just started", async () => {
    vi.useFakeTimers();
    try {
      render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} />);
      await act(async () => { await Promise.resolve(); });
      fireEvent.click(tile("suggested"));
      read.mockResolvedValue({ suggested_changes: { kind: "running", startedAt: new Date().toISOString() }, proposed_cuts: null });
      fireEvent.click(screen.getByRole("tab", { name: copy.allTools }));
      const before = read.mock.calls.length;
      await act(async () => { vi.advanceTimersByTime(3000); await Promise.resolve(); await Promise.resolve(); });
      expect(read.mock.calls.length).toBeGreaterThan(before);
      expect(tile("suggested").hasAttribute("data-running")).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("reads again when switching straight from one tool to another", async () => {
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} />);
    await act(async () => { await Promise.resolve(); });
    fireEvent.click(tile("suggested"));
    const before = read.mock.calls.length;
    fireEvent.click(screen.getByRole("tab", { name: copy.tools.cuts.name }));
    await act(async () => { await Promise.resolve(); });
    expect(read.mock.calls.length).toBeGreaterThan(before);
  });

  it("gives the phone a tool picker: the open tool's row, and a sheet that goes to All tools or another tool", () => {
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} />);
    fireEvent.click(tile("cuts"));
    const trigger = () => document.querySelector<HTMLElement>("[data-tool-picker]")!;
    expect(trigger().textContent).toContain(copy.tools.cuts.name);
    fireEvent.click(trigger());
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getByRole("heading", { name: copy.picker.sheetTitle })).toBeTruthy();
    expect(within(sheet).getByText(copy.picker.allToolsLine)).toBeTruthy();
    expect(within(sheet).getByRole("button", { name: new RegExp(copy.tools.cuts.name) }).getAttribute("aria-current")).toBe("true");
    fireEvent.click(within(sheet).getByRole("button", { name: new RegExp(copy.allTools) }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(tile("suggested")).not.toBeNull();
  });

  it("draws an inert tool in the picker as a row that cannot be pressed, with the one line", () => {
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(0, 100)]} />);
    fireEvent.click(tile("suggested"));
    fireEvent.click(document.querySelector<HTMLElement>("[data-tool-picker]")!);
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).queryByRole("button", { name: new RegExp(copy.tools.cuts.name) })).toBeNull();
    expect(within(sheet).getByText(copy.tools.cuts.notOffered)).toBeTruthy();
  });

  it("moves between tools with the arrow keys, focus staying on the tab row", async () => {
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} />);
    fireEvent.click(tile("suggested"));
    const tab = screen.getByRole("tab", { name: copy.tools.suggested.name });
    fireEvent.keyDown(tab, { key: "ArrowRight" });
    const next = screen.getByRole("tab", { name: copy.tools.cuts.name });
    expect(next.getAttribute("aria-selected")).toBe("true");
    expect(await screen.findByRole("heading", { name: copy.tools.cuts.name })).toBeTruthy();
    await act(async () => {});
    expect(document.activeElement).toBe(next);
  });

  it("answers a shortcut's request once, and a second press again", async () => {
    const scroll = vi.mocked(reveal);
    scroll.mockClear();
    const answered = vi.fn();
    read.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(empty), 30)));
    const { rerender } = render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} request={{ tool: "cuts", nonce: 1 }} onRequestAnswered={answered} />);
    // Its owner is told, so it can drop the request before the next visit remounts the hub.
    await waitFor(() => expect(answered).toHaveBeenCalledWith(1));
    // The tool's panel draws once the hub's first read has landed, which is a beat after the request is answered: found
    // by waiting for it, never by looking the instant `answered` is called (the read above is slowed on purpose, so the
    // order the test must survive is the slow one, not whichever a fast machine happens to produce).
    expect(await screen.findByRole("heading", { name: copy.tools.cuts.name })).toBeTruthy();
    // The hub is brought to the top.
    await waitFor(() => expect(scroll).toHaveBeenCalledWith(document.querySelector("[data-tuning-hub]"), "start"));
    expect(scroll.mock.calls[0][0]).toBe(document.querySelector("[data-tuning-hub]"));
    fireEvent.click(screen.getByRole("tab", { name: copy.allTools }));
    // A re-render with the same request leaves the landing alone.
    rerender(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} request={{ tool: "cuts", nonce: 1 }} />);
    expect(tile("cuts")).not.toBeNull();
    rerender(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} request={{ tool: "cuts", nonce: 2 }} />);
    expect(screen.getByRole("heading", { name: copy.tools.cuts.name })).toBeTruthy();
  });

  it("lands a request's focusId inside the tool once its first read draws it, in place of the tool's heading (role strip consider →)", async () => {
    const scroll = vi.mocked(reveal);
    scroll.mockClear();
    read.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(empty), 30)));
    const panel = <section><h2 id="cuts-heading">Proposed cuts</h2><h3 id="shelf-ramp">Ramp</h3></section>;
    render(<TuningHub deckId="d" drawn tools={[suggested(), { tool: "cuts", panel, over: 6, total: 106 }]} request={{ tool: "cuts", nonce: 1, focusId: "shelf-ramp" }} />);
    // The target is not in the DOM when the request is answered: the panel draws only after the hub's first read.
    const shelf = await screen.findByRole("heading", { name: "Ramp" });
    await waitFor(() => expect(document.activeElement).toBe(shelf));
    expect(scroll).toHaveBeenCalledWith(shelf, "start");
  });

  it("moves the page for a shortcut at once, while the tool is still counting, and holds a screen of height while it is open", async () => {
    const scroll = vi.mocked(reveal);
    scroll.mockClear();
    // The tool's panel is its counting frame: no heading, busy. It never draws content in this test.
    const counting: HubToolSpec = { tool: "cuts", panel: <section aria-busy>Counting</section>, over: 6, total: 106 };
    const { unmount } = render(<TuningHub deckId="d" drawn tools={[suggested(), counting]} request={{ tool: "cuts", nonce: 1 }} />);
    const hub = document.querySelector("[data-tuning-hub]") as HTMLElement;
    await waitFor(() => expect(scroll).toHaveBeenCalledWith(hub, "start"));
    expect(scroll).toHaveBeenCalledTimes(1);
    // The page is not yet tall enough to bring the hub to the top, so the section holds a screen for the first scroll
    // to reach it. (That the page then stays put once the content lands is the browser's: measure:cuts-notice.)
    expect(hub.style.minHeight).toBe(`${window.innerHeight}px`);
    // Leaving the hub lets go of it.
    unmount();
    expect(hub.style.minHeight).toBe("");
  });

  it("fills the held space with the other tools only while a shortcut holds and Proposed cuts ends above the held height (Small items 7, item 4)", async () => {
    const RO = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} } as unknown as typeof ResizeObserver;
    // The panel ends 300px down the section, well above the screen the section holds.
    const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const bottom = this.id === "tuning-tool-panel" ? 300 : 0;
      return { top: 0, bottom, left: 0, right: 0, width: 0, height: bottom, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    });
    try {
      const panel = <section><h2 id="cuts-heading">Proposed cuts</h2>Six over</section>;
      const spec: HubToolSpec = { tool: "cuts", panel, over: 6, total: 106 };
      // Opened from its tile, the hold is let go once the tool has drawn: no row.
      const first = render(<TuningHub deckId="d" drawn tools={[suggested(), spec]} />);
      fireEvent.click(tile("cuts"));
      await screen.findByRole("heading", { name: copy.tools.cuts.name });
      expect(document.querySelector("[data-other-tools]")).toBeNull();
      await waitFor(() => expect((document.querySelector("[data-tuning-hub]") as HTMLElement).style.minHeight).toBe(""));
      first.unmount();
      // A shortcut holds the screen, and the short tool leaves the row under the notice, minus Proposed cuts.
      render(<TuningHub deckId="d" drawn tools={[suggested(), spec]} request={{ tool: "cuts", nonce: 1 }} />);
      const row = await waitFor(() => {
        const el = document.querySelector("[data-other-tools]");
        expect(el).not.toBeNull();
        return el as HTMLElement;
      });
      expect(row.textContent).toContain(copy.otherTools);
      expect(row.querySelector('[data-tool-tile="cuts"]')).toBeNull();
      expect(row.querySelector('[data-tool-tile="suggested"]')).not.toBeNull();
      // A tile opens its tool in place, and the row goes with the hold.
      const press = row.querySelector('button[data-tool-tile="suggested"]') ?? row.querySelector('[data-tool-tile="suggested"] button');
      expect(press).not.toBeNull();
      expect(row.getAttribute("role")).toBe("group");
      expect(document.getElementById(row.getAttribute("aria-labelledby") ?? "")?.textContent).toBe(copy.otherTools);
      fireEvent.click(press as Element);
      await waitFor(() => expect(document.querySelector("[data-other-tools]")).toBeNull());
    } finally {
      rect.mockRestore();
      globalThis.ResizeObserver = RO;
    }
  });

  it("shows no Other tools row at or below the held height, nor over a panel that has not drawn (Small items 7, item 4)", async () => {
    const RO = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} } as unknown as typeof ResizeObserver;
    let bottom = window.innerHeight;
    const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const b = this.id === "tuning-tool-panel" ? bottom : 0;
      return { top: 0, bottom: b, left: 0, right: 0, width: 0, height: b, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    });
    try {
      // Exactly at the held height: the blank space is gone, so is the row.
      const drawn: HubToolSpec = { tool: "cuts", panel: <section><h2 id="cuts-heading">Proposed cuts</h2>Six over</section>, over: 6, total: 106 };
      const first = render(<TuningHub deckId="d" drawn tools={[suggested(), drawn]} request={{ tool: "cuts", nonce: 1 }} />);
      await screen.findByRole("heading", { name: copy.tools.cuts.name });
      expect(document.querySelector("[data-other-tools]")).toBeNull();
      first.unmount();
      // One pixel above it: the row shows.
      bottom = window.innerHeight - 1;
      const second = render(<TuningHub deckId="d" drawn tools={[suggested(), drawn]} request={{ tool: "cuts", nonce: 1 }} />);
      await waitFor(() => expect(document.querySelector("[data-other-tools]")).not.toBeNull());
      second.unmount();
      // Short but not drawn (empty, counting): no row.
      bottom = 100;
      const empty: HubToolSpec = { tool: "cuts", panel: <section aria-busy /> , over: 6, total: 106 };
      render(<TuningHub deckId="d" drawn tools={[suggested(), empty]} request={{ tool: "cuts", nonce: 1 }} />);
      await new Promise((r) => setTimeout(r, 50));
      expect(document.querySelector("[data-other-tools]")).toBeNull();
    } finally {
      rect.mockRestore();
      globalThis.ResizeObserver = RO;
    }
  });

  it("scrolls once for a shortcut, not again when the tool's content lands, and shows its counting state meanwhile", async () => {
    const scroll = vi.mocked(reveal);
    scroll.mockClear();
    const RO = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} } as unknown as typeof ResizeObserver;
    try {
      let land!: () => void;
      function Panel() {
        const [drawn, setDrawn] = useState(false);
        land = () => setDrawn(true);
        return drawn ? <h2 id="cuts-heading">Proposed cuts</h2> : <section aria-busy>Counting</section>;
      }
      const spec: HubToolSpec = { tool: "cuts", panel: <Panel />, over: 6, total: 106 };
      const { rerender } = render(<TuningHub deckId="d" drawn tools={[suggested(), spec]} />);
      // Opened from its tile, still counting: held transparent, as before.
      fireEvent.click(tile("cuts"));
      await waitFor(() => expect(document.getElementById("tuning-tool-panel")?.classList.contains("gentle-hold")).toBe(true));
      scroll.mockClear();
      // Its shortcut pressed now lets go of the hold, and moves the page once.
      rerender(<TuningHub deckId="d" drawn tools={[suggested(), spec]} request={{ tool: "cuts", nonce: 1 }} />);
      await waitFor(() => expect(scroll).toHaveBeenCalledTimes(1));
      const panel = document.getElementById("tuning-tool-panel") as HTMLElement;
      // Counting, and not held transparent: the reader was just moved here.
      expect(panel.classList.contains("gentle-hold")).toBe(false);
      await act(async () => { land(); });
      await waitFor(() => expect(document.activeElement?.id).toBe("cuts-heading"));
      expect(scroll).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.ResizeObserver = RO;
    }
  });

  it("returns an open tool to the tiles on a request with no tool, opening nothing (discovery R3, N1)", async () => {
    read.mockResolvedValue(empty);
    const { rerender } = render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} request={{ tool: "cuts", nonce: 1 }} />);
    expect(await screen.findByRole("heading", { name: copy.tools.cuts.name })).toBeTruthy();
    // The landing grid is not mounted with a tool open; a tile may only be the "Other tools" row's.
    const other = screen.queryByRole("group", { name: copy.otherTools });
    const open = tile("suggested");
    expect(open === null || (other !== null && other.contains(open))).toBe(true);
    expect(tile("cuts")).toBeNull();
    rerender(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} request={{ tool: null, nonce: 2 }} />);
    await waitFor(() => expect(tile("suggested")).not.toBeNull());
    expect(screen.queryByRole("heading", { name: copy.tools.cuts.name })).toBeNull();
  });

  it("moves no focus to a tile left on an earlier open when a request returns to the tiles", async () => {
    read.mockResolvedValue(empty);
    const { rerender } = render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} />);
    fireEvent.click(await waitFor(() => tile("cuts")!));
    expect(await screen.findByRole("heading", { name: copy.tools.cuts.name })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: copy.allTools }));
    await waitFor(() => expect(tile("cuts")).not.toBeNull());
    rerender(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} request={{ tool: "suggested", nonce: 1 }} />);
    expect(await screen.findByRole("heading", { name: copy.tools.suggested.name })).toBeTruthy();
    (document.activeElement as HTMLElement | null)?.blur();
    rerender(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} request={{ tool: null, nonce: 2 }} />);
    await waitFor(() => expect(tile("cuts")).not.toBeNull());
    expect(document.activeElement).not.toBe(tile("cuts"));
  });

  it("brings the opened tool into view from a tile, for every tool, and focuses its heading", async () => {
    const scroll = vi.mocked(reveal);
    scroll.mockClear();
    const mana: HubToolSpec = { tool: "mana", panel: <h2 id="mana-heading">Mana Balance</h2> };
    readHistoryPage.mockResolvedValue({ rows: [], nextCursor: null });
    for (const tool of ["suggested", "mana", "cuts", "history"] as const) {
      scroll.mockClear();
      const { unmount } = render(<TuningHub deckId="d" drawn tools={[suggested(), mana, cuts(6), { tool: "history" }]} />);
      fireEvent.click(tile(tool));
      await waitFor(() => expect(scroll).toHaveBeenCalledWith(document.querySelector("[data-tuning-hub]"), "start"));
      expect(scroll.mock.calls[0][0]).toBe(document.querySelector("[data-tuning-hub]"));
      const heading = { suggested: "tuning-heading", mana: "mana-heading", cuts: "cuts-heading", history: "history-heading" }[tool];
      await waitFor(() => expect(document.activeElement?.id).toBe(heading));
      unmount();
    }
  });

  // Hugh, 2026-10-12: History, then Mana Balance from the tab row, left the row at the foot of the
  // window and the tool below the fold.
  it("brings the hub up on a tab switch with the press, and not again when the new tool draws its content", async () => {
    const scroll = vi.mocked(reveal);
    let land!: () => void;
    // Mana Balance's own shape: a counting status with text in it, then the body.
    function Mana() {
      const [ready, setReady] = useState(false);
      land = () => setReady(true);
      return ready ? <h2 id="mana-heading">Mana Balance</h2> : <p role="status" aria-busy="true">Mana Balance</p>;
    }
    const mana: HubToolSpec = { tool: "mana", panel: <Mana /> };
    readHistoryPage.mockResolvedValue({ rows: [], nextCursor: null });
    render(<TuningHub deckId="d" drawn tools={[suggested(), mana, { tool: "history" }]} />);
    fireEvent.click(tile("history"));
    await waitFor(() => expect(scroll).toHaveBeenCalled());
    scroll.mockClear();
    fireEvent.click(screen.getByRole("tab", { name: /Mana Balance/ }));
    await waitFor(() => expect(scroll).toHaveBeenCalledWith(document.querySelector("[data-tuning-hub]"), "start"));
    await waitFor(() => expect(document.querySelector("#tuning-tool-panel [aria-busy]")).not.toBeNull());
    await act(async () => { land(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(scroll).toHaveBeenCalledTimes(1);
    // Pressing the tool already open switches nothing and moves nothing.
    scroll.mockClear();
    fireEvent.click(screen.getByRole("tab", { name: /Mana Balance/ }));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(scroll).not.toHaveBeenCalled();
    // A keyboard switch brings it up too.
    fireEvent.keyDown(screen.getByRole("tab", { name: /Mana Balance/ }), { key: "ArrowRight" });
    await waitFor(() => expect(scroll).toHaveBeenCalledWith(document.querySelector("[data-tuning-hub]"), "start"));
    // Back to All tools, by key or by press, brings the hub up as well.
    scroll.mockClear();
    fireEvent.keyDown(screen.getByRole("tab", { name: /History/ }), { key: "ArrowRight" });
    await waitFor(() => expect(scroll).toHaveBeenCalledWith(document.querySelector("[data-tuning-hub]"), "start"));
    fireEvent.click(tile("history"));
    await waitFor(() => expect(screen.getByRole("tab", { name: /History/ })).toHaveAttribute("aria-selected", "true"));
    // A key landing back on the open tool (End, History being the last tab) moves nothing.
    await waitFor(() => expect(screen.getByRole("tab", { name: /History/ })).toHaveAttribute("aria-selected", "true"));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    scroll.mockClear();
    fireEvent.keyDown(screen.getByRole("tab", { name: /History/ }), { key: "End" });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(scroll).not.toHaveBeenCalled();
  });

  it("holds a screen of height until the page has moved and History's loading rows stand, before its first rows are read", async () => {
    const scroll = vi.mocked(reveal);
    scroll.mockClear();
    let land!: (page: { rows: never[]; nextCursor: null }) => void;
    readHistoryPage.mockReturnValue(new Promise((r) => { land = r; }));
    render(<TuningHub deckId="d" drawn tools={[suggested(), { tool: "history" }]} />);
    const hub = document.querySelector("[data-tuning-hub]") as HTMLElement;
    // Held from the press's own commit, before the browser can clamp the page, and still held when the page moves.
    let heldAtMove: string | null = null;
    scroll.mockImplementationOnce(() => { heldAtMove = hub.style.minHeight; return () => {}; });
    fireEvent.click(tile("history"));
    await waitFor(() => expect(scroll).toHaveBeenCalledWith(hub, "start"));
    expect(heldAtMove).toBe(`${window.innerHeight}px`);
    // Let go once History's own rows stand in, at the height they become, so nothing moves when the read lands.
    expect(document.querySelector("#tuning-tool-panel [data-tool-waiting]")).not.toBeNull();
    expect(hub.style.minHeight).toBe("");
    // Focus still waits for the rows.
    expect(document.activeElement?.id).not.toBe("history-heading");
    await act(async () => { land({ rows: [], nextCursor: null }); });
    await waitFor(() => expect(document.activeElement?.id).toBe("history-heading"));
  });

  it("focuses anyway once History's first read outlasts the wait", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      readHistoryPage.mockReturnValue(new Promise(() => {}));
      render(<TuningHub deckId="d" drawn tools={[suggested(), { tool: "history" }]} />);
      fireEvent.click(tile("history"));
      await waitFor(() => expect(document.getElementById("history-heading")).not.toBeNull());
      await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
      expect(document.activeElement?.id).not.toBe("history-heading");
      vi.setSystemTime(Date.now() + 11_000);
      await waitFor(() => expect(document.activeElement?.id).toBe("history-heading"));
    } finally {
      vi.useRealTimers();
    }
  });

  // Hugh, 2026-12-23: Suggested changes appeared part way down the page, then slid up under the pinned tab bar.
  it("jumps a hub scrolled above the deck's tab bar to just under the bar with the press, and leaves one below it", async () => {
    const jump = vi.mocked(Element.prototype.scrollIntoView);
    const rects = vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
    const box = vi.spyOn(Element.prototype, "getBoundingClientRect");
    const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(57);
    const at = (hubTop: number) => box.mockImplementation(function (this: Element) {
      return (this.hasAttribute(DECK_TABS_BAR_ATTR) ? { top: 0, bottom: 57, height: 57 } : { top: hubTop, bottom: hubTop, height: 0 }) as DOMRect;
    });
    try {
      for (const [hubTop, jumps] of [[-300, 1], [200, 0]] as const) {
        at(hubTop);
        jump.mockClear();
        const { unmount } = render(<><div {...{ [DECK_TABS_BAR_ATTR]: "" }} /><TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} /></>);
        fireEvent.click(tile("cuts"));
        const hub = document.querySelector("[data-tuning-hub]") as HTMLElement;
        expect(jump.mock.contexts.filter((el) => el === hub)).toHaveLength(jumps);
        await waitFor(() => expect(hub.style.scrollMarginTop).toBe("73px"));
        unmount();
      }
      // A run History opens in place takes the list's place at the top; the way back to the list jumps nowhere.
      at(-300);
      const when = "2026-10-12T16:31:55.438Z";
      readHistoryPage.mockResolvedValue({ rows: [{ id: "run:1", tool: "cuts", tier: "credit", outcome: "failed", at: when, summary: { kind: "none" } }], nextCursor: null });
      readPast.mockResolvedValue({ kind: "suggested", at: when, outcome: "failed", readVersion: 3, moved: 2, lines: [] });
      render(<><div {...{ [DECK_TABS_BAR_ATTR]: "" }} /><TuningHub deckId="d" drawn tools={[suggested(), cuts(6), { tool: "history" }]} /></>);
      const hub = document.querySelector("[data-tuning-hub]") as HTMLElement;
      const jumped = () => jump.mock.contexts.filter((el) => el === hub).length;
      fireEvent.click(tile("history"));
      await waitFor(() => expect(document.querySelector("[data-history-row]")).not.toBeNull());
      jump.mockClear();
      fireEvent.click(document.querySelector("[data-history-row]")!);
      await waitFor(() => expect(document.querySelector("[data-past-run]")).not.toBeNull());
      expect(jumped()).toBe(1);
      fireEvent.click(document.querySelector("[data-history-back]")!);
      await waitFor(() => expect(document.querySelector("[data-history-row]")).not.toBeNull());
      expect(jumped()).toBe(1);
    } finally {
      rects.mockRestore();
      box.mockRestore();
      height.mockRestore();
    }
  });

  it("waits for a hidden tab body to be shown before it scrolls and focuses", async () => {
    const scroll = vi.mocked(reveal);
    scroll.mockClear();
    const { container, rerender } = render(
      <div hidden><TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} request={{ tool: "cuts", nonce: 1 }} /></div>,
    );
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(scroll).not.toHaveBeenCalled();
    (container.firstChild as HTMLElement).hidden = false;
    rerender(<div><TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} request={{ tool: "cuts", nonce: 1 }} /></div>);
    await waitFor(() => expect(scroll).toHaveBeenCalledWith(document.querySelector("[data-tuning-hub]"), "start"));
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: copy.tools.cuts.name }));
  });

  it("steps the arrow keys over an inert tool's tab", () => {
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(0, 100)]} />);
    fireEvent.click(tile("suggested"));
    fireEvent.keyDown(screen.getByRole("tab", { name: copy.tools.suggested.name }), { key: "ArrowRight" });
    // Proposed cuts is inert at 100, so the next stop wraps to All tools: the landing.
    expect(tile("cuts")?.hasAttribute("data-inert")).toBe(true);
  });

  it("still reads when a shortcut opens a tool on the first render", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} request={{ tool: "cuts", nonce: 1 }} />);
    // Open from the first render, but its panel waits for the hub's read, which seeds the visit.
    expect(screen.queryByRole("heading", { name: copy.tools.cuts.name })).toBeNull();
    expect(await screen.findByRole("heading", { name: copy.tools.cuts.name })).toBeTruthy();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("applies only the newest read when two overlap", async () => {
    let first!: (t: HubTiles) => void;
    let second!: (t: HubTiles) => void;
    read.mockImplementationOnce(() => new Promise((r) => { first = r; }));
    read.mockImplementationOnce(() => new Promise((r) => { second = r; }));
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} />);
    // The second read: back to the tiles from a tool.
    fireEvent.click(tile("suggested"));
    fireEvent.click(screen.getByRole("tab", { name: copy.allTools }));
    await act(async () => { second({ suggested_changes: { kind: "ok", at: "2026-10-03T15:00:00Z", total: 5, accepted: 2 }, proposed_cuts: null }); });
    await act(async () => { first({ suggested_changes: { kind: "running", startedAt: new Date().toISOString() }, proposed_cuts: null }); });
    expect(tile("suggested").hasAttribute("data-running")).toBe(false);
    expect(tile("suggested").textContent).toContain(copy.outcome.applied(2, 5));
  });

  it("labels the open tool as the selected tab's panel", () => {
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} />);
    fireEvent.click(tile("cuts"));
    const panel = screen.getByRole("tabpanel");
    expect(panel.getAttribute("aria-labelledby")).toBe(screen.getByRole("tab", { name: copy.tools.cuts.name }).id);
    expect(screen.getByRole("tab", { name: copy.tools.cuts.name }).getAttribute("aria-controls")).toBe(panel.id);
  });

  it("puts focus on the Tuning heading when the tool left has gone inert", async () => {
    const { rerender } = render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(1)]} />);
    fireEvent.click(tile("cuts"));
    // The last cut lands: the deck is at 100 and the tool is no longer offered.
    rerender(<TuningHub deckId="d" drawn tools={[suggested(), cuts(0, 100)]} />);
    fireEvent.click(screen.getByRole("tab", { name: copy.allTools }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: copy.title })));
  });

  it("stays drawn for the visit when the last cut takes an unread deck to 100", async () => {
    const { rerender } = render(<TuningHub deckId="d" drawn tools={[suggested(false), cuts(1)]} />);
    await waitFor(() => expect(read).toHaveBeenCalled());
    await act(async () => {});
    fireEvent.click(tile("cuts"));
    // No reading and no longer over: on arrival this deck would draw no hub at all.
    rerender(<TuningHub deckId="d" drawn={false} tools={[suggested(false), cuts(0, 100)]} />);
    expect(screen.getByRole("heading", { name: copy.tools.cuts.name })).toBeTruthy();
  });

  it("resets to the landing when it mounts again (the Analysis tabpanel unmounts on a tab switch)", () => {
    const { unmount } = render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} />);
    fireEvent.click(tile("cuts"));
    unmount();
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6)]} />);
    expect(tile("cuts")).not.toBeNull();
  });
});

describe("TuningHub History", () => {
  const history: HubToolSpec = { tool: "history" };
  const row = {
    id: "run:00000000-0000-4000-8000-000000000001", tool: "suggested" as const, tier: "credit" as const, outcome: "ok" as const,
    at: "2026-10-03T21:12:00Z", summary: { kind: "suggestedOk" as const, in: 5, out: 5, added: 2, cut: 2, rejected: 1 },
  };

  it("draws History as the last tile, its status counting every run and the runs in flight", async () => {
    read.mockResolvedValue({ ...empty, history: { runs: 12, running: 1 } });
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6), history]} />);
    const tiles = [...document.querySelectorAll("[data-tool-tile]")].map((t) => t.getAttribute("data-tool-tile"));
    expect(tiles).toEqual(["suggested", "cuts", "history"]);
    // Literal figures, so a swap of the two fields (or the wrong field) cannot pass.
    await waitFor(() => expect(tile("history").textContent).toContain("12 runs · 1 running"));
    expect(copy.tools.history.runs(1, 0)).toBe("1 run");
    expect(tile("history").textContent).toContain(copy.tools.history.purpose);
  });

  it("opens History in place, a past run inside it, and the phone's switch slot goes back to the list", async () => {
    // A run with nothing to load opens read-only in History; one with lines reopens in its tool.
    readHistoryPage.mockResolvedValue({ rows: [{ ...row, outcome: "failed", summary: { kind: "none" } }], nextCursor: null });
    readPast.mockResolvedValue({ kind: "suggested", at: row.at, outcome: "failed", readVersion: 3, moved: 2, lines: [] });
    render(<TuningHub deckId="d" drawn tools={[suggested(), cuts(6), history]} />);
    fireEvent.click(tile("history"));
    await waitFor(() => expect(document.querySelector("[data-history-row]")).not.toBeNull());
    expect(readHistoryPage).toHaveBeenCalledWith("d", null, null);
    // The chips name the hub's other tools only.
    expect(within(screen.getByRole("radiogroup")).getAllByRole("radio")).toHaveLength(3);
    fireEvent.click(document.querySelector("[data-history-row]")!);
    await waitFor(() => expect(document.querySelector("[data-past-run]")).not.toBeNull());
    // Phone: `‹ History` in place of `‹ Tuning`.
    expect(document.querySelector("[data-tool-picker]")).toBeNull();
    fireEvent.click(document.querySelector("[data-history-back]")!);
    await waitFor(() => expect(document.querySelector("[data-history-row]")).not.toBeNull());
    expect(document.querySelector("[data-tool-picker]")).not.toBeNull();
  });
});

describe("TuningHub and the visit baseline", () => {
  it("records each drawn tool's state as the visit's baseline from its own read, before any tool opens", async () => {
    resetDeckVisitForTests();
    noteDeckRoute("/decks/11111111-1111-4111-8111-111111111111");
    read.mockResolvedValue({ ...empty, seen: { suggested: { okKey: "100", runId: "r1" }, cuts: { okKey: null, runId: null } } });
    render(<TuningHub deckId="11111111-1111-4111-8111-111111111111" drawn tools={[suggested(), cuts(6)]} />);
    await waitFor(() => expect(read).toHaveBeenCalled());
    await act(async () => {});
    // A later first read by the tool itself (a run settled meanwhile) gets the hub's baseline back.
    expect(visitBaseline("11111111-1111-4111-8111-111111111111", "suggested", { okKey: "200", runId: "r2" })).toEqual({ okKey: "100", runId: "r1" });
  });
});

describe("TuningHub: History reopens a run in its own tool (re-review)", () => {
  const RUN = "22222222-2222-4222-8222-222222222222";
  const COUNT = "33333333-3333-4333-8333-333333333333";
  const FAILED = "44444444-4444-4444-8444-444444444444";
  const at = "2026-10-12T16:31:55.438Z";
  const rows: HistoryRow[] = [
    { id: `run:${RUN}`, tool: "cuts", tier: "deeper", outcome: "ok", at, summary: { kind: "cutsDeeperOk", named: 11, asked: 11, cut: 1, kept: 0 } },
    { id: `count:${COUNT}`, tool: "cuts", tier: "free", outcome: "ok", at, summary: { kind: "cutsFree", over: 10, roles: [{ label: "draw", over: 1 }] } },
    { id: `run:${FAILED}`, tool: "suggested", tier: "credit", outcome: "failed", at, summary: { kind: "none" } },
  ];
  // Stands in for a tool panel: says what the hub handed it.
  function Probe({ tool }: { tool: "cuts" | "suggested" }) {
    const review = useReviewRun(tool);
    return <h2 id={tool === "cuts" ? "cuts-heading" : "tuning-heading"} data-probe={review ? review.runId ?? "today" : "ordinary"}>{tool}</h2>;
  }
  const tools: HubToolSpec[] = [
    { tool: "suggested", panel: <Probe tool="suggested" /> },
    { tool: "cuts", panel: <Probe tool="cuts" />, over: 10, total: 110 },
    { tool: "history" },
  ];
  const probe = () => document.querySelector("[data-probe]")?.getAttribute("data-probe");
  const openHistory = async () => {
    readPast.mockClear();
    readHistoryPage.mockResolvedValue({ rows, nextCursor: null });
    render(<TuningHub deckId="d" drawn tools={tools} />);
    await waitFor(() => expect(read).toHaveBeenCalled());
    fireEvent.click(tile("history"));
    await waitFor(() => expect(document.querySelectorAll("[data-history-row]")).toHaveLength(rows.length));
  };
  const row = (id: string) => document.querySelector(`[data-history-row="${id}"]`) as HTMLElement;

  it("opens a deeper look in Proposed cuts with that run loaded, under its note, and goes back to its row", async () => {
    await openHistory();
    fireEvent.click(row(`run:${RUN}`));
    await waitFor(() => expect(probe()).toBe(RUN));
    expect(screen.getByText(copy.history.review.note.cuts(historyDate(at)))).toBeTruthy();
    expect(readPast).not.toHaveBeenCalled();
    fireEvent.click(within(document.querySelector("[data-review-note]") as HTMLElement).getByRole("button", { name: copy.history.back }));
    await waitFor(() => expect(document.activeElement?.getAttribute("data-history-row")).toBe(`run:${RUN}`));
  });

  it("opens a free count's tool on the deck as it is now, with what the count found", async () => {
    await openHistory();
    fireEvent.click(row(`count:${COUNT}`));
    await waitFor(() => expect(probe()).toBe("today"));
    expect(screen.getByText(copy.history.review.counted(historyDate(at), summaryText(rows[1])))).toBeTruthy();
  });

  it("opens a run still in flight in its tool as any opening does, with no note", async () => {
    rows.push({ id: "run:55555555-5555-4555-8555-555555555555", tool: "suggested", tier: "credit", outcome: "running", at, summary: { kind: "none" } });
    try {
      await openHistory();
      fireEvent.click(row("run:55555555-5555-4555-8555-555555555555"));
      await waitFor(() => expect(probe()).toBe("ordinary"));
      expect(document.querySelector("[data-review-note]")).toBeNull();
    } finally {
      rows.pop();
    }
  });

  it("keeps the read-only view for a run with nothing to load", async () => {
    readPast.mockResolvedValue({ kind: "suggested", at, outcome: "failed", readVersion: null, moved: null, lines: [] });
    await openHistory();
    fireEvent.click(row(`run:${FAILED}`));
    await waitFor(() => expect(readPast).toHaveBeenCalledWith("d", `run:${FAILED}`));
    expect(probe()).toBeUndefined();
  });

  it("shows a run read-only in History when its tool has nothing to draw (Suggested changes before a reading)", async () => {
    readPast.mockResolvedValue({ kind: "suggested", at, outcome: "ok", readVersion: null, moved: null, lines: [{ cut: "Divination", add: "Rhystic Study", verdict: "open", reason: "Draws more.", cites: [] }] });
    readPast.mockClear();
    readHistoryPage.mockResolvedValue({ rows: [{ ...rows[0], id: "run:66666666-6666-4666-8666-666666666666", tool: "suggested", tier: "credit", summary: { kind: "suggestedOk", in: 1, out: 1, added: 0, cut: 0, rejected: 0 } }], nextCursor: null });
    render(<TuningHub deckId="d" drawn tools={[{ tool: "suggested", panel: null }, tools[1], tools[2]]} />);
    await waitFor(() => expect(read).toHaveBeenCalled());
    fireEvent.click(tile("history"));
    await waitFor(() => expect(document.querySelector("[data-history-row]")).not.toBeNull());
    fireEvent.click(document.querySelector("[data-history-row]")!);
    await waitFor(() => expect(screen.getByText("Draws more.")).toBeTruthy());
    expect(readPast).toHaveBeenCalledWith("d", "run:66666666-6666-4666-8666-666666666666");
    expect(document.querySelector("[data-review-note]")).toBeNull();
  });

  it("shows a run in flight in History's own view when its tool is inert now (cuts on a deck back at 100)", async () => {
    readPast.mockClear();
    readPast.mockResolvedValue({ kind: "cutsDeeper", at, outcome: "running", readVersion: null, moved: null, lines: [] });
    const running: HistoryRow = { id: "run:77777777-7777-4777-8777-777777777777", tool: "cuts", tier: "deeper", outcome: "running", at, summary: { kind: "none" } };
    readHistoryPage.mockResolvedValue({ rows: [running], nextCursor: null });
    render(<TuningHub deckId="d" drawn tools={[tools[0], { tool: "cuts", panel: <Probe tool="cuts" />, over: 0, total: 100 }, tools[2]]} />);
    await waitFor(() => expect(read).toHaveBeenCalled());
    fireEvent.click(tile("history"));
    await waitFor(() => expect(document.querySelector("[data-history-row]")).not.toBeNull());
    fireEvent.click(document.querySelector("[data-history-row]")!);
    await waitFor(() => expect(readPast).toHaveBeenCalledWith("d", running.id));
    expect(probe()).toBeUndefined();
  });

  it("opens an Improve my mana help read in Mana Balance with its id and color, under its note", async () => {
    function ManaProbe() {
      const review = useReviewRun("mana");
      return <h2 id="mana-heading" data-probe={review ? `${review.runId}:${review.color}` : "ordinary"}>mana</h2>;
    }
    const HELP = "99999999-9999-4999-8999-999999999999";
    readHistoryPage.mockResolvedValue({ rows: [{ id: `count:${HELP}`, tool: "mana", tier: "free", outcome: "ok", at, summary: { kind: "manaHelp", color: "G", trades: 2 } }], nextCursor: null });
    render(<TuningHub deckId="d" drawn tools={[tools[0], { tool: "mana", panel: <ManaProbe /> }, tools[2]]} />);
    await waitFor(() => expect(read).toHaveBeenCalled());
    fireEvent.click(tile("history"));
    await waitFor(() => expect(document.querySelector("[data-history-row]")).not.toBeNull());
    fireEvent.click(document.querySelector("[data-history-row]")!);
    await waitFor(() => expect(probe()).toBe(`${HELP}:G`));
    expect(screen.getByText(copy.history.review.note.mana(historyDate(at)))).toBeTruthy();
  });

  it("drops the run when the tool is opened any other way", async () => {
    await openHistory();
    fireEvent.click(row(`run:${RUN}`));
    await waitFor(() => expect(probe()).toBe(RUN));
    fireEvent.click(screen.getByRole("tab", { name: copy.tools.suggested.name }));
    fireEvent.click(screen.getByRole("tab", { name: copy.tools.cuts.name }));
    await waitFor(() => expect(probe()).toBe("ordinary"));
    expect(document.querySelector("[data-review-note]")).toBeNull();
  });
});

// THE TAB ROW NEVER STANDS OVER AN EMPTY PANEL (Hugh, 2026-10-14). The repro: Proposed cuts run and
// cut down to 99, then the deck analyzed; the analysis writes the overview's Key cards into the cuts
// fingerprint, so the panel's next read finds its result no longer current, and at the line it drew
// nothing under a tab row that still had Proposed cuts selected. The real panel is mounted here.
describe("the tab row and its panel", () => {
  const countAt = (over: number, extra: Partial<CutsPanel> = {}): CutsPanel => ({
    run: null, items: [], itemsReport: null, lastOkFingerprint: null, lastOkAt: null, modelVersionMoved: false,
    allowance: { used: 1, limit: 3, reopensAt: null, nextAt: null },
    total: 100 + over, bodySize: 99, over, commander: "Gishath", allLocked: false, lockedCount: 4, keyCount: 6,
    declaredBracket: 3, edhrecDecks: 2140, thin: false,
    rows: [{ key: "role:ramp", source: "role", label: "Ramp", figure: 14, note: "rec 10 · 4 over" }],
    chips: { medianPct: 38, flagCounts: {}, declared: 3 },
    resultCurrent: false, asked: over, ...extra,
  });
  const deps = (read: CutsDeps["read"]): CutsDeps => ({
    read, run: vi.fn(async () => ({ ok: true as const })), cut: vi.fn(async () => ({ ok: true as const })), send: vi.fn(async () => ({ ok: true as const })),
    undo: vi.fn(async () => ({ ok: true as const })), keep: vi.fn(async () => ({ ok: true as const })),
    restore: vi.fn(async () => ({ ok: true as const })),
  });
  const realCuts = (d: CutsDeps, over: number, revision: string): HubToolSpec => ({
    tool: "cuts", over, total: 100 + over,
    panel: <CutsPanelView deckId="d" deps={d} freshEachVisit finishInPlace revision={revision} />,
  });
  const panelText = () => (document.querySelector("#tuning-tool-panel")?.textContent ?? "").trim();

  beforeEach(() => {
    resetDeckVisitForTests();
    readHistoryPage.mockResolvedValue({ rows: [], nextCursor: null });
  });

  it("keeps Proposed cuts drawn under its tab once a re-read at the line finds the result gone", async () => {
    const cutsRead = vi.fn<CutsDeps["read"]>().mockResolvedValueOnce(countAt(3)).mockResolvedValue(countAt(0, { total: 100 }));
    const d = deps(cutsRead);
    const { rerender } = render(<TuningHub deckId="d" drawn tools={[suggested(false), realCuts(d, 3, "a"), { tool: "history" }]} />);
    await waitFor(() => expect(read).toHaveBeenCalledWith("d"));
    await act(async () => {});
    fireEvent.click(tile("cuts"));
    await screen.findByRole("heading", { name: deckCutsCopy.panel.heading });
    // The deck reaches the line and the page's revision moves: the panel reads again.
    rerender(<TuningHub deckId="d" drawn tools={[suggested(false), realCuts(d, 0, "b"), { tool: "history" }]} />);
    await waitFor(() => expect(cutsRead).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(screen.getByRole("tablist")).toBeTruthy();
    expect(screen.getByRole("tab", { name: copy.tools.cuts.name }).getAttribute("aria-selected")).toBe("true");
    expect(panelText()).not.toBe("");
    // Nothing was cut from a result here: the neutral head, exactly, then the body.
    const done = screen.getByTestId("cuts-done");
    expect(done.querySelector("[data-done=head]")?.textContent).toBe("Back to 99 / 99.");
    expect(done.querySelector("[data-done=body]")?.textContent).toBe(deckCutsCopy.panel.done.body);
  });

  it("never draws the tab row over an empty panel, for every tool, once its read has landed", async () => {
    const d = deps(vi.fn(async () => countAt(0, { total: 100 })));
    for (const tool of ["cuts", "history"] as const) {
      const { unmount } = render(
        <TuningHub deckId="d" drawn request={{ tool, nonce: 1 }} tools={[suggested(false), realCuts(d, 0, "a"), { tool: "history" }]} />,
      );
      await waitFor(() => expect(document.querySelector("#tuning-tool-panel")).not.toBeNull());
      await waitFor(() => expect(panelText()).not.toBe(""));
      if (tool === "cuts") expect(screen.getByTestId("cuts-done").querySelector("[data-done=head]")?.textContent).toBe("Back to 99 / 99.");
      unmount();
    }
  });
});
