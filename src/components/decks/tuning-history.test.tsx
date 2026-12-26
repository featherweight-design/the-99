import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { readTuningHistory, readTuningPastRun } from "../../app/decks/tuning-hub-actions";
import { strategyIdeasCopy } from "../../lib/copy/strategy-ideas";
import { suggestedChangesV2Copy } from "../../lib/copy/suggested-changes-v2";
import { tuningHubCopy } from "../../lib/copy/tuning-hub";
import type { HistoryRow, PastRun } from "../../lib/tuning/history";
import { historyDate, PastRunView, summaryText, TuningHistory } from "./tuning-history";

vi.mock("../../app/decks/tuning-hub-actions", () => ({ readTuningHistory: vi.fn(), readTuningPastRun: vi.fn() }));
const readPage = vi.mocked(readTuningHistory);
const readPast = vi.mocked(readTuningPastRun);
const copy = tuningHubCopy.history;

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const rows: HistoryRow[] = [
  { id: `run:${U(1)}`, tool: "suggested", tier: "credit", outcome: "running", at: "2026-10-09T15:42:00Z", summary: { kind: "none" } },
  { id: `run:${U(2)}`, tool: "cuts", tier: "deeper", outcome: "ok", at: "2026-10-09T15:36:00Z", summary: { kind: "cutsDeeperOk", named: 5, asked: 6, cut: 2, kept: 1 } },
  { id: `count:${U(3)}`, tool: "cuts", tier: "free", outcome: "ok", at: "2026-10-09T15:30:00Z", summary: { kind: "cutsFree", over: 6, roles: [{ label: "ramp", over: 4 }, { label: "draw", over: 2 }] } },
  { id: `run:${U(4)}`, tool: "suggested", tier: "credit", outcome: "ok", at: "2026-10-03T21:12:00Z", summary: { kind: "suggestedOk", in: 5, out: 5, added: 2, cut: 2, rejected: 1 } },
  { id: `run:${U(5)}`, tool: "suggested", tier: "credit", outcome: "failed", at: "2026-09-26T18:50:00Z", summary: { kind: "none" } },
];

/** The hub owns the open past run; this stands in for it. */
function Host({ tools = ["suggested", "cuts"] as const, runs }: { tools?: readonly ("suggested" | "mana" | "cuts")[]; runs?: number | null }) {
  const [past, setPast] = useState<HistoryRow | null>(null);
  return <TuningHistory deckId="d" tools={tools} past={past} onOpenPast={setPast} runs={runs} />;
}

const rowEls = () => [...document.querySelectorAll("[data-history-row]")] as HTMLElement[];

beforeEach(() => {
  readPage.mockReset();
  readPast.mockReset();
  readPage.mockResolvedValue({ rows, nextCursor: null });
});

describe("summaryText", () => {
  it("writes each tool's line as the canvas fixtures do", () => {
    expect(summaryText(rows[1])).toBe("5 of 6 named · 2 cut, 1 kept");
    expect(summaryText(rows[2])).toBe("6 over · ramp 4 over, draw 2 over");
    expect(summaryText(rows[3])).toBe("5 in, 5 out · 2 added, 2 cut, 1 rejected");
    expect(summaryText(rows[0])).toBe(tuningHubCopy.history.summary.running.suggested);
    expect(summaryText(rows[4])).toBe(tuningHubCopy.history.summary.failed);
    expect(summaryText({ ...rows[3], outcome: "stopped" })).toBe(tuningHubCopy.history.summary.stopped.suggested);
    expect(summaryText({ ...rows[3], summary: { kind: "suggestedOk", in: 4, out: 4, added: 0, cut: 0, rejected: 0 } })).toBe("4 in, 4 out");
  });
});

