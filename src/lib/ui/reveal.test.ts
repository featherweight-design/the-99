import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOTION } from "./motion";
import { appScrolling, glideFrom, reveal, scrollAt, scrollDuration, scrollTarget, type AxisGeometry } from "./reveal";

function media(reduce: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: reduce && q === "(prefers-reduced-motion: reduce)" }));
}

const g = (over: Partial<AxisGeometry>): AxisGeometry => ({
  current: 0, max: 2000, viewStart: 0, viewSize: 400, elStart: 0, elSize: 100, ...over,
});

describe("scrollTarget", () => {
  it("start lines the target up with the scroller's top", () => {
    expect(scrollTarget(g({ current: 100, viewStart: 50, elStart: 650 }), "start")).toBe(700);
  });
  it("center puts the target's middle at the scroller's middle", () => {
    expect(scrollTarget(g({ elStart: 1000 }), "center")).toBe(850);
  });
  it("nearest leaves a target already in view where it is", () => {
    expect(scrollTarget(g({ current: 300, elStart: 100 }), "nearest")).toBe(300);
  });
  it("nearest moves a target below the fold only until its foot is in view", () => {
    expect(scrollTarget(g({ elStart: 500 }), "nearest")).toBe(200);
  });
  it("nearest moves a target above the view to the top", () => {
    expect(scrollTarget(g({ current: 500, elStart: -100 }), "nearest")).toBe(400);
  });
  it("clamps to what the scroller can reach", () => {
    expect(scrollTarget(g({ max: 300, elStart: 1000 }), "start")).toBe(300);
    expect(scrollTarget(g({ elStart: 10, elSize: 20 }), "center")).toBe(0);
  });
});

describe("scrollDuration and scrollAt", () => {
  it("starts at the motion duration, grows with distance, and stops at the cap", () => {
    expect(scrollDuration(0)).toBe(MOTION.durationMs);
    expect(scrollDuration(400)).toBeGreaterThan(MOTION.durationMs);
    expect(scrollDuration(400)).toBeLessThan(MOTION.scrollMaxMs);
    expect(scrollDuration(-400)).toBe(scrollDuration(400));
    expect(scrollDuration(100_000)).toBe(MOTION.scrollMaxMs);
  });
  it("eases from start to end along the motion curve", () => {
    expect(scrollAt(100, 500, 0, 400)).toBe(100);
    expect(scrollAt(100, 500, 200, 400)).toBeCloseTo(300, 0);
    // Gentle in: a tenth of the time covers well under a tenth of the way.
    expect(scrollAt(0, 1000, 40, 400)).toBeLessThan(50);
    expect(scrollAt(100, 500, 400, 400)).toBe(500);
    expect(scrollAt(100, 500, 9999, 400)).toBe(500);
  });
});

describe("glideFrom", () => {
  it("keeps a short trip whole and starts a long one the glide short of the target, on its own side", () => {
    expect(glideFrom(100, 300, 240)).toBe(100);
    expect(glideFrom(300, 60, 240)).toBe(300);
    expect(glideFrom(5000, 400, 240)).toBe(640);
    expect(glideFrom(0, 1000, 240)).toBe(760);
  });
});

/** A 400px-tall scroller holding a target 1000px down, laid out by hand (jsdom lays out nothing). */
function scene() {
  const box = document.createElement("div");
  box.style.overflowY = "auto";
  const el = document.createElement("div");
  box.appendChild(el);
  document.body.appendChild(box);
  Object.defineProperties(box, {
    scrollHeight: { value: 3000, configurable: true },
    clientHeight: { value: 400, configurable: true },
  });
  box.getBoundingClientRect = () => ({ top: 0, left: 0, width: 300, height: 400 }) as DOMRect;
  el.getBoundingClientRect = () => ({ top: 1000 - box.scrollTop, left: 0, width: 100, height: 100 }) as DOMRect;
  el.getClientRects = () => [el.getBoundingClientRect()] as unknown as DOMRectList;
  return { box, el };
}

