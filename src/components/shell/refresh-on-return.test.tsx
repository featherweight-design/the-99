import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SKEW_COVERED_MS } from "../../lib/skew/skew";
import { RETURN_REFRESH_GAP_MS, RefreshOnReturn } from "./refresh-on-return";

const refresh = vi.fn();
const replace = vi.fn();
const router = { refresh, replace };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const live = vi.fn();
const answers = (deploymentId: string | null) => ({ ok: true, json: async () => ({ status: "ok", deploymentId }) });
let visibility: DocumentVisibilityState = "visible";
const comeBack = () =>
  act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
  });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-22T12:00:00Z") });
  refresh.mockClear();
  replace.mockClear();
  window.history.replaceState(null, "", "/decks");
  live.mockReset().mockResolvedValue(answers("d1"));
  vi.stubGlobal("fetch", live);
  visibility = "visible";
  Object.defineProperty(document, "visibilityState", { get: () => visibility, configurable: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("RefreshOnReturn", () => {
  it("redraws the page once for a return, and again only after the gap", async () => {
    render(<RefreshOnReturn />);
    expect(refresh).not.toHaveBeenCalled();
    await comeBack();
    expect(refresh).toHaveBeenCalledTimes(1);
    await comeBack();
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + RETURN_REFRESH_GAP_MS);
    await comeBack();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("does nothing as the app is left", async () => {
    render(<RefreshOnReturn />);
    visibility = "hidden";
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
    expect(live).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("leaves the page alone under an open sheet", async () => {
    render(<><RefreshOnReturn /><div role="dialog" /></>);
    await comeBack();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("leaves a view alone whose place a redraw would lose", async () => {
    window.history.replaceState(null, "", "/decks?view=games");
    render(<RefreshOnReturn plainOnly />);
    await comeBack();
    expect(refresh).not.toHaveBeenCalled();
    window.history.replaceState(null, "", "/decks");
    await comeBack();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("hands the router an address it did not write before refreshing, so the page keeps its scroll", async () => {
    render(<RefreshOnReturn />);
    window.history.replaceState(null, "", "/decks?q=elves");
    await comeBack();
    expect(replace).toHaveBeenCalledExactlyOnceWith("/decks?q=elves", { scroll: false });
    expect(replace.mock.invocationCallOrder[0]).toBeLessThan(refresh.mock.invocationCallOrder[0]);
    vi.setSystemTime(Date.now() + RETURN_REFRESH_GAP_MS);
    await comeBack();
    expect(replace).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("waits for a real absence where the page asks for one", async () => {
    render(<RefreshOnReturn awayMs={60_000} />);
    const away = async (ms: number) => {
      visibility = "hidden";
      await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
      vi.setSystemTime(Date.now() + ms);
      visibility = "visible";
      await comeBack();
    };
    await away(59_000);
    expect(refresh).not.toHaveBeenCalled();
    await away(60_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("leaves a reload for a new build to SkewGuard once Skew Protection no longer covers the tab", async () => {
    render(<RefreshOnReturn deploymentId="d1" />);
    live.mockResolvedValue(answers("d2"));
    vi.setSystemTime(performance.timeOrigin + SKEW_COVERED_MS + 1);
    await comeBack();
    expect(refresh).not.toHaveBeenCalled();
    live.mockResolvedValue(answers("d1"));
    await comeBack();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("leaves the page alone when the server cannot be reached, and asks again on the next return", async () => {
    render(<RefreshOnReturn />);
    live.mockRejectedValue(new TypeError("Failed to fetch"));
    await comeBack();
    expect(refresh).not.toHaveBeenCalled();
    live.mockResolvedValue(answers("d1"));
    await comeBack();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("does not redraw a page the reader has left while the server was answering", async () => {
    let answer: (r: ReturnType<typeof answers>) => void = () => {};
    live.mockReturnValue(new Promise((r) => { answer = r; }));
    const { unmount } = render(<RefreshOnReturn />);
    await comeBack();
    unmount();
    await act(async () => answer(answers("d1")));
    expect(refresh).not.toHaveBeenCalled();
  });
});
