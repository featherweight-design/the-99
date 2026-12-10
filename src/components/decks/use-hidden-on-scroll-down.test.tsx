// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AWAY_AFTER_PX, BACK_AFTER_PX } from "../../lib/ui/quick-return";
import { useHiddenOnScrollDown } from "./builder-tabs";

// The dock leaves on the header's own travel: AWAY_AFTER_PX down from the highest point, BACK_AFTER_PX up from the lowest.
function scrollTo(y: number) {
  act(() => {
    Object.defineProperty(window, "scrollY", { value: y, configurable: true });
    window.dispatchEvent(new Event("scroll"));
  });
}

// One ref for every render: a fresh `{ current: null }` per render re-runs the hook's effect and resets its reference points.
const BAR = { current: null };

describe("useHiddenOnScrollDown", () => {
  beforeEach(() => {
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
    Object.defineProperty(document.documentElement, "scrollHeight", { value: 5000, configurable: true });
    Object.defineProperty(window, "scrollY", { value: 400, configurable: true });
  });
  afterEach(() => {
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
  });

  it("hides after AWAY_AFTER_PX down and returns after BACK_AFTER_PX up, not before", () => {
    const { result } = renderHook(() => useHiddenOnScrollDown(BAR));
    scrollTo(400 + AWAY_AFTER_PX - 1);
    expect(result.current[0]).toBe(false);
    scrollTo(400 + AWAY_AFTER_PX);
    expect(result.current[0]).toBe(true);
    // Up short of the travel keeps it away; the reference follows the lowest point, so it adds up from there.
    scrollTo(400 + AWAY_AFTER_PX - (BACK_AFTER_PX - 1));
    expect(result.current[0]).toBe(true);
    scrollTo(400 + AWAY_AFTER_PX - BACK_AFTER_PX);
    expect(result.current[0]).toBe(false);
  });

  it("a slow drag adds up: the reference follows the extreme, not the last frame", () => {
    const { result } = renderHook(() => useHiddenOnScrollDown(BAR));
    for (let y = 401; y <= 400 + AWAY_AFTER_PX; y++) scrollTo(y);
    expect(result.current[0]).toBe(true);
  });

  it("is always shown near the top of the page", () => {
    const { result } = renderHook(() => useHiddenOnScrollDown(BAR));
    scrollTo(400 + AWAY_AFTER_PX);
    expect(result.current[0]).toBe(true);
    scrollTo(50);
    expect(result.current[0]).toBe(false);
  });
});
