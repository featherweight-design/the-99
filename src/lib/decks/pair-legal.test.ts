import { describe, expect, it } from "vitest";
import { pairLegal } from "./pair-legal";

describe("pairLegal (#491 PR6, a Background as the second half)", () => {
  const card = (name: string, typeLine: string, oracleText: string | null = null) =>
    ({ name, typeLine, oracleText, manaCost: "{2}{W}", layout: "normal" });
  const chooser = card("Abdel", "Legendary Creature — Human Warrior", "Choose a Background (You can have a Background as a second commander.)");
  const background = card("Acolyte", "Legendary Enchantment — Background", "Commander creatures you own have deathtouch.");
  const partner = card("Tormod", "Legendary Creature — Zombie", "Partner");
  const other = card("Other", "Legendary Creature — Elf", "Partner");

  it("accepts a Background only beside a commander that chooses one", () => {
    expect(pairLegal(chooser, background)).toBe(true);
    expect(pairLegal(partner, background)).toBe(false);
  });

  it("never lets a Background lead, or two Backgrounds pair", () => {
    expect(pairLegal(background, chooser)).toBe(false);
    expect(pairLegal(background, background)).toBe(false);
    expect(pairLegal(background, undefined)).toBe(false);
  });

  it("keeps Partner pairing as it was, and refuses a Partner beside a chooser", () => {
    expect(pairLegal(partner, other)).toBe(true);
    expect(pairLegal(chooser, partner)).toBe(false);
    expect(pairLegal(partner, undefined)).toBe(true);
  });
});
