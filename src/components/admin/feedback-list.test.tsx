// The Feedback tab (flyer trial, admin Feedback PR B): pills and counts, the summary line, each row kind, the empty
// stand-ins, a signed-out row, the privacy class on every name and free-text node, a hostile answer drawn as text, the
// unread dot (clears and decrements on a press, reverts on a failure) and Load more.
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FeedbackRead } from "../../lib/admin/feedback";
import type { FeedbackRow } from "../../lib/admin/feedback-rule";
import { feedbackAdminCopy } from "../../lib/copy/admin";
import { checkInCopy } from "../../lib/copy/report";

vi.mock("../../app/admin/feedback/actions", () => ({
  markRead: (id: unknown) => markRead(id),
  markDone: (id: unknown) => markDone(id),
  reopen: (id: unknown) => reopen(id),
  loadMore: (f: unknown, o: unknown, a: unknown) => loadMore(f, o, a),
}));
const sendCheckIn = vi.fn();
const dismissCheckIn = vi.fn();
vi.mock("../../app/check-in-actions", () => ({ sendCheckIn: (...a: unknown[]) => sendCheckIn(...a), dismissCheckIn: (...a: unknown[]) => dismissCheckIn(...a) }));
const markRead = vi.fn<(id: unknown) => Promise<{ ok: boolean }>>();
const markDone = vi.fn<(id: unknown) => Promise<{ ok: boolean }>>();
const reopen = vi.fn<(id: unknown) => Promise<{ ok: boolean }>>();
const loadMore = vi.fn<(f: unknown, o: unknown, a: unknown) => Promise<{ ok: true; rows: FeedbackRow[]; hasMore: boolean } | { ok: false }>>();

const { FeedbackList } = await import("./feedback-list");
const NOW = Date.parse("2026-11-10T12:00:00Z");
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();
const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const problem = (over: Partial<FeedbackRow> = {}): FeedbackRow => ({
  id: ID(1), kind: "problem", name: "Rosa", group: "mox-boston", at: iso(2 * 3_600_000), unread: true,
  page: "/decks/thopter-works", device: "iPhone · Safari", digest: "a81f3c2e", source: "error",
  answers: { what: "The deck page went blank.", doing: "Trying Suggested changes." },
  doneAt: null, accountHref: "/admin/accounts/user_rosa1234", sentryHref: "https://fw-design.sentry.io/issues/?query=a81f3c2e", ...over,
});
const checkIn = (over: Partial<FeedbackRow> = {}): FeedbackRow => ({
  id: ID(2), kind: "check_in", name: "Jun", group: "mox-boston", at: iso(5 * 3_600_000), unread: false,
  page: null, device: null, digest: null, source: null,
  answers: { rating: 4, uses: ["Decks", "Shopping"], pod: checkInCopy.podOptions[2], note: "Wish I could see the precon." },
  doneAt: null, accountHref: "/admin/accounts/user_jun12345", sentryHref: null, ...over,
});
const READ = (rows: FeedbackRow[], over: Partial<FeedbackRead> = {}): FeedbackRead => ({
  rows, counts: { all: 14, problem: 6, check_in: 8, done: 3 }, fresh: 2, avg: 4.16, hasMore: false, ...over,
});
type Filter = "all" | "problem" | "check_in" | "done";
const view = (read: FeedbackRead, filter: Filter = "all", account: { id: string; name: string | null } | null = null) =>
  render(<FeedbackList filter={filter} account={account} read={read} nowMs={NOW} />);
const rowOf = (id: string) => document.querySelector<HTMLElement>(`[data-feedback="${id}"]`)!;

beforeEach(() => {
  markRead.mockReset().mockResolvedValue({ ok: true });
  markDone.mockReset().mockResolvedValue({ ok: true });
  reopen.mockReset().mockResolvedValue({ ok: true });
  loadMore.mockReset();
});