describe("History A: Suggested changes v2 runs", () => {
  const v2 = suggestedChangesV2Copy.history;
  const v2Rows: HistoryRow[] = [
    { id: `run:${U(11)}`, tool: "suggested", tier: "credit", outcome: "running", at: "2026-10-28T14:02:00Z", summary: { kind: "none" },
      ask: { request: "More removal, and lean into the counters, and a very long tail that should be cut to one line", count: 10, phase: "cuts" } },
    { id: `run:${U(12)}`, tool: "suggested", tier: "credit", outcome: "short", at: "2026-10-27T21:40:00Z",
      summary: { kind: "suggestedV2", found: { add: 14, cut: 21 }, applied: { add: 14, cut: 14 }, capCents: 200 },
      ask: { request: "Rebuild around the counters", count: 20, phase: "cuts" } },
    { id: `run:${U(13)}`, tool: "suggested", tier: "refunded", outcome: "short", at: "2026-10-27T09:15:00Z",
      summary: { kind: "suggestedV2", found: { add: 8, cut: 15 }, applied: { add: 0, cut: 0 }, capCents: null },
      ask: { request: null, count: 10, phase: "cuts" } },
    { id: `run:${U(14)}`, tool: "suggested", tier: "credit", outcome: "ok", at: "2026-09-30T18:22:00Z", summary: { kind: "suggestedOk", in: 5, out: 5, added: 2, cut: 2, rejected: 4 } },
  ];

  it("says asked · found · applied, the cap it read, nothing applied, and the list a run in flight is on", () => {
    expect(summaryText(v2Rows[0])).toBe("10 in, 10 out · choosing cuts");
    expect(summaryText({ ...v2Rows[0], ask: { ...v2Rows[0].ask!, phase: "additions" } })).toBe(`10 in, 10 out · ${tuningHubCopy.runningWords.suggested}`);
    expect(summaryText(v2Rows[1])).toBe("20 asked · 14 + 21 found under $2 · 14 + 14 applied");
    expect(summaryText(v2Rows[2])).toBe("10 asked · 8 + 15 found · nothing applied");
    expect(summaryText({ ...v2Rows[1], summary: { ...(v2Rows[1].summary as never as object), capCents: 250 } as HistoryRow["summary"] }))
      .toBe("20 asked · 14 + 21 found under $2.50 · 14 + 14 applied");
    // The cap is named only on a short run, where it explains the count.
    // An ok run leads with its count as You asked writes it, and names no cap (History A's Oct 26 row).
    expect(summaryText({ ...v2Rows[1], outcome: "ok" })).toBe("20 in, 20 out · 14 + 21 found · 14 + 14 applied");
    expect(summaryText({
      ...v2Rows[1], outcome: "ok", ask: { request: "x", count: 3, phase: "cuts" },
      summary: { kind: "suggestedV2", found: { add: 5, cut: 5 }, applied: { add: 3, cut: 3 }, capCents: null },
    })).toBe("3 in, 3 out · 5 + 5 found · 3 + 3 applied");
    // A refunded run keeps `N asked` whatever its outcome.
    expect(summaryText({ ...v2Rows[2], outcome: "ok" })).toBe("10 asked · 8 + 15 found · nothing applied");
    // A v10 run keeps its stored summary.
    expect(summaryText(v2Rows[3])).toBe("5 in, 5 out · 2 added, 2 cut, 4 rejected");
  });

  it("quotes each v2 run's request on one line, says No request when there was none, and strikes a refunded tier", async () => {
    readPage.mockResolvedValue({ rows: v2Rows, nextCursor: null });
    render(<Host />);
    await waitFor(() => expect(rowEls()).toHaveLength(4));
    const [running, short, refunded, v1] = rowEls();
    const quote = running.querySelector("[data-history-request]")!;
    expect(quote.textContent).toBe(`“${v2Rows[0].ask!.request}”`);
    expect(quote.querySelector(".truncate")).not.toBeNull();
    expect(running.textContent).toContain("10 in, 10 out · choosing cuts");
    expect(within(running).getByText(copy.outcome.running)).toBeTruthy();
    expect(within(short).getByText(copy.outcome.short)).toBeTruthy();
    expect(short.getAttribute("aria-label")).toContain("“Rebuild around the counters”, 20 asked");
    expect(refunded.querySelector("[data-history-request]")!.textContent).toBe(v2.noRequest);
    const tier = refunded.querySelector('[data-tier="refunded"]') as HTMLElement;
    expect(tier.textContent).toBe(copy.tier.refunded);
    expect(tier.className).toContain("line-through");
    // A refunded short run's pill reads quiet, not as a warning (History.dc `.oc.rf`).
    expect(refunded.querySelector("[data-history-outcome]")!.className).toContain("text-[color:var(--fg-muted)]");
    expect(short.querySelector('[data-tier="credit"]')).not.toBeNull();
    // A v10 run: no quote, its summary as stored.
    expect(v1.querySelector("[data-history-ask]")).toBeNull();
    expect(v1.textContent).toContain("5 in, 5 out · 2 added, 2 cut, 4 rejected");
  });
});

