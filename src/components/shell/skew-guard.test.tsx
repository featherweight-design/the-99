import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { noteNavTarget } from "../../lib/skew/nav-target";
import { reloadForSkew } from "./skew-guard";

const assign = vi.fn();
const reload = vi.fn();

beforeEach(() => {
  window.sessionStorage.clear();
  vi.stubGlobal("location", { origin: "http://localhost", href: "http://localhost/friends", assign, reload });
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
