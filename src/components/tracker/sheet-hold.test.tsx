// Playtest R3: commander damage's − and + run by one while held (after the hold delay), stop at 0 and 21, and commit the
// run once on release. A tap still steps by one, and a hold's trailing click adds nothing.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { commit, replay, type Action, type Game, type GameConfig } from "../../lib/tracker/engine";
import type { PlaySeat } from "./panel";
import { Sheet } from "./sheet";

const config: GameConfig = { tableId: "t", startingLife: 40, seats: [{ seat: 0, commanders: 1 }, { seat: 1, commanders: 1 }], first: 0, layout: "phone-2" };
const seats: PlaySeat[] = [
  { seat: 0, you: true, name: "Hugh", art: null, partnerArt: null, commander: "Sai", partner: null, deck: "Sai Artifacts" },
  { seat: 1, you: false, name: "Colin" as never, art: null, partnerArt: null, commander: "Ishai", partner: null, deck: "Ishai Ojutai" },
];

function open(damage: number) {
  const empty = { config, log: [] } as Game;
  const game: Game = damage ? commit(empty, { t: "damage", seat: 0, from: 1, cmdr: 0, delta: damage } as Action) : empty;
  const onCommit = vi.fn();
  render(<Sheet view={{ seat: 0, tab: "damage" }} seats={seats} state={replay(game)} game={game} rot={0} tablet={false} onView={() => {}} onClose={() => {}} onCommit={onCommit} onUndo={() => {}} />);
  return { onCommit, more: screen.getByRole("button", { name: /^More / }), fewer: screen.getByRole("button", { name: /^Fewer / }) };
}

// A real primary press carries button 0 and isPrimary true; jsdom defaults isPrimary to false.
const press = (el: HTMLElement, init: PointerEventInit = {}) => fireEvent.pointerDown(el, { button: 0, isPrimary: true, ...init });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("commander damage hold", () => {
  it("a tap steps by one", () => {
    const { onCommit, more } = open(0);
    press(more);
    fireEvent.pointerUp(more);
    fireEvent.click(more);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit.mock.calls[0][0]).toMatchObject({ t: "damage", delta: 1 });
  });

  it("a hold runs the count up and commits once on release; its trailing click adds nothing", () => {
    const { onCommit, more } = open(0);
    press(more);
    act(() => void vi.advanceTimersByTime(480 + 110 * 4));
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.pointerUp(more);
    fireEvent.click(more);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit.mock.calls[0][0]).toMatchObject({ t: "damage", delta: 5 });
  });

  it("stops at 21", () => {
    const { onCommit, more } = open(20);
    press(more);
    act(() => void vi.advanceTimersByTime(480 + 110 * 10));
    expect(screen.getAllByText("21").length).toBeGreaterThan(0);
    expect(screen.queryByText("22")).toBeNull();
    fireEvent.pointerUp(more);
    expect(onCommit.mock.calls[0][0]).toMatchObject({ t: "damage", delta: 1 });
  });

  it("stops at 0", () => {
    const { onCommit, fewer } = open(2);
    press(fewer);
    act(() => void vi.advanceTimersByTime(480 + 110 * 10));
    expect(screen.queryByText("-1")).toBeNull();
    fireEvent.pointerUp(fewer);
    expect(onCommit.mock.calls[0][0]).toMatchObject({ t: "damage", delta: -2 });
  });

  it("leaving the button before the delay commits nothing", () => {
    const { onCommit, more } = open(0);
    press(more);
    fireEvent.pointerLeave(more);
    act(() => void vi.advanceTimersByTime(2000));
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("leaving the button mid-hold commits the run once", () => {
    const { onCommit, more } = open(0);
    press(more);
    act(() => void vi.advanceTimersByTime(480 + 110 * 2));
    fireEvent.pointerLeave(more);
    fireEvent.pointerUp(more);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit.mock.calls[0][0]).toMatchObject({ delta: 3 });
  });

  it("a right press never starts a run", () => {
    const { onCommit, more } = open(0);
    press(more, { button: 2 });
    act(() => void vi.advanceTimersByTime(2000));
    fireEvent.pointerUp(more);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("a second finger (not primary) never starts a run", () => {
    const { onCommit, more } = open(0);
    press(more, { isPrimary: false });
    act(() => void vi.advanceTimersByTime(2000));
    fireEvent.pointerUp(more);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("closing mid-hold keeps the run", () => {
    const { onCommit, more } = open(0);
    press(more);
    act(() => void vi.advanceTimersByTime(480 + 110 * 2));
    cleanup();
    expect(onCommit.mock.calls[0][0]).toMatchObject({ delta: 3 });
  });

  it("a key press after a hold still steps by one", () => {
    const { onCommit, more } = open(0);
    press(more);
    act(() => void vi.advanceTimersByTime(480 + 110));
    fireEvent.pointerLeave(more);
    onCommit.mockClear();
    fireEvent.keyDown(more, { key: "Enter" });
    fireEvent.click(more);
    expect(onCommit.mock.calls[0][0]).toMatchObject({ delta: 1 });
  });
});