describe("a run aimed at a strategy", () => {
  it("names the strategy where a request is quoted, and says both to a screen reader", async () => {
    const row = (id: number, request: string | null): HistoryRow => ({
      id: `run:${U(id)}`, tool: "suggested", tier: "credit2", outcome: "ok", at: "2026-10-26T18:22:00Z",
      summary: { kind: "suggestedV2", found: { add: 6, cut: 6 }, applied: { add: 0, cut: 0 }, capCents: null }, ask: { request, count: 6, phase: "cuts", toward: "Sagas" },
    });
    readPage.mockResolvedValue({ rows: [row(31, "Keep it cheap"), row(32, null)], nextCursor: null });
    render(<Host />);
    await waitFor(() => expect(rowEls()).toHaveLength(2));
    const aimed = strategyIdeasCopy.toward.aimed("Sagas");
    expect(rowEls().map((r) => r.querySelector("[data-history-request]")!.textContent)).toEqual([aimed, aimed]);
    expect(rowEls()[0]!.getAttribute("aria-label")).toContain(`${aimed}, “Keep it cheap”`);
    expect(rowEls()[1]!.getAttribute("aria-label")).not.toContain(suggestedChangesV2Copy.history.noRequest);
  });
});

describe("History A's pills, on every tool's row (History.dc)", () => {
  it("rings ok in success ink and the credit tier in accent-shadow, on a v1 row and a v2 row alike", async () => {
    const v1 = rows[3];
    const v2: HistoryRow = {
      id: `run:${U(21)}`, tool: "suggested", tier: "credit", outcome: "ok", at: "2026-10-26T18:22:00Z",
      summary: { kind: "suggestedV2", found: { add: 5, cut: 5 }, applied: { add: 3, cut: 3 }, capCents: null }, ask: { request: "x", count: 3, phase: "cuts" },
    };
    const free = rows[2];
    readPage.mockResolvedValue({ rows: [v2, v1, free, rows[0]], nextCursor: null });
    render(<Host />);
    await waitFor(() => expect(rowEls()).toHaveLength(4));
    for (const el of rowEls().slice(0, 2)) {
      const pill = el.querySelector("[data-history-outcome]")!;
      expect(pill.className).toContain("border");
      expect(pill.className).toContain("text-[color:var(--success)]");
      expect(pill.className).toContain("[border-color:color-mix(in_oklab,var(--success)_45%,transparent)]");
      const tier = el.querySelector('[data-tier="credit"]')!;
      expect(tier.className).toContain("border-[color:var(--accent-shadow)]");
      expect(tier.className).toContain("text-[color:var(--accent-text)]");
    }
    // A free count's tier is ringed too, in its quiet ink; a run in flight's pill takes the accent-shadow ring.
    expect(rowEls()[2].querySelector('[data-tier="free"]')!.className).toContain("border-[color:var(--border-strong)]");
    expect(rowEls()[3].querySelector("[data-history-outcome]")!.className).toContain("border-[color:var(--accent-shadow)]");
  });
});

describe("historyDate", () => {
  it("is US short, month first, with the time on a 24-hour clock (History.dc `Oct 27 · 21:40`)", () => {
    expect(historyDate("2026-10-07T21:40:00")).toBe("Oct 7 · 21:40");
    // The morning keeps its leading zero (`Oct 27 · 09:15`), and midnight is 00, never 24.
    expect(historyDate("2026-10-27T09:15:00")).toBe("Oct 27 · 09:15");
    expect(historyDate("2026-10-27T00:05:00")).toBe("Oct 27 · 00:05");
  });
});

