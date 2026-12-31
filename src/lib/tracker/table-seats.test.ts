import { describe, expect, it } from "vitest";
import type { TableView } from "../social/rule-zero-table";
import { playSeats } from "./table-seats";

const seat = (n: number, you = false) => ({ seat: n, you, displayName: `p${n}`, deck: null });

describe("playSeats", () => {
  it("keeps the table's order, turned so the viewer comes first", () => {
    const seats = [seat(1), seat(2), seat(3, true), seat(4)] as unknown as TableView["seats"];
    expect(playSeats(seats).map((s) => s.seat)).toEqual([3, 4, 1, 2]);
  });

  it("draws a seat's deck, and nothing for a seat with none", () => {
    const deck = { name: "Slivers", commander: { name: "Sliver Overlord", artCropUri: "a.jpg" }, partner: null };
    const [you, other] = playSeats([{ ...seat(1, true), deck }, seat(2)] as unknown as TableView["seats"]);
    expect(you).toMatchObject({ deck: "Slivers", commander: "Sliver Overlord", art: "a.jpg", partner: null });
    expect(other).toMatchObject({ deck: null, commander: "", art: null });
  });
});
