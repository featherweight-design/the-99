import { describe, expect, it } from "vitest";
import { pullOrder } from "./trade-order";

const card = (name: string, colorIdentity: string[], cmc: number, typeLine = "Creature") => ({ name, colorIdentity, cmc, typeLine });

describe("pullOrder", () => {
  it("goes white, blue, black, red, green, multicolor, colorless, lands, each by mana value and then name", () => {
    const cards = [
      card("Forest", ["G"], 0, "Basic Land — Forest"), card("Sol Ring", [], 1, "Artifact"), card("Atraxa", ["W", "U", "B", "G"], 4),
      card("Llanowar Elves", ["G"], 1), card("Bolt", ["R"], 1), card("Doom Blade", ["B"], 2), card("Ponder", ["U"], 1), card("Opt", ["U"], 1),
      card("Wrath", ["W"], 4), card("Path", ["W"], 1),
    ];
    expect(pullOrder(cards).map((c) => c.name)).toEqual(["Path", "Wrath", "Opt", "Ponder", "Doom Blade", "Bolt", "Llanowar Elves", "Atraxa", "Sol Ring", "Forest"]);
  });

  it("files a double-faced card by its front face", () => {
    const cards = [card("Growing Rites", ["G"], 3, "Legendary Enchantment // Legendary Land"), card("Sol Ring", [], 1, "Artifact")];
    expect(pullOrder(cards).map((c) => c.name)).toEqual(["Growing Rites", "Sol Ring"]);
  });
});
