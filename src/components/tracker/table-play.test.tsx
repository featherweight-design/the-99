// The table's play seats with the setter's guests appended (D10 addendum, E3, G6).
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ seen: [] as unknown[] }));
vi.mock("./play-surface", () => ({
  PlaySurface: (p: { seats: unknown[] | null }) => {
    m.seen.push(p.seats);
    return <div data-testid="surface">{p.seats ? p.seats.length : "none"}</div>;
  },
}));

import type { PlaySeat } from "../../lib/tracker/seat";
import { writeTableGuests } from "../../lib/tracker/table-guests";
import { TablePlay, withGuests } from "./table-play";

const seat = (n: number): PlaySeat => ({ seat: n, you: n === 1, name: `P${n}`, art: null, partnerArt: null, commander: "", partner: null, deck: null });

describe("withGuests", () => {
  it("numbers guests on from the table's highest seat, after the table's seats", () => {
    const out = withGuests([seat(1), seat(2)], [{ name: "Sam" }, { name: "Rae" }]);
    expect(out?.map((s) => [s.seat, s.name, s.guest ?? false])).toEqual([[1, "P1", false], [2, "P2", false], [3, "Sam", true], [4, "Rae", true]]);
  });

  it("answers null over six seats in all, so Start stays unavailable", () => {
    expect(withGuests([seat(1), seat(2), seat(3), seat(4), seat(5)], [{ name: "A" }, { name: "B" }])).toBeNull();
  });

  it("keeps six seats exactly", () => {
    expect(withGuests([seat(1), seat(2), seat(3), seat(4), seat(5)], [{ name: "A" }])).toHaveLength(6);
  });
});

describe("TablePlay", () => {
  beforeEach(() => {
    localStorage.clear();
    m.seen.length = 0;
  });
  afterEach(cleanup);
  const props = (seats: PlaySeat[] | null) => ({ tableId: "t1", seats }) as unknown as Parameters<typeof TablePlay>[0];

  it("draws the surface once the device read lands, never before, so setup never opens on a table about to gain seats", async () => {
    writeTableGuests("t1", [{ key: "g1", name: "Sam" }], Date.now() + 3_600_000);
    render(<TablePlay {...props([seat(1), seat(2)])} />);
    expect(await screen.findByTestId("surface")).toHaveTextContent("3");
    expect(m.seen.every((s) => (s as unknown[]).length === 3)).toBe(true);
  });

  it("passes the seats through unchanged with no guests", async () => {
    const seats = [seat(1), seat(2)];
    render(<TablePlay {...props(seats)} />);
    await screen.findByTestId("surface");
    expect(m.seen.at(-1)).toBe(seats);
  });
});
