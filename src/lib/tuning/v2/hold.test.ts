import { describe, expect, it } from "vitest";

import type { Allowance } from "../../model/allowance-rule";
import { runHold } from "./hold";

const a = (over: Partial<Allowance> = {}): Allowance => ({ used: 0, limit: 1, reopensAt: null, nextAt: null, ...over });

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

  it("leaves the owner's share and the pause to their own lines", () => {
    expect(runHold(a({ ownerShare: true }))).toBeNull();
    expect(runHold(a({ paused: true }))).toBeNull();
  });
});
