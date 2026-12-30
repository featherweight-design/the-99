import { holdSkewReload, skewReloadHeld, SKEW_HOLD_MAX_MS } from "./hold";
import { describe, expect, it } from "vitest";
import {
  SKEW_RELOAD_GAP_MS,
  deploymentsDiffer,
  hotfixDue,
  isSkewError,
  mayReload,
  mayReloadNow,
} from "./skew";

describe("isSkewError", () => {
  it("names a stale chunk and a stale Server Action", () => {
    const chunk = Object.assign(new Error("x"), { name: "ChunkLoadError" });
    expect(isSkewError(chunk)).toBe(true);
    expect(isSkewError(new Error("Loading chunk 12 failed."))).toBe(true);
    expect(isSkewError(new Error('Failed to find Server Action "abc". This request might be from an older or newer deployment.'))).toBe(true);
  });
  it("leaves every other error alone", () => {
    expect(isSkewError(new Error("Cannot read properties of undefined"))).toBe(false);
    expect(isSkewError(null)).toBe(false);
  });
});

describe("deploymentsDiffer", () => {
  it("is skew only when both ids are known and unequal", () => {
    expect(deploymentsDiffer("dpl_a", "dpl_b")).toBe(true);
    expect(deploymentsDiffer("dpl_a", "dpl_a")).toBe(false);
    expect(deploymentsDiffer("dpl_a", null)).toBe(false);
    expect(deploymentsDiffer(null, "dpl_b")).toBe(false);
  });
});

describe("mayReload", () => {
  it("allows the first reload and refuses one inside the gap", () => {
    expect(mayReload(() => null, 1_000_000)).toBe(true);
    expect(mayReload(() => String(1_000_000 - 1000), 1_000_000)).toBe(false);
    expect(mayReload(() => String(1_000_000 - SKEW_RELOAD_GAP_MS), 1_000_000)).toBe(true);
  });
  it("treats a corrupt stamp as no reload yet", () => {
    expect(mayReload(() => "abc", 1_000_000)).toBe(true);
  });
  it("refuses when the store cannot be read", () => {
    expect(
      mayReload(() => {
        throw new Error("denied");
      }, 1),
    ).toBe(false);
  });
});

describe("hotfixDue", () => {
  it("is due only when the live level is above this build's", () => {
    expect(hotfixDue(3, 4)).toBe(true);
    expect(hotfixDue(3, 9)).toBe(true);
    expect(hotfixDue(3, 3)).toBe(false);
    expect(hotfixDue(3, 2)).toBe(false);
  });
  it("is never due on an answer with no level", () => {
    expect(hotfixDue(0, undefined)).toBe(false);
    expect(hotfixDue(0, null)).toBe(false);
    expect(hotfixDue(0, "7")).toBe(false);
  });
});

describe("mayReloadNow", () => {
  const idle = { editing: false, dirtyForm: false, held: false, over: false };
  it("always lets a route change through", () => {
    expect(mayReloadNow({ editing: true, dirtyForm: true, held: true, over: true }, "route", "hotfix")).toBe(true);
  });
  it.each(["hotfix", "error"] as const)("fires a %s on an idle page, and holds it while input is typed or a pick is in flight", (cause) => {
    for (const trigger of ["blur", "detected"] as const) {
      expect(mayReloadNow(idle, trigger, cause)).toBe(true);
      expect(mayReloadNow({ ...idle, editing: true }, trigger, cause)).toBe(false);
      expect(mayReloadNow({ ...idle, dirtyForm: true }, trigger, cause)).toBe(false);
      expect(mayReloadNow({ ...idle, held: true }, trigger, cause)).toBe(false);
    }
  });
  it("holds a hotfix under an open sheet, but not a failure", () => {
    expect(mayReloadNow({ ...idle, over: true }, "detected", "hotfix")).toBe(false);
    expect(mayReloadNow({ ...idle, over: true }, "detected", "error")).toBe(true);
  });
});

describe("skew hold", () => {
  it("holds until released", () => {
    const release = holdSkewReload(1000);
    expect(skewReloadHeld(1000)).toBe(true);
    release();
    expect(skewReloadHeld(1000)).toBe(false);
  });
  it("lets go at the cap, so a cancelled picker cannot hold a reload forever", () => {
    holdSkewReload(5000);
    expect(skewReloadHeld(5000 + SKEW_HOLD_MAX_MS - 1)).toBe(true);
    expect(skewReloadHeld(5000 + SKEW_HOLD_MAX_MS)).toBe(false);
  });
});
