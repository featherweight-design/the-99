import { describe, expect, it } from "vitest";

import type { Allowance } from "../../model/allowance-rule";
import { runHold as holdFor, startHold } from "./hold";

const a = (over: Partial<Allowance> = {}): Allowance => ({ used: 0, limit: 1, reopensAt: null, nextAt: null, ...over });

/** A run of 5 swaps or more, which needs 2. */
const runHold = (allowance: Allowance) => holdFor(allowance, 2);

describe("the smallest run", () => {
  it("starts on 1 credit of any kind, and is held with none", () => {
    expect(holdFor(a())).toBeNull();
    expect(holdFor(a({ used: 1, pack: 1 }))).toBeNull();
    expect(holdFor(a({ limit: 0 }))).toBe("more");
    expect(holdFor(a({ used: 1 }))).toBe("wait");
  });
});

describe("runHold", () => {
  it("is null whenever one source holds the run's 2 credits", () => {
    expect(runHold(a({ limit: 5 }))).toBeNull();
    expect(runHold(a({ welcome: 2 }))).toBeNull();
    expect(runHold(a({ used: 1, pack: 2 }))).toBeNull();
  });

  it("asks for more credits when too few are held: a lone free credit never funds a run, however long it waits", () => {
    expect(runHold(a())).toBe("more");
    expect(runHold(a({ used: 1, welcome: 1 }))).toBe("more");
  });

  it("says no one kind holds 2 when 2 are held across kinds", () => {
    expect(runHold(a({ pack: 1 }))).toBe("split");
  });

  it("only waits when an allowance that can fund a run is used for now", () => {
    expect(runHold(a({ used: 5, limit: 5 }))).toBe("wait");
  });

  it("with a week's free credits: waits when too few are left, and says when the ones held are of two kinds", () => {
    const week = (over: Partial<Allowance> = {}) => a({ limit: 3, weekly: true, ...over });
    expect(runHold(week({ used: 1 }))).toBeNull();
    expect(runHold(week({ used: 2 }))).toBe("wait");
    expect(runHold(week({ used: 2, earned: 1 }))).toBe("split");
    expect(startHold(week(), 3)).toBeNull();
    expect(startHold(week({ used: 1 }), 3)).toBe("wait");
    // One welcome credit left, as three builds leave it: the week's 3 have started and pay for the next.
    expect(startHold(week({ welcome: 1 }), 3)).toBeNull();
    // The daily limit, with a lot that holds the run, stays the press's to refuse; so does a daily allowance's wait.
    expect(startHold(week({ used: 3, pack: 40, paidUsedToday: 20, paidLimit: 20 }), 3)).toBeNull();
    expect(startHold(a({ used: 4, limit: 5 }), 2)).toBeNull();
  });

  it("leaves the owner's share and the pause to their own lines", () => {
    expect(runHold(a({ ownerShare: true }))).toBeNull();
    expect(runHold(a({ paused: true }))).toBeNull();
  });
});
