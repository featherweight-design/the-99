import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fetchFigures = vi.fn();
const moreRows = vi.fn();
vi.mock("../../app/decks/new/choose/results-actions", () => ({ moreRows }));
vi.mock("../../lib/intake/figure-request", () => ({ fetchFigures }));
const captureEngagement = vi.hoisted(() => vi.fn());
vi.mock("../../lib/analytics/posthog", () => ({ captureEngagement }));

const { CardDetailProvider } = await import("../cards/card-detail-provider");
// The modal is loaded on demand; loaded here, after the mocks, a press draws it in the same tick.
await (await import("../cards/card-detail-provider")).warmCardModal();
const { ChooseResults } = await import("./choose-results");
const { ReadScope } = await import("./read-panel");
import type { ReadPhase } from "../../lib/intake/read-phase";
const { emptyParams } = await import("../../lib/intake/params");
import type { ResultRow, ResultsPage } from "../../lib/intake/rows";
import { helpMeChooseHistoryCopy } from "../../lib/copy/help-me-choose-history";
import { helpMeChooseCopy } from "../../lib/copy/help-me-choose";

const row = (i: number): ResultRow => ({
  oracleId: `0000aaaa-0000-4000-8000-${String(i).padStart(12, "0")}`, name: `Commander ${i}`, colorIdentity: ["G"],
  imageUri: null, artCropUri: null, mark: { kind: "free" }, themeFits: [{ slug: "dinosaurs", share: 0.5 }],
  cardFit: null, ownedSupport: 0, supportTotal: 0,
});
const page = (n: number, over: Partial<ResultsPage> = {}): ResultsPage => ({
  order: "fit", tooNarrow: null, card: null, rows: Array.from({ length: n }, (_, i) => row(i + 1)), hasMore: false, total: n, gone: [], hiddenPicks: 0, ...over,
});
const narrow = { without: [{ answers: [{ kind: "theme" as const, slug: "dinosaurs" }], count: 30 }], widen: null, anyOf: null, cardOverBracket: null };

function draw(p: ResultsPage, read: ReadPhase | null = null, themes = ["dinosaurs"], deckNames: Record<string, string> = {}, queryString = "t=dinosaurs&v=results", extra: { pastRun?: boolean; pastReasons?: boolean; gone?: React.ReactNode } = {}) {
  return render(
    <CardDetailProvider fetchCard={vi.fn()}>
      <ReadScope initial={read}>
        <ChooseResults
          page={p}
          params={{ ...emptyParams(), results: true, themes }}
          themeLabels={{ dinosaurs: "Dinosaurs" }}
          cardName={null}
          queryString={queryString}
          changeHref="/decks/new/choose?t=dinosaurs"
          deckNames={deckNames}
          {...extra}
        />
      </ReadScope>
    </CardDetailProvider>,
  );
}

const DECK = "0000bbbb-0000-4000-8000-000000000001";
/** The first `k` rows carry the read's reasons, as a done read's page does. */
const picked = (n: number, k: number, order: ResultsPage["order"] = "owned") => page(n, {
  order,
  rows: Array.from({ length: n }, (_, i) => (i < k
    ? { ...row(i + 1), reason: i === 0 ? [{ text: "Unlike " }, { deck: DECK }, { text: ", it wins with lands." }] : [{ text: "It builds what you wrote." }] }
    : row(i + 1))),
});

