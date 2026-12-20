import { describe, expect, it } from "vitest";

import { cutsToRestore } from "./cuts";

const cut = (addId: string, cutId: string, quantity = 1, auto = false) => ({ addId, cutId, quantity, auto });

describe("cutsToRestore (guided polish B3)", () => {
  it("puts back the cut of each add that came out, at its stored quantity and auto flag (the guided Undo)", () => {
    expect(cutsToRestore([cut("x", "a", 2), cut("y", "b", 1, true), cut("z", "c")], new Set(["x", "y"]), new Set(), 10, true))
      .toEqual([{ oracleId: "a", quantity: 2, auto: false }, { oracleId: "b", quantity: 1, auto: true }]);
  });

  it("leaves a cut already back in the deck as it is", () => {
    expect(cutsToRestore([cut("x", "a")], new Set(["x"]), new Set(["a"]), 10, true)).toEqual([]);
  });

  it("never puts back more copies than the deck has room for", () => {
    expect(cutsToRestore([cut("x", "forest", 10), cut("y", "b")], new Set(["x", "y"]), new Set(), 3, true))
      .toEqual([{ oracleId: "forest", quantity: 3, auto: false }]);
    expect(cutsToRestore([cut("x", "a")], new Set(["x"]), new Set(), 0, true)).toEqual([]);
  });

  it("on the sweep, skips an app card's cut but follows the chain to the player's card it stood for", () => {
    // Run 1 swapped the player's A for X; run 2 swapped X (an app card) for Y. The sweep takes Y: A comes back, X does not.
    expect(cutsToRestore([cut("x", "a"), cut("y", "x", 1, true)], new Set(["y"]), new Set(), 10, false))
      .toEqual([{ oracleId: "a", quantity: 1, auto: false }]);
  });

  it("on the sweep, puts back nothing for an app card's cut with no chain behind it", () => {
    expect(cutsToRestore([cut("y", "x", 1, true)], new Set(["y"]), new Set(), 10, false)).toEqual([]);
  });
});
