import { describe, expect, it } from "vitest";

import { comboLive, readCombos, readNeedLine, type NeedCard } from "./combo-needs";
import type { ComboRef } from "../profile/types";

// The Needs lines are Spellbook's own words, copied from the bulk (2026-12-18), for the two combos the
// testers raised and the two shapes beside them.
const GILRAEN = { oracleId: "gilraen", name: "Gilraen, Dúnedain Protector" };
const BELL = { oracleId: "bell", name: "Village Bell-Ringer" };
const BALLISTA = { oracleId: "ballista", name: "Walking Ballista" };
const ARCHANGEL = { oracleId: "archangel", name: "Archangel of Thune" };
const BLOOD = { oracleId: "blood", name: "Exquisite Blood" };
const BOND = { oracleId: "bond", name: "Sanguine Bond" };

function combo(cards: { oracleId: string; name: string }[], needs: string | null): ComboRef {
  return {
    variantId: cards.map((c) => c.oracleId).join("-"),
    cards,
    produces: ["Infinite damage"],
    bracketTag: "S",
    manaValueNeeded: null,
    manaNeeded: null,
    steps: null,
    notablePrerequisites: needs,
  } as ComboRef;
}

const gilraenBell = combo([GILRAEN, BELL], "Gilraen does not have summoning sickness.\nCreatures you control can tap to produce at least {2}.");
const ballistaArchangel = combo([ARCHANGEL, BALLISTA], "Walking Ballista has at least two +1/+1 counters on it.\nYou have a way to give Walking Ballista lifelink.");
const bloodBond = combo([BLOOD, BOND], "You have a way to gain life.");

function card(over: Partial<NeedCard> & { oracleId: string }): NeedCard {
  return { name: over.oracleId, typeLine: "Creature — Human", oracleText: null, keywords: [], layout: "normal", ...over };
}

const pieces = (c: ComboRef): NeedCard[] =>
  c.cards.map((p) => card({ oracleId: p.oracleId, name: p.name, oracleText: "Flying" }));

const ELVES = card({ oracleId: "elves", name: "Llanowar Elves", typeLine: "Creature — Elf Druid", oracleText: "{T}: Add {G}." });
const SOL_RING = card({ oracleId: "sol", name: "Sol Ring", typeLine: "Artifact", oracleText: "{T}: Add {C}{C}." });
const FOREST = card({ oracleId: "forest", name: "Forest", typeLine: "Basic Land — Forest", oracleText: "({T}: Add {G}.)" });
const DEMONIC = card({ oracleId: "demonic", name: "Demonic Tutor", typeLine: "Sorcery", oracleText: "Search your library for a card, put that card into your hand, then shuffle." });
const BASILISK_COLLAR = card({ oracleId: "collar", name: "Basilisk Collar", typeLine: "Artifact — Equipment", oracleText: "Equipped creature has deathtouch and lifelink.\nEquip {2}" });
const LIFELINK_SELF = card({ oracleId: "vampire", name: "Vampire Nighthawk", typeLine: "Creature — Vampire Shaman", oracleText: "Flying\nDeathtouch\nLifelink", keywords: ["Flying", "Deathtouch", "Lifelink"] });
const SOUL_WARDEN = card({ oracleId: "warden", name: "Soul Warden", typeLine: "Creature — Human Cleric", oracleText: "Whenever another creature enters, you gain 1 life." });

describe("reading a Needs line", () => {
  it("drops lines about the pieces themselves", () => {
    expect(readNeedLine("Gilraen does not have summoning sickness.", gilraenBell.cards)).toEqual({ trivial: true });
    expect(readNeedLine("Walking Ballista has at least two +1/+1 counters on it.", ballistaArchangel.cards)).toEqual({ trivial: true });
  });

  it("reads the three checked shapes", () => {
    expect(readNeedLine("Creatures you control can tap to produce at least {2}.", [])).toEqual({ trivial: false, need: { kind: "mana" } });
    expect(readNeedLine("Nonland permanents you control can tap to produce at least {U}{U}.", [])).toEqual({ trivial: false, need: { kind: "manaNonland" } });
    expect(readNeedLine("You have a way to give Walking Ballista lifelink.", ballistaArchangel.cards)).toEqual({ trivial: false, need: { kind: "lifelink", subject: "Walking Ballista" } });
    expect(readNeedLine("You have a way to gain life.", [])).toEqual({ trivial: false, need: { kind: "gainLife" } });
  });

  it("leaves any other line unchecked", () => {
    expect(readNeedLine("You have a way to make an opponent lose life.", [])).toEqual({ trivial: false, need: null });
    expect(readNeedLine("Three or more quest counters on Bloodchief Ascension.", [{ oracleId: "x", name: "Mindcrank" }])).toEqual({ trivial: false, need: null });
  });
});