describe("HistoryList", () => {
  it("draws every row newest first under its month, with tier and outcome", async () => {
    render(<Host />);
    await waitFor(() => expect(rowEls()).toHaveLength(5));
    expect(readPage).toHaveBeenCalledWith("d", null, null);
    expect(screen.getByText("October 2026")).toBeTruthy();
    expect(screen.getByText("September 2026")).toBeTruthy();
    expect(rowEls().map((r) => r.getAttribute("data-outcome"))).toEqual(["running", "ok", "ok", "ok", "failed"]);
    expect(within(rowEls()[1]).getByText(copy.tier.deeper)).toBeTruthy();
    expect(within(rowEls()[2]).getByText(copy.tier.free)).toBeTruthy();
    // A run in flight (History.dc `.hrow.nw`): the accent-shadow edge on the raised fill.
    expect(rowEls()[0].className).toContain("shadow-[inset_0_0_0_1px_var(--accent-shadow)]");
    expect(rowEls()[0].className).toContain("bg-[var(--elevated-hover)]");
    expect(rowEls()[1].className).toContain("md:grid-cols-[24px_150px_minmax(0,1fr)_auto_auto_70px]");
    // Each month is a box: its band names the month, counts its runs and says what they cost; the foot closes the last.
    const boxes = [...document.querySelectorAll("[data-history] section")];
    expect(boxes).toHaveLength(2);
    // October: running and deeper (1 credit), a free count, one credit run = 2 credits; September: one credit run.
    expect(boxes[0].querySelector("h4")!.textContent).toContain(copy.month.runs(4));
    expect(boxes[0].textContent).toContain(copy.month.credits(3));
    expect(boxes[1].querySelector("h4")!.textContent).toContain(copy.month.runs(1));
    expect(boxes[1].textContent).toContain(copy.month.credits(1));
    expect(boxes[0].getAttribute("aria-labelledby")).toBe(boxes[0].querySelector("h4")!.id);
    expect(boxes[0].textContent).not.toContain(copy.foot);
    expect(boxes[1].textContent).toContain(copy.foot);
    // The failed row carries the failure mark before its word.
    expect(rowEls()[4].querySelector("svg path[fill-rule='evenodd']")).not.toBeNull();
    expect(screen.getByText(copy.foot)).toBeTruthy();
  });

  it("offers a chip per drawn tool, single select, and reads that tool's page on a press", async () => {
    render(<Host />);
    await waitFor(() => expect(rowEls()).toHaveLength(5));
    const group = screen.getByRole("radiogroup");
    const chips = within(group).getAllByRole("radio");
    // History.dc `.hchips`: `All · Suggested · Mana · Cuts`, the short tool words with no mark.
    expect(chips.map((c) => c.textContent)).toEqual(["All", "Suggested", "Cuts"]);
    expect(chips.some((c) => c.querySelector("svg"))).toBe(false);
    expect(chips[0].getAttribute("aria-checked")).toBe("true");
    // The default size: the 44px phone floor the old chips held, not compact's 40px.
    for (const c of chips) expect(c.className.split(" ")).toContain("min-h-[44px]");
    readPage.mockResolvedValueOnce({ rows: rows.filter((r) => r.tool === "cuts"), nextCursor: null });
    fireEvent.click(chips[2]);
    await waitFor(() => expect(readPage).toHaveBeenLastCalledWith("d", "cuts", null));
    await waitFor(() => expect(rowEls()).toHaveLength(2));
    expect(within(screen.getByRole("radiogroup")).getAllByRole("radio")[2].getAttribute("aria-checked")).toBe("true");
  });

  it("draws the Mana Balance chip only when that tool is drawn", async () => {
    render(<Host tools={["suggested", "mana", "cuts"]} />);
    await waitFor(() => expect(rowEls()).toHaveLength(5));
    expect(within(screen.getByRole("radiogroup")).getAllByRole("radio").map((c) => c.textContent)).toEqual(["All", "Suggested", "Mana", "Cuts"]);
  });

  it("shows Show 20 more only when another page exists, and appends it", async () => {
    readPage.mockResolvedValueOnce({ rows: rows.slice(0, 2), nextCursor: "c1" });
    render(<Host />);
    await waitFor(() => expect(rowEls()).toHaveLength(2));
    readPage.mockResolvedValueOnce({ rows: rows.slice(2), nextCursor: null });
    fireEvent.click(screen.getByText(copy.more));
    await waitFor(() => expect(rowEls()).toHaveLength(5));
    expect(readPage).toHaveBeenLastCalledWith("d", null, "c1");
    expect(screen.queryByText(copy.more)).toBeNull();
  });

  it("is empty with no chips when the deck has no runs", async () => {
    readPage.mockResolvedValue({ rows: [], nextCursor: null });
    render(<Host />);
    await waitFor(() => expect(screen.getByText(copy.empty.head)).toBeTruthy());
    expect(screen.getByText(copy.empty.body)).toBeTruthy();
    expect(screen.getByText(copy.subEmpty)).toBeTruthy();
    expect(screen.queryByRole("radiogroup")).toBeNull();
  });

  it("keeps the chips and says so when a filter has no runs", async () => {
    render(<Host />);
    await waitFor(() => expect(rowEls()).toHaveLength(5));
    readPage.mockResolvedValueOnce({ rows: [], nextCursor: null });
    fireEvent.click(within(screen.getByRole("radiogroup")).getAllByRole("radio")[1]);
    await waitFor(() => expect(screen.getByText(copy.emptyFiltered)).toBeTruthy());
    expect(screen.getByRole("radiogroup")).toBeTruthy();
    expect(screen.queryByText(copy.empty.body)).toBeNull();
  });

  it("keeps the chips up while All reloads, so the pressed chip keeps focus", async () => {
    render(<Host />);
    await waitFor(() => expect(rowEls()).toHaveLength(5));
    fireEvent.click(within(screen.getByRole("radiogroup")).getAllByRole("radio")[1]);
    await waitFor(() => expect(within(screen.getByRole("radiogroup")).getAllByRole("radio")[1].getAttribute("aria-checked")).toBe("true"));
    readPage.mockReturnValueOnce(new Promise(() => {}));
    fireEvent.click(within(screen.getByRole("radiogroup")).getAllByRole("radio")[0]);
    expect(screen.getByRole("radiogroup")).toBeTruthy();
  });

  it("keeps the rows and draws the busy edge on the pressed chip until its page lands", async () => {
    render(<Host />);
    await waitFor(() => expect(rowEls()).toHaveLength(5));
    let land!: (page: { rows: HistoryRow[]; nextCursor: null }) => void;
    readPage.mockReturnValueOnce(new Promise((r) => { land = r; }));
    const chips = within(screen.getByRole("radiogroup")).getAllByRole("radio");
    fireEvent.click(chips[2]);
    expect(rowEls()).toHaveLength(5);
    expect(chips[2].getAttribute("aria-busy")).toBe("true");
    land({ rows: rows.filter((r) => r.tool === "cuts"), nextCursor: null });
    await waitFor(() => expect(rowEls()).toHaveLength(2));
    expect(chips[2].getAttribute("aria-busy")).not.toBe("true");
  });

  it("draws the chips and a row's shape for each run counted while the first page is read", () => {
    readPage.mockReturnValue(new Promise(() => {}));
    const { unmount } = render(<Host runs={3} />);
    expect(screen.getByRole("radiogroup")).toBeTruthy();
    expect(document.querySelectorAll("[data-tool-waiting] [data-row-shape]")).toHaveLength(3);
    unmount();
    // A deck with no runs holds the empty box, with no chips to choose between.
    render(<Host runs={0} />);
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(screen.getByText(copy.subEmpty)).toBeTruthy();
    expect(document.querySelectorAll("[data-row-shape]")).toHaveLength(0);
  });

  // Segmented switch 3b: the chips are the shared switch, a radiogroup named by its label. All is the string `all`
  // inside it and `null` at the filter, and every chip keeps the `data-history-chip` probes and inventories key on.
  it("draws the chips as the shared radiogroup, All mapping back to a null filter, each keeping its data attribute", async () => {
    render(<Host />);
    await waitFor(() => expect(rowEls()).toHaveLength(5));
    const group = screen.getByRole("radiogroup", { name: copy.filterLabel });
    expect(group.querySelector("[aria-pressed]")).toBeNull();
    const chips = within(group).getAllByRole("radio");
    expect(chips.map((c) => c.getAttribute("data-history-chip"))).toEqual(["all", "suggested", "cuts"]);
    // The arrows move the choice and the focus together, and the choice reads its tool's page.
    readPage.mockResolvedValueOnce({ rows: rows.filter((r) => r.tool === "suggested"), nextCursor: null });
    chips[0].focus();
    fireEvent.keyDown(chips[0], { key: "ArrowRight" });
    await waitFor(() => expect(readPage).toHaveBeenLastCalledWith("d", "suggested", null));
    expect(document.activeElement?.getAttribute("data-history-chip")).toBe("suggested");
    await waitFor(() => expect(document.querySelector("[data-history-chip='suggested']")?.getAttribute("aria-checked")).toBe("true"));
    // Back to All: the page is read with no tool, never with the string "all".
    readPage.mockResolvedValueOnce({ rows, nextCursor: null });
    fireEvent.click(document.querySelector("[data-history-chip='all']") as HTMLElement);
    await waitFor(() => expect(readPage).toHaveBeenLastCalledWith("d", null, null));
    await waitFor(() => expect(document.querySelector("[data-history-chip='all']")?.getAttribute("aria-checked")).toBe("true"));
  });

  it("says when the list failed to arrive, and Try again reads it again", async () => {
    readPage.mockRejectedValueOnce(new Error("down"));
    render(<Host />);
    await waitFor(() => expect(screen.getByRole("img", { name: copy.loadFailed.tag })).toBeTruthy());
    expect(screen.getByText(copy.loadFailed.body)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: copy.retry }));
    await waitFor(() => expect(rowEls()).toHaveLength(5));
  });

  it("opens a past run with nothing to load in place, and comes back to the list with the same filter", async () => {
    const past: PastRun = { kind: "suggested", at: rows[3].at, outcome: "failed", readVersion: 3, moved: 8, lines: [] };
    readPast.mockResolvedValue(past);
    render(<Host />);
    await waitFor(() => expect(rowEls()).toHaveLength(5));
    readPage.mockResolvedValueOnce({ rows: rows.filter((r) => r.tool === "suggested"), nextCursor: null });
    fireEvent.click(within(screen.getByRole("radiogroup")).getAllByRole("radio")[1]);
    await waitFor(() => expect(rowEls()).toHaveLength(3));
    fireEvent.click(rowEls()[1]);
    await waitFor(() => expect(screen.getByText(copy.summary.failed)).toBeTruthy());
    expect(readPast).toHaveBeenCalledWith("d", `run:${U(4)}`);
    expect(screen.getByText(copy.pastNote(8))).toBeTruthy();
    expect(screen.getByText(copy.pastMeta(historyDate(rows[3].at), 3, copy.tier.credit))).toBeTruthy();
    const calls = readPage.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: copy.back }));
    await waitFor(() => expect(rowEls()).toHaveLength(3));
    // The list kept its filter and did not read again.
    expect(within(screen.getByRole("radiogroup")).getAllByRole("radio")[1].getAttribute("aria-checked")).toBe("true");
    expect(readPage.mock.calls.length).toBe(calls);
  });
});

