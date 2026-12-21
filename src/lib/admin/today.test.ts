// Today's pure parts (admin redesign A2, A3): caps past 80% as Needs you lines, and feedback rows as Today's lines.
import { describe, expect, it, vi } from "vitest";
import { feedbackAdminCopy } from "../copy/admin";

vi.mock("../../db", () => ({ db: {} }));

const { CAP_ALERT, capNeeds, feedbackLines } = await import("./today");
type FeedbackRow = import("./feedback-rule").FeedbackRow;

describe("capNeeds", () => {
  it("lists only caps at or past the alert line, in danger once spent through", () => {
    const rows = capNeeds([
      { name: "Workspace", spentMicro: 100_000_000, capMicro: 150_000_000 },
      { name: "Org", spentMicro: 170_000_000, capMicro: 200_000_000 },
      { name: "Testing", spentMicro: 6_000_000, capMicro: 5_000_000 },
      { name: "Unset", spentMicro: 1, capMicro: 0 },
    ]);
    expect(CAP_ALERT).toBe(0.8);
    expect(rows.map((r) => [r.text, r.tone])).toEqual([
      ["Org at 85% of its cap", "warning"],
      ["Testing at 120% of its cap", "danger"],
    ]);
    expect(rows.every((r) => r.href === "/admin/money")).toBe(true);
  });
});

describe("feedbackLines", () => {
  const NOW = Date.parse("2026-10-12T12:00:00Z");
  const row = (over: Partial<FeedbackRow>) =>
    ({ id: "f1", kind: "problem", name: "Mara Q.", unread: true, at: "2026-10-12T11:30:00Z", answers: { what: "The page froze" }, ...over }) as FeedbackRow;

  it("draws a problem's words and a check-in's note and rating, named masked", () => {
    const [problem, checkIn] = feedbackLines(
      [row({}), row({ id: "f2", kind: "check_in", name: null, unread: false, answers: { rating: 4, note: "Smooth night" } as never })],
      NOW,
    );
    expect(problem).toMatchObject({ id: "f1", kind: "problem", name: "Mara Q.", text: "The page froze", unread: true });
    expect(problem.rating).toBeUndefined();
    expect(checkIn).toMatchObject({ id: "f2", text: "Smooth night", rating: 4, unread: false });
    expect(checkIn.name).toBe(feedbackAdminCopy.signedOut);
  });
});
