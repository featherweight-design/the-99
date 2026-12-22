import { describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import type { GuidedState } from "../../../lib/guided/store";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import { GuidedRunDialog, GuidedRunPage } from "./guided-run-view";

const copy = guidedBuildCopy.run;
const run = (over: Partial<GuidedState> = {}): GuidedState => ({
  id: "r1", kind: "draft", draftApplied: null, readySeenAt: null, state: "running", strategyKey: "landfall", strategyLabel: "Lands matter",
  createdAt: new Date(), pairs: [], buyTotalCents: null, bracketBefore: null, bracketAfter: null, bracketTarget: 3,
  poolMode: "cap", budgetCents: null, kept: [], direction: null, errorClass: null, ...over,
});
const page = (r: GuidedState, opening = false) => render(
  <GuidedRunPage deckId="d1" deckName="Zimone" g={{ run: r, starting: false, refused: false, retry: () => {}, lost: false }} onOpenDeck={() => {}} opening={opening} />,
);

describe("the guided v2 wait on the deck's page (addendum-guided-wait W1, W5)", () => {
  it("draws the staged wait for a drafted run before its first step is written, at its first row, with v2's held line", () => {
    page(run({ stage: null }));
    expect(screen.getByText(copy.staged.steps.pool.now)).toBeTruthy();
    expect(screen.getByText(copy.staged.held)).toBeTruthy();
    expect(screen.queryByText(copy.wait.held)).toBeNull();
  });

  it("keeps a swaps run on v1's wait and its held line", () => {
    page(run({ kind: "swaps", stage: null }));
    expect(screen.getByText(copy.wait.held)).toBeTruthy();
    expect(screen.queryByText(copy.staged.held)).toBeNull();
  });

  it("a failed drafted run's retry line names v2's 3 credits; a swaps run's names v1's", () => {
    const { unmount } = page(run({ state: "failed" }));
    expect(screen.getByText(copy.failed.v2.retryLine)).toBeTruthy();
    unmount();
    page(run({ kind: "swaps", state: "failed" }));
    expect(screen.getByText(copy.failed.retryLine)).toBeTruthy();
  });

  it("says where the overview goes on a drafted run's first view, and on no other (K11)", () => {
    const line = copy.result.again(guidedBuildCopy.menu.row);
    const { unmount } = page(run({ state: "done" }));
    expect(screen.getByText(line)).toBeTruthy();
    unmount();
    const g = { run: run({ state: "done" }), starting: false, refused: false, retry: () => {}, lost: false };
    render(<GuidedRunDialog deckId="d1" deckName="Zimone" g={g} revisit onClose={() => {}} />);
    expect(screen.getByText(copy.result.revisit.back)).toBeTruthy();
    expect(screen.queryByText(line)).toBeNull();
  });
});

describe("the guided v2 wait's bar creeps and never fills (Hugh, 2026-12-22)", () => {
  it("grows the current step's segment with time, short of full", () => {
    vi.useFakeTimers();
    try {
      const { container } = page(run({ stage: null }));
      const fill = () => container.querySelector("[aria-busy] .flex.h-\\[4px\\] > span > span") as HTMLElement;
      expect(fill().style.width).toBe("0%");
      act(() => { vi.advanceTimersByTime(2000); });
      const at2 = parseFloat(fill().style.width);
      expect(at2).toBeGreaterThan(25);
      act(() => { vi.advanceTimersByTime(60_000); });
      expect(parseFloat(fill().style.width)).toBeGreaterThan(at2);
      expect(parseFloat(fill().style.width)).toBeLessThanOrEqual(90);
    } finally {
      vi.useRealTimers();
    }
  });
});
