// Turns off drops who goes first from setup: nothing on the board would show it, so nothing is asked and nothing rolls.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { trackerCopy } from "../../lib/copy/tracker";
import type { PlaySeat } from "../../lib/tracker/seat";
import { layoutsFor } from "../../lib/tracker/layouts";
import { Setup } from "./setup";

const seats: PlaySeat[] = [0, 1].map((n) => ({ seat: n, you: n === 0, name: `p${n}`, art: null, partnerArt: null, commander: "", partner: null, deck: null }));

beforeEach(() => {
  window.localStorage.clear();
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
});
afterEach(cleanup);

const open = (initial?: { layout: string; life: number; order?: number[] }) => {
  const onStart = vi.fn();
  render(<Setup seats={seats} layouts={layoutsFor("phone", 2)} onStart={onStart} backHref="/" initial={initial} />);
  return onStart;
};
const start = () => fireEvent.click(screen.getByRole("button", { name: trackerCopy.setup.start }));

describe("Setup", () => {
  it("asks who goes first only while turns are tracked", () => {
    open();
    expect(screen.getByText(trackerCopy.setup.first)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: trackerCopy.setup.turnsOff }));
    expect(screen.queryByText(trackerCopy.setup.first)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: trackerCopy.setup.turnsTrack }));
    expect(screen.getByText(trackerCopy.setup.first)).toBeTruthy();
  });

  it("rolls no dice with turns off, and does with them on", () => {
    const onStart = open();
    fireEvent.click(screen.getByRole("button", { name: trackerCopy.setup.turnsOff }));
    start();
    expect(onStart).toHaveBeenLastCalledWith(expect.objectContaining({ turns: false, rolls: null }));
    fireEvent.click(screen.getByRole("button", { name: trackerCopy.setup.turnsTrack }));
    start();
    expect(onStart.mock.lastCall![0].rolls).not.toBeNull();
  });

  it("opens on the seating the last game had", () => {
    const onStart = open({ layout: layoutsFor("phone", 2)[0].id, life: 30, order: [1, 0] });
    start();
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ life: 30, order: [1, 0] }));
  });
});