describe("reveal", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("waits a beat, then eases the nearest scroller to the target, and finishes on it", () => {
    media(false);
    const { box, el } = scene();
    reveal(el);
    vi.advanceTimersByTime(MOTION.delayMs - 1);
    expect(box.scrollTop).toBe(0);
    vi.advanceTimersByTime(1 + 16 * 8);
    expect(box.scrollTop).toBeGreaterThan(0);
    expect(box.scrollTop).toBeLessThan(1000);
    vi.advanceTimersByTime(MOTION.scrollMaxMs + 50);
    expect(box.scrollTop).toBe(1000);
  });

  // Hugh, 2026-12-20: a deck tab switch from the foot of a long list eased the whole way up.
  it("with a glide, jumps the long part of a trip and eases only the last stretch", () => {
    media(false);
    const { box, el } = scene();
    reveal(el, "start", undefined, undefined, { beat: false, glide: 240 });
    expect(box.scrollTop).toBe(760);
    vi.advanceTimersByTime(16 * 4);
    expect(box.scrollTop).toBeGreaterThanOrEqual(760);
    expect(box.scrollTop).toBeLessThan(1000);
    vi.advanceTimersByTime(MOTION.scrollMaxMs + 50);
    expect(box.scrollTop).toBe(1000);
  });

  // Quick return reads this, so a long reveal (a 100ms beat, then up to 700ms of scroll) never moves the header.
  it("counts as the app's scroll for its whole run and a beat after, not a fixed window", () => {
    media(false);
    const { el } = scene();
    vi.spyOn(performance, "now").mockImplementation(() => Date.now());
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "Date"] });
    expect(appScrolling()).toBe(false);
    reveal(el);
    expect(appScrolling()).toBe(true);
    // Past a fixed 300ms window, and still scrolling: the shortest scroll runs 320ms after the 100ms beat.
    vi.advanceTimersByTime(MOTION.delayMs + MOTION.durationMs - 20);
    expect(appScrolling()).toBe(true);
    vi.advanceTimersByTime(MOTION.scrollMaxMs + 200);
    expect(appScrolling()).toBe(false);
  });

  it("counts a reduced-motion jump for a beat after it", () => {
    media(true);
    const { el } = scene();
    vi.spyOn(performance, "now").mockImplementation(() => Date.now());
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "Date"] });
    reveal(el);
    expect(appScrolling()).toBe(true);
    vi.advanceTimersByTime(150);
    expect(appScrolling()).toBe(false);
  });

  it("stops counting a beat after the reader cancels it", () => {
    media(false);
    const { el } = scene();
    vi.spyOn(performance, "now").mockImplementation(() => Date.now());
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "Date"] });
    reveal(el);
    vi.advanceTimersByTime(MOTION.delayMs + 50);
    window.dispatchEvent(new Event("wheel"));
    expect(appScrolling()).toBe(true);
    vi.advanceTimersByTime(150);
    expect(appScrolling()).toBe(false);
  });

  // A returned phone header publishes its room as the root's scroll padding; a reveal of the window lands below it,
  // as a native scroll into view would.
  it("honours the root's scroll padding when it scrolls the window", () => {
    media(true);
    const el = document.createElement("div");
    document.body.appendChild(el);
    document.documentElement.style.scrollPaddingTop = "79px";
    Object.defineProperty(document.documentElement, "scrollHeight", { value: 5000, configurable: true });
    el.getBoundingClientRect = () => ({ top: 1000, left: 0, width: 100, height: 100 }) as DOMRect;
    el.getClientRects = () => [el.getBoundingClientRect()] as unknown as DOMRectList;
    const to = vi.fn();
    window.scrollTo = to as unknown as typeof window.scrollTo;
    reveal(el);
    document.documentElement.style.scrollPaddingTop = "";
    expect(to).toHaveBeenCalled();
    expect(JSON.stringify(to.mock.calls.at(-1))).toContain("921");
  });

  it("centers in the visible band a caller names, not in the window", () => {
    media(true);
    const el = document.createElement("div");
    document.body.appendChild(el);
    Object.defineProperty(document.documentElement, "scrollHeight", { value: 5000, configurable: true });
    el.getBoundingClientRect = () => ({ top: 1000, left: 0, width: 100, height: 100 }) as DOMRect;
    el.getClientRects = () => [el.getBoundingClientRect()] as unknown as DOMRectList;
    const to = vi.fn();
    window.scrollTo = to as unknown as typeof window.scrollTo;
    // A keyboard leaves the top 300px of a 768px window visible: the target's middle goes to y=150, not y=384.
    reveal(el, "center", undefined, () => ({ top: 0, bottom: 300 }));
    expect(to.mock.calls.at(-1)?.[1]).toBe(900);
    reveal(el, "center");
    expect(to.mock.calls.at(-1)?.[1]).toBe(666);
  });

  it("jumps under reduced motion, with no beat", () => {
    media(true);
    const { box, el } = scene();
    reveal(el, "center");
    expect(box.scrollTop).toBe(850);
  });

  // Hugh's ruling 2026-10-29: the Try it landing skips the beat, and nothing else does.
  it("with beat: false, eases from the next frame with no beat", () => {
    media(false);
    const { box, el } = scene();
    reveal(el, "start", undefined, undefined, { beat: false });
    expect(box.scrollTop).toBe(0);
    vi.advanceTimersByTime(16 * 2);
    expect(box.scrollTop).toBeGreaterThan(0);
    vi.advanceTimersByTime(MOTION.scrollMaxMs + 50);
    expect(box.scrollTop).toBe(1000);
  });

  it("keeps the beat when no option is given: nothing moves in the frames a no-beat reveal would use", () => {
    media(false);
    const { box, el } = scene();
    reveal(el, "start", undefined, undefined, {});
    vi.advanceTimersByTime(16 * 2);
    expect(box.scrollTop).toBe(0);
  });

  it("still jumps under reduced motion with beat: false", () => {
    media(true);
    const { box, el } = scene();
    reveal(el, "center", undefined, undefined, { beat: false });
    expect(box.scrollTop).toBe(850);
  });

  it("moves the sideways row too when asked for an inline position", () => {
    media(true);
    const row = document.createElement("div");
    row.style.overflowX = "auto";
    const el = document.createElement("div");
    row.appendChild(el);
    document.body.appendChild(row);
    Object.defineProperties(row, {
      scrollWidth: { value: 2000, configurable: true },
      clientWidth: { value: 300, configurable: true },
    });
    row.getBoundingClientRect = () => ({ top: 0, left: 0, width: 300, height: 120 }) as DOMRect;
    el.getBoundingClientRect = () => ({ top: 0, left: 900 - row.scrollLeft, width: 100, height: 100 }) as DOMRect;
    el.getClientRects = () => [el.getBoundingClientRect()] as unknown as DOMRectList;
    window.scrollTo = vi.fn();
    reveal(el, "nearest", "center");
    expect(row.scrollLeft).toBe(800);
  });

  for (const type of ["wheel", "touchstart", "keydown", "pointerdown"] as const) {
    it(`stops where it is on the reader's ${type}`, () => {
      media(false);
      const { box, el } = scene();
      reveal(el);
      vi.advanceTimersByTime(MOTION.delayMs + 16 * 8);
      const at = box.scrollTop;
      expect(at).toBeGreaterThan(0);
      window.dispatchEvent(new Event(type));
      vi.advanceTimersByTime(MOTION.scrollMaxMs + 50);
      expect(box.scrollTop).toBe(at);
    });
  }

  it("keeps going while the reader types inside the target it is bringing in", () => {
    media(false);
    const { box, el } = scene();
    const input = document.createElement("input");
    el.appendChild(input);
    reveal(el);
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    vi.advanceTimersByTime(MOTION.delayMs + MOTION.scrollMaxMs + 50);
    expect(box.scrollTop).toBe(1000);
  });

  for (const init of [{ key: "Shift" }, { key: "AltGraph" }, { key: "CapsLock" }, { key: "Dead" }, { key: "Compose" }, { key: "Process", isComposing: true }] as KeyboardEventInit[]) {
    it(`keeps going on ${init.key}, a key on the way to a typed character`, () => {
      media(false);
      const { box, el } = scene();
      const input = document.createElement("input");
      el.appendChild(input);
      reveal(el);
      input.dispatchEvent(new KeyboardEvent("keydown", { ...init, bubbles: true }));
      vi.advanceTimersByTime(MOTION.delayMs + MOTION.scrollMaxMs + 50);
      expect(box.scrollTop).toBe(1000);
    });
  }

  it("keeps going on a character typed with AltGraph, which a layout may report as Ctrl plus Alt", () => {
    media(false);
    const { box, el } = scene();
    const input = document.createElement("input");
    el.appendChild(input);
    reveal(el);
    const event = new KeyboardEvent("keydown", { key: "@", ctrlKey: true, altKey: true, bubbles: true });
    event.getModifierState = (k: string) => k === "AltGraph";
    input.dispatchEvent(event);
    vi.advanceTimersByTime(MOTION.delayMs + MOTION.scrollMaxMs + 50);
    expect(box.scrollTop).toBe(1000);
  });

  it("still stops on a Ctrl shortcut typed in a field inside the target", () => {
    media(false);
    const { box, el } = scene();
    const input = document.createElement("input");
    el.appendChild(input);
    reveal(el);
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "a", ctrlKey: true, bubbles: true }));
    vi.advanceTimersByTime(MOTION.delayMs + MOTION.scrollMaxMs + 50);
    expect(box.scrollTop).toBe(0);
  });

  it("still stops on a key that moves focus, even from inside the target", () => {
    media(false);
    const { box, el } = scene();
    const input = document.createElement("input");
    el.appendChild(input);
    reveal(el);
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    vi.advanceTimersByTime(MOTION.delayMs + MOTION.scrollMaxMs + 50);
    expect(box.scrollTop).toBe(0);
  });

  it("still stops on a keypress on a button inside the target", () => {
    media(false);
    const { box, el } = scene();
    const button = document.createElement("button");
    el.appendChild(button);
    reveal(el);
    button.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    vi.advanceTimersByTime(MOTION.delayMs + MOTION.scrollMaxMs + 50);
    expect(box.scrollTop).toBe(0);
  });

  it("stops before it starts when the reader moves during the beat", () => {
    media(false);
    const { box, el } = scene();
    reveal(el);
    window.dispatchEvent(new Event("wheel"));
    vi.advanceTimersByTime(MOTION.scrollMaxMs + 200);
    expect(box.scrollTop).toBe(0);
  });

  it("a later reveal replaces one still running", () => {
    media(false);
    const { box, el } = scene();
    const other = document.createElement("div");
    box.appendChild(other);
    other.getBoundingClientRect = () => ({ top: 200 - box.scrollTop, left: 0, width: 100, height: 100 }) as DOMRect;
    other.getClientRects = () => [other.getBoundingClientRect()] as unknown as DOMRectList;
    reveal(el);
    reveal(other);
    vi.advanceTimersByTime(MOTION.delayMs + MOTION.scrollMaxMs + 50);
    expect(box.scrollTop).toBe(200);
  });

  it("does nothing without an element, or for one with no box", () => {
    expect(() => reveal(null)).not.toThrow();
    media(true);
    const { box, el } = scene();
    el.getClientRects = () => [] as unknown as DOMRectList;
    reveal(el);
    expect(box.scrollTop).toBe(0);
  });
});