describe("the results under a read (the read addendum R1)", () => {
  it("draws only the read's picks as best fits when it made fewer than three, the divider straight after", () => {
    draw(picked(14, 2), "done", [], {});
    expect(screen.getAllByTestId("best-fit")).toHaveLength(2);
    expect(screen.getByTestId("rest-divider").nextElementSibling?.textContent).toContain("Commander 3");
  });

  it("asks for the next slice in the order the list was drawn in", async () => {
    moreRows.mockResolvedValue(page(0, { rows: [], hasMore: false }));
    // Drawn before the read settled: the free order, so the next slice is asked without `r`.
    draw(page(14, { hasMore: true }), "reading", ["dinosaurs"], {}, "t=dinosaurs&v=results&r=abc");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: helpMeChooseCopy.results.more })));
    expect(moreRows.mock.calls.at(-1)![0]).toBe("t=dinosaurs&v=results");
    cleanup();
    // Drawn in the read's order: `r` rides along, so the slice continues that order.
    draw({ ...picked(14, 3), hasMore: true }, "done", [], {}, "t=dinosaurs&v=results&r=abc");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: helpMeChooseCopy.results.more })));
    expect(moreRows.mock.calls.at(-1)![0]).toBe("t=dinosaurs&v=results&r=abc");
  });

  it("keeps the free head when none of the read's picks is in this list", () => {
    draw(picked(14, 0), "done", [], {});
    expect(screen.getByTestId("order-line").textContent).not.toBe(helpMeChooseCopy.results.byWords);
    expect(document.body.textContent).not.toContain("zero picks");
  });

  it("promises a line for each pick only when every pick draws one", () => {
    // The first pick's reason names DECK, which this reader no longer has: its row draws no line.
    draw(picked(14, 3), "done", [], {});
    expect(document.body.textContent).toContain("The read’s three picks lead, closest first. The rest follow");
    cleanup();
    draw(picked(14, 3), "done", [], { [DECK]: "Omnath" });
    expect(document.body.textContent).toContain("The read’s three picks lead, closest first, each with a line on why.");
  });

  it("counts the read's own picks in the head, and names the rest's order as it is", () => {
    draw(picked(14, 3, "fit"), "done", [], { [DECK]: "Omnath" });
    expect(document.body.textContent).toContain("The read’s three picks lead, closest first, each with a line on why. The rest follow in your answers’ order.");
  });

  it("orders a done read's head by what was written, with its reasons and the rest under a divider", () => {
    draw(picked(14, 10), "done", [], { [DECK]: "Omnath" });
    expect(screen.getByTestId("order-line").textContent).toBe(helpMeChooseCopy.results.byWords);
    expect(document.body.textContent).toContain("The read’s ten picks lead, closest first, each with a line on why. The rest follow, ordered by cards you already have.");
    // Best fits carry their reasons too.
    for (const b of screen.getAllByTestId("best-fit")) expect(b.querySelector("[data-testid='row-reason']")).toBeTruthy();
    expect(screen.getAllByTestId("row-reason")).toHaveLength(10);
    // The deck part is the commander's short name, in 600 --fg.
    const deck = screen.getAllByTestId("reason-deck")[0];
    expect(deck.textContent).toBe("Omnath");
    expect(deck.className).toContain("font-semibold");
    expect(screen.getAllByTestId("row-reason")[0].textContent).toBe("Unlike Omnath, it wins with lands.");
    // One divider, after the tenth pick and before the first free row.
    const divider = screen.getByTestId("rest-divider");
    expect(divider.textContent).toBe(`◆${helpMeChooseCopy.results.restHead}${helpMeChooseCopy.results.restTail}`);
    const items = [...divider.parentElement!.children];
    const at = items.indexOf(divider);
    expect(items[at - 1].querySelector("[data-testid='row-reason']")).toBeTruthy();
    expect(items[at + 1].querySelector("[data-testid='row-reason']")).toBeNull();
  });

  it("draws the divider's tail only when the rest are in the owned order", () => {
    draw(picked(14, 10, "fit"), "done");
    expect(screen.getByTestId("rest-divider").textContent).toBe(`◆${helpMeChooseCopy.results.restHead}`);
  });

  it("draws the More commanders head unless the rest divider leads the list", () => {
    const head = () => screen.queryByRole("heading", { name: helpMeChooseCopy.results.moreCommanders });
    draw(picked(14, 10), "done");
    expect(screen.getByRole("heading", { name: helpMeChooseCopy.results.bestFits })).toBeTruthy();
    expect(head()).toBeTruthy();
    expect(screen.getByTestId("rest-divider")).toBeTruthy();
    cleanup();
    draw(picked(14, 3), "done");
    expect(head()).toBeNull();
    expect(screen.getByTestId("rest-divider")).toBeTruthy();
    cleanup();
    draw(picked(10, 10), "done");
    expect(head()).toBeTruthy();
    expect(screen.queryByTestId("rest-divider")).toBeNull();
  });

  it("draws no divider with no picks, or when every row is a pick", () => {
    draw(page(14), "done");
    expect(screen.queryByTestId("rest-divider")).toBeNull();
    cleanup();
    draw(picked(10, 10), "done");
    expect(screen.queryByTestId("rest-divider")).toBeNull();
  });

  it("keeps the free order's title while reading, says it is not in it yet, and keeps the rows and best fits at full ink, busy (K8 O4)", () => {
    draw(page(14), "reading");
    expect(screen.getByTestId("order-line").textContent).toBe("Ordered by Dinosaurs");
    expect(document.body.textContent).toContain("What you wrote isn’t in this order yet.");
    const dimmed = document.querySelectorAll("ol[data-dim]");
    expect(dimmed).toHaveLength(2);
    for (const ol of dimmed) {
      expect(ol.className).not.toContain("opacity");
      expect(ol.getAttribute("aria-busy")).toBe("true");
    }
  });

  it("says an unread, stopped or failed read is not in the owned order, and keeps a fit order's own sub", () => {
    for (const phase of ["unread", "stopped", "failed", "nothing"] as const) {
      draw(page(4, { order: "owned" }), phase, []);
      expect(screen.getByTestId("order-line").textContent).toBe(helpMeChooseCopy.results.byOwned);
      expect(document.body.textContent).toContain("Commanders your answers allow, owned or not");
      expect(document.querySelector("ol[data-dim]")).toBeNull();
      cleanup();
    }
    draw(page(4), "stopped");
    expect(document.body.textContent).toContain("Each figure is the share of that commander’s decks on EDHREC tagged Dinosaurs.");
    expect(document.body.textContent).not.toContain("What you wrote");
  });

  it("says nothing of a read with no words", () => {
    draw(page(4, { order: "owned" }), null, []);
    expect(document.body.textContent).not.toContain("What you wrote");
  });
});

