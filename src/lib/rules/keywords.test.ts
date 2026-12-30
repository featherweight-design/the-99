import { describe, expect, it } from "vitest";
import { KEYWORDS, keywordsOnCard } from "./keywords";

const names = (keywords: string[], text: string) => keywordsOnCard(keywords, text).map((k) => k.name);
const text = (keywords: string[], oracle: string) => keywordsOnCard(keywords, oracle)[0].text;

describe("keywordsOnCard", () => {
  it("lists them in the order they stand on the card, and never an ability word", () => {
    expect(names(["Reach", "Flash", "Landfall", "Trample"], "Flash\nTrample\nLandfall — Whenever a land enters, draw.\nReach")).toEqual(["Flash", "Trample", "Reach"]);
  });

  it("reads Flash apart from Flashback", () => {
    expect(names(["Flash", "Haste", "Flashback"], "Haste\nFlashback {3}{R}\nFlash")).toEqual(["Haste", "Flashback", "Flash"]);
  });

  it("takes the card's own reminder text over the one we hold", () => {
    expect(text(["Ward"], "Ward {4} (Whenever this creature becomes the target, counter it unless that player pays {4}.)")).toBe("Whenever this creature becomes the target, counter it unless that player pays {4}.");
    expect(text(["Ward"], "Ward—Pay 3 life. (Own words.)")).toBe("Own words.");
  });

  it("leaves out a cost or number that is another card's", () => {
    expect(names(["Ward", "Flying"], "Flying\nWard {4}")).toEqual(["Flying"]);
  });

  it("never takes the reminder text of the next keyword or the next line", () => {
    const flying = KEYWORDS.find((k) => k.name === "Flying")!.text;
    expect(text(["Flying"], "Flying, deathtouch (Any damage is enough.)")).toBe(flying);
    expect(text(["Flying"], "Flying\nWard {2} (Own words.)")).toBe(flying);
  });

  it("holds each keyword once, with its number in the rules", () => {
    expect(new Set(KEYWORDS.map((k) => k.name)).size).toBe(KEYWORDS.length);
    for (const k of KEYWORDS) expect(k.rule).toMatch(/^70[12]\.\d+$/);
  });
});
