import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  currentUserId: vi.fn(),
  requestFlags: vi.fn(),
  releasesKindOn: vi.fn(),
  loadTakeoverView: vi.fn(),
  claimTakeover: vi.fn(),
  captureServerError: vi.fn(),
}));
vi.mock("../../lib/auth", () => ({ currentUserId: m.currentUserId }));
vi.mock("../../lib/flags/request", () => ({ requestFlags: m.requestFlags }));
vi.mock("../../lib/sentry/capture", () => ({ captureServerError: m.captureServerError }));
vi.mock("../../lib/releases/takeover", async (orig) => ({
  ...(await orig<typeof import("../../lib/releases/takeover")>()),
  releasesKindOn: m.releasesKindOn,
  loadTakeoverView: m.loadTakeoverView,
  claimTakeover: m.claimTakeover,
}));

import { releaseTakeoverAction } from "./actions";

const VIEW = { code: "nau" };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-02-05T15:00:00Z"));
  m.currentUserId.mockReset().mockResolvedValue("u");
  m.requestFlags.mockReset().mockResolvedValue({ RELEASE_ENABLED: "true" });
  m.releasesKindOn.mockReset().mockResolvedValue(true);
  m.loadTakeoverView.mockReset().mockResolvedValue(VIEW);
  m.claimTakeover.mockReset().mockResolvedValue(true);
  m.captureServerError.mockReset();
});

describe("releaseTakeoverAction (Set release R13, C28)", () => {
  it("hands the takeover out once: the claim that records it seen decides", async () => {
    expect(await releaseTakeoverAction("2027-02-05")).toBe(VIEW);
    m.claimTakeover.mockResolvedValue(false);
    expect(await releaseTakeoverAction("2027-02-05")).toBeNull();
  });

  it("gives nothing with the flag off, no reader, another day, an implausible date, or the kind off", async () => {
    m.requestFlags.mockResolvedValueOnce({ RELEASE_ENABLED: "false" });
    expect(await releaseTakeoverAction("2027-02-05")).toBeNull();
    m.currentUserId.mockResolvedValueOnce(null);
    expect(await releaseTakeoverAction("2027-02-05")).toBeNull();
    expect(await releaseTakeoverAction("2027-02-04")).toBeNull();
    expect(await releaseTakeoverAction(42)).toBeNull();
    vi.setSystemTime(new Date("2026-12-18T15:00:00Z"));
    expect(await releaseTakeoverAction("2027-02-05")).toBeNull();
    vi.setSystemTime(new Date("2027-02-05T15:00:00Z"));
    m.releasesKindOn.mockResolvedValueOnce(false);
    expect(await releaseTakeoverAction("2027-02-05")).toBeNull();
    expect(m.claimTakeover).not.toHaveBeenCalled();
  });

  it("reports a failed read and gives nothing, leaving it owed (nothing claimed)", async () => {
    m.loadTakeoverView.mockRejectedValueOnce(new Error("db down"));
    expect(await releaseTakeoverAction("2027-02-05")).toBeNull();
    expect(m.captureServerError).toHaveBeenCalledWith("release-takeover", expect.any(Error));
    expect(m.claimTakeover).not.toHaveBeenCalled();
  });
});
