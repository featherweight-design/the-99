import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { useUser, startAnalytics, identifyReader, resetReader, captureSignOutEvidence, captureEngagement, isProductionHostname, clerk } = vi.hoisted(() => ({
  useUser: vi.fn(),
  startAnalytics: vi.fn(() => Promise.resolve(null)),
  identifyReader: vi.fn(),
  resetReader: vi.fn(),
  captureSignOutEvidence: vi.fn(),
  captureEngagement: vi.fn(),
  isProductionHostname: vi.fn(() => false),
  clerk: { client: { sessions: [] }, addListener: vi.fn(() => () => {}) },
}));
vi.mock("@clerk/nextjs", () => ({ useUser, useClerk: () => clerk }));
vi.mock("../../lib/analytics/posthog", () => ({
  startAnalytics, identifyReader, resetReader, captureSignOutEvidence, captureEngagement, isProductionHostname,
}));

import { Analytics } from "./analytics";
import { CLIENT_KEY, PRESSED_KEY, SEEN_KEY } from "../../lib/analytics/sign-out-evidence";

beforeEach(() => {
  vi.clearAllMocks();
  isProductionHostname.mockReturnValue(false);
  window.localStorage.clear();
  clerk.client = { sessions: [] } as unknown as typeof clerk.client;
});

