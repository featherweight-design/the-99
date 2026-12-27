import { describe, expect, it } from "vitest";

import { cutsToRestore } from "./cuts";

const cut = (addId: string, cutId: string, quantity = 1, auto = false) => ({ addId, cutId, quantity, auto });

describe("cutsToRestore (guided polish B3)", () => {
  it("puts back the cut of each add that came out, at its stored quantity and auto flag (the guided Undo)", () => {
    expect(cutsToRestore([cut("x", "a", 2), cut("y", "b", 1, true), cut("z", "c")], new Set(["x", "y"]), new Set(), 10))
      .toEqual([{ oracleId: "a", quantity: 2, auto: false }, { oracleId: "b", quantity: 1, auto: true }]);
  });

  it("leaves a cut already back in the deck as it is", () => {
    expect(cutsToRestore([cut("x", "a")], new Set(["x"]), new Set(["a"]), 10)).toEqual([]);
  });

  it("never puts back more copies than the deck has room for", () => {
    expect(cutsToRestore([cut("x", "forest", 10), cut("y", "b")], new Set(["x", "y"]), new Set(), 3))
      .toEqual([{ oracleId: "forest", quantity: 3, auto: false }]);
    expect(cutsToRestore([cut("x", "a")], new Set(["x"]), new Set(), 0)).toEqual([]);
  });
});
