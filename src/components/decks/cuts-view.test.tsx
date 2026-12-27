import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { deckCutsCopy, cutsPickWords } from "../../lib/copy/deck-cuts";
import { maybeCopy } from "../../lib/copy/maybe";
import { suggestedChangesV2Copy } from "../../lib/copy/suggested-changes-v2";
import type { CutItem, CutsPanel } from "../../lib/tuning/cuts-state";
import { CutRowView, CutsFailedView, CutsView, type CutsViewProps } from "./cuts-view";

// No module mock on purpose: the view draws from props alone, so it renders with no card-detail provider, no server
// action and no auth. A regression that pulls any of them in fails at import, before a case runs.
const copy = deckCutsCopy.panel;

const panel: CutsPanel = {
  run: null,
  items: [],
  itemsReport: null,
  lastOkFingerprint: null,
  lastOkAt: null,
  modelVersionMoved: false,
  allowance: { used: 0, limit: 5, reopensAt: null, nextAt: null },
  review: null,
  total: 110,
  bodySize: 99,
  over: 10,
  commander: "Zul Ashur, Lich Lord",
  allLocked: false,
  lockedCount: 0,
  keyCount: 8,
  declaredBracket: 2,
  edhrecDecks: 3309,
  thin: false,
  rows: [{ key: "role:draw", source: "role", label: "Fixture row label", figure: 8, note: "rec 7 · 1 over" }],
  chips: { medianPct: 46, flagCounts: {}, declared: 2 },
  resultCurrent: false,
  asked: 0,
};

const item = (id: string, verdict: CutItem["verdict"] = "pending"): CutItem => ({
  id, cutOracleId: `o-${id}`, cutName: `Card ${id}`, cutTypeLine: "Creature", cutImageUri: null,
  reason: `Why ${id} goes.`, evidence: [], position: 0, verdict,
});

const base = (over: Partial<CutsViewProps> = {}): CutsViewProps => ({
  panel, verdictOf: (i) => i.verdict, running: false, failed: false, refusedRun: false, resultShown: false,
  priorResult: false, reviewing: false, elapsed: "0:00", refused: null, announced: "", onPress: vi.fn(),
  renderRow: (i) => <span>{i.cutName}</span>, ...over,
});

afterEach(cleanup);

