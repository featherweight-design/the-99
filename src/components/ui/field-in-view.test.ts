// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { FIELD_MARGIN, isTextField, nudgeFieldIntoView, scrollerOf, watchFocusedFields } from "./field-in-view";

type Box = { top: number; bottom: number };

/** A dialog > scroller > field tree. jsdom has no layout, so each box's rect and the scroller's overflow are stubbed. */
function tree({ scroller, field, scrollHeight = 600, clientHeight = 200 }: { scroller: Box; field: Box; scrollHeight?: number; clientHeight?: number }) {
  const dialog = document.createElement("div");
  dialog.setAttribute("role", "dialog");
  const body = document.createElement("div");
  body.style.overflowY = "auto";
  const input = document.createElement("input");
  body.appendChild(input);
  dialog.appendChild(body);
  document.body.appendChild(dialog);
  const rect = (b: Box) => () => ({ ...b, left: 0, right: 0, width: 0, height: b.bottom - b.top, x: 0, y: b.top, toJSON: () => ({}) }) as DOMRect;
  body.getBoundingClientRect = rect(scroller);
  input.getBoundingClientRect = rect(field);
  Object.defineProperty(body, "scrollHeight", { value: scrollHeight, configurable: true });
  Object.defineProperty(body, "clientHeight", { value: clientHeight, configurable: true });
  return { dialog, body, input };
}

function stubViewport(offsetTop: number, height: number) {
  const vv = Object.assign(new EventTarget(), { offsetTop, height });
  vi.stubGlobal("visualViewport", vv);
  return vv;
}

afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("isTextField", () => {
  it("is true for the elements a keyboard opens for and false for the rest", () => {
    const make = (html: string) => {
      document.body.innerHTML = html;
      return document.body.firstElementChild;
    };
    expect(isTextField(make('<input type="text">'))).toBe(true);
    expect(isTextField(make("<input>"))).toBe(true);
    expect(isTextField(make("<textarea></textarea>"))).toBe(true);
    expect(isTextField(make('<input type="checkbox">'))).toBe(false);
    expect(isTextField(make('<input type="range">'))).toBe(false);
    expect(isTextField(make("<input readonly>"))).toBe(false);
    expect(isTextField(make("<button></button>"))).toBe(false);
    expect(isTextField(null)).toBe(false);
  });
});

describe("scrollerOf", () => {
  it("finds the dialog's scrolling body", () => {
    const { body, input } = tree({ scroller: { top: 0, bottom: 200 }, field: { top: 0, bottom: 40 } });
    expect(scrollerOf(input)).toBe(body);
  });

  it("is null for a field outside any dialog, so the page is never nudged", () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    expect(scrollerOf(input)).toBeNull();
  });

  it("is null when the body has nothing to scroll", () => {
    const { input } = tree({ scroller: { top: 0, bottom: 200 }, field: { top: 0, bottom: 40 }, scrollHeight: 200 });
    expect(scrollerOf(input)).toBeNull();
  });
});

describe("nudgeFieldIntoView", () => {
  it("scrolls a field that sits under the scroller's lower edge up into it", () => {
    stubViewport(0, 500);
    const { body, input } = tree({ scroller: { top: 100, bottom: 300 }, field: { top: 280, bottom: 330 } });
    expect(nudgeFieldIntoView(input)).toBe(true);
    expect(body.scrollTop).toBe(330 - (300 - FIELD_MARGIN));
  });

  it("cuts the scroller's box at the visual viewport when the keyboard hides its lower part", () => {
    stubViewport(0, 250);
    const { body, input } = tree({ scroller: { top: 100, bottom: 400 }, field: { top: 280, bottom: 330 } });
    expect(nudgeFieldIntoView(input)).toBe(true);
    expect(body.scrollTop).toBe(330 - (250 - FIELD_MARGIN));
  });

  it("scrolls a field above the scroller's top edge back down", () => {
    stubViewport(0, 500);
    const { body, input } = tree({ scroller: { top: 100, bottom: 300 }, field: { top: 90, bottom: 130 } });
    body.scrollTop = 50;
    expect(nudgeFieldIntoView(input)).toBe(true);
    expect(body.scrollTop).toBe(50 + (90 - (100 + FIELD_MARGIN)));
  });

  it("leaves a field that is already clear alone", () => {
    stubViewport(0, 500);
    const { body, input } = tree({ scroller: { top: 100, bottom: 300 }, field: { top: 150, bottom: 190 } });
    expect(nudgeFieldIntoView(input)).toBe(false);
    expect(body.scrollTop).toBe(0);
  });
});

describe("watchFocusedFields", () => {
  it("nudges at once on focus when the field is already under the scroller's edge", () => {
    stubViewport(0, 500);
    vi.stubGlobal("requestAnimationFrame", () => 1);
    const { body, input } = tree({ scroller: { top: 100, bottom: 300 }, field: { top: 280, bottom: 330 } });
    const stop = watchFocusedFields(document);
    try {
      input.focus();
      expect(body.scrollTop).toBe(330 - (300 - FIELD_MARGIN));
    } finally {
      stop();
    }
  });

  it("nudges on focus and again when the visual viewport shrinks, and stops once the field blurs", () => {
    const vv = stubViewport(0, 500);
    vi.stubGlobal("requestAnimationFrame", (fn: () => void) => {
      fn();
      return 1;
    });
    const { body, input } = tree({ scroller: { top: 100, bottom: 300 }, field: { top: 150, bottom: 190 } });
    const stop = watchFocusedFields(document);
    const removed = vi.spyOn(vv, "removeEventListener");
    try {
      input.focus();
      expect(body.scrollTop).toBe(0);
      // The keyboard opens: the window shrinks under the field.
      vv.height = 200;
      vv.dispatchEvent(new Event("resize"));
      expect(body.scrollTop).toBe(190 - (200 - FIELD_MARGIN));
      // Blurred, a later resize moves nothing.
      input.blur();
      expect(removed).toHaveBeenCalledWith("resize", expect.any(Function));
      const before = body.scrollTop;
      vv.height = 100;
      vv.dispatchEvent(new Event("resize"));
      expect(body.scrollTop).toBe(before);
    } finally {
      stop();
    }
  });
});
