import { describe, expect, it } from "vitest";
import { strategiesCopy } from "../copy/strategies";
import { typicalName, typicalThemes, TYPICAL_THEMES } from "./typical";

const tag = (label: string, count: number) => ({ slug: label.toLowerCase(), label, count });

describe("typicalThemes", () => {
  it("orders by decks, leaves formats out and stops at the cap", () => {
    const many = Array.from({ length: 10 }, (_, i) => tag(`Theme ${i}`, i));
    expect(typicalThemes([...many, tag("cEDH", 500)]).map((t) => t.label)).toEqual(["Theme 9", "Theme 8", "Theme 7", "Theme 6", "Theme 5", "Theme 4"]);
    expect(typicalThemes(many)).toHaveLength(TYPICAL_THEMES);
  });
});

describe("typicalName", () => {
  const name = (...labels: string[]) => typicalName(labels.map((label) => ({ label })));
  it("joins the two most played, with a mechanic in lower case mid-sentence", () => {
    expect(name("Reanimator", "Graveyard", "Mill")).toBe("Reanimator and graveyard");
    expect(name("Graveyard", strategiesCopy.known["lands-matter"].label)).toBe("Graveyard and lands matter");
  });
  it("keeps the capitals of a creature type, a card and an abbreviation", () => {
    expect(name("Tokens", "Elves")).toBe("Tokens and Elves");
    expect(name("Tokens", "Hare Apparent")).toBe("Tokens and Hare Apparent");
    expect(name("Combo", "Lurrus Companion")).toBe("Combo and Lurrus Companion");
    expect(name("Blink", "ETB")).toBe("Blink and ETB");
  });
  it("names one theme alone, and nothing where there are none", () => {
    expect(name("Voltron")).toBe("Voltron");
    expect(name()).toBeNull();
  });
});
