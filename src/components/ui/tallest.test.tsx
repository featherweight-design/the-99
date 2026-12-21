// The greatest height a short sheet has reached, kept as `--sheet-min` (docs/agents/sheet-height.md, S4). jsdom lays nothing
// out, so the box's height is stubbed and the observer is fired by hand.
import { act, cleanup, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubViewport } from "../../test-utils/stub-viewport";
import { useTallest, type TallestFloor } from "./tallest";

let height = 0;
let fire = () => {};
const disconnect = vi.fn();

function Box({ on = true, floor }: { on?: boolean; floor?: TallestFloor }) {
  const ref = useRef<HTMLDivElement>(null);
  useTallest(ref, on, floor);
  return <div ref={ref} data-testid="box" />;
}
const min = () => screen.getByTestId("box").style.getPropertyValue("--sheet-min");
const resizeTo = (h: number) => act(() => { height = h; fire(); });

beforeEach(() => {
  height = 0;
  disconnect.mockReset();
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ height }) as DOMRect);
  vi.stubGlobal("ResizeObserver", class {
    constructor(cb: () => void) { fire = cb; }
    observe() {}
    unobserve() {}
    disconnect = disconnect;
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("useTallest", () => {
  it("records the height it opens at, keeps it when the content shrinks, and grows with it", () => {
    height = 431.4;
    render(<Box />);
    expect(min()).toBe("432px");
    resizeTo(285);
    expect(min()).toBe("432px");
    resizeTo(500);
    expect(min()).toBe("500px");
  });

  it("opens at the floor for this width when a later state is the tallest", () => {
    height = 313;
    stubViewport(1300);
    render(<Box floor={[524, 464]} />);
    expect(min()).toBe("464px");
    cleanup();
    stubViewport(390);
    render(<Box floor={[524, 464]} />);
    expect(min()).toBe("524px");
  });

  it("starts over in a window of another width, not one of another height", () => {
    height = 500;
    render(<Box />);
    const { innerWidth } = window;
    vi.stubGlobal("innerHeight", 400);
    resizeTo(300);
    expect(min()).toBe("500px");
    vi.stubGlobal("innerWidth", innerWidth - 200);
    resizeTo(320);
    expect(min()).toBe("320px");
  });

  it("does nothing when off, and lets go when the sheet closes", () => {
    height = 500;
    const { rerender } = render(<Box on={false} />);
    expect(min()).toBe("");
    rerender(<Box />);
    expect(min()).toBe("500px");
    rerender(<Box on={false} />);
    expect(min()).toBe("");
    expect(disconnect).toHaveBeenCalled();
  });
});
