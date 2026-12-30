import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { captureClientError } from "../../lib/sentry/capture-client";
import { holdWhileUnsaved } from "../../lib/skew/hold";
import { noteNavTarget } from "../../lib/skew/nav-target";
import { HOTFIX_LEVEL } from "../../lib/skew/hotfix";
import { SKEW_CHECK_GAP_MS } from "../../lib/skew/skew";
import { SkewGuard, reloadForSkew, retargetReload } from "./skew-guard";

let path = "/friends";
vi.mock("next/navigation", () => ({ usePathname: () => path }));

const assign = vi.fn();
const reload = vi.fn();

beforeEach(() => {
  window.sessionStorage.clear();
  vi.stubGlobal("location", { origin: "http://localhost", href: "http://localhost/friends", pathname: "/friends", search: "", hash: "", assign, reload });
});

afterEach(() => {
  noteNavTarget("home", null);
  assign.mockClear();
  reload.mockClear();
  vi.unstubAllGlobals();
});

describe("reloadForSkew", () => {
  it("reloads in place when no navigation is pending", () => {
    expect(reloadForSkew()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();
  });

  it("goes to the pending navigation's target instead of reloading the page being left", () => {
    noteNavTarget("home", "/");
    expect(reloadForSkew()).toBe(true);
    expect(assign).toHaveBeenCalledWith("/");
    expect(reload).not.toHaveBeenCalled();
  });

  it("does neither when the loop guard refuses a second reload", () => {
    noteNavTarget("home", "/");
    expect(reloadForSkew()).toBe(true);
    assign.mockClear();
    expect(reloadForSkew()).toBe(false);
    expect(assign).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("retargetReload", () => {
  it("re-aims an in-flight reload at the address the reader is on now", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-05T10:00:00Z"));
      expect(reloadForSkew()).toBe(true);
      assign.mockClear();
      reload.mockClear();
      vi.stubGlobal("location", { origin: "http://localhost", pathname: "/decks", search: "?sort=new", hash: "", assign, reload });
      expect(retargetReload()).toBe(true);
      expect(assign).toHaveBeenCalledWith("/decks?sort=new");
    } finally {
      vi.useRealTimers();
    }
  });

  it("leaves a reload aimed at the address the reader is on", () => {
    expect(reloadForSkew()).toBe(true);
    assign.mockClear();
    reload.mockClear();
    expect(retargetReload()).toBe(true);
    expect(assign).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("keeps re-aiming however long the load takes, up to the safety release", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-05T10:00:00Z"));
      expect(reloadForSkew()).toBe(true);
      assign.mockClear();
      reload.mockClear();
      vi.setSystemTime(new Date("2026-12-05T10:02:00Z"));
      vi.stubGlobal("location", { origin: "http://localhost", href: "http://localhost/collection", pathname: "/collection", search: "", hash: "", assign, reload });
      expect(retargetReload()).toBe(true);
      expect(assign).toHaveBeenCalledWith("/collection");
    } finally {
      vi.useRealTimers();
    }
  });

  it("re-aims on a search-only change", () => {
    expect(reloadForSkew()).toBe(true);
    assign.mockClear();
    reload.mockClear();
    vi.stubGlobal("location", { origin: "http://localhost", href: "http://localhost/friends?card=1", pathname: "/friends", search: "?card=1", hash: "", assign, reload });
    expect(retargetReload()).toBe(true);
    expect(assign).toHaveBeenCalledWith("/friends?card=1");
  });

  it("ignores a hash-only change: it loads nothing and the load already aims at this path", () => {
    expect(reloadForSkew()).toBe(true);
    assign.mockClear();
    vi.stubGlobal("location", { origin: "http://localhost", href: "http://localhost/friends#open", pathname: "/friends", search: "", hash: "#open", assign, reload });
    expect(retargetReload()).toBe(true);
    expect(assign).not.toHaveBeenCalled();
  });

  it("counts the safety release from the first start, however often the reader re-aims", () => {
    vi.useFakeTimers();
    const stop = vi.spyOn(window, "stop").mockImplementation(() => {});
    try {
      vi.setSystemTime(new Date("2026-12-05T10:00:00Z"));
      expect(reloadForSkew()).toBe(true);
      vi.setSystemTime(new Date("2026-12-05T10:04:00Z"));
      vi.stubGlobal("location", { origin: "http://localhost", href: "http://localhost/a", pathname: "/a", search: "", hash: "", assign, reload });
      expect(retargetReload()).toBe(true);
      assign.mockClear();
      vi.setSystemTime(new Date("2026-12-05T10:05:01Z"));
      vi.stubGlobal("location", { origin: "http://localhost", href: "http://localhost/b", pathname: "/b", search: "", hash: "", assign, reload });
      expect(retargetReload()).toBe(false);
      expect(stop).toHaveBeenCalledTimes(1);
      expect(assign).not.toHaveBeenCalled();
    } finally {
      stop.mockRestore();
      vi.useRealTimers();
    }
  });

  it("stops a reload past the safety release and neither re-aims nor fires one", () => {
    vi.useFakeTimers();
    const stop = vi.spyOn(window, "stop").mockImplementation(() => {});
    try {
      vi.setSystemTime(new Date("2026-12-05T10:00:00Z"));
      expect(reloadForSkew()).toBe(true);
      assign.mockClear();
      reload.mockClear();
      vi.setSystemTime(new Date("2026-12-05T10:05:01Z"));
      expect(retargetReload()).toBe(false);
      expect(stop).toHaveBeenCalledTimes(1);
      expect(assign).not.toHaveBeenCalled();
      expect(reload).not.toHaveBeenCalled();
      expect(retargetReload()).toBe(false);
    } finally {
      stop.mockRestore();
      vi.useRealTimers();
    }
  });
});

describe("SkewGuard", () => {
  let day = 0;
  const live = vi.fn();
  const answers = (deploymentId: string, hotfix?: number) => live.mockResolvedValue({ ok: true, json: async () => ({ deploymentId, hotfix }) });
  const comeBack = async () => {
    vi.setSystemTime(Date.now() + SKEW_CHECK_GAP_MS);
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
  };
  const moveTo = async (ui: ReturnType<typeof render>, to: string) => {
    vi.setSystemTime(Date.now() + SKEW_CHECK_GAP_MS);
    path = to;
    await act(async () => ui.rerender(<SkewGuard deploymentId="d1" />));
  };

  beforeEach(() => {
    // Each test starts a day after the one before, so a reload it left in flight is long let go.
    day += 1;
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(Date.UTC(2027, 0, day, 10)) });
    vi.spyOn(window, "stop").mockImplementation(() => {});
    retargetReload();
    path = "/friends";
    live.mockReset();
    vi.stubGlobal("fetch", live);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("never reloads for a release alone, on a return or a move to another page", async () => {
    answers("d2", HOTFIX_LEVEL);
    const ui = render(<SkewGuard deploymentId="d1" />);
    await comeBack();
    await moveTo(ui, "/decks");
    await comeBack();
    expect(live).toHaveBeenCalledTimes(3);
    expect(reload).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });

  it("reloads once for a hotfix when the reader comes back", async () => {
    answers("d2", HOTFIX_LEVEL + 1);
    render(<SkewGuard deploymentId="d1" />);
    await comeBack();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("finds a hotfix on a move to another page", async () => {
    answers("d2", HOTFIX_LEVEL + 1);
    const ui = render(<SkewGuard deploymentId="d1" />);
    await moveTo(ui, "/decks");
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("holds a hotfix under an open sheet, and takes it on the next return", async () => {
    answers("d2", HOTFIX_LEVEL + 1);
    const sheet = document.body.appendChild(document.createElement("div"));
    sheet.setAttribute("role", "dialog");
    render(<SkewGuard deploymentId="d1" />);
    await comeBack();
    expect(reload).not.toHaveBeenCalled();
    sheet.remove();
    await comeBack();
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it("takes a held hotfix on the move to another page", async () => {
    answers("d2", HOTFIX_LEVEL + 1);
    const field = document.body.appendChild(document.createElement("input"));
    field.value = "half-typed";
    const ui = render(<SkewGuard deploymentId="d1" />);
    await comeBack();
    expect(reload).not.toHaveBeenCalled();
    await moveTo(ui, "/decks");
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("keeps the page while offline, and while a page holds unsaved changes", async () => {
    answers("d2", HOTFIX_LEVEL + 1);
    const release = holdWhileUnsaved();
    render(<SkewGuard deploymentId="d1" />);
    await comeBack();
    expect(reload).not.toHaveBeenCalled();
    release();
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await comeBack();
    expect(reload).not.toHaveBeenCalled();
    online.mockReturnValue(true);
    await comeBack();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads after a caught press the live build no longer knows, only once the tab's own build is gone", async () => {
    const gone = Object.assign(new Error("Server Action was not found on the server."), { name: "UnrecognizedActionError" });
    render(<SkewGuard deploymentId="d1" />);
    answers("d1", HOTFIX_LEVEL);
    await act(async () => captureClientError("probe.press", gone));
    expect(live).toHaveBeenCalledWith("/api/live", expect.objectContaining({ headers: { "x-deployment-id": "d1" } }));
    expect(reload).not.toHaveBeenCalled();
    answers("d2", HOTFIX_LEVEL);
    await act(async () => captureClientError("probe.press", gone));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
