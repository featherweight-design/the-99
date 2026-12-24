import { describe, expect, it } from "vitest";
import { cards } from "../../db/schema";
import { db } from "../../db";
import { foldName, foldQuery } from "./fold-name";
import { nameLike } from "./name-like";

describe("foldName", () => {
  it("reads a phone's curly apostrophe and a missing accent as the printed name", () => {
    expect(foldName("Thassa\u2019s Oracle")).toBe(foldName("Thassa's Oracle"));
    expect(foldQuery(" Barad-dur ")).toBe(foldName("Barad-d\u00fbr"));
    expect(foldName("\u00c6ther Vial")).toBe("aether vial");
    expect(foldName("Kongming, \u201cSleeping Dragon\u201d")).toBe('kongming, "sleeping dragon"');
  });

  it("keeps the marks that make a Japanese syllable another one", () => {
    expect(foldName("\u30ac")).toBe("\u30ac");
    expect(foldName("\u30ac")).not.toBe(foldName("\u30ab"));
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
