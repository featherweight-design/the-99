import { describe, expect, it } from "vitest";

import { labelOf, liveChips, resolveReading, WORDS_CHIPS_MAX, type Lookups, type RawReading } from "./rules";

const raw = (over: Partial<RawReading> = {}): RawReading => ({ sets: [], keep: [], avoid: [], want: [], lands: null, themes: [], styles: [], pull: [], ...over });
const CARDS: Record<string, { oracleId: string; name: string; legal: boolean; onIdentity: boolean }> = {
  "sol ring": { oracleId: "o-sol", name: "Sol Ring", legal: true, onIdentity: true },
  "approach of the second sun": { oracleId: "o-app", name: "Approach of the Second Sun", legal: true, onIdentity: true },
  "mana crypt": { oracleId: "o-crypt", name: "Mana Crypt", legal: false, onIdentity: true },
  "lightning bolt": { oracleId: "o-bolt", name: "Lightning Bolt", legal: true, onIdentity: false },
};
const look: Lookups = {
  card: (n) => CARDS[n.toLowerCase()] ?? null,
  sets: (p) => (p.toLowerCase().includes("avatar") ? { codes: ["tla", "tle"], name: "Avatar: The Last Airbender" } : null),
  creatureType: (t) => (/elves|elf/i.test(t) ? "Elf" : null),
  deck: (p) => (/elves/i.test(p) ? { id: "d-elves", name: "Elves" } : null),
};

describe("resolveReading", () => {
  it("draws hard chips first, with labels written from catalog names", () => {
    const chips = resolveReading(raw({ sets: ["Avatar"], keep: ["approach of the second sun"], lands: "fewer", themes: ["elf tribal"] }), [], look);
    expect(chips.map((c) => [c.label, c.hard])).toEqual([
      ["Only Avatar: The Last Airbender sets", true],
      ["Keep Approach of the Second Sun", true],
      ["Fewer lands", false],
      ["Elf tribal", false],
    ]);
    expect(chips[3].rule).toEqual({ kind: "theme", text: "elf tribal", type: "Elf" });
  });

  it("drops a card that is not a card, not legal, or off the commanders' colours", () => {
    const chips = resolveReading(raw({ keep: ["Mana Crypt", "Lightning Bolt", "Not A Card"] }), [], look);
    expect(chips).toEqual([]);
  });

  it("keeps the strongest ask for a card named twice: avoid over keep over want", () => {
    const chips = resolveReading(raw({ want: ["Sol Ring"], keep: ["Sol Ring"], avoid: ["sol ring"] }), [], look);
    expect(chips.map((c) => c.label)).toEqual(["No Sol Ring"]);
  });

  it("reads a tagged card as a want unless the words keep or avoid it", () => {
    expect(resolveReading(raw(), [{ oracleId: "o-sol", name: "Sol Ring" }], look).map((c) => c.label)).toEqual(["Wants Sol Ring"]);
    expect(resolveReading(raw({ keep: ["Sol Ring"] }), [{ oracleId: "o-sol", name: "Sol Ring" }], look).map((c) => c.label)).toEqual(["Keep Sol Ring"]);
    // A tag whose id is not the card its name names is not trusted.
    expect(resolveReading(raw(), [{ oracleId: "o-other", name: "Sol Ring" }], look)).toEqual([]);
  });

  it("caps the chips, dropping soft ones first, and dedupes themes by creature type", () => {
    const chips = resolveReading(raw({ sets: ["Avatar"], avoid: ["Sol Ring"], themes: ["elves", "elf deck", "a", "b", "c", "d", "e"] }), [], look);
    expect(chips).toHaveLength(WORDS_CHIPS_MAX);
    expect(chips.filter((c) => c.rule.kind === "theme" && c.rule.type === "Elf")).toHaveLength(1);
    expect(chips.slice(0, 2).every((c) => c.hard)).toBe(true);
  });

  it("trims a long free label", () => {
    expect(labelOf({ kind: "style", text: "fast and aggressive with lots of cheap creatures that swing early" })).toMatch(/^Fast and aggressive.*…$/);
  });
});

describe("liveChips", () => {
  it("leaves out the removed chips", () => {
    const chips = resolveReading(raw({ avoid: ["Sol Ring"], lands: "more" }), [], look);
    expect(liveChips({ wordsKey: "k", chips }, ["lands"]).map((c) => c.label)).toEqual(["No Sol Ring"]);
    expect(liveChips(null, [])).toEqual([]);
  });
});

describe("pull chips", () => {
  it("names a deck the words let the build take cards from, as a hard chip; a phrase naming none draws nothing", () => {
    const chips = resolveReading(raw({ pull: ["Elves", "Goblins"], themes: ["elf tribal"] }), [], look);
    expect(chips.at(-1)).toEqual({ id: "pull:d-elves", hard: true, rule: { kind: "pull", deckId: "d-elves", name: "Elves" }, label: "Elves cards are free" });
    expect(chips.filter((c) => c.rule.kind === "pull")).toHaveLength(1);
  });

  it("takes none of the drawn chips' places: they ride after them, outside the cap", () => {
    const chips = resolveReading(raw({ pull: ["Elves"], themes: ["a", "b", "c", "d", "e", "f"] }), [], look);
    expect(chips.filter((c) => c.rule.kind === "theme")).toHaveLength(WORDS_CHIPS_MAX);
    expect(chips.at(-1)?.rule.kind).toBe("pull");
  });
});