beforeEach(() => {
  moreRows.mockReset();
  fetchFigures.mockReset().mockReturnValue(new Promise(() => {}));
});

describe("the results", () => {
  it("draws three best fits above the rest from four rows, and prints no total", () => {
    draw(page(4));
    expect(screen.getAllByTestId("best-fit")).toHaveLength(3);
    expect(screen.getAllByTestId("result-row")).toHaveLength(1);
    expect(screen.getByTestId("order-line").textContent).toBe("Ordered by Dinosaurs");
    expect(document.body.textContent).not.toMatch(/\b4 commanders\b/);
  });

  it("draws no best fits under a narrow bar, nor with three rows", () => {
    draw(page(3, { tooNarrow: narrow }));
    expect(screen.queryAllByTestId("best-fit")).toHaveLength(0);
    expect(screen.getByTestId("narrow-few")).toBeTruthy();
    cleanup();
    // Three rows and no narrow bar: the count alone withholds the best fits.
    draw(page(3));
    expect(screen.queryAllByTestId("best-fit")).toHaveLength(0);
    expect(screen.getAllByTestId("result-row")).toHaveLength(3);
  });

  it("replaces the results with the empty state when nothing fits, with no order line", () => {
    draw(page(0, { tooNarrow: narrow }));
    expect(screen.getByTestId("narrow-none")).toBeTruthy();
    expect(screen.queryByTestId("order-line")).toBeNull();
  });

  it("asks for the next twelve from where the list ends, only while more exist", async () => {
    moreRows.mockResolvedValue(page(0, { rows: [row(13)], hasMore: false }));
    draw(page(12, { hasMore: true }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: helpMeChooseCopy.results.more })));
    expect(moreRows).toHaveBeenCalledWith("t=dinosaurs&v=results", 12);
    expect(screen.getByText("Commander 13")).toBeTruthy();
    expect(screen.queryByRole("button", { name: helpMeChooseCopy.results.more })).toBeNull();
  });

  it("says the next slice failed to load, not that a count failed, and keeps the button", async () => {
    moreRows.mockRejectedValue(new Error("down"));
    draw(page(12, { hasMore: true }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: helpMeChooseCopy.results.more })));
    expect(screen.getByText(helpMeChooseCopy.results.moreFailed)).toBeTruthy();
    expect(screen.queryByText(helpMeChooseCopy.results.rowFailed)).toBeNull();
    expect(screen.getByRole("button", { name: helpMeChooseCopy.results.more })).toBeTruthy();
  });

  it("counts a slice's figures in ONE call, and each new slice in one more", async () => {
    moreRows.mockResolvedValue(page(0, { rows: [row(13), row(14)], hasMore: false }));
    draw(page(12, { hasMore: true }));
    expect(fetchFigures).toHaveBeenCalledTimes(1);
    expect(fetchFigures.mock.calls[0][0]).toHaveLength(12);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: helpMeChooseCopy.results.more })));
    expect(fetchFigures).toHaveBeenCalledTimes(2);
    expect(fetchFigures.mock.calls[1][0]).toEqual([row(13).oracleId, row(14).oracleId]);
  });

  it("marks a row whose fill failed, and counts that row alone again on Retry", async () => {
    const [a, b] = [row(1), row(2)];
    fetchFigures.mockResolvedValueOnce({ [a.oracleId]: null, [b.oracleId]: { body: 99, owned: 9, buyCents: 100, unpricedCard: null } });
    draw(page(2));
    await waitFor(() => expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy());
    expect(screen.getAllByRole("button", { name: "Retry" })).toHaveLength(1);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Retry" })));
    expect(fetchFigures).toHaveBeenLastCalledWith([a.oracleId], "t=dinosaurs&v=results");
  });
});