describe("CutsView draws from props alone", () => {
  it("draws the count and the Look deeper offer, and the press goes to the handler it was given", () => {
    const onPress = vi.fn();
    render(<CutsView {...base({ onPress })} />);
    expect(screen.getByRole("heading", { name: copy.heading })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: deckCutsCopy.panel.deeper.actionAria }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("draws the running band with the clock it was handed, in place of the offer", () => {
    render(<CutsView {...base({ running: true, elapsed: "1:07" })} />);
    expect(screen.getByText(copy.deeper.pending)).toBeTruthy();
    expect(screen.getByText(`${copy.deeper.pendingRead} · 1:07`)).toBeTruthy();
    expect(screen.queryByRole("button", { name: deckCutsCopy.panel.deeper.actionAria })).toBeNull();
  });

  it("draws the named rows through renderRow, with one line for the cuts the run came back short of", () => {
    const items = [item("a"), item("b")];
    render(<CutsView {...base({ panel: { ...panel, items, asked: 3, resultCurrent: true }, resultShown: true })} />);
    expect(screen.getByText("Card a")).toBeTruthy();
    expect(screen.getByText("Card b")).toBeTruthy();
    expect(screen.getByTestId("cuts-more")).toBeTruthy();
  });

  it("says a run's list is most impactful first, and not one from before runs were asked for the order", () => {
    const items = [item("a"), item("b")];
    const report = { askedCount: 2, survivedCount: 2, keptCount: 2, over: 2, drops: [] };
    const shown = (itemsReport: CutsPanel["itemsReport"]) => <CutsView {...base({ panel: { ...panel, items, asked: 2, itemsReport, resultCurrent: true }, resultShown: true })} />;
    const { rerender } = render(shown({ ...report, named: 5 }));
    expect(screen.getByText(suggestedChangesV2Copy.results.order)).toBeTruthy();
    rerender(shown(report));
    expect(screen.queryByText(suggestedChangesV2Copy.results.order)).toBeNull();
  });

  it("draws a refusal the panel kept", () => {
    render(<CutsView {...base({ refused: "That card is locked." })} />);
    expect(screen.getByRole("alert").textContent).toContain("That card is locked.");
  });

  it("draws the failed frame with no props but the heading ref", () => {
    render(<CutsFailedView />);
    expect(screen.getByRole("heading", { name: (n) => n.endsWith(copy.failed.heading) })).toBeTruthy();
  });
});

describe("CutRowView", () => {
  const row = (over: Partial<Parameters<typeof CutRowView>[0]> = {}) => (
    <CutRowView item={item("a")} verdict="pending" reviewing={false} chipSet={panel.chips} busy={false}
      onAnswer={vi.fn()} onOpen={vi.fn()} {...over} />
  );

  it("offers Cut and Keep, and reports each press by kind", () => {
    const onAnswer = vi.fn();
    render(row({ onAnswer }));
    fireEvent.click(screen.getByRole("button", { name: copy.cut }));
    fireEvent.click(screen.getByRole("button", { name: copy.keep }));
    expect(onAnswer.mock.calls).toEqual([["cut"], ["keep"]]);
  });

  it("opens the card from the name, with the hover and intent handlers it was handed", () => {
    const onOpen = vi.fn();
    const onMouseEnter = vi.fn();
    render(row({ onOpen, previewHandlers: { onMouseEnter } }));
    const name = screen.getByRole("button", { name: "Card a" });
    fireEvent.mouseEnter(name);
    fireEvent.click(name);
    expect(onMouseEnter).toHaveBeenCalled();
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("draws an answered cut with its undo, and a kept one with its show-again", () => {
    const onAnswer = vi.fn();
    render(row({ verdict: "accepted", onAnswer }));
    expect(screen.getByTestId("answered-cut")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: copy.undo }));
    expect(onAnswer).toHaveBeenCalledWith("undo");
    cleanup();
    render(row({ verdict: "dismissed", onAnswer }));
    fireEvent.click(screen.getByRole("button", { name: copy.showAgain }));
    expect(onAnswer).toHaveBeenLastCalledWith("restore");
  });

  it("disables every press while one is in flight", () => {
    render(row({ busy: true }));
    expect((screen.getByRole("button", { name: copy.cut }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: copy.keep }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("draws a reopened run's cut the deck has moved past as drawn, never offered", () => {
    render(row({ reviewing: true, item: { ...item("a"), inDeck: false } }));
    expect(screen.getByTestId("answered-broken")).toBeTruthy();
    expect(screen.queryByRole("button", { name: copy.cut })).toBeNull();
  });

  it("draws an older run's cut whose reason did not hold with no line about it", () => {
    render(row({ item: { ...item("a"), reason: deckCutsCopy.unchecked } }));
    expect(screen.getByText("Card a")).toBeTruthy();
    expect(screen.queryByText(deckCutsCopy.unchecked)).toBeNull();
  });
});

describe("CutRowView: the Maybeboard press (C7)", () => {
  const row = (over: Partial<Parameters<typeof CutRowView>[0]> = {}) => (
    <CutRowView item={item("a")} verdict="pending" reviewing={false} chipSet={panel.chips} busy={false}
      onAnswer={vi.fn()} onOpen={vi.fn()} {...over} />
  );

  it("offers Send only where the deck has a box, and reports the press as send", () => {
    render(row());
    expect(screen.queryByRole("button", { name: maybeCopy.sendAria("Card a") })).toBeNull();
    cleanup();
    const onAnswer = vi.fn();
    render(row({ canSend: true, onAnswer }));
    fireEvent.click(screen.getByRole("button", { name: maybeCopy.sendAria("Card a") }));
    expect(onAnswer).toHaveBeenCalledWith("send");
  });

  it("answers a sent cut with Sent and its Undo, never Cut", () => {
    const onAnswer = vi.fn();
    render(row({ verdict: "accepted", sent: true, onAnswer }));
    const answered = screen.getByTestId("answered-sent");
    expect(answered.textContent).toContain(maybeCopy.sentTag);
    expect(screen.queryByTestId("answered-cut")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: copy.undo }));
    expect(onAnswer).toHaveBeenCalledWith("undo");
  });

  it("counts sends apart from cuts in the lead", () => {
    const state = { phase: "exact", chosen: 2, answered: 3, named: 3, open: 0 } as Parameters<typeof cutsPickWords>[0];
    const words = cutsPickWords(state, { bodySize: 99, asked: 3, sent: 1 });
    expect(words.lead).toContain(copy.leadPart(1, 1, 3, 0, copy.leadSent(1)));
    expect(copy.leadPart(1, 1, 3, 0, copy.leadSent(1))).toContain("one sent");
    expect(copy.leadPart(1, 1, 3, 0)).not.toContain("sent");
  });
});
