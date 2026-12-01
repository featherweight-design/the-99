import { describe, expect, it } from "vitest";
import { tablePlacements, type PlaySeat } from "./seat";

const seat = (n: number, extra: Partial<PlaySeat> = {}): PlaySeat => ({ seat: n, you: n === 1, name: `p${n}`, art: null, partnerArt: null, commander: "", partner: null, deck: null, ...extra });

describe("tablePlacements", () => {
  it("drops a guest who finished between two friends and ranks the friends 1 and 2", () => {
    const players = [seat(1), seat(2), seat(3, { guest: true })];
    expect(tablePlacements([{ seat: 1, place: 1 }, { seat: 3, place: 2 }, { seat: 2, place: 3 }], players)).toEqual([
      { seat: 1, place: 1 },
      { seat: 2, place: 2 },
    ]);
  });

  it("moves the best friend up to first when a guest wins", () => {
    const players = [seat(1), seat(2), seat(3, { guest: true })];
    expect(tablePlacements([{ seat: 3, place: 1 }, { seat: 1, place: 2 }, { seat: 2, place: 3 }], players)).toEqual([
      { seat: 1, place: 1 },
      { seat: 2, place: 2 },
    ]);
  });

  it("keeps a tie a tie", () => {
    const players = [seat(1), seat(2), seat(3, { guest: true }), seat(4)];
    expect(tablePlacements([{ seat: 1, place: 1 }, { seat: 2, place: 1 }, { seat: 3, place: 3 }, { seat: 4, place: 4 }], players)).toEqual([
      { seat: 1, place: 1 },
      { seat: 2, place: 1 },
      { seat: 4, place: 3 },
    ]);
  });

  it("leaves a table with no guests as the engine placed it", () => {
    const rows = [{ seat: 1, place: 2 }, { seat: 2, place: 1 }];
    expect(tablePlacements(rows, [seat(1), seat(2)])).toEqual(rows);
  });
});
