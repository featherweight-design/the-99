import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { noteNavTarget } from "../../lib/skew/nav-target";
import { reloadForSkew, retargetReload } from "./skew-guard";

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
      vi.stubGlobal("location", { origin: "http://localhost", pathname: "/decks", search: "?sort=new", hash: "", assign, reload });
      expect(retargetReload()).toBe(true);
      expect(assign).toHaveBeenCalledWith("/decks?sort=new");
    } finally {
      vi.useRealTimers();
    }
  });

  it("does nothing once the reload has had its time to land", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-05T10:00:00Z"));
      expect(reloadForSkew()).toBe(true);
      assign.mockClear();
      vi.setSystemTime(new Date("2026-12-05T10:00:31Z"));
      expect(retargetReload()).toBe(false);
      expect(assign).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
