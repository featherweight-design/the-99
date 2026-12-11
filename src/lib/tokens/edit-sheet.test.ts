import { describe, expect, it } from "vitest";
import type { EditLineState } from "../collection/edit-lines";
import { tokenLineOf, tokenSheetShapes } from "./edit-sheet";

const T = "11111111-1111-4111-8111-111111111111";
const P = "22222222-2222-4222-8222-222222222222";
const choice = { scryfallId: P, setCode: "tfoo", setName: "Foo", collectorNumber: "1", releasedAt: null, imageUri: null, finishes: ["nonfoil" as const], owned: 2, ownedFoil: 1 };

const line = (finish: "nonfoil" | "foil", quantity: number, printing: { setCode: string; collectorNumber: string } | null): EditLineState =>
  ({ id: `${finish}${quantity}`, oracleId: T, name: "t", imageUri: null, choices: [], printing: printing as never, finish, quantity, condition: null, origins: [] }) as EditLineState;

describe("token edit sheet with foil", () => {
  const read = tokenSheetShapes({ choices: [choice], holdings: [{ tokenPrintingId: P, finish: "nonfoil", quantity: 2 } as never, { tokenPrintingId: P, finish: "foil", quantity: 1 } as never], total: 5, foil: 1 });

  it("keeps each finish a holding of its own and the unnamed foil a line of its own", () => {
    expect(read.holdings.map((h) => [h.finish, h.quantity, h.setCode])).toEqual([["nonfoil", 2, "tfoo"], ["foil", 1, "tfoo"], ["foil", 1, ""], ["nonfoil", 1, ""]]);
  });

  it("a save that changes nothing names no printing and no foil", () => {
    const lines = read.holdings.map((h) => line(h.finish as "nonfoil" | "foil", h.quantity, h));
    const out = tokenLineOf(T, read, lines, false);
    expect(out.printings).toBeUndefined();
    expect(out.foil).toBeUndefined();
  });

  it("raising the nonfoil row leaves the foil row alone, and dropping the unnamed foil line sends foil 0", () => {
    const lines = [line("nonfoil", 3, { setCode: "tfoo", collectorNumber: "1" }), line("foil", 1, { setCode: "tfoo", collectorNumber: "1" }), line("nonfoil", 1, { setCode: "", collectorNumber: "" })];
    const out = tokenLineOf(T, read, lines, false);
    expect(out.printings).toEqual([{ tokenPrintingId: P, quantity: 3 }]);
    expect(out.foil).toBe(0);
  });
});

describe("token edit sheet choices (token foil)", () => {
  it("offers the catalog's finishes, nonfoil when it lists none, and splits owned by finish", () => {
    const shapes = tokenSheetShapes({
      choices: [{ ...choice, finishes: ["nonfoil", "foil"] as never }, { ...choice, scryfallId: "x", collectorNumber: "2", finishes: [] as never, owned: 1, ownedFoil: 0 }],
      holdings: [], total: 0,
    });
    expect(shapes.choices.map((c) => [c.finishes, c.owned])).toEqual([
      [["nonfoil", "foil"], { nonfoil: 1, foil: 1 }],
      [["nonfoil"], { nonfoil: 1 }],
    ]);
  });
});