describe("Analytics", () => {
  it("starts nothing until Clerk has loaded, and renders nothing", () => {
    useUser.mockReturnValue({ isLoaded: false, user: undefined });
    const { container } = render(<Analytics />);
    expect(container.innerHTML).toBe("");
    expect(startAnalytics).not.toHaveBeenCalled();
    expect(identifyReader).not.toHaveBeenCalled();
    expect(resetReader).not.toHaveBeenCalled();
  });

  it("starts once Clerk loads, with the page hostname, and reconciles the identity in the same effect", () => {
    useUser.mockReturnValue({ isLoaded: false, user: undefined });
    const { rerender } = render(<Analytics />);
    useUser.mockReturnValue({ isLoaded: true, user: null });
    rerender(<Analytics />);
    expect(startAnalytics).toHaveBeenCalledTimes(1);
    expect(startAnalytics).toHaveBeenCalledWith(expect.objectContaining({ hostname: window.location.hostname }));
    expect(resetReader).toHaveBeenCalledTimes(1);
    expect(startAnalytics.mock.invocationCallOrder[0]).toBeLessThan(resetReader.mock.invocationCallOrder[0]);
  });

  it("identifies a signed-in reader by Clerk id alone, whatever name or email the account has", () => {
    useUser.mockReturnValue({
      isLoaded: true,
      user: {
        id: "user_1",
        firstName: "  Ada ",
        fullName: "Ada Lovelace",
        username: "ada",
        primaryEmailAddress: { emailAddress: "ada@example.com" },
      },
    });
    render(<Analytics />);
    expect(identifyReader).toHaveBeenCalledWith("user_1");
  });

  it("resets when signed out", () => {
    useUser.mockReturnValue({ isLoaded: true, user: null });
    render(<Analytics />);
    expect(resetReader).toHaveBeenCalledTimes(1);
    expect(identifyReader).not.toHaveBeenCalled();
  });

  describe("the theme in use", () => {
    afterEach(() => {
      delete document.documentElement.dataset.theme;
      document.cookie = "the99_theme=; path=/; max-age=0";
    });

    it("sends the theme the page wears, as chosen, once the reader is identified", () => {
      document.documentElement.dataset.theme = "ixalan";
      document.cookie = "the99_theme=ixalan; path=/";
      useUser.mockReturnValue({ isLoaded: true, user: { id: "user_1" } });
      render(<Analytics />);
      expect(captureEngagement.mock.calls).toEqual([["theme_in_use", { theme: "ixalan", chosen: "yes" }]]);
      expect(identifyReader.mock.invocationCallOrder[0]).toBeLessThan(captureEngagement.mock.invocationCallOrder[0]);
    });

    it("says the default was not chosen when the browser holds no choice", () => {
      document.documentElement.dataset.theme = "amonkhet";
      useUser.mockReturnValue({ isLoaded: true, user: { id: "user_1" } });
      render(<Analytics />);
      expect(captureEngagement).toHaveBeenCalledWith("theme_in_use", { theme: "amonkhet", chosen: "no" });
    });

    it("sends nothing for a signed-out visitor", () => {
      useUser.mockReturnValue({ isLoaded: true, user: null });
      render(<Analytics />);
      expect(captureEngagement).not.toHaveBeenCalled();
    });
  });

  describe("sign-out evidence", () => {
    const signedIn = { isLoaded: true, user: { id: "user_1" } };
    const signedOut = { isLoaded: true, user: null };

    it("reports a session that ends while the page is open, before the reset, then forgets the stamp", () => {
      isProductionHostname.mockReturnValue(true);
      useUser.mockReturnValue(signedIn);
      const { rerender } = render(<Analytics />);
      expect(window.localStorage.getItem(SEEN_KEY)).not.toBeNull();
      useUser.mockReturnValue(signedOut);
      rerender(<Analytics />);
      expect(captureSignOutEvidence).toHaveBeenCalledTimes(1);
      expect(captureSignOutEvidence).toHaveBeenCalledWith(expect.objectContaining({
        kind: "session_ended", pressedSignOut: false, clientSessions: 0,
      }));
      expect(captureSignOutEvidence.mock.invocationCallOrder[0]).toBeLessThan(resetReader.mock.invocationCallOrder[0]);
      expect(window.localStorage.getItem(SEEN_KEY)).toBeNull();
    });

    it("reports a signed-out load once, and a pressed Sign out as pressed", () => {
      isProductionHostname.mockReturnValue(true);
      window.localStorage.setItem(SEEN_KEY, String(Date.now() - 3 * 3_600_000));
      window.localStorage.setItem(PRESSED_KEY, String(Date.now()));
      useUser.mockReturnValue(signedOut);
      render(<Analytics />).unmount();
      expect(captureSignOutEvidence).toHaveBeenCalledWith(expect.objectContaining({
        kind: "signed_out_load", hoursSinceSeen: 3, pressedSignOut: true,
      }));
      render(<Analytics />);
      expect(captureSignOutEvidence).toHaveBeenCalledTimes(1);
    });

    it("tells a lost client from an ended session: the stored hash against the client Clerk holds now, and never the id", () => {
      isProductionHostname.mockReturnValue(true);
      useUser.mockReturnValue(signedIn);
      clerk.client = { id: "client_one", sessions: [] } as unknown as typeof clerk.client;
      const first = render(<Analytics />);
      expect(window.localStorage.getItem(CLIENT_KEY)).toMatch(/^[0-9a-f]{14}$/);
      expect(window.localStorage.getItem(CLIENT_KEY)).not.toContain("client_one");
      first.unmount();
      // A different client turns up with no session: the client cookie was lost.
      clerk.client = { id: "client_two", sessions: [] } as unknown as typeof clerk.client;
      useUser.mockReturnValue(signedOut);
      render(<Analytics />);
      expect(captureSignOutEvidence).toHaveBeenCalledWith(expect.objectContaining({ clientChanged: true }));
      expect(window.localStorage.getItem(CLIENT_KEY)).toBeNull();
    });

    it("sends nothing for a browser that never saw the reader signed in", () => {
      isProductionHostname.mockReturnValue(true);
      useUser.mockReturnValue(signedOut);
      render(<Analytics />);
      expect(captureSignOutEvidence).not.toHaveBeenCalled();
    });

    it("stores and sends nothing off the production hostnames", () => {
      useUser.mockReturnValue(signedIn);
      const { rerender } = render(<Analytics />);
      useUser.mockReturnValue(signedOut);
      rerender(<Analytics />);
      expect(window.localStorage.getItem(SEEN_KEY)).toBeNull();
      expect(captureSignOutEvidence).not.toHaveBeenCalled();
    });
  });
});
