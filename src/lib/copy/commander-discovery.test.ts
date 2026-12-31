import { describe, expect, it } from "vitest";
import { discoveryCopy, themeWords } from "./commander-discovery";

describe("discoveryCopy", () => {
  it("locale-formats four-digit counts", () => {
    expect(discoveryCopy.scope.subtitlePlay(3334, 2805, "fit")).toContain("3,334");
    expect(discoveryCopy.scope.subtitlePlay(3334, 2805, "fit")).toContain("2,805");
  });

  it("names the sort in the play subtitle", () => {
    expect(discoveryCopy.scope.subtitlePlay(10, 10, "new")).toContain("new to you");
    expect(discoveryCopy.scope.subtitlePlay(10, 10, "fit")).toContain("best fit");
  });

  // Pins the class, not one string: every count-taking function must format, so a new one added
  // without `n()` fails here rather than shipping a bare "1234" on a four-digit surface.
  it("locale-formats every count, everywhere", () => {
    const counts: ((...a: never[]) => string)[] = [
      discoveryCopy.empty.floorCtaNote,
      discoveryCopy.window.revealBand,
    ];
    for (const fn of counts) {
      const out = (fn as (...a: number[]) => string)(1234, 5678, 9012);
      expect(out, fn.toString()).not.toMatch(/\d{4}/);
    }
    expect(discoveryCopy.empty.filteredBody("Azorius", 1234)).not.toMatch(/\d{4}/);
    expect(discoveryCopy.empty.filteredBuiltClause(1234, 5678, "Azorius")).not.toMatch(/\d{4}/);
    expect(discoveryCopy.scope.announce("play", 1234, "new")).not.toMatch(/\d{4}/);
    expect(discoveryCopy.sort.announce("new", 1234)).not.toMatch(/\d{4}/);
  });

  it("leaves percentages unseparated", () => {
    const floor = discoveryCopy.empty.floorBody(30, 29);
    expect(floor).toContain("30%");
    expect(floor).toContain("29%");
  });

  // `justify.overlap` pinned the denominator rule here and retired with the
  // row. The rule itself did not: the shared row prints Fit over
  // `measurableTotal`, and `commandersCopy.row.fitDenominator` /
  // `fitDenominatorMeasurable` are where that now lives.

  it("names picked themes as a phrase, then a count", () => {
    expect(themeWords([])).toBe("");
    expect(themeWords(["Tokens"])).toBe("Tokens");
    expect(themeWords(["Aristocrats", "Tokens"])).toBe("Aristocrats and Tokens");
    expect(themeWords(["Blink", "Tokens", "Treasure"])).toBe("Blink, Tokens, and Treasure");
    expect(themeWords(["a", "b", "c", "d"])).toBe("4 themes");
  });

  it("never says buy", () => {
    const all = JSON.stringify(discoveryCopy, (_k, v) =>
      typeof v === "function" ? (v.length === 0 ? v() : String(v)) : v,
    );
    expect(all.toLowerCase()).not.toMatch(/\bbuy\b/);
  });
});

describe("the set filter's empty line", () => {
  it("names the sets, and counts them from three up", () => {
    const body = discoveryCopy.empty.filteredSetsBody;
    expect(body(["khm"], 900)).toBe("None of the 900 commanders you don’t own are in KHM.");
    expect(body(["khm", "cmm"], 900)).toBe("None of the 900 commanders you don’t own are in KHM or CMM.");
    expect(body(["khm", "cmm", "znr"], 900)).toBe("None of the 900 commanders you don’t own are in those 3 sets.");
  });
});
