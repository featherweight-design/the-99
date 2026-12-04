// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { ClerkAPIResponseError } from "@clerk/nextjs/errors";
import { signInCopy } from "../../lib/copy/join";
import { waitPhrase } from "../../lib/copy/wait-phrase";
import { failedGuide, isPasswordRefusal, passwordLine, pausedLine, toLanding } from "./auth-parts";

const same = (u: string) => u;

describe("toLanding", () => {
  it("moves to the destination by the router, Home by default", () => {
    const go = vi.fn();
    const load = vi.fn();
    toLanding(go, "/decks", load)({ decorateUrl: same });
    toLanding(go)({ decorateUrl: same });
    expect(go.mock.calls).toEqual([["/decks"], ["/"]]);
    expect(load).not.toHaveBeenCalled();
  });

  it("loads a decorated URL that leaves the app in full", () => {
    const go = vi.fn();
    const load = vi.fn();
    toLanding(go, "/decks", load)({ decorateUrl: (u) => `https://clerk.the99.app/v1/sync?redirect_url=${encodeURIComponent(u)}` });
    expect(load).toHaveBeenCalledWith("https://clerk.the99.app/v1/sync?redirect_url=%2Fdecks");
    expect(go).not.toHaveBeenCalled();
  });

  // A session left pending reads as signed out on every page behind the destination, so it goes to `/sign-in/tasks`, in full,
  // which hands it on to Clerk's hosted page. The key is in our path only; the hosted page works out the task from the session.
  it("sends a session Clerk left pending on a task to /sign-in/tasks/<key>, carrying the destination as an absolute URL", () => {
    const go = vi.fn();
    const load = vi.fn();
    toLanding(go, "/decks", load)({ session: { currentTask: { key: "reset-password" } }, decorateUrl: same });
    expect(load).toHaveBeenCalledWith(`/sign-in/tasks/reset-password?redirect_url=${encodeURIComponent(`${window.location.origin}/decks`)}`);
    expect(go).not.toHaveBeenCalled();
  });
});

const clerkError = (code: string, status: number, extra: { retryAfter?: number; meta?: Record<string, unknown> } = {}) =>
  new ClerkAPIResponseError(code, { data: [{ code, message: code, meta: extra.meta }], status, retryAfter: extra.retryAfter });

describe("the password refusals", () => {
  it("has-your-email and too-long are verdicts on the password, so the meter empties under them", () => {
    for (const line of [signInCopy.tooShort, signInCopy.tooWeak, signInCopy.breached, signInCopy.hasEmail, signInCopy.tooLong]) expect(isPasswordRefusal(line)).toBe(true);
    for (const line of [signInCopy.paused("1 minute"), signInCopy.pausedNoWait, signInCopy.wrong, null]) expect(isPasswordRefusal(line)).toBe(false);
  });

  it("names the guide a refusal fails: length for too short, common for too common and has-your-email, none for the rest", () => {
    expect(failedGuide(signInCopy.tooShort)).toBe("length");
    expect(failedGuide(signInCopy.tooWeak)).toBe("common");
    expect(failedGuide(signInCopy.hasEmail)).toBe("common");
    expect(failedGuide(signInCopy.breached)).toBeNull();
    expect(failedGuide(signInCopy.tooLong)).toBeNull();
    expect(failedGuide(null)).toBeNull();
  });

  it.each(["form_password_length_too_long", "form_password_size_in_bytes_exceeded"])("%s is the too-long line", (code) => {
    expect(passwordLine(clerkError(code, 422))).toBe(signInCopy.tooLong);
  });
});

describe("pausedLine", () => {
  it("reads a 429's Retry-After as the wait", () => {
    expect(pausedLine(clerkError("too_many_requests", 429, { retryAfter: 840 }))).toBe(signInCopy.paused(waitPhrase(840_000)));
  });

  it("reads a locked account's lockout as the same line", () => {
    expect(pausedLine(clerkError("user_locked", 403, { meta: { lockout_expires_in_seconds: 840 } }))).toBe(signInCopy.paused(waitPhrase(840_000)));
    expect(pausedLine(clerkError("user_locked", 403, { meta: { lockoutExpiresInSeconds: 840 } }))).toBe(signInCopy.paused(waitPhrase(840_000)));
  });

  it("says a few minutes when Clerk gives no wait, and is null for any other answer", () => {
    expect(pausedLine(clerkError("too_many_requests", 429))).toBe(signInCopy.pausedNoWait);
    expect(pausedLine(clerkError("user_locked", 403))).toBe(signInCopy.pausedNoWait);
    expect(pausedLine(clerkError("form_password_incorrect", 422))).toBeNull();
    expect(pausedLine(new Error("network"))).toBeNull();
  });
});
