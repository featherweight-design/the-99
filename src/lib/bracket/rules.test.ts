import { describe, expect, it } from "vitest";

import { FAST_MANA_LIMIT, GAME_CHANGER_LIMIT, permitsFor, violationsFor } from "./rules";

// The Dec 14, 2026 brackets: Exhibition, Battlecruiser, Clash, High-Power, Unlimited.
describe("violationsFor", () => {
  const none = { gameChangers: 0, fastMana: 0, massLandDenial: 0, extraTurns: 0, combos: 0, loops: 0 };
  const read = (over: Partial<typeof none>) => violationsFor({ ...none, ...over });
  const clean = { violatesB1: false, violatesB2: false, violatesB3: false, violatesB4: false };

  it("breaks nothing on a deck with none of the counted cards", () => {
    expect(read({})).toEqual(clean);
  });

  it("puts one Game Changer above 2 and inside 3, a fourth above 3, and a seventh above 4", () => {
    expect(read({ gameChangers: 1 })).toEqual({ ...clean, violatesB1: true, violatesB2: true });
    expect(read({ gameChangers: GAME_CHANGER_LIMIT[3] })).toMatchObject({ violatesB3: false });
    expect(read({ gameChangers: GAME_CHANGER_LIMIT[3] + 1 })).toMatchObject({ violatesB3: true, violatesB4: false });
    expect(read({ gameChangers: GAME_CHANGER_LIMIT[4] + 1 })).toMatchObject({ violatesB4: true });
  });

  it("puts one fast mana Game Changer above Clash, and a fourth above High-Power", () => {
    expect(read({ gameChangers: 1, fastMana: 1 })).toEqual({ violatesB1: true, violatesB2: true, violatesB3: true, violatesB4: false });
    expect(read({ gameChangers: 3, fastMana: FAST_MANA_LIMIT[4] })).toMatchObject({ violatesB4: false });
    expect(read({ gameChangers: 4, fastMana: FAST_MANA_LIMIT[4] + 1 })).toMatchObject({ violatesB4: true });
  });

  it("puts any mass land denial above High-Power", () => {
    expect(read({ massLandDenial: 1 })).toEqual({ violatesB1: true, violatesB2: true, violatesB3: true, violatesB4: true });
  });

  it("allows one extra-turn card through Clash, and a second puts the deck at High-Power", () => {
    expect(read({ extraTurns: 1 })).toEqual(clean);
    expect(read({ extraTurns: 2 })).toEqual({ violatesB1: true, violatesB2: true, violatesB3: true, violatesB4: false });
  });

  it("puts any two-card combo, loop or not, at High-Power", () => {
    expect(read({ combos: 1 })).toEqual({ violatesB1: true, violatesB2: true, violatesB3: true, violatesB4: false });
    expect(read({ combos: 1, loops: 1 })).toMatchObject({ violatesB3: true, violatesB4: false });
  });
});

describe("permitsFor", () => {
  const v = (b1: boolean, b2: boolean, b3: boolean, b4: boolean) =>
    permitsFor({ violatesB1: b1, violatesB2: b2, violatesB3: b3, violatesB4: b4 });

  it("reads the five ranges", () => {
    expect(v(false, false, false, false)).toEqual([1, 2]);
    expect(v(true, false, false, false)).toEqual([2]);
    expect(v(true, true, false, false)).toEqual([3]);
    expect(v(true, true, true, false)).toEqual([4, 5]);
    expect(v(true, true, true, true)).toEqual([5]);
  });
});
