// The table's play seats with the setter's guests appended (D10 addendum, E3, G6).
import { describe, expect, it } from "vitest";

import type { PlaySeat } from "../../lib/tracker/seat";
import { withGuests } from "./table-play";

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
