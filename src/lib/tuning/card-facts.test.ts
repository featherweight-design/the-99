import { describe, expect, it } from "vitest";
import { rulesText, unsupportedKeyword } from "./card-facts";

describe("rulesText", () => {
  it("joins the lines and the two faces, and keeps reminder text", () => {
    expect(rulesText("Toxic 1 (Players dealt combat damage by this creature also get a poison counter.)\nGoad target creature."))
      .toBe("Toxic 1 (Players dealt combat damage by this creature also get a poison counter.) / Goad target creature.");
    expect(rulesText("Draw a card.\n//\nThis land enters tapped.\n{T}: Add {U}.")).toBe("Draw a card. // This land enters tapped. / {T}: Add {U}.");
  });

  it("is null for a card with no text", () => {
    expect(rulesText(null)).toBeNull();
    expect(rulesText("")).toBeNull();
  });

  it("never cuts a long text", () => {
    const long = "Whenever a creature you control attacks, draw a card then discard a card. ".repeat(6).trim();
    expect(rulesText(long)).toBe(long);
  });
});

describe("unsupportedKeyword", () => {
  const ancestor = { keywords: ["Flying"], oracleText: "Flying\nWhenever Vengeful Ancestor attacks, goad target creature." };

  it("finds the invented keyword: 'a hasty flyer' on a card with Flying and Goad", () => {
    expect(unsupportedKeyword("A hasty flyer that pressures the table.", ancestor)).toBe("haste");
  });

  it("passes a keyword the card has, in its keywords or only in its text", () => {
    expect(unsupportedKeyword("A flyer that goads.", ancestor)).toBeNull();
    expect(unsupportedKeyword("Gives your creatures haste.", { keywords: [], oracleText: "Creatures you control have haste." })).toBeNull();
  });

  it("passes a denial and a keyword on other cards", () => {
    expect(unsupportedKeyword("It has no haste.", ancestor)).toBeNull();
    expect(unsupportedKeyword("It pairs with your lifelink creatures.", ancestor)).toBeNull();
    expect(unsupportedKeyword("Protects the flyers in your deck.", { keywords: [], oracleText: "Draw a card." })).toBeNull();
  });

  it("reads the ambiguous words only where they say the card has them", () => {
    const plain = { keywords: [], oracleText: "Draw a card." };
    expect(unsupportedKeyword("Helps the deck reach its goals, a flash of value.", plain)).toBeNull();
    expect(unsupportedKeyword("A creature with reach.", plain)).toBe("reach");
    expect(unsupportedKeyword("Comes with ward.", plain)).toBe("ward");
  });

  it("reads double strike as first strike, and an 'and' or comma before an ordinary word as prose", () => {
    expect(unsupportedKeyword("First strike makes it a strong attacker.", { keywords: ["Double strike"], oracleText: "Double strike" })).toBeNull();
    expect(unsupportedKeyword("Helps you reach 10 mana, and ward off removal, reach for more.", { keywords: [], oracleText: "Draw a card." })).toBeNull();
  });

  it("judges nothing when the card's facts were not read", () => {
    expect(unsupportedKeyword("A hasty flyer.", {})).toBeNull();
  });
});
