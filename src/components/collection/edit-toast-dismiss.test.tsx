// @vitest-environment jsdom
// #3570: every toast frame carries a named 44px close button that calls `onDismiss`, keeps its live region, and a touch
// swipe dismisses it only once the horizontal travel dominates.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { TOAST_MS, ToastFrame } from "./edit-toast-frame";

afterEach(cleanup);
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => vi.unstubAllGlobals());

function drag(el: HTMLElement, from: [number, number], to: [number, number]) {
  const base = { pointerType: "touch", pointerId: 1 } as const;
  (el as unknown as { setPointerCapture: () => void }).setPointerCapture = () => {};
  fireEvent.pointerDown(el, { ...base, clientX: from[0], clientY: from[1] });
  fireEvent.pointerMove(el, { ...base, clientX: to[0], clientY: to[1] });
  fireEvent.pointerUp(el, { ...base, clientX: to[0], clientY: to[1] });
}

describe("toast dismissal", () => {
  it("lasts five seconds", () => {
    expect(TOAST_MS).toBe(5000);
  });

  it.each(["center", "deck", "cart"] as const)("the %s frame's close button is named, 44px square and calls onDismiss", (placement) => {
    const onDismiss = vi.fn();
    render(<ToastFrame frameRef={{ current: null }} role="status" placement={placement} title="Changed" onDismiss={onDismiss} />);
    const close = screen.getByRole("button", { name: collectionEditCopy.toast.dismiss });
    expect(close.className).toContain("h-[44px]");
    expect(close.className).toContain("w-[44px]");
    expect(screen.getByRole("status")).toBeTruthy();
    fireEvent.click(close);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("dismisses on a horizontal touch swipe past the threshold, with no slide under reduced motion", () => {
    const onDismiss = vi.fn();
    render(<ToastFrame frameRef={{ current: null }} role="status" placement="center" title="Changed" onDismiss={onDismiss} />);
    drag(screen.getByRole("status"), [200, 300], [60, 304]);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("slides out first when motion is allowed, then dismisses", () => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    const onDismiss = vi.fn();
    render(<ToastFrame frameRef={{ current: null }} role="status" placement="center" title="Changed" onDismiss={onDismiss} />);
    drag(screen.getByRole("status"), [200, 300], [60, 304]);
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(400); });
    expect(onDismiss).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("ignores a vertical drag, a short swipe and a mouse", () => {
    const onDismiss = vi.fn();
    render(<ToastFrame frameRef={{ current: null }} role="status" placement="center" title="Changed" onDismiss={onDismiss} />);
    const el = screen.getByRole("status");
    drag(el, [200, 300], [210, 100]);
    drag(el, [200, 300], [170, 300]);
    fireEvent.pointerDown(el, { pointerType: "mouse", pointerId: 2, clientX: 200, clientY: 300 });
    fireEvent.pointerMove(el, { pointerType: "mouse", pointerId: 2, clientX: 0, clientY: 300 });
    fireEvent.pointerUp(el, { pointerType: "mouse", pointerId: 2, clientX: 0, clientY: 300 });
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
