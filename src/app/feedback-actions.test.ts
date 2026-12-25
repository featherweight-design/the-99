// Report a problem's action (flyer trial PR 5): the switch is decided for the READER, a bad report writes nothing, and a
// good one writes ONE `problem` row carrying a path-only page, a coarse device line and the error's ids.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  currentUserId: vi.fn(),
  resolveFlags: vi.fn(),
  overAnonymousLimit: vi.fn(),
  overAnonymousCeiling: vi.fn(),
  requestFlags: vi.fn(),
  enforceHit: vi.fn(),
  headers: vi.fn(),
  values: vi.fn(),
  insert: vi.fn(),
  mail: vi.fn(),
}));
import { deviceSummary } from "../lib/feedback/report-rule";
// The reward check behind the press has its own tests (`src/lib/rewards/`).
const rewards = vi.hoisted(() => ({ check: vi.fn(), trade: vi.fn(), scan: vi.fn() }));
vi.mock("../lib/rewards/later", () => ({ checkRewardsLater: rewards.check, checkTradeRewardsLater: rewards.trade, noteScanLater: rewards.scan }));
vi.mock("../lib/auth", () => ({ currentUserId: m.currentUserId }));
vi.mock("../lib/flags/snapshot", () => ({ resolveFlags: m.resolveFlags }));
vi.mock("../lib/rate/anon", () => ({ overAnonymousLimit: m.overAnonymousLimit, overAnonymousCeiling: m.overAnonymousCeiling }));
vi.mock("../lib/flags/request", () => ({ requestFlags: m.requestFlags }));
// `enforceHit` lets a hit through (null) unless a test says otherwise.
vi.mock("../lib/rate/observe", () => ({ enforceHit: async (...a: unknown[]) => (await m.enforceHit(...a)) ?? null }));
vi.mock("next/headers", () => ({ headers: m.headers }));
vi.mock("../db", () => ({ db: { insert: m.insert } }));
// The owner's mail runs after the response: the callback runs at once here, against a mock that sends nothing.
vi.mock("next/server", () => ({ after: (run: () => unknown) => void run() }));
vi.mock("../lib/feedback/report-mail", () => ({ mailProblemReport: m.mail }));
const nudge = vi.hoisted(() => vi.fn());
vi.mock("../lib/push/admin-attention", () => ({ nudgeAdminAttention: nudge }));

import { sendProblemReport } from "./feedback-actions";

const input = { what: "Blank page", doing: "Pressing Apply", page: "/decks/abc?x=1", source: "error", digest: "d1", sentryEventId: "e1" };

beforeEach(() => {
  vi.resetAllMocks();
  m.currentUserId.mockResolvedValue("user_a");
  m.resolveFlags.mockResolvedValue({ FEEDBACK_ENABLED: "true" });
  m.overAnonymousLimit.mockResolvedValue(false);
  m.overAnonymousCeiling.mockResolvedValue(false);
  m.requestFlags.mockResolvedValue({ FEEDBACK_ENABLED: "true" });
  m.headers.mockResolvedValue(new Headers({ "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36" }));
  m.values.mockResolvedValue(undefined);
  m.insert.mockReturnValue({ values: m.values });
});

const IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Safari/604.1";

describe("sendProblemReport", () => {
  it("writes one problem row for the signed-in reader", async () => {
    expect(await sendProblemReport(input)).toEqual({ ok: true });
    expect(m.insert).toHaveBeenCalledTimes(1);
    expect(m.values).toHaveBeenCalledWith({
      userId: "user_a",
      kind: "problem",
      answers: { what: "Blank page", doing: "Pressing Apply" },
      page: "/decks/abc",
      device: "Chrome on Windows",
      digest: "d1",
      sentryEventId: "e1",
      source: "error",
    });
    expect(m.enforceHit).toHaveBeenCalledWith("user_a", "feedback");
    // One mail for the one saved report, carrying the stored device and source and no user id.
    expect(m.mail).toHaveBeenCalledTimes(1);
    expect(m.mail).toHaveBeenCalledWith(expect.objectContaining({ what: "Blank page", page: "/decks/abc" }), "Chrome on Windows", "error");
    // One admin push nudge for the one saved report.
    expect(nudge).toHaveBeenCalledTimes(1);
    expect(rewards.check).toHaveBeenCalledWith("user_a");
  });

  it("refuses as limited, writing nothing, over the feedback rule", async () => {
    m.enforceHit.mockResolvedValue(600);
    const out = await sendProblemReport(input);
    expect(out).toEqual({ ok: false, reason: "limited" });
    expect(m.values).not.toHaveBeenCalled();
    expect(m.mail).not.toHaveBeenCalled();
    expect(nudge).not.toHaveBeenCalled();
  });

  it("refuses, writing nothing, while the switch is off for the reader", async () => {
    m.requestFlags.mockResolvedValue({ FEEDBACK_ENABLED: "false" });
    expect(await sendProblemReport(input)).toEqual({ ok: false, reason: "off" });
    expect(m.insert).not.toHaveBeenCalled();
  });

  it("refuses an empty first box, an over-long one and a non-string, writing nothing", async () => {
    expect(await sendProblemReport({ ...input, what: "  " })).toEqual({ ok: false, reason: "invalid" });
    expect(await sendProblemReport({ ...input, what: "x".repeat(2001) })).toEqual({ ok: false, reason: "invalid" });
    expect(await sendProblemReport({ ...input, doing: 5 })).toEqual({ ok: false, reason: "invalid" });
    expect(m.insert).not.toHaveBeenCalled();
  });

  it("never stores a signed-in reader's row under the signed-out source: it follows who is signed in now", async () => {
    expect(await sendProblemReport({ ...input, source: "report" })).toEqual({ ok: true });
    expect(m.values).toHaveBeenLastCalledWith(expect.objectContaining({ userId: "user_a", source: "error" }));
    expect(await sendProblemReport({ ...input, source: "report", digest: null })).toEqual({ ok: true });
    expect(m.values).toHaveBeenLastCalledWith(expect.objectContaining({ userId: "user_a", source: "about" }));
  });

  it("never asks the anonymous limiter for a signed-in reader", async () => {
    await sendProblemReport(input);
    expect(m.overAnonymousLimit).not.toHaveBeenCalled();
    expect(m.resolveFlags).not.toHaveBeenCalled();
  });
});

