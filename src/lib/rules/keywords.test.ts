import { describe, expect, it } from "vitest";
import { KEYWORDS, keywordsOnCard } from "./keywords";

const names = (keywords: string[], text: string) => keywordsOnCard(keywords, text).map((k) => k.name);
const text = (keywords: string[], oracle: string) => keywordsOnCard(keywords, oracle)[0].text;

describe("keywordsOnCard", () => {
  it("lists them in the order they stand on the card, and never an ability word", () => {
    expect(names(["Cycling", "Flash", "Landfall", "Trample"], "Flash\nTrample\nLandfall — Whenever a land enters, draw.\nCycling {2}")).toEqual(["Flash", "Trample", "Cycling"]);
  });

  it("reads Flash apart from Flashback", () => {
    expect(names(["Flash", "Haste", "Flashback"], "Haste\nFlashback {3}{R}\nFlash")).toEqual(["Haste", "Flashback", "Flash"]);
  });

  it("takes the card's own reminder text over the one we hold", () => {
    expect(text(["Ward"], "Ward {4} (Whenever this creature becomes the target, counter it unless that player pays {4}.)")).toBe("Whenever this creature becomes the target, counter it unless that player pays {4}.");
    expect(text(["Ward"], "Ward—Pay 3 life. (Whenever this creature becomes the target, counter it unless that player pays 3 life.)")).toBe("Whenever this creature becomes the target, counter it unless that player pays 3 life.");
  });

  it("never takes the reminder text of the next keyword or the next line", () => {
    const flying = KEYWORDS.find((k) => k.name === "Flying")!.text;
    expect(text(["Flying"], "Flying, menace (This creature can't be blocked except by two or more creatures.)")).toBe(flying);
    expect(text(["Flying"], "Flying\nMenace (This creature can't be blocked except by two or more creatures.)")).toBe(flying);
    // Dust Elemental, Abomination of Llanowar: older cards part keywords with a semicolon.
    expect(text(["Flying"], "Flying; fear (This creature can't be blocked except by artifact creatures and/or black creatures.)")).toBe(flying);
  });

  it("never takes text about something else in the keyword's sentence", () => {
    const held = (name: string) => KEYWORDS.find((k) => k.name === name)!.text;
    // Adarkar Windform, Red XIII, Lashwrithe.
    expect(text(["Flying"], "Flying\n{1}{S}: Target creature loses flying until end of turn. ({S} can be paid with one mana from a snow source.)")).toBe(held("Flying"));
    expect(text(["Trample"], "Trample\nOther modified creatures you control have trample. (Equipment, Auras you control, and counters are modifications.)")).toBe(held("Trample"));
    expect(text(["Equip"], "Equip {B/P}{B/P} ({B/P} can be paid with either {B} or 2 life.)")).toBe(held("Equip"));
  });

  it("never takes text that explains two of the card's keywords at once", () => {
    // Speaker of the Heavens.
    const both = "Vigilance, lifelink (Attacking doesn't cause this creature to tap. Damage dealt by this creature also causes you to gain that much life.)";
    expect(keywordsOnCard(["Lifelink", "Vigilance"], both).map((k) => k.text)).toEqual(["Vigilance", "Lifelink"].map((n) => KEYWORDS.find((k) => k.name === n)!.text));
  });

  it("keeps a card's own cost, however it is worded", () => {
    const own = "You may sacrifice two lands in addition to any other costs as you cast this spell.";
    expect(text(["Kicker"], `Kicker—Sacrifice two lands. (${own})`)).toBe(own);
  });

  it("holds each keyword once, with its number in the rules", () => {
    expect(new Set(KEYWORDS.map((k) => k.name)).size).toBe(KEYWORDS.length);
    for (const k of KEYWORDS) expect(k.rule).toMatch(/^70[12]\.\d+$/);
  });
});