describe("whether a combo is live in the deck", () => {
  it("Gilraen + Village Bell-Ringer: missing with no creature that taps for mana", () => {
    // A mana rock and a land tap for mana, but neither is a creature; a sorcery is no source.
    const deck = [...pieces(gilraenBell), SOL_RING, FOREST, DEMONIC];
    expect(comboLive(gilraenBell, deck)).toEqual({ state: "missing", need: "mana", subject: null });
  });

  it("Gilraen + Village Bell-Ringer: met by one mana creature (the amount is not checked)", () => {
    const deck = [...pieces(gilraenBell), ELVES];
    expect(comboLive(gilraenBell, deck)).toEqual({ state: "met", need: "mana", cards: [{ oracleId: "elves", name: "Llanowar Elves" }] });
  });

  it("Walking Ballista + Archangel: missing without a lifelink grant, met by an Equipment that grants it", () => {
    expect(comboLive(ballistaArchangel, [...pieces(ballistaArchangel), LIFELINK_SELF])).toEqual({ state: "missing", need: "lifelink", subject: "Walking Ballista" });
    expect(comboLive(ballistaArchangel, [...pieces(ballistaArchangel), BASILISK_COLLAR]).state).toBe("met");
  });

  it("a gain-life need is met by any life gain outside the pieces, lifelink keyword included", () => {
    const bloodPieces = [
      card({ oracleId: "blood", name: "Exquisite Blood", typeLine: "Enchantment", oracleText: "Whenever an opponent loses life, you gain that much life." }),
      card({ oracleId: "bond", name: "Sanguine Bond", typeLine: "Enchantment", oracleText: "Whenever you gain life, target opponent loses that much life." }),
    ];
    expect(comboLive(bloodBond, bloodPieces).state).toBe("missing");
    expect(comboLive(bloodBond, [...bloodPieces, SOUL_WARDEN]).state).toBe("met");
    expect(comboLive(bloodBond, [...bloodPieces, LIFELINK_SELF]).state).toBe("met");
    // An Equipment that grants lifelink is life gain too: its keywords list none.
    expect(comboLive(bloodBond, [...bloodPieces, BASILISK_COLLAR]).state).toBe("met");
  });

  it("counts a dork whose colour can't be read, a card that gives creatures mana, and Dryad Arbor", () => {
    const druid = card({ oracleId: "druid", name: "Incubation Druid", typeLine: "Creature — Elf Druid", oracleText: "{T}: Add one mana of any type that a land you control could produce. If Incubation Druid has a +1/+1 counter on it, add three mana of any one type instead." });
    const rite = card({ oracleId: "rite", name: "Cryptolith Rite", typeLine: "Enchantment", oracleText: "Creatures you control have \"{T}: Add one mana of any color.\"" });
    const arbor = card({ oracleId: "arbor", name: "Dryad Arbor", typeLine: "Land Creature — Forest Dryad", oracleText: "(Dryad Arbor isn't a spell, it's affected by summoning sickness, and it has \"{T}: Add {G}.\")" });
    for (const c of [druid, rite, arbor]) expect(comboLive(gilraenBell, [...pieces(gilraenBell), c]).state, c.name).toBe("met");
  });

  it("a nonland-permanents mana need is met by a mana rock, never a land", () => {
    const rocks = combo([GILRAEN, BELL], "Nonland permanents you control can tap to produce at least {2}.");
    expect(comboLive(rocks, [...pieces(rocks), FOREST]).state).toBe("missing");
    expect(comboLive(rocks, [...pieces(rocks), SOL_RING])).toEqual({ state: "met", need: "manaNonland", cards: [{ oracleId: "sol", name: "Sol Ring" }] });
  });

  it("no Needs line, or only lines about the pieces, is sure", () => {
    expect(comboLive(combo([GILRAEN, BELL], null), []).state).toBe("sure");
    expect(comboLive(combo([GILRAEN, BELL], "Gilraen does not have summoning sickness."), []).state).toBe("sure");
  });

  it("missing wins over unchecked, which wins over met", () => {
    const both = combo([GILRAEN, BELL], "You have a way to make an opponent lose life.\nCreatures you control can tap to produce at least {2}.");
    expect(comboLive(both, []).state).toBe("missing");
    expect(comboLive(both, [ELVES]).state).toBe("unchecked");
  });
});

describe("splitting a deck's combos", () => {
  it("moves only the missing ones out of the count, each carrying its reading", () => {
    const { counted, notLive } = readCombos([gilraenBell, bloodBond], [...pieces(gilraenBell), SOUL_WARDEN]);
    expect(counted.map((c) => c.variantId)).toEqual([bloodBond.variantId]);
    expect(counted[0].live?.state).toBe("met");
    expect(notLive.map((c) => c.variantId)).toEqual([gilraenBell.variantId]);
    expect(notLive[0].live).toEqual({ state: "missing", need: "mana", subject: null });
  });
});
