import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { GuidedState } from "../../../lib/guided/store";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";

const capture = vi.hoisted(() => vi.fn());
vi.mock("../../../lib/sentry/capture-client", () => ({ captureClientError: capture }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./use-guided-run", () => ({ useGuidedRun: (_deckId: string, run: GuidedState) => ({ run, starting: false, refused: false, retry: () => {}, lost: false }) }));
vi.mock("./guided-run-view", () => ({
  GuidedRunPage: ({ g, onOpenDeck }: { g: { run: GuidedState }; onOpenDeck: () => void }) => (
    <section data-testid="gate">{g.run.state}<button type="button" onClick={onOpenDeck}>open</button></section>
  ),
  GuidedRunDialog: ({ revisit, onClose }: { revisit?: boolean; onClose: () => void }) => (
    <div role="dialog" data-revisit={revisit ? "yes" : "no"}><button type="button" onClick={onClose}>back</button></div>
  ),
}));
vi.mock("../../cards/card-detail-provider", () => ({ CardDetailProvider: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

const { GuidedGate, dropBuildingParam, gateShows, markShows, useGuidedBuildOverview } = await import("./guided-gate");

const run = (over: Partial<GuidedState> = {}): GuidedState => ({
  id: "r1", kind: "draft", draftApplied: null, readySeenAt: null, state: "running", strategyKey: "landfall", strategyLabel: "Lands matter",
  createdAt: new Date("2026-12-21T05:00:00Z"), pairs: [], buyTotalCents: null, bracketBefore: null, bracketAfter: null, bracketTarget: 3,
  poolMode: "cap", budgetCents: null, kept: [], direction: null, errorClass: null, ...over,
});

function MenuRow() {
  const open = useGuidedBuildOverview();
  return open ? <button type="button" onClick={open}>{guidedBuildCopy.menu.row}</button> : <span>no row</span>;
}

describe("gateShows and markShows (addendum-guided-wait G1, G3, M1)", () => {
  it("gates a drafted run while it runs and until its result is opened; never a swaps run", () => {
    expect(gateShows(run())).toBe(true);
    expect(gateShows(run({ state: "done" }))).toBe(true);
    expect(gateShows(run({ state: "failed" }))).toBe(true);
    expect(gateShows(run({ state: "done", readySeenAt: new Date() }))).toBe(false);
    expect(gateShows(run({ kind: "swaps" }))).toBe(false);
    expect(gateShows(null)).toBe(false);
  });

  it("offers How it was built only on a seen drafted run that landed cards", () => {
    const seen = { readySeenAt: new Date() };
    expect(markShows(run({ state: "done", ...seen }))).toBe(true);
    expect(markShows(run({ state: "short", ...seen }))).toBe(true);
    expect(markShows(run({ state: "failed", ...seen }))).toBe(false);
    expect(markShows(run({ state: "done" }))).toBe(false);
    expect(markShows(run({ kind: "swaps", state: "done", ...seen }))).toBe(false);
  });
});

describe("GuidedGate", () => {
  it("draws the wait in the deck's place, and Open reveals the deck, marks it seen and offers the overview again", () => {
    const onSeen = vi.fn();
    render(<GuidedGate deckId="d1" deckName="Zimone" initial={run({ state: "done" })} onSeen={onSeen}><p>the deck</p><MenuRow /></GuidedGate>);
    expect(screen.getByTestId("gate").textContent).toContain("done");
    expect(screen.queryByText("the deck")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "open" }));
    expect(onSeen).toHaveBeenCalledWith("r1");
    expect(screen.getByText("the deck")).toBeTruthy();
    act(() => { fireEvent.click(screen.getByRole("button", { name: guidedBuildCopy.menu.row })); });
    expect(screen.getByRole("dialog").getAttribute("data-revisit")).toBe("yes");
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("catches a mark that rejects, and hands focus to the deck's heading once Open reveals it", async () => {
    const onSeen = vi.fn(() => Promise.reject(new Error("offline")));
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    render(<main><GuidedGate deckId="d1" deckName="Zimone" initial={run({ state: "done" })} onSeen={onSeen}><h1>Zimone</h1></GuidedGate></main>);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "open" })); });
    expect(onSeen).toHaveBeenCalledWith("r1");
    expect(capture).toHaveBeenCalledWith("guided.seen", expect.any(Error));
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Zimone" }));
    // Hugh, 2026-12-21: the deck opens at its top, not at the offset the result page was scrolled to.
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    scrollTo.mockRestore();
  });

  it("draws the deck with no menu row for a swaps run or a failed one already seen", () => {
    const { unmount } = render(<GuidedGate deckId="d1" deckName="Zimone" initial={run({ kind: "swaps", state: "running" })} onSeen={() => {}}><p>the deck</p><MenuRow /></GuidedGate>);
    expect(screen.getByText("the deck")).toBeTruthy();
    expect(screen.getByText("no row")).toBeTruthy();
    unmount();
    render(<GuidedGate deckId="d1" deckName="Zimone" initial={run({ state: "failed", readySeenAt: new Date() })} onSeen={() => {}}><p>the deck</p><MenuRow /></GuidedGate>);
    expect(screen.getByText("no row")).toBeTruthy();
  });
});

describe("dropBuildingParam (Hugh, 2026-12-21: the deck flashed before the build page)", () => {
  const fake = (href: string) => {
    const replaceState = vi.fn();
    return { w: { location: { href } as Location, history: { state: { s: 1 }, replaceState } as unknown as History }, replaceState };
  };

  it("drops ?guided=building and keeps the rest of the address", () => {
    const { w, replaceState } = fake("https://x.test/decks/d1?guided=building&tab=deck#cards");
    dropBuildingParam(w);
    // Null, never the current state: Next's router skips a state carrying its own marks and would put the param back.
    expect(replaceState).toHaveBeenCalledWith(null, "", "/decks/d1?tab=deck#cards");
  });

  it("keeps the param while the gate holds the page, and drops it once Open reveals the deck", () => {
    window.history.replaceState(null, "", "/decks/d1?guided=building");
    render(<GuidedGate deckId="d1" deckName="Zimone" initial={run({ state: "done" })} onSeen={vi.fn()}><p>the deck</p></GuidedGate>);
    // A reload mid-build still loads on the wait's shape.
    expect(window.location.search).toBe("?guided=building");
    fireEvent.click(screen.getByRole("button", { name: "open" }));
    expect(window.location.search).toBe("");
    expect(window.location.pathname).toBe("/decks/d1");
  });

  it("leaves any other address alone", () => {
    const { w, replaceState } = fake("https://x.test/decks/d1?guided=refused");
    dropBuildingParam(w);
    expect(replaceState).not.toHaveBeenCalled();
  });
});
