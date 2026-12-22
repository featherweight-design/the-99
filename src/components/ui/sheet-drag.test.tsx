import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { dismisses, DRAG_DISMISS_PX, FLICK, inSheet, useSheetDrag, type Turn } from "./sheet-drag";

// The swipe on the sheet itself (docs/agents/sheet-swipe.md). The handle's own drag is pinned in `sheet.test.tsx`.

function Panel({ name = "Sheet", onClose, leaves, turn, children }: { name?: string; onClose: () => void; leaves?: boolean; turn?: Turn; children?: React.ReactNode }) {
  const drag = useSheetDrag(true, onClose, { leaves, turn });
  return (
    <div role="dialog" aria-label={name} style={drag.style}>
      <span {...drag.handle} data-testid={`${name} handle`} />
      <div data-testid={`${name} list`}>
        <button type="button">{name} row</button>
      </div>
      {children}
    </div>
  );
}

const touch = (target: Element, x: number, y: number) => ({ identifier: 1, target, clientX: x, clientY: y });

/** One finger down on `target`, moved in steps and lifted. */
function swipe(target: Element, dx: number, dy: number) {
  fireEvent.touchStart(target, { touches: [touch(target, 0, 0)], changedTouches: [touch(target, 0, 0)] });
  for (const f of [0.1, 0.5, 1]) fireEvent.touchMove(target, { touches: [touch(target, dx * f, dy * f)], changedTouches: [touch(target, dx * f, dy * f)] });
  fireEvent.touchEnd(target, { touches: [], changedTouches: [touch(target, dx, dy)] });
}

const FAR = DRAG_DISMISS_PX + 60;
const row = (name = "Sheet") => screen.getByRole("button", { name: `${name} row` });