// The provider previews only where a pointer can hover; a row's art shows only if its owner mounted one.
function hoverable() {
  vi.useFakeTimers();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({ matches: query === "(hover: hover)", media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }),
  });
}

describe("the results' hover preview", () => {
  it("previews a row's own art when the pointer rests on its name", () => {
    hoverable();
    try {
      const rows = [{ ...row(1), imageUri: "https://img.test/c1.jpg" }];
      draw(page(1, { rows }));
      const name = screen.getByRole("button", { name: /Commander 1/ });
      fireEvent.mouseEnter(name, { clientX: 10, clientY: 10 });
      act(() => { vi.advanceTimersByTime(1000); });
      expect(screen.getByTestId("hover-preview").getAttribute("style")).toContain("https://img.test/c1.jpg");
    } finally { vi.useRealTimers(); }
  });

  it("previews no best fit, which already draws its art, and still previews the rows under them", () => {
    hoverable();
    try {
      const rows = [1, 2, 3, 4].map((i) => ({ ...row(i), imageUri: `https://img.test/c${i}.jpg` }));
      draw(page(4, { rows }));
      expect(screen.getAllByTestId("best-fit")).toHaveLength(3);
      for (const tile of screen.getAllByTestId("best-fit")) {
        fireEvent.mouseEnter(within(tile).getByTestId("row-name"), { clientX: 10, clientY: 10 });
        act(() => { vi.advanceTimersByTime(1000); });
        expect(screen.queryByTestId("hover-preview")).toBeNull();
      }
      fireEvent.mouseEnter(within(screen.getByTestId("result-row")).getByTestId("row-name"), { clientX: 10, clientY: 10 });
      act(() => { vi.advanceTimersByTime(1000); });
      expect(screen.getByTestId("hover-preview").getAttribute("style")).toContain("https://img.test/c4.jpg");
    } finally { vi.useRealTimers(); }
  });
});