describe("PastRun", () => {
  it("reads a run opened in flight again until it settles", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      readPast.mockResolvedValueOnce({ kind: "suggested", at: rows[0].at, outcome: "running", readVersion: null, moved: null, lines: [] });
      readPast.mockResolvedValue({ kind: "suggested", at: rows[0].at, outcome: "failed", readVersion: null, moved: null, lines: [] });
      render(<PastRunView deckId="d" row={rows[0]} onBack={() => {}} />);
      await waitFor(() => expect(screen.getByText(copy.summary.running.suggested)).toBeTruthy());
      await vi.advanceTimersByTimeAsync(3000);
      await waitFor(() => expect(screen.getByText(copy.summary.failed)).toBeTruthy());
      const calls = readPast.mock.calls.length;
      await vi.advanceTimersByTimeAsync(3000 * 2);
      expect(readPast.mock.calls.length).toBe(calls);
    } finally {
      vi.useRealTimers();
    }
  });

  it("says what the run settled to, not the running state the list drew it in", async () => {
    readPast.mockResolvedValue({ kind: "suggested", at: rows[0].at, outcome: "failed", readVersion: null, moved: null, lines: [] });
    render(<PastRunView deckId="d" row={rows[0]} onBack={() => {}} />);
    await waitFor(() => expect(screen.getByText(copy.summary.failed)).toBeTruthy());
    expect(screen.queryByText(copy.summary.running.suggested)).toBeNull();
  });

  it("says an ok run that named nothing returned nothing, and carries no write control", async () => {
    readPast.mockResolvedValue({ kind: "cutsDeeper", at: rows[1].at, outcome: "ok", readVersion: null, moved: null, lines: [] });
    render(<PastRunView deckId="d" row={rows[1]} onBack={() => {}} />);
    await waitFor(() => expect(screen.getByText(copy.pastNothing)).toBeTruthy());
    expect(screen.getByText(copy.pastNoteUncounted)).toBeTruthy();
    expect(screen.getAllByRole("button").filter((b) => b.textContent !== copy.back)).toEqual([]);
  });

  it("counts the list's change in the note when the read says how far it moved", async () => {
    readPast.mockResolvedValue({ kind: "suggested", at: rows[0].at, outcome: "ok", readVersion: null, moved: 7, lines: [] });
    render(<PastRunView deckId="d" row={rows[0]} onBack={() => {}} />);
    await waitFor(() => expect(screen.getByText(copy.pastNote(7))).toBeTruthy());
  });

  it("draws a past run's lines with their reasons open and no write control, when it lands here", async () => {
    readPast.mockResolvedValue({
      kind: "cutsDeeper", at: rows[1].at, outcome: "ok", readVersion: null, moved: null,
      lines: [{ cut: "Cultivate", reason: "Ramp runs 4 over.", verdict: "applied", cites: ["ROLE ramp 14 · rec 10"] }, { cut: "Explore", reason: "Cheap.", verdict: "open", cites: [] }],
    });
    render(<PastRunView deckId="d" row={rows[1]} onBack={() => {}} />);
    await waitFor(() => expect(screen.getByText("Ramp runs 4 over.")).toBeTruthy());
    expect(screen.getByText("Cheap.")).toBeTruthy();
    expect(screen.getByText("ROLE ramp 14 · rec 10")).toBeTruthy();
    expect(screen.getAllByRole("button").filter((b) => b.textContent !== copy.back)).toEqual([]);
  });

  it("focuses History's heading when the row is not in the list it came back to", async () => {
    render(<TuningHistory deckId="d" tools={["suggested", "mana", "cuts"]} past={null} onOpenPast={() => {}} focusRow="run:99999999-9999-4999-8999-999999999999" />);
    await waitFor(() => expect(rowEls()).toHaveLength(5));
    await waitFor(() => expect(document.activeElement?.id).toBe("history-heading"));
  });

  it("focuses History's heading when the list it came back to failed to arrive", async () => {
    readPage.mockRejectedValueOnce(new Error("down"));
    render(<TuningHistory deckId="d" tools={["suggested", "mana", "cuts"]} past={null} onOpenPast={() => {}} focusRow={rows[2].id} />);
    await waitFor(() => expect(screen.getByText(copy.retry)).toBeTruthy());
    await waitFor(() => expect(document.activeElement?.id).toBe("history-heading"));
  });

  it("focuses the row the reader came back from, once the list has drawn it", async () => {
    render(<TuningHistory deckId="d" tools={["suggested", "mana", "cuts"]} past={null} onOpenPast={() => {}} focusRow={rows[2].id} />);
    await waitFor(() => expect(rowEls()).toHaveLength(5));
    await waitFor(() => expect(document.activeElement?.getAttribute("data-history-row")).toBe(rows[2].id));
  });
});

