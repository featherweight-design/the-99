import { describe, expect, it } from "vitest";

import { buildCommanderReadPrompt, cleanRead, hasWord, PROTECT_TARGET, protects, readBlock, readShortfalls, READ_TARGET_MAX, READ_THEMES_MAX, themeShortfalls } from "./commander-read";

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

  it("keeps each note's short line beside it, and drops a line that is empty or over ten words", () => {
    const read = cleanRead({
      themes: [],
      notes: ["Reveals the top card for damage.", " ", "Must keep the commander alive.", "Wins by combat."],
      notesShort: ["Reveals cards for damage", "lost with its note", "", "one two three four five six seven eight nine ten eleven"],
    });
    expect(read.notes).toEqual(["Reveals the top card for damage.", "Must keep the commander alive.", "Wins by combat."]);
    // Lined up with the notes it was written for: the empty note's line goes with it.
    expect(read.notesShort).toEqual(["Reveals cards for damage", null, null]);
    expect(cleanRead({ themes: [], notes: ["a"] }).notesShort).toEqual([null]);
    expect(buildCommanderReadPrompt([]).system).toContain(`"notesShort"`);
  });

  it("keeps the free kinds as single type-line words, at most three, and none when the read gave none", () => {
    expect(cleanRead({ themes: [], notes: [], freeKinds: ["Angel", " Demon ", "Angel", "big dragons", "Dragon", "Horror"] }).freeKinds).toEqual(["Angel", "Demon", "Dragon"]);
    expect(cleanRead({ themes: [], notes: [] }).freeKinds).toEqual([]);
    expect(buildCommanderReadPrompt([]).system).toContain(`"freeKinds"`);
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

  it("reads the uncast and protect flags, false unless the reply says true", () => {
    expect(cleanRead({ themes: [], notes: [], uncast: true, protect: null })).toMatchObject({ uncast: true, protect: false });
  });

  it("counts protection when the read asks for it, beside the type-line themes", () => {
    const read = { themes: [{ label: "Gods", key: null, cardWord: "God", target: 2, why: "" }], notes: [], protect: true };
    const nonland = [
      { typeLine: "Legendary Enchantment Creature — God", oracleText: "Indestructible" },
      { typeLine: "Enchantment", oracleText: "Creatures can't attack you unless their controller pays {2} for each creature they control that's attacking you." },
      { typeLine: "Instant", oracleText: "Counter target spell." },
      { typeLine: "Sorcery", oracleText: "Draw two cards." },
    ];
    const short = readShortfalls(read, nonland);
    expect(short.map((s) => [s.label, s.have, s.target])).toEqual([["Gods", 1, 2], ["Protection", 2, PROTECT_TARGET]]); // The indestructible God protects only itself.
    expect(short[1].test({ typeLine: "Instant", oracleText: "Target creature gains hexproof until end of turn." })).toBe(true);
    expect(readShortfalls({ ...read, protect: false }, nonland).map((s) => s.label)).toEqual(["Gods"]);
    expect(protects({ oracleText: "Draw a card." })).toBe(false);
    expect(protects({ oracleText: "Counter target noncreature spell." })).toBe(true);
    expect(protects({ oracleText: "Equipped creature has shroud." })).toBe(true);
    expect(protects({ oracleText: "Draw a card.", role: "protection" })).toBe(true);
    // Only what protects something else counts (Hugh's Thranduil rebuild, 2026-12-22).
    expect(protects({ oracleText: "Equipped creature has shroud and haste.\nEquip {0}" })).toBe(true);
    expect(protects({ oracleText: "Other permanents you control of that type gain hexproof and indestructible until end of turn." })).toBe(true);
    expect(protects({ oracleText: "Permanents you control gain hexproof and indestructible until end of turn." })).toBe(true);
    expect(protects({ oracleText: "All permanents you control phase out." })).toBe(true);
    expect(protects({ oracleText: "{T}: Add one mana of any color.\nParadise Druid has hexproof as long as it's untapped." })).toBe(false);
    expect(protects({ oracleText: "{B}: Iron-Shield Elf gains indestructible until end of turn. Tap it." })).toBe(false);
    expect(protects({ oracleText: "Tap another untapped creature you control: Tyvar gains indestructible until end of turn." })).toBe(false);
    expect(protects({ oracleText: "Ward {2}" })).toBe(false);
    expect(protects({ oracleText: "Put a +1/+1 counter on target creature you control. It gains hexproof until end of turn." })).toBe(true);
    expect(protects({ oracleText: "Equipped creature gets +2/+2.\nAs long as equipped creature is legendary, it has hexproof.\nEquip {1}" })).toBe(true);
    expect(protects({ oracleText: "{5}{G}{G}: Elves you control get +2/+2 and gain deathtouch until end of turn." })).toBe(false);
  });
});
