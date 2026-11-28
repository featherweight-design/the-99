import { describe, expect, it } from "vitest";

import { introSteps, type IntroFacts } from "./intro-steps";

const base: IntroFacts = { built: 99, bodySize: 99, games: 3, focused: false, suggestedRan: false };

describe("introSteps", () => {
  it("names the first unmet step Next and later unmet steps Then", () => {
    expect(introSteps(base)).toEqual({ states: ["done", "done", "next", "later"], next: 2, done: 2 });
  });

  it("reads step 2 Optional with no games and moves Next past it", () => {
    const s = introSteps({ ...base, built: 90, games: 0 });
    expect(s.states).toEqual(["next", "optional", "later", "later"]);
    expect(introSteps({ ...base, games: 0 }).states).toEqual(["done", "optional", "next", "later"]);
  });

  it("meets step 1 only at the body size, so a pair's 98 is full and 99 is over", () => {
    expect(introSteps({ ...base, built: 98, bodySize: 98 }).states[0]).toBe("done");
    expect(introSteps({ ...base, built: 99, bodySize: 98 }).states[0]).toBe("next");
    expect(introSteps({ ...base, built: 100 }).states[0]).toBe("next");
  });

  it("reads step 4 Then while the hub's first read is out", () => {
    expect(introSteps({ ...base, focused: true, suggestedRan: null }).states).toEqual(["done", "done", "done", "next"]);
  });

  it("counts four of four with every step met, and no Next", () => {
    expect(introSteps({ ...base, focused: true, suggestedRan: true })).toEqual({ states: ["done", "done", "done", "done"], next: null, done: 4 });
  });

  it("has no Next when only the optional step is left", () => {
    expect(introSteps({ ...base, games: 0, focused: true, suggestedRan: true })).toEqual({ states: ["done", "optional", "done", "done"], next: null, done: 3 });
  });
});
