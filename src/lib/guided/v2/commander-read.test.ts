import { describe, expect, it } from "vitest";

import { buildCommanderReadPrompt, cleanRead, hasWord, readBlock, READ_TARGET_MAX, READ_THEMES_MAX, themeShortfalls } from "./commander-read";

describe("commander read", () => {
  it("sends only the commanders' catalog lines", () => {
    const { user } = buildCommanderReadPrompt([{ name: "Dogmeat, Ever Loyal", manaCost: "{R}{G}{W}", typeLine: "Legendary Creature — Dog", oracleText: "Whenever an equipped or enchanted creature you control attacks,\n create a Junk token." }]);
    expect(user).toBe("COMMANDER\nDogmeat, Ever Loyal | {R}{G}{W} | Legendary Creature — Dog | Whenever an equipped or enchanted creature you control attacks, create a Junk token.\nSTRATEGY KEYS: none");
    expect(buildCommanderReadPrompt([], [{ key: "equipment", label: "Equipment" }]).user).toContain("STRATEGY KEYS: equipment (Equipment)");
  });

  it("holds the reply to three themes, a sane target, a single card word and short notes", () => {
    const read = cleanRead({
      themes: [
        { label: "Equipment", key: "equipment", cardWord: "Equipment", target: 14, why: "equipped creature" },
        { label: "Auras", key: "auras-made-up", cardWord: "Aura card", target: 99, why: "enchanted creature" },
        { label: " ", cardWord: null, target: 3, why: "" },
        { label: "Tokens", cardWord: null, target: -2, why: "Junk" },
        { label: "Extra", cardWord: "God", target: 4, why: "" },
      ],
      notes: ["a", " ", "b", "c", "d"],
    }, new Set(["equipment"]));
    expect(read.themes).toHaveLength(READ_THEMES_MAX);
    expect(read.themes[0].key).toBe("equipment");
    expect(read.themes[1]).toEqual({ label: "Auras", key: null, cardWord: null, target: READ_TARGET_MAX, why: "enchanted creature" });
    expect(read.themes[2]).toMatchObject({ label: "Tokens", target: 0 });
    expect(read.notes).toEqual(["a", "b", "c"]);
    expect(read.wins).toEqual([]);
    expect(cleanRead({ themes: [], notes: [], wins: ["x", " ", "y", "z"] }).wins).toEqual(["x", "y"]);
  });

  it("counts a theme by the word on the type line and reports what falls short", () => {
    const read = { themes: [{ label: "Auras", key: null, cardWord: "Aura", target: 3, why: "" }, { label: "Equipment", key: null, cardWord: "Equipment", target: 1, why: "" }, { label: "Blink", key: null, cardWord: null, target: 8, why: "" }], notes: [] };
    const nonland = [{ typeLine: "Enchantment — Aura" }, { typeLine: "Artifact — Equipment" }, { typeLine: "Creature — Aurochs" }];
    expect(themeShortfalls(read, nonland)).toEqual([{ label: "Auras", cardWord: "Aura", have: 1, target: 3 }]);
    expect(themeShortfalls(null, nonland)).toEqual([]);
  });

  it("shows the read to the draft, and nothing when it is empty", () => {
    expect(readBlock({ themes: [{ label: "Ninjas", key: null, cardWord: "Ninja", target: 14, why: "Ninjutsu." }], notes: ["Big cards are revealed, never cast."] }))
      .toBe("WHAT THE COMMANDER'S TEXT ASKS FOR (read before the draft; carry every theme listed)\n- Ninjas: about 14 cards (type line says Ninja). Ninjutsu.\n- Big cards are revealed, never cast.");
    expect(readBlock({ themes: [], notes: [] })).toBe("");
    expect(readBlock({ themes: [], notes: [], wins: ["Mills itself and wins with an empty library."] }))
      .toBe("WHAT THE COMMANDER'S TEXT ASKS FOR (read before the draft; carry every theme listed)\n\nHOW IT WINS (carry at least one pool card for each, and list it in \"winCons\")\n- Mills itself and wins with an empty library.");
    expect(readBlock(null)).toBe("");
  });

  it("matches a plural card word against the singular type line", () => {
    expect(hasWord("Enchantment — Aura", "Auras")).toBe(true);
    expect(hasWord("Legendary Creature — Elf Druid", "Elves")).toBe(true);
    expect(hasWord("Artifact — Equipment", "Equipment")).toBe(true);
    expect(hasWord("Creature — Aurochs", "Auras")).toBe(false);
  });
});