describe("FeedbackList", () => {
  it("opens the check-in as a preview from Preview the check-in, and closing it records nothing", () => {
    view(READ([problem()]));
    fireEvent.click(screen.getByRole("button", { name: feedbackAdminCopy.previewCheckIn }));
    expect(screen.getByTestId("check-in-send")).toBeTruthy();
    fireEvent.click(screen.getByTestId("check-in-not-now"));
    expect(screen.queryByTestId("check-in-send")).toBeNull();
    expect(sendCheckIn).not.toHaveBeenCalled();
    expect(dismissCheckIn).not.toHaveBeenCalled();
  });


  it("draws the pills with counts, the current one marked, and links that set the filter", () => {
    view(READ([problem()]), "problem");
    const nav = screen.getByRole("navigation", { name: feedbackAdminCopy.filterLabel });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Open14", "Problems6", "Check-ins8", "Done3"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/admin/feedback",
      "/admin/feedback?filter=problem",
      "/admin/feedback?filter=check_in",
      "/admin/feedback?filter=done",
    ]);
    expect(links.map((l) => l.getAttribute("aria-current"))).toEqual([null, "page", null, null]);
  });

  it("words the summary with the average to one place, and drops the average when there are no check-ins", () => {
    const { unmount } = view(READ([problem()]));
    expect(screen.getByTestId("feedback-summary")).toHaveTextContent("2 new · check-ins average 4.2 of 5");
    unmount();
    view(READ([problem()], { avg: null }));
    expect(screen.getByTestId("feedback-summary")).toHaveTextContent("2 new");
    expect(screen.getByTestId("feedback-summary")).not.toHaveTextContent("average");
  });

  it("draws a problem row: name, kind, group, time, both answers and the context chips in order", () => {
    view(READ([problem()]));
    const row = rowOf(ID(1));
    expect(within(row).getByText("Rosa")).toBeInTheDocument();
    expect(within(row).getByText("Problem")).toBeInTheDocument();
    expect(within(row).getByText("mox-boston")).toBeInTheDocument();
    expect(within(row).getByText("2h ago")).toBeInTheDocument();
    expect(within(row).getByText(feedbackAdminCopy.fields.what).nextElementSibling).toHaveTextContent("The deck page went blank.");
    expect(within(row).getByText(feedbackAdminCopy.fields.doing).nextElementSibling).toHaveTextContent("Trying Suggested changes.");
    const chips = [...row.querySelectorAll("[data-feedback-chips] > *")].map((c) => c.textContent);
    // The error chip is the Sentry link (A6), marked ↗.
    expect(chips).toEqual(["/decks/thopter-works", "error a81f3c2e ↗", "iPhone · Safari", feedbackAdminCopy.contextSource.error]);
  });

  it("says `from About` for the About source, and draws no chip for a source or field it lacks", () => {
    view(READ([problem({ source: "about", digest: null }), problem({ id: ID(3), source: "report", page: null, digest: null, device: null })]));
    expect(screen.getByText(feedbackAdminCopy.contextSource.about)).toBeInTheDocument();
    expect(screen.queryByText(/error [0-9a-f]{8}/)).toBeNull();
    expect(rowOf(ID(3)).querySelector("[data-feedback-chips] > span")).toBeNull();
  });

  it("draws `not given` for an empty problem answer", () => {
    view(READ([problem({ answers: { what: "It broke.", doing: "" } })]));
    expect(screen.getByText(feedbackAdminCopy.notGiven)).toBeInTheDocument();
  });

  it("draws a check-in row with its rating, uses, pod and note, and no context chips", () => {
    view(READ([checkIn()]));
    const row = rowOf(ID(2));
    expect(within(row).getByText("Check-in")).toBeInTheDocument();
    expect(within(row).getByText(feedbackAdminCopy.fields.rating).nextElementSibling).toHaveTextContent("4 of 5");
    expect(within(row).getByText(feedbackAdminCopy.fields.uses).nextElementSibling).toHaveTextContent("Decks, Shopping");
    expect(within(row).getByText(feedbackAdminCopy.fields.pod).nextElementSibling).toHaveTextContent(checkInCopy.podOptions[2]);
    expect(within(row).getByText(feedbackAdminCopy.fields.more).nextElementSibling).toHaveTextContent("Wish I could see the precon.");
    expect(row.querySelector("[data-feedback-chips] > span")).toBeNull();
  });

  it("draws a dash for each empty check-in answer", () => {
    view(READ([checkIn({ answers: { rating: null, uses: [], pod: "", note: "" } })]));
    for (const label of [feedbackAdminCopy.fields.rating, feedbackAdminCopy.fields.uses, feedbackAdminCopy.fields.pod, feedbackAdminCopy.fields.more]) {
      expect(screen.getByText(label).nextElementSibling).toHaveTextContent("—");
    }
  });

  it("labels a signed-out row and draws no group chip on it", () => {
    view(READ([problem({ name: null, group: "mox-boston" })]));
    const row = rowOf(ID(1));
    expect(within(row).getByText(feedbackAdminCopy.signedOut)).toBeInTheDocument();
    expect(within(row).queryByText("mox-boston")).toBeNull();
  });

  it("marks every name and free-text node ph-no-capture", () => {
    view(READ([problem(), checkIn(), problem({ id: ID(4), name: null })]));
    const captured = (el: HTMLElement) => el.closest(".ph-no-capture") !== null;
    for (const t of ["Rosa", "Jun", feedbackAdminCopy.signedOut, "mox-boston"]) for (const el of screen.getAllByText(t)) expect(captured(el)).toBe(true);
    for (const t of ["The deck page went blank.", "Trying Suggested changes.", "Decks, Shopping", checkInCopy.podOptions[2], "Wish I could see the precon."]) {
      expect(captured(screen.getAllByText(t)[0])).toBe(true);
    }
    for (const el of screen.getAllByText("/decks/thopter-works")) expect(captured(el)).toBe(true);
  });

  it("draws a hostile answer as literal text and creates no element from it", () => {
    const evil = "<img src=x onerror=alert(1)> <a href=\"https://x.test\">click</a> **bold** https://x.test";
    view(READ([problem({ answers: { what: evil, doing: evil } })]));
    const row = rowOf(ID(1));
    // The answers' list holds no element from the text (the row's own name and Sentry links sit outside it).
    expect(row.querySelector("dl img")).toBeNull();
    expect(row.querySelector("dl a")).toBeNull();
    expect(within(row).getByText(feedbackAdminCopy.fields.what).nextElementSibling!.textContent).toBe(evil);
    expect(within(row).getByText(feedbackAdminCopy.fields.what).nextElementSibling!.children).toHaveLength(0);
  });

  it("carries no address, and an account id only in the name's link to its account page", () => {
    const { container } = view(READ([problem(), checkIn()]));
    expect(container.innerHTML).not.toMatch(/@/);
    const withId = [...container.querySelectorAll("*")].filter((el) => [...el.attributes].some((a) => a.value.includes("user_")) || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.includes("user_")));
    expect(withId.map((el) => el.getAttribute("href"))).toEqual(["/admin/accounts/user_rosa1234", "/admin/accounts/user_jun12345"]);
  });

  it("clears the dot and decrements the count on a press, and sends the row's own id once", async () => {
    view(READ([problem()]));
    expect(rowOf(ID(1)).hasAttribute("data-unread")).toBe(true);
    await act(async () => fireEvent.click(within(rowOf(ID(1))).getByRole("button", { name: feedbackAdminCopy.markReadLabel })));
    expect(markRead).toHaveBeenCalledTimes(1);
    expect(markRead).toHaveBeenCalledWith(ID(1));
    expect(rowOf(ID(1)).hasAttribute("data-unread")).toBe(false);
    expect(within(rowOf(ID(1))).queryByRole("button", { name: feedbackAdminCopy.markReadLabel })).toBeNull();
    expect(screen.getByTestId("feedback-summary")).toHaveTextContent("1 new");
    // A press on the row after it is read sends nothing.
    await act(async () => fireEvent.click(rowOf(ID(1))));
    expect(markRead).toHaveBeenCalledTimes(1);
  });

  it("opens an unread row on a press anywhere on it, and does nothing for a read one", async () => {
    view(READ([problem(), checkIn()]));
    await act(async () => fireEvent.click(rowOf(ID(2))));
    expect(markRead).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(within(rowOf(ID(1))).getByText("Rosa")));
    expect(markRead).toHaveBeenCalledWith(ID(1));
  });

  it("puts the dot and the count back when the write is refused or throws", async () => {
    markRead.mockResolvedValueOnce({ ok: false });
    view(READ([problem(), problem({ id: ID(5), name: "Colin" })]));
    await act(async () => fireEvent.click(rowOf(ID(1))));
    expect(rowOf(ID(1)).hasAttribute("data-unread")).toBe(true);
    expect(screen.getByTestId("feedback-summary")).toHaveTextContent("2 new");
    markRead.mockRejectedValueOnce(new Error("network"));
    await act(async () => fireEvent.click(rowOf(ID(5))));
    expect(rowOf(ID(5)).hasAttribute("data-unread")).toBe(true);
    // A retry after a revert sends again.
    await act(async () => fireEvent.click(rowOf(ID(1))));
    expect(markRead).toHaveBeenCalledTimes(3);
    expect(rowOf(ID(1)).hasAttribute("data-unread")).toBe(false);
  });

  it("draws no Load more without more rows, and appends the next page from the rows already drawn", async () => {
    const { unmount } = view(READ([problem()]));
    expect(screen.queryByRole("button", { name: feedbackAdminCopy.loadMore })).toBeNull();
    unmount();
    loadMore.mockResolvedValueOnce({ ok: true, rows: [checkIn()], hasMore: false });
    view(READ([problem()], { hasMore: true }), "problem");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: feedbackAdminCopy.loadMore })));
    expect(loadMore).toHaveBeenCalledWith("problem", 1, null);
    expect(rowOf(ID(2))).not.toBeNull();
    expect(screen.queryByRole("button", { name: feedbackAdminCopy.loadMore })).toBeNull();
  });

  it("says so, and keeps the button, when Load more fails", async () => {
    loadMore.mockResolvedValueOnce({ ok: false });
    view(READ([problem()], { hasMore: true }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: feedbackAdminCopy.loadMore })));
    expect(screen.getByText(feedbackAdminCopy.loadFailed)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: feedbackAdminCopy.loadMore })).toBeInTheDocument();
  });

  it("draws the empty line and no list when there are no rows", () => {
    view(READ([], { counts: { all: 0, problem: 0, check_in: 0, done: 0 }, fresh: 0, avg: null }));
    expect(screen.getByText(feedbackAdminCopy.empty)).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });
  describe("triage (admin redesign A6)", () => {
    const t = feedbackAdminCopy.triage;
    const pill = (label: string) => within(screen.getByRole("navigation", { name: feedbackAdminCopy.filterLabel })).getByRole("link", { name: new RegExp(`^${label}`) });

    it("takes the row out of Open at the press, moves the counts and offers Undo that puts it back", async () => {
      view(READ([problem(), checkIn()]));
      await act(async () => fireEvent.click(within(rowOf(ID(1))).getByRole("button", { name: t.markDone })));
      expect(markDone).toHaveBeenCalledWith(ID(1));
      expect(rowOf(ID(1))).toBeNull();
      expect(pill("Open")).toHaveTextContent("Open13");
      expect(pill("Problems")).toHaveTextContent("Problems5");
      expect(pill("Done")).toHaveTextContent("Done4");
      expect(screen.getByText(t.toast.done("Rosa"))).toBeInTheDocument();
      await act(async () => fireEvent.click(screen.getByRole("button", { name: t.toast.undo })));
      expect(reopen).toHaveBeenCalledWith(ID(1));
      expect(rowOf(ID(1))).not.toBeNull();
      expect(pill("Open")).toHaveTextContent("Open14");
      expect(screen.getByText(t.toast.undone)).toBeInTheDocument();
    });

    it("puts the row back with the refused toast when Mark done is refused or throws", async () => {
      markDone.mockResolvedValueOnce({ ok: false });
      view(READ([problem()]));
      await act(async () => fireEvent.click(within(rowOf(ID(1))).getByRole("button", { name: t.markDone })));
      expect(rowOf(ID(1))).not.toBeNull();
      expect(screen.getByRole("alert")).toHaveTextContent(t.toast.refused);
      markDone.mockRejectedValueOnce(new Error("network"));
      await act(async () => fireEvent.click(within(rowOf(ID(1))).getByRole("button", { name: t.markDone })));
      expect(rowOf(ID(1))).not.toBeNull();
    });

    it("draws a done row with its day and Reopen, which takes it out of Done", async () => {
      view(READ([problem({ doneAt: iso(3 * 86_400_000), unread: false })], { counts: { all: 2, problem: 1, check_in: 1, done: 1 } }), "done");
      const row = rowOf(ID(1));
      expect(within(row).getByText(`✓ ${t.doneOn("Nov 7")}`)).toBeInTheDocument();
      expect(within(row).queryByRole("button", { name: t.markDone })).toBeNull();
      expect(within(row).queryByRole("button", { name: t.copyIssue })).toBeNull();
      await act(async () => fireEvent.click(within(row).getByRole("button", { name: t.reopen })));
      expect(reopen).toHaveBeenCalledWith(ID(1));
      expect(rowOf(ID(1))).toBeNull();
      expect(pill("Done")).toHaveTextContent("Done0");
      expect(pill("Open")).toHaveTextContent("Open3");
      expect(screen.getByText(t.emptyDone)).toBeInTheDocument();
    });

    it("copies a problem as an issue body that never carries the name or group, and offers no copy on a check-in", async () => {
      const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue();
      Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
      view(READ([problem(), checkIn()]));
      expect(within(rowOf(ID(2))).queryByRole("button", { name: t.copyIssue })).toBeNull();
      await act(async () => fireEvent.click(within(rowOf(ID(1))).getByRole("button", { name: t.copyIssue })));
      const body = writeText.mock.calls[0][0];
      expect(body).toContain("The deck page went blank.");
      expect(body).toContain("/decks/thopter-works");
      expect(body).toContain("a81f3c2e");
      expect(body).not.toMatch(/Rosa|mox-boston|user_/);
      expect(within(rowOf(ID(1))).getByRole("button", { name: t.copied })).toBeInTheDocument();
    });

    it("links the error chip to Sentry in a new tab and the name to its account page", () => {
      view(READ([problem(), problem({ id: ID(6), sentryHref: null })]));
      const chip = within(rowOf(ID(1))).getByRole("link", { name: new RegExp(t.sentryLabel) });
      expect(chip).toHaveAttribute("href", "https://fw-design.sentry.io/issues/?query=a81f3c2e");
      expect(chip).toHaveAttribute("target", "_blank");
      expect(within(rowOf(ID(1))).getByRole("link", { name: t.accountLabel("Rosa") })).toHaveAttribute("href", "/admin/accounts/user_rosa1234");
      // No Sentry link, the chip stays plain.
      expect(within(rowOf(ID(6))).queryByRole("link", { name: new RegExp(t.sentryLabel) })).toBeNull();
      expect(within(rowOf(ID(6))).getByText("error a81f3c2e")).toBeInTheDocument();
    });

    it("narrows to one account: a line naming it, a way back to everyone, pills and Load more keep the account", async () => {
      loadMore.mockResolvedValueOnce({ ok: true, rows: [], hasMore: false });
      view(READ([problem()], { hasMore: true }), "problem", { id: "user_rosa1234", name: "Rosa" });
      expect(screen.getByText(t.accountLine("Rosa"))).toBeInTheDocument();
      expect(screen.getByRole("link", { name: t.accountClear })).toHaveAttribute("href", "/admin/feedback?filter=problem");
      expect(pill("Open")).toHaveAttribute("href", "/admin/feedback?account=user_rosa1234");
      expect(pill("Done")).toHaveAttribute("href", "/admin/feedback?filter=done&account=user_rosa1234");
      await act(async () => fireEvent.click(screen.getByRole("button", { name: feedbackAdminCopy.loadMore })));
      expect(loadMore).toHaveBeenCalledWith("problem", 1, "user_rosa1234");
    });

    it("drops an unread row marked done from the new count", async () => {
      view(READ([problem(), checkIn({ id: ID(3), unread: true })]));
      expect(screen.getByTestId("feedback-summary")).toHaveTextContent("2 new");
      await act(async () => fireEvent.click(within(rowOf(ID(3))).getByRole("button", { name: t.markDone })));
      expect(screen.getByTestId("feedback-summary")).toHaveTextContent("1 new");
    });

    it("holds Undo until the Mark done it undoes has landed", async () => {
      let land!: (v: { ok: boolean }) => void;
      markDone.mockReturnValueOnce(new Promise((r) => (land = r)));
      view(READ([problem()]));
      await act(async () => fireEvent.click(within(rowOf(ID(1))).getByRole("button", { name: t.markDone })));
      await act(async () => fireEvent.click(screen.getByRole("button", { name: t.toast.undo })));
      expect(reopen).not.toHaveBeenCalled();
      await act(async () => land({ ok: true }));
      expect(reopen).toHaveBeenCalledWith(ID(1));
      expect(rowOf(ID(1))).not.toBeNull();
    });

    it("draws a fresh receipt with Undo when a row is marked done again after an Undo", async () => {
      view(READ([problem()]));
      await act(async () => fireEvent.click(within(rowOf(ID(1))).getByRole("button", { name: t.markDone })));
      await act(async () => fireEvent.click(screen.getByRole("button", { name: t.toast.undo })));
      expect(screen.getByText(t.toast.undone)).toBeInTheDocument();
      await act(async () => fireEvent.click(within(rowOf(ID(1))).getByRole("button", { name: t.markDone })));
      expect(screen.getByText(t.toast.done("Rosa"))).toBeInTheDocument();
      expect(screen.getByRole("button", { name: t.toast.undo })).toBeInTheDocument();
    });

    it("says Couldn't copy when the clipboard refuses, then puts the label back", async () => {
      vi.useFakeTimers();
      try {
        Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("no")) }, configurable: true });
        Object.defineProperty(document, "execCommand", { value: () => false, configurable: true });
        view(READ([problem()]));
        await act(async () => fireEvent.click(within(rowOf(ID(1))).getByRole("button", { name: t.copyIssue })));
        expect(within(rowOf(ID(1))).getByRole("button", { name: t.copyFailed })).toBeInTheDocument();
        await act(async () => vi.advanceTimersByTime(2000));
        expect(within(rowOf(ID(1))).getByRole("button", { name: t.copyIssue })).toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    it("says a refused Undo in the toast and keeps Undo to try again", async () => {
      reopen.mockResolvedValueOnce({ ok: false });
      view(READ([problem()]));
      await act(async () => fireEvent.click(within(rowOf(ID(1))).getByRole("button", { name: t.markDone })));
      await act(async () => fireEvent.click(screen.getByRole("button", { name: t.toast.undo })));
      expect(screen.getByRole("alert")).toHaveTextContent(t.toast.undoRefused);
      expect(rowOf(ID(1))).toBeNull();
      await act(async () => fireEvent.click(screen.getByRole("button", { name: t.toast.undo })));
      expect(rowOf(ID(1))).not.toBeNull();
    });

    it("says nothing is open when every row is done", () => {
      view(READ([], { counts: { all: 0, problem: 0, check_in: 0, done: 4 }, fresh: 0, avg: null }));
      expect(screen.getByText(t.emptyOpen)).toBeInTheDocument();
    });
  });
});
