import { describe, expect, it } from "vitest";
import { identityMatches, readPips, isColorless, togglePip } from "./colour-pips";

describe("togglePip", () => {
  it("adds a colour in WUBRG order whatever the press order", () => {
    expect(togglePip(["G"], "W")).toEqual(["W", "G"]);
  });

  it("removes a lit colour", () => {
    expect(togglePip(["W", "G"], "W")).toEqual(["G"]);
  });

  it("Colorless replaces the colours, and a colour replaces Colorless", () => {
    expect(togglePip(["W", "U"], "C")).toEqual(["C"]);
    expect(togglePip(["C"], "B")).toEqual(["B"]);
    expect(togglePip(["C"], "C")).toEqual([]);
  });

  it("keeps the rack's lowercase", () => {
    expect(togglePip(["w"], "g")).toEqual(["w", "g"]);
    expect(togglePip(["w"], "c")).toEqual(["c"]);
    expect(togglePip([], "c")).toEqual(["c"]);
  });
});

describe("identityMatches", () => {
  it("matches everything with nothing picked", () => {
    expect(identityMatches(["W"], [], true)).toBe(true);
  });

  it("Any keeps an identity that holds every pick; Exactly keeps only that identity", () => {
    expect(identityMatches(["W", "U"], ["W"], false)).toBe(true);
    expect(identityMatches(["W", "U"], ["W"], true)).toBe(false);
    expect(identityMatches(["W"], ["w"], true)).toBe(true);
  });

  it("Colorless is the empty identity, same under Any and Exactly (R1)", () => {
    for (const exactly of [false, true]) {
      expect(identityMatches([], ["C"], exactly)).toBe(true);
      expect(identityMatches(["W"], ["c"], exactly)).toBe(false);
    }
  });

  it("a repeated C is still only Colorless", () => {
    expect(identityMatches(["W"], ["C", "C"], false)).toBe(false);
    expect(identityMatches([], ["C", "C"], true)).toBe(true);
  });

  it("a coloured identity never matches Colorless", () => {
    expect(identityMatches(["W"], ["C"], false)).toBe(false);
  });

  it("drops a stray C beside colours", () => {
    expect(identityMatches(["W"], ["W", "C"], false)).toBe(true);
    expect(identityMatches(["W"], ["W", "C"], true)).toBe(true);
  });

  it("isColorless is true only for exactly C", () => {
    expect(isColorless(["c"])).toBe(true);
    expect(isColorless(["C", "W"])).toBe(false);
    expect(isColorless([])).toBe(false);
  });
});

describe("readPips", () => {
  it("orders hues WUBRG, upper-cases, ignores unknowns", () => {
    expect(readPips(["g", "w", "Z"])).toEqual(["W", "G"]);
  });
  it("C alone is Colorless; beside colours it is dropped (R2)", () => {
    expect(readPips(["c"])).toEqual(["C"]);
    expect(readPips(["C", "U"])).toEqual(["U"]);
    expect(readPips([""])).toEqual([]);
  });
});