describe("TuningHistory: a run in flight", () => {
  it("re-reads while a listed run is running, and the row settles in place", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const running: HistoryRow = { ...rows[0], outcome: "running" };
      const settled: HistoryRow = { ...rows[0], outcome: "ok" };
      readPage.mockResolvedValueOnce({ rows: [running, ...rows.slice(1)], nextCursor: null });
      readPage.mockResolvedValue({ rows: [settled, ...rows.slice(1)], nextCursor: null });
      render(<Host />);
      const runningText = tuningHubCopy.history.summary.running.suggested;
      await waitFor(() => expect(rowEls()[0].textContent).toContain(runningText));
      await vi.advanceTimersByTimeAsync(3000);
      await waitFor(() => expect(rowEls()[0].textContent).not.toContain(runningText));
      expect(rowEls()).toHaveLength(rows.length);
    } finally {
      vi.useRealTimers();
    }
  });

  it("never starts a re-read while one is still out, so an older snapshot cannot land over a newer one", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      readPage.mockResolvedValueOnce({ rows, nextCursor: null });
      render(<Host />);
      await waitFor(() => expect(rowEls()).toHaveLength(rows.length));
      readPage.mockReturnValue(new Promise(() => {}));
      const before = readPage.mock.calls.length;
      await vi.advanceTimersByTimeAsync(3000 * 3);
      expect(readPage.mock.calls.length - before).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