describe("sendProblemReport signed out", () => {
  beforeEach(() => {
    m.currentUserId.mockResolvedValue(null);
  });

  it("writes one unowned row from the report door with a coarse device line and no address", async () => {
    m.headers.mockResolvedValue(
      new Headers({ "user-agent": IPHONE_UA, "x-real-ip": "203.0.113.9" }),
    );
    expect(await sendProblemReport({ ...input, source: "error" })).toEqual({ ok: true });
    expect(m.values).toHaveBeenCalledWith({
      userId: null,
      kind: "problem",
      answers: { what: "Blank page", doing: "Pressing Apply" },
      page: "/decks/abc",
      device: deviceSummary(IPHONE_UA),
      digest: "d1",
      sentryEventId: "e1",
      source: "report",
    });
    expect(JSON.stringify(m.values.mock.calls)).not.toContain("203.0.113.9");
    expect(JSON.stringify(m.values.mock.calls)).not.toContain(IPHONE_UA);
    expect(m.requestFlags).not.toHaveBeenCalled();
    expect(m.enforceHit).not.toHaveBeenCalled();
    expect(m.resolveFlags).toHaveBeenCalledWith(null);
    expect(nudge).toHaveBeenCalledTimes(1);
  });

  it("refuses, writing nothing, while the switch is off", async () => {
    m.resolveFlags.mockResolvedValue({ FEEDBACK_ENABLED: "false" });
    expect(await sendProblemReport(input)).toEqual({ ok: false, reason: "off" });
    expect(m.insert).not.toHaveBeenCalled();
  });

  it("refuses over the hourly cap, writing nothing", async () => {
    m.overAnonymousLimit.mockImplementation(async (_h: unknown, bucket: string) => bucket === "report-anon");
    expect(await sendProblemReport(input)).toEqual({ ok: false, reason: "limited" });
    expect(m.insert).not.toHaveBeenCalled();
    // The day is not spent on a visit the hour refused.
    expect(m.overAnonymousLimit.mock.calls.map((c: unknown[]) => c[1])).toEqual(["report-anon"]);
  });

  it("refuses over the daily cap, writing nothing", async () => {
    m.overAnonymousLimit.mockImplementation(async (_h: unknown, bucket: string) => bucket === "report-anon-day");
    expect(await sendProblemReport(input)).toEqual({ ok: false, reason: "limited" });
    expect(m.insert).not.toHaveBeenCalled();
  });

  it("refuses over the ceiling across every visitor, counted only after the visitor's own caps pass", async () => {
    m.overAnonymousLimit.mockImplementation(async (_h: unknown, bucket: string) => bucket === "report-anon-day");
    await sendProblemReport(input);
    expect(m.overAnonymousCeiling).not.toHaveBeenCalled();
    m.overAnonymousLimit.mockResolvedValue(false);
    m.overAnonymousCeiling.mockImplementation(async (bucket: string) => bucket === "report-anon-all");
    expect(await sendProblemReport(input)).toEqual({ ok: false, reason: "limited" });
    expect(m.insert).not.toHaveBeenCalled();
    // The day's ceiling is not spent on a visit the hour's ceiling refused.
    expect(m.overAnonymousCeiling.mock.calls.map((c: unknown[]) => c[0])).toEqual(["report-anon-all"]);
    m.overAnonymousCeiling.mockImplementation(async (bucket: string) => bucket === "report-anon-all-day");
    expect(await sendProblemReport(input)).toEqual({ ok: false, reason: "limited" });
    expect(m.insert).not.toHaveBeenCalled();
  });

  it("refuses bad input without counting a hit", async () => {
    expect(await sendProblemReport({ ...input, what: "  " })).toEqual({ ok: false, reason: "invalid" });
    expect(await sendProblemReport({ ...input, doing: 5 })).toEqual({ ok: false, reason: "invalid" });
    expect(m.overAnonymousLimit).not.toHaveBeenCalled();
    expect(m.insert).not.toHaveBeenCalled();
  });
});
