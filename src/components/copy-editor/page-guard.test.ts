// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdPage, installPageGuard } from "./page-guard";
import { OVERLAY_ATTR } from "./scan";

const $ = (id: string) => document.getElementById(id)!;
const fire = (id: string, type: string, init: MouseEventInit = {}) => {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
  $(id).dispatchEvent(e);
  return e;
};
let uninstall = () => {};
let release = () => {};
const away = vi.fn();

beforeEach(() => {
  document.body.innerHTML = `<button id="item">row</button><button id="off" disabled>Next</button><input id="count"><div role="menu"><input id="search"></div><div ${OVERLAY_ATTR}><button id="door">Edit copy</button></div>`;
  uninstall = installPageGuard();
  // A menu's own listeners: added while it is open, so after the guard's.
  for (const type of ["pointerdown", "focusout"]) document.addEventListener(type, away);
  document.addEventListener("pointerdown", away, true);
  document.addEventListener("keydown", away);
});
afterEach(() => {
  release();
  uninstall();
  for (const type of ["pointerdown", "focusout", "keydown"]) document.removeEventListener(type, away);
  document.removeEventListener("pointerdown", away, true);
  away.mockClear();
});

describe("with the mode off", () => {
  it("hides a press on the door, and focus moving into the chrome, from an open menu", () => {
    fire("door", "pointerdown");
    $("item").dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: $("door") }));
    expect(away).not.toHaveBeenCalled();
  });
  it("lets a field that saves on blur save, but not one whose blur would close its menu", () => {
    $("search").dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: $("door") }));
    expect(away).not.toHaveBeenCalled();
    $("count").dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: $("door") }));
    expect(away).toHaveBeenCalledTimes(1);
  });
  it("leaves the page's own presses, blurs and keys alone", () => {
    fire("item", "pointerdown");
    $("item").dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: $("off") }));
    $("item").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(away).toHaveBeenCalledTimes(4);
  });
});

describe("with the mode on", () => {
  const press = vi.fn();
  beforeEach(() => {
    press.mockClear();
    release = holdPage({ press, key: (e) => e.key === "Escape" });
  });
  it("takes a press on the page and gives it to the editor once", () => {
    const row = vi.fn();
    $("item").addEventListener("click", row);
    fire("item", "pointerdown");
    expect(fire("item", "mousedown").defaultPrevented).toBe(true);
    fire("item", "pointerup");
    fire("item", "click", { clientX: 5, clientY: 6 });
    expect(press).toHaveBeenCalledExactlyOnceWith(5, 6, false);
    expect(row).not.toHaveBeenCalled();
    expect(away).not.toHaveBeenCalled();
  });
  it("reads a press on an unavailable button from its pointer events, and drops the click that follows", () => {
    fire("off", "pointerdown", { clientX: 5, clientY: 6 });
    fire("off", "pointerup", { clientX: 5, clientY: 6 });
    // The browser may send the click to the editor that press opened.
    expect(fire("door", "click").defaultPrevented).toBe(true);
    expect(press).toHaveBeenCalledTimes(1);
    expect(fire("door", "click").defaultPrevented).toBe(false);
  });
  it("ignores a right press on an unavailable button, and leaves touchstart to the sheet's scroll lock", () => {
    fire("off", "pointerdown", { button: 2 });
    fire("off", "pointerup", { button: 2 });
    expect(press).not.toHaveBeenCalled();
    const lock = vi.fn();
    window.addEventListener("touchstart", lock, { once: true });
    fire("item", "touchstart");
    expect(lock).toHaveBeenCalledTimes(1);
  });
  it("does not take a scroll that began on an unavailable button for a press", () => {
    fire("off", "pointerdown", { clientY: 10 });
    fire("off", "pointerup", { clientY: 80 });
    expect(press).not.toHaveBeenCalled();
  });
  it("keeps the editor's Escape from the menu, and lets other keys through", () => {
    $("item").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(away).not.toHaveBeenCalled();
    $("item").dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    expect(away).toHaveBeenCalledTimes(1);
  });
});
