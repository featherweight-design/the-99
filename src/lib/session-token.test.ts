// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENEW_WAIT_MS, sessionTokenRenewed } from "./session-token";

const w = window as { Clerk?: unknown };

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  delete w.Clerk;
});

/** Whether the wait has settled, read after `ms` of the clock. */
async function settledAfter(ms: number): Promise<boolean> {
  let done = false;
  void sessionTokenRenewed().then(() => {
    done = true;
  });
  await vi.advanceTimersByTimeAsync(ms);
  return done;
}

describe("sessionTokenRenewed", () => {
  it("does not wait with no Clerk on the page, or no session", async () => {
    expect(await settledAfter(0)).toBe(true);
    w.Clerk = { session: null };
    expect(await settledAfter(0)).toBe(true);
  });

  it("waits for the renewal", async () => {
    w.Clerk = { session: { getToken: () => new Promise((resolve) => setTimeout(() => resolve("t"), 400)) } };
    expect(await settledAfter(399)).toBe(false);
    expect(await settledAfter(400)).toBe(true);
  });

  it("settles when the renewal fails", async () => {
    w.Clerk = { session: { getToken: () => Promise.reject(new Error("offline")) } };
    expect(await settledAfter(0)).toBe(true);
  });

  it("stops waiting on a renewal that never answers", async () => {
    w.Clerk = { session: { getToken: () => new Promise(() => {}) } };
    expect(await settledAfter(RENEW_WAIT_MS - 1)).toBe(false);
    expect(await settledAfter(RENEW_WAIT_MS)).toBe(true);
  });
});
