import { holdSkewReload, skewReloadHeld, SKEW_HOLD_MAX_MS } from "./hold";
import { describe, expect, it } from "vitest";
import {
  SKEW_COVERED_MS,
  SKEW_RELOAD_GAP_MS,
  deploymentsDiffer,
  isSkewError,
  mayReload,
  mayReloadNow,
  skewCovered,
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

describe("skewCovered", () => {
  it("covers a tab until eleven hours after load", () => {
    expect(skewCovered(0, SKEW_COVERED_MS - 1)).toBe(true);
    expect(skewCovered(0, SKEW_COVERED_MS)).toBe(false);
  });
});

describe("mayReloadNow", () => {
  const idle = { editing: false, dirtyForm: false, held: false };
  it("always lets a route change through", () => {
    expect(mayReloadNow({ editing: true, dirtyForm: true, held: true }, "route", "mismatch", true)).toBe(true);
  });
  it("holds a blur or detection while input is typed or a form is dirty", () => {
    expect(mayReloadNow(idle, "blur", "error", false)).toBe(true);
    expect(mayReloadNow(idle, "detected", "mismatch", false)).toBe(true);
    expect(mayReloadNow({ editing: true, dirtyForm: false, held: false }, "blur", "error", false)).toBe(false);
    expect(mayReloadNow({ editing: false, dirtyForm: true, held: false }, "detected", "error", false)).toBe(false);
    expect(mayReloadNow({ ...idle, held: true }, "blur", "mismatch", false)).toBe(false);
    expect(mayReloadNow({ ...idle, held: true }, "detected", "error", false)).toBe(false);
  });
  it("leaves a covered tab alone on a bare mismatch, but reloads at once after a failed chunk", () => {
    expect(mayReloadNow(idle, "detected", "mismatch", true)).toBe(false);
    expect(mayReloadNow(idle, "blur", "mismatch", true)).toBe(false);
    expect(mayReloadNow(idle, "detected", "error", true)).toBe(true);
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
