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

  it("comes back once its sticky lets go at the end of the deck, even while scrolling down", () => {
    // A bar stuck 74px over the viewport's foot (the tab bar), inside a container whose bottom the test moves.
    const box = document.createElement("div");
    const el = document.createElement("div");
    el.style.bottom = "74px";
    box.appendChild(el);
    document.body.appendChild(box);
    let boxBottom = 3000;
    box.getBoundingClientRect = () => ({ bottom: boxBottom }) as DOMRect;
    const bar = { current: el };
    const { result } = renderHook(() => useHiddenOnScrollDown(bar));
    scrollTo(400 + AWAY_AFTER_PX);
    expect(result.current[0]).toBe(true);
    // Still stuck: the container ends exactly on the line the bar sticks to (800 - 74).
    boxBottom = 726;
    scrollTo(400 + AWAY_AFTER_PX * 2);
    expect(result.current[0]).toBe(true);
    // Let go: the container's bottom has risen above that line, so the bar rides with the page in its own slot.
    boxBottom = 700;
    scrollTo(400 + AWAY_AFTER_PX * 3);
    expect(result.current[0]).toBe(false);
    box.remove();
  });

  it("comes back when a resize lets its sticky go, with no scroll", () => {
    const box = document.createElement("div");
    const el = document.createElement("div");
    el.style.bottom = "74px";
    box.appendChild(el);
    document.body.appendChild(box);
    let boxBottom = 3000;
    box.getBoundingClientRect = () => ({ bottom: boxBottom }) as DOMRect;
    const bar = { current: el };
    const { result } = renderHook(() => useHiddenOnScrollDown(bar));
    scrollTo(400 + AWAY_AFTER_PX);
    expect(result.current[0]).toBe(true);
    // A rotation to landscape: the stuck line moves down past the container's bottom, and nothing scrolled.
    boxBottom = 700;
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(result.current[0]).toBe(false);
    box.remove();
  });

  it("is always shown near the top of the page", () => {
    const { result } = renderHook(() => useHiddenOnScrollDown(BAR));
    scrollTo(400 + AWAY_AFTER_PX);
    expect(result.current[0]).toBe(true);
    scrollTo(50);
    expect(result.current[0]).toBe(false);
  });
});
