import { describe, expect, it } from "vitest";
import { groupTopOff, type TopOffRole } from "./top-off-groups";

const pool = (rows: [string, TopOffRole | null][]) => rows.map(([oracleId, role]) => ({ oracleId, role }));
const figures = [
  { role: "ramp" as const, have: 19, target: 10 },
  { role: "draw" as const, have: 8, target: 10 },
  { role: "removal" as const, have: 5, target: 8 },
  { role: "wipes" as const, have: 3, target: 3 },
];

describe("groupTopOff", () => {
  it("draws the Maybeboard first, then short roles most short first, then Threats & synergy, then roles at or over", () => {
    const groups = groupTopOff({
      pool: pool([["r1", "ramp"], ["d1", "draw"], ["x1", "removal"], ["w1", "wipes"], ["o1", "other"], ["m1", "draw"]]),
      maybeIds: new Set(["m1"]),
      figures,
      pinned: new Set(),
    });
    expect(groups.map((g) => g.key)).toEqual(["maybe", "removal", "draw", "other", "wipes", "ramp"]);
    expect(groups.find((g) => g.key === "removal")?.coverage).toEqual({ have: 5, target: 8 });
    expect(groups.find((g) => g.key === "maybe")?.coverage).toBeNull();
    expect(groups.find((g) => g.key === "other")?.coverage).toBeNull();
  });

  it("keeps the pool's rank inside a group, with the opened picks leading it", () => {
    const [removal] = groupTopOff({
      pool: pool([["a", "removal"], ["b", "removal"], ["c", "removal"]]),
      maybeIds: new Set(),
      figures,
      pinned: new Set(["c"]),
    });
    expect(removal.ids).toEqual(["c", "a", "b"]);
  });

  it("draws a card with no role (a failed read) under Threats & synergy", () => {
    const groups = groupTopOff({ pool: pool([["a", null]]), maybeIds: new Set(), figures, pinned: new Set() });
    expect(groups).toEqual([{ key: "other", ids: ["a"], coverage: null }]);
  });

  it("draws no empty group", () => {
    expect(groupTopOff({ pool: [], maybeIds: new Set(["m"]), figures, pinned: new Set() })).toEqual([]);
  });
});