describe("a past run opened from History (PR 3)", () => {
  const goneGroup = <section data-testid="gone-group">gone</section>;

  it("draws the picks that went as one group after the open picks and before the divider", () => {
    draw(picked(14, 4), "done", [], {}, undefined, { pastRun: true, gone: goneGroup });
    const group = screen.getByTestId("gone-group");
    const divider = screen.getByTestId("rest-divider");
    expect(group.compareDocumentPosition(divider) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(group.closest("ol")).toBe(divider.closest("ol"));
    // The open picks above it, in the list: Commander 4 is the last pick.
    expect(group.closest("li")?.previousElementSibling?.textContent).toContain("Commander 4");
  });

  it("heads the page with the group when every pick went, before the rest of the results", () => {
    draw(picked(14, 0), "done", [], {}, undefined, { pastRun: true, gone: goneGroup });
    const group = screen.getByTestId("gone-group");
    expect(group.closest("ol")).toBeNull();
    // Before the first free row, best fits included.
    expect(group.compareDocumentPosition(screen.getByText("Commander 1")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("draws the group after the last pick when no free row follows it", () => {
    draw(picked(4, 4), "done", [], {}, undefined, { pastRun: true, gone: goneGroup });
    expect(screen.getByTestId("gone-group")).toBeTruthy();
    expect(screen.queryByTestId("rest-divider")).toBeNull();
  });

  it("carries the past mark on a row's press, and claims no deleted deck after a failed lookup", () => {
    draw(picked(14, 1), "done", [], {}, undefined, { pastRun: true, pastReasons: false });
    const press = screen.getAllByRole("link").map((l) => l.getAttribute("href") ?? "").filter((h) => h.startsWith("/decks/new?"));
    expect(press.length).toBeGreaterThan(0);
    for (const h of press) expect(h).toMatch(/&h=1$/);
    expect(screen.queryByTestId("row-reason-gone")).toBeNull();
    cleanup();
    draw(picked(14, 1));
    for (const h of screen.getAllByRole("link").map((l) => l.getAttribute("href") ?? "").filter((x) => x.startsWith("/decks/new?"))) expect(h).not.toContain("h=1");
  });

  it("says a line named a deleted deck, in its place, only on a past run", () => {
    const missing = picked(14, 1); // the first pick names DECK, which `deckNames` does not hold
    draw(missing, "done", [], {}, undefined, { pastRun: true });
    expect(screen.getByTestId("row-reason-gone").textContent).toBe(helpMeChooseHistoryCopy.past.reasonGone);
    cleanup();
    draw(missing, "done", [], {});
    expect(screen.queryByTestId("row-reason-gone")).toBeNull();
  });

  it("still draws the group when no free result remains", () => {
    draw(page(0), "done", [], {}, undefined, { pastRun: true, gone: goneGroup });
    expect(screen.getByTestId("gone-group")).toBeTruthy();
  });

  it("previews a gone pick on hover even when no free result remains", async () => {
    const { GonePicks } = await import("./past-run");
    const picks = [{ oracleId: "0000aaaa-0000-4000-8000-000000000001", name: "Gone One", imageUri: "https://x/g.jpg", artCropUri: null, deck: null }];
    draw(page(0), "done", [], {}, undefined, { pastRun: true, gone: <GonePicks picks={picks} /> });
    vi.useFakeTimers();
    try {
      fireEvent.mouseEnter(screen.getByText("Gone One"), { clientX: 10, clientY: 10 });
      act(() => { vi.advanceTimersByTime(1000); });
      expect(screen.getByTestId("hover-preview").getAttribute("style")).toContain("https://x/g.jpg");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("recommendation_run", () => {
  beforeEach(() => captureEngagement.mockClear());

  it("is sent once when a read the reader watched finishes, and not when a page loads already done", () => {
    const tree = (phase: ReadPhase) => (
      <CardDetailProvider fetchCard={vi.fn()}>
        <ReadScope initial={phase}>
          <ChooseResults page={page(3)} params={{ ...emptyParams(), results: true, themes: ["dinosaurs"] }} themeLabels={{ dinosaurs: "Dinosaurs" }} cardName={null} queryString="t=dinosaurs&v=results" changeHref="/decks/new/choose?t=dinosaurs" />
        </ReadScope>
      </CardDetailProvider>
    );
    const { rerender } = render(tree("reading"));
    expect(captureEngagement).not.toHaveBeenCalled();
    rerender(tree("done"));
    expect(captureEngagement).toHaveBeenCalledExactlyOnceWith("recommendation_run", { surface: "choose" });
    cleanup();
    captureEngagement.mockClear();
    render(tree("done"));
    expect(captureEngagement).not.toHaveBeenCalled();
  });

  it("is not sent for a past run, a read still running or a failed read", () => {
    draw(page(3), "done", [], {}, undefined, { pastRun: true });
    cleanup();
    draw(page(3), "reading");
    cleanup();
    draw(page(3), "failed");
    expect(captureEngagement).not.toHaveBeenCalled();
  });
});