describe("a swipe on the sheet", () => {
  it("closes it from the top, a press on a row included", () => {
    const onClose = vi.fn();
    render(<Panel onClose={onClose} />);
    swipe(row(), 0, FAR);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("springs back when it is short", () => {
    const onClose = vi.fn();
    render(<Panel onClose={onClose} />);
    swipe(row(), 0, 40);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog").style.transform).toBe("");
  });

  it("is the list's own while the list is scrolled", () => {
    const onClose = vi.fn();
    render(<Panel onClose={onClose} />);
    screen.getByTestId("Sheet list").scrollTop = 30;
    swipe(row(), 0, FAR);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("leaves up and sideways alone", () => {
    const onClose = vi.fn();
    render(<Panel onClose={onClose} />);
    swipe(row(), 0, -FAR);
    swipe(row(), FAR * 2, FAR);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("moves only the sheet under the finger", () => {
    const under = vi.fn();
    const over = vi.fn();
    render(
      <Panel name="Under" onClose={under}>
        <Panel name="Over" onClose={over} />
      </Panel>,
    );
    swipe(row("Over"), 0, FAR);
    expect(over).toHaveBeenCalledTimes(1);
    expect(under).not.toHaveBeenCalled();
  });

  it("does not lose words being written, and an empty box does not hold it", () => {
    const onClose = vi.fn();
    render(
      <Panel onClose={onClose}>
        <textarea aria-label="Words" />
      </Panel>,
    );
    fireEvent.change(screen.getByLabelText("Words"), { target: { value: "It jumps" } });
    swipe(row(), 0, FAR);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Words"), { target: { value: "" } });
    swipe(row(), 0, FAR);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("is dropped by a second finger", () => {
    const onClose = vi.fn();
    render(<Panel onClose={onClose} />);
    const el = row();
    fireEvent.touchStart(el, { touches: [touch(el, 0, 0)] });
    fireEvent.touchMove(el, { touches: [touch(el, 0, FAR)] });
    fireEvent.touchStart(el, { touches: [touch(el, 0, FAR), { ...touch(el, 50, 50), identifier: 2 }] });
    fireEvent.touchEnd(el, { touches: [], changedTouches: [touch(el, 0, FAR)] });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("runs down the sheet's own way when it is turned", () => {
    const onClose = vi.fn();
    render(<Panel onClose={onClose} turn={180} />);
    swipe(row(), 0, FAR);
    expect(onClose).not.toHaveBeenCalled();
    swipe(row(), 0, -FAR);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("the slide away", () => {
  // jsdom has no Web Animations: each `animate` is kept, and lands when the test says so.
  type Run = { frames: { transform: string }[]; onfinish: (() => void) | null; cancel: () => void };
  const runs: Run[] = [];
  const stub = () => {
    runs.length = 0;
    Object.assign(Element.prototype, {
      animate: (frames: Run["frames"]) => {
        const run: Run = { frames, onfinish: null, cancel: vi.fn() };
        runs.push(run);
        return run;
      },
    });
  };
  afterEach(() => {
    delete (Element.prototype as { animate?: unknown }).animate;
  });
  const lastTo = () => runs[runs.length - 1].frames[1].transform;

  it("leaves first, then closes", () => {
    stub();
    const onClose = vi.fn();
    render(<Panel onClose={onClose} />);
    swipe(row(), 0, FAR);
    expect(lastTo()).toBe("translateY(100%)");
    expect(onClose).not.toHaveBeenCalled();
    act(() => runs[0].onfinish?.());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("asks at once and springs back where the close may be refused", () => {
    stub();
    const refused = vi.fn();
    render(<Panel onClose={refused} leaves={false} />);
    swipe(row(), 0, FAR);
    expect(refused).toHaveBeenCalledTimes(1);
    expect(lastTo()).toBe("none");
  });

  it("does the same while a press on the sheet is waiting", () => {
    stub();
    const refused = vi.fn();
    render(
      <Panel onClose={refused}>
        <button type="button" aria-busy="true">
          Saving…
        </button>
      </Panel>,
    );
    swipe(row(), 0, FAR);
    expect(refused).toHaveBeenCalledTimes(1);
    expect(lastTo()).toBe("none");
  });
});

it("does not play the entrance again on a panel that stayed up under a question", () => {
  function Asks({ asking }: { asking: boolean }) {
    const drag = useSheetDrag(!asking, () => {}, { leaves: false });
    return (
      <div role="dialog" style={drag.style}>
        <span {...drag.handle} />
        <button type="button">Sheet row</button>
      </div>
    );
  }
  const { rerender } = render(<Asks asking={false} />);
  swipe(row(), 0, FAR);
  rerender(<Asks asking />);
  expect(screen.getByRole("dialog").style.animation).toBe("none");
});

describe("what a release does", () => {
  it("closes on a throw over the flick's distance, and not on a slow move of the same length", () => {
    const at = FLICK.minPx + 10;
    expect(dismisses(at, [{ t: 0, y: 0 }, { t: 60, y: at }])).toBe(true);
    expect(dismisses(at, [{ t: 0, y: 0 }, { t: 400, y: at - 2 }, { t: 480, y: at }])).toBe(false);
    expect(dismisses(FLICK.minPx - 10, [{ t: 0, y: 0 }, { t: 30, y: 38 }])).toBe(false);
  });

  it("stays when it is thrown back up from past the travel", () => {
    expect(dismisses(100, [{ t: 0, y: 180 }, { t: 60, y: 100 }])).toBe(false);
  });

  it("reads a turned seat's own down", () => {
    expect(inSheet(10, 20, 0).y).toBe(20);
    expect(inSheet(10, 20, 180).y).toBe(-20);
    expect(inSheet(10, 20, 90).y).toBe(-10);
    expect(inSheet(10, 20, -90).y).toBe(10);
  });
});

it("settles on the motion tokens", () => {
  const css = readFileSync(join(__dirname, "..", "..", "app", "globals.css"), "utf8");
  const src = readFileSync(join(__dirname, "sheet-drag.ts"), "utf8");
  const token = (name: string) => new RegExp(`--${name}:\\s*([^;]+);`).exec(css)?.[1].trim();
  expect(src).toContain(`SPRING_EASE = "${token("motion-ease-out")}"`);
  expect(src).toContain(`SPRING_MS = ${parseInt(token("motion-quick") ?? "", 10)};`);
});
