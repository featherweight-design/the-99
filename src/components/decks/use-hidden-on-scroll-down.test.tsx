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

  // A phone, a 66px bar stuck 74px over the viewport's foot (the tab bar, so the stuck line is 800 - 74 = 726), inside a
  // container whose bottom the test moves. jsdom has no layout or matchMedia, so both are stood in for.
  // requestAnimationFrame is held, so a test runs the next frame when it chooses.
  const frames: FrameRequestCallback[] = [];
  const realFrame = window.requestAnimationFrame;
  function endOfDeck() {
    frames.length = 0;
    window.requestAnimationFrame = ((f: FrameRequestCallback) => frames.push(f)) as typeof window.requestAnimationFrame;
    window.matchMedia = ((q: string) => ({ matches: q === "(width < 48rem)" })) as unknown as typeof window.matchMedia;
    const box = document.createElement("div");
    const el = document.createElement("div");
    el.style.bottom = "74px";
    Object.defineProperty(el, "offsetHeight", { value: 66, configurable: true });
    box.appendChild(el);
    document.body.appendChild(box);
    const at = { bottom: 3000 };
    box.getBoundingClientRect = () => ({ bottom: at.bottom }) as DOMRect;
    return { box, el, at, bar: { current: el } };
  }
  afterEach(() => {
    // @ts-expect-error jsdom has none; the end-of-deck tests stand one in.
    delete window.matchMedia;
    window.requestAnimationFrame = realFrame;
  });

  it("at the end of the deck a stepped-away bar rides into its slot with the page, never sliding", () => {
    const { box, el, at, bar } = endOfDeck();
    const { result } = renderHook(() => useHiddenOnScrollDown(bar));
    scrollTo(400 + AWAY_AFTER_PX);
    expect(result.current[0]).toBe(true);
    expect(el.style.translate).toBe("");
    // The slot's bottom is 40px below the stuck line: 26px of it shows, and the bar is drawn in it, with no transition.
    at.bottom = 766;
    scrollTo(400 + AWAY_AFTER_PX * 2);
    expect(el.style.translate).toBe("0 40px");
    expect(el.style.transition).toBe("none");
    // An upward scroll inside this stretch does not bring it back with a slide; it rides down with the page.
    at.bottom = 780;
    scrollTo(400 + AWAY_AFTER_PX * 2 - BACK_AFTER_PX);
    expect(result.current[0]).toBe(true);
    expect(el.style.translate).toBe("0 54px");
    // The sticky has let go: the bar is in its slot.
    at.bottom = 700;
    scrollTo(400 + AWAY_AFTER_PX * 4);
    expect(el.style.translate).toBe("0 0px");
    box.remove();
  });

  it("at the end of the deck a shown bar never steps away", () => {
    const { box, at, bar } = endOfDeck();
    at.bottom = 760;
    const { result } = renderHook(() => useHiddenOnScrollDown(bar));
    scrollTo(400 + AWAY_AFTER_PX * 3);
    expect(result.current[0]).toBe(false);
    box.remove();
  });

  it("leaving the end of the deck upward hands the bar back to its stepped-away class with no transition", () => {
    const { box, el, at, bar } = endOfDeck();
    renderHook(() => useHiddenOnScrollDown(bar));
    scrollTo(400 + AWAY_AFTER_PX);
    at.bottom = 760;
    scrollTo(400 + AWAY_AFTER_PX * 2);
    expect(el.style.translate).toBe("0 34px");
    at.bottom = 900;
    scrollTo(400 + AWAY_AFTER_PX);
    // Held at the place its class draws (one bar-height) for a frame, still with no transition.
    expect(el.style.translate).toBe("0 100%");
    expect(el.style.transition).toBe("none");
    // The next frame hands it back to its classes.
    act(() => {
      frames.splice(0).forEach((f) => f(0));
    });
    expect(el.style.translate).toBe("");
    expect(el.style.transition).toBe("");
    box.remove();
  });

  it("a bar shown again by focus in the end of the deck steps to its stuck place with no transition", () => {
    const { box, el, at, bar } = endOfDeck();
    const { result } = renderHook(() => useHiddenOnScrollDown(bar));
    scrollTo(400 + AWAY_AFTER_PX);
    at.bottom = 760;
    scrollTo(400 + AWAY_AFTER_PX * 2);
    expect(el.style.translate).toBe("0 34px");
    act(() => result.current[1]());
    expect(result.current[0]).toBe(false);
    expect(el.style.translate).toBe("");
    expect(el.style.transition).toBe("none");
    act(() => {
      frames.splice(0).forEach((f) => f(0));
    });
    expect(el.style.transition).toBe("");
    box.remove();
  });

  it("a resize that brings its slot into view draws it there, with no scroll", () => {
    const { box, el, at, bar } = endOfDeck();
    renderHook(() => useHiddenOnScrollDown(bar));
    scrollTo(400 + AWAY_AFTER_PX);
    // A rotation: the layout moves the slot's bottom above the stuck line, and nothing scrolled.
    at.bottom = 700;
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(el.style.translate).toBe("0 0px");
    box.remove();
  });

  it("desktop is never pinned", () => {
    const { box, el, at, bar } = endOfDeck();
    window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia;
    renderHook(() => useHiddenOnScrollDown(bar));
    scrollTo(400 + AWAY_AFTER_PX);
    at.bottom = 760;
    scrollTo(400 + AWAY_AFTER_PX * 2);
    expect(el.style.translate).toBe("");
    box.remove();
  });

  // The top of the deck: the cards begin at `cards.top` in the viewport; the bar's top sticks at 726 - 66 = 660.
  function topOfDeck(top: number) {
    const { box, el, at, bar } = endOfDeck();
    const start = document.createElement("div");
    const cards = { top };
    start.getBoundingClientRect = () => ({ top: cards.top }) as DOMRect;
    return { box, el, at, bar, cards, start: () => start };
  }

  it("opened above the cards it starts away, as the server drew it: nothing to slide", () => {
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    const { box, el, bar, start } = topOfDeck(900);
    const { result } = renderHook(() => useHiddenOnScrollDown(bar, start));
    expect(result.current[0]).toBe(true);
    expect(el.style.transition).toBe("");
    box.remove();
  });

  it("stays away until the cards are in view, near the top of the page too, then follows the scroll", () => {
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    const { box, bar, cards, start } = topOfDeck(900);
    const { result } = renderHook(() => useHiddenOnScrollDown(bar, start));
    // Still under the bar's line, inside the always-shown stretch at the top: away.
    cards.top = 661;
    scrollTo(60);
    expect(result.current[0]).toBe(true);
    // Into the cards on the way down: the way down keeps it away.
    cards.top = 600;
    scrollTo(300);
    expect(result.current[0]).toBe(true);
    // The first scroll up brings it back.
    cards.top = 600 + BACK_AFTER_PX;
    scrollTo(300 - BACK_AFTER_PX);
    expect(result.current[0]).toBe(false);
    // Up past where the cards begin: away again.
    cards.top = 660;
    scrollTo(200);
    expect(result.current[0]).toBe(true);
    box.remove();
  });

  it("opened with the cards in view it shows at once, the transition back two frames on", () => {
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    const { box, el, bar, start } = topOfDeck(659);
    const { result } = renderHook(() => useHiddenOnScrollDown(bar, start));
    expect(result.current[0]).toBe(false);
    expect(el.style.transition).toBe("none");
    act(() => {
      frames.splice(0).forEach((f) => f(0));
    });
    expect(el.style.transition).toBe("none");
    act(() => {
      frames.splice(0).forEach((f) => f(0));
    });
    expect(el.style.transition).toBe("");
    box.remove();
  });

  it("settle (a remount) puts it where the cards say, with no scroll", () => {
    const { box, bar, cards, start } = topOfDeck(300);
    const { result } = renderHook(() => useHiddenOnScrollDown(bar, start));
    expect(result.current[0]).toBe(false);
    cards.top = 660;
    act(() => result.current[2]());
    expect(result.current[0]).toBe(true);
    cards.top = 300;
    act(() => result.current[2]());
    expect(result.current[0]).toBe(false);
    box.remove();
  });

  it("a layout change that moves the cards, with no scroll, is checked again", () => {
    const observers: (() => void)[] = [];
    const real = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(cb: () => void) {
        observers.push(cb);
      }
      observe() {}
      disconnect() {}
      unobserve() {}
    } as unknown as typeof ResizeObserver;
    const { box, bar, cards, start } = topOfDeck(300);
    const { result } = renderHook(() => useHiddenOnScrollDown(bar, start));
    expect(result.current[0]).toBe(false);
    cards.top = 900;
    act(() => observers.forEach((f) => f()));
    expect(result.current[0]).toBe(true);
    globalThis.ResizeObserver = real;
    box.remove();
  });

  it("a jump from the end of the deck to above the cards drops its inline place", () => {
    const { box, el, at, bar, cards, start } = topOfDeck(-2000);
    renderHook(() => useHiddenOnScrollDown(bar, start));
    scrollTo(400 + AWAY_AFTER_PX);
    at.bottom = 760;
    scrollTo(400 + AWAY_AFTER_PX * 2);
    expect(el.style.translate).toBe("0 34px");
    cards.top = 900;
    at.bottom = 3000;
    scrollTo(0);
    expect(el.style.translate).toBe("");
    box.remove();
  });

  it("focus keeps it above the cards", () => {
    const { box, el, bar, cards, start } = topOfDeck(300);
    const input = document.createElement("input");
    el.appendChild(input);
    const { result } = renderHook(() => useHiddenOnScrollDown(bar, start));
    input.focus();
    cards.top = 900;
    scrollTo(100);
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
