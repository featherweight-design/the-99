import { describe, expect, it } from "vitest";
import { cards } from "../../db/schema";
import { db } from "../../db";
import { foldName, foldQuery, matchRanges } from "./fold-name";
import { nameLike } from "./name-like";

describe("foldName", () => {
  it("reads a phone's curly apostrophe and a missing accent as the printed name", () => {
    expect(foldName("Thassa\u2019s Oracle")).toBe(foldName("Thassa's Oracle"));
    expect(foldQuery(" Barad-dur ")).toBe(foldName("Barad-d\u00fbr"));
    expect(foldName("Thassa`s Oracle")).toBe("thassa's oracle");
    expect(foldName("\u00c6ther Vial")).toBe("aether vial");
    expect(foldName("Kongming, \u201cSleeping Dragon\u201d")).toBe('kongming, "sleeping dragon"');
  });

  it("keeps the marks that make a Japanese syllable another one", () => {
    expect(foldName("\u30ac")).toBe("\u30ac");
    expect(foldName("\u30ac")).not.toBe(foldName("\u30ab"));
  });
});

describe("matchRanges", () => {
  it("returns all case-insensitive runs, not just the first", () => {
    expect(matchRanges("Sol Ring sol ring", "sol")).toEqual([
      [0, 3],
      [9, 12],
    ]);
  });

  it("returns [] for empty query", () => {
    expect(matchRanges("Sol Ring", "")).toEqual([]);
  });

  it("returns [] for whitespace-only query", () => {
    expect(matchRanges("Sol Ring", "   ")).toEqual([]);
  });

  it("returns [] when text has no matches", () => {
    expect(matchRanges("Sol Ring", "bolt")).toEqual([]);
  });

  it("escapes regex metacharacters in the query", () => {
    expect(matchRanges(`quantity "two"`, `"two"`)).toEqual([[9, 14]]);
    expect(matchRanges("a.b.c", "a.b")).toEqual([[0, 3]]);
    // ".b" is a literal 2-char match at positions 1..3 and 3..5; overlaps
    // suppressed by advancing past each match.
    expect(matchRanges("a.b.c", ".b")).toEqual([[1, 3]]);
  });

  it("handles overlapping potential matches by advancing past each match", () => {
    expect(matchRanges("aaaa", "aa")).toEqual([
      [0, 2],
      [2, 4],
    ]);
  });

  it("marks the printed letters when the typed ones fold to them", () => {
    expect(matchRanges("Thassa's Oracle", "thassa\u2019s")).toEqual([[0, 8]]);
    expect(matchRanges("Barad-d\u00fbr", "dur")).toEqual([[6, 9]]);
    expect(matchRanges("\u00c6ther Vial", "aether")).toEqual([[0, 5]]);
  });
});

describe("nameLike", () => {
  const read = (q: string) => db.select({ id: cards.oracleId }).from(cards).where(nameLike(cards.name, q)).toSQL();

  it("searches the catalog's straight apostrophe, and the folded name for one with accents", () => {
    const { sql, params } = read("Lim-Dul\u2019s 100%");
    expect(params[0]).toBe("%Lim-Dul's 100\\%%");
    expect(params.at(-1)).toBe("%lim-dul's 100\\%%");
    expect(sql).toContain('octet_length("cards"."name") <> char_length("cards"."name")');
  });

  it("translates each accented letter to one plain letter, the two lists level", () => {
    const [, from, to] = read("x").params as string[];
    expect(from.length).toBe(to.length);
    expect(to[from.indexOf("\u00fb")]).toBe("u");
    expect(to[from.indexOf("\u014d")]).toBe("o");
  });
});
