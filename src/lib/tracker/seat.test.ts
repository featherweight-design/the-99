import { describe, expect, it } from "vitest";
import { named } from "../person-name/mint";
import { keptOrder, tablePlacements, type PlaySeat } from "./seat";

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

describe("keptOrder", () => {
  it("seats the same players where the last game had them, whatever their seat numbers are now", () => {
    const last = [seat(2, { name: named("Colin"), publicId: "c" }), seat(3, { name: "Sam", guest: true }), seat(1)];
    const now = [seat(1), seat(5, { name: named("Colin"), publicId: "c", deck: "Another deck" }), seat(6, { name: "Sam", guest: true })];
    expect(keptOrder(last, now)).toEqual([5, 6, 1]);
  });

  it("matches a table's players by name, and gives two of one name a seat each", () => {
    const last = [seat(2, { name: named("Max") }), seat(1), seat(3, { name: named("Max") })];
    const now = [seat(1), seat(2, { name: named("Max") }), seat(3, { name: named("Max") })];
    expect(keptOrder(last, now)).toEqual([2, 1, 3]);
  });

  it("starts afresh when someone joined, left or changed", () => {
    expect(keptOrder([seat(1), seat(2)], [seat(1), seat(2), seat(3)])).toBeUndefined();
    expect(keptOrder([seat(1), seat(2)], [seat(1), seat(2, { name: "someone else" })])).toBeUndefined();
    expect(keptOrder([seat(1), seat(2, { guest: true })], [seat(1), seat(2)])).toBeUndefined();
  });
});
