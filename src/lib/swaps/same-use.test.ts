import { describe, expect, it } from "vitest";

import { guards, guardsOnlyItself, sameUse, searchOf } from "./same-use";

const spell = (oracleText: string, typeLine = "Sorcery") => ({ typeLine, oracleText });
const ANY = spell("Search your library for a card, put that card into your hand, then shuffle.");

describe("searchOf", () => {
  it("reads what a search finds, in the card's own words, and where it goes", () => {
    expect(searchOf(ANY)).toEqual({ any: true, kinds: [], to: "elsewhere", words: "a card" });
    expect(searchOf(spell("Search your library for an instant or sorcery card, reveal it, put it into your hand, then shuffle.")))
      .toEqual({ any: false, kinds: ["instant", "sorcery"], to: "elsewhere", words: "an instant or sorcery card" });
    expect(searchOf(spell("Search your library for a card, put that card into your graveyard, then shuffle."))?.to).toBe("graveyard");
    expect(searchOf(spell("Draw a card."))).toBeNull();
  });

  // Daru Cavalier and Wretched Throng led Idyllic Tutor and Spellseeker until the words after `card` were read.
  it("is not any card when the words after it narrow it", () => {
    expect(searchOf(spell("When this creature enters, you may search your library for a card named Wretched Throng, reveal it, and put it into your hand."))?.any).toBe(false);
    expect(searchOf(spell("Search your library for a card with the same name as that card, reveal it, put it into your hand, then shuffle."))?.any).toBe(false);
  });
});

describe("sameUse", () => {
  it("rejects a color the original does not name, but not one that only paints a token", () => {
    expect(sameUse(spell("Red spells you cast cost {1} less to cast.", "Artifact"), spell("Green spells you cast cost {1} less to cast.", "Artifact"))).toBe(false);
    expect(sameUse(spell("Destroy all creatures."), spell("Destroy all white creatures."))).toBe(false);
    expect(sameUse(spell("Create two tokens."), spell("Create two 1/1 green Elf Warrior creature tokens."))).toBe(true);
  });

  it("rejects a narrower search and one that fills the graveyard, and takes a wider one", () => {
    const creature = spell("Search your library for a creature card, reveal it, put it into your hand, then shuffle.");
    expect(sameUse(ANY, creature)).toBe(false);
    expect(sameUse(creature, ANY)).toBe(true);
    expect(sameUse(ANY, spell("Search your library for a card, put that card into your graveyard, then shuffle."))).toBe(false);
    expect(sameUse(ANY, spell("Draw two cards."))).toBe(false);
  });

  it("rejects an artifact that only changes mana's color for one that makes mana", () => {
    const rock = spell("{T}: Add {C}{C}.", "Artifact");
    expect(sameUse(rock, spell("{1}, {T}: Add one mana of any color.", "Artifact"))).toBe(false);
    expect(sameUse(rock, spell("{T}: Add {C}.", "Artifact"))).toBe(true);
  });

  it("rejects a spell that is used once for a permanent that stays, a creature aside", () => {
    const stays = spell("Whenever a creature you control dies, each opponent sacrifices a creature.", "Enchantment");
    const once = spell("Each opponent sacrifices a creature.");
    expect(sameUse(stays, once)).toBe(false);
    expect(sameUse({ ...stays, typeLine: "Creature — Horror" }, once)).toBe(true);
  });

  // Smothering Tithe led with one-Treasure creatures while Monologue Tax sat thirteenth (Hugh, Dec 27, 2026).
  it("rejects a card that waits on you for one that pays off when an opponent acts", () => {
    const tithe = spell("Whenever an opponent draws a card, that player may pay {2}. If the player doesn't, you create a Treasure token.", "Enchantment");
    expect(sameUse(tithe, spell("Whenever an opponent casts their second spell each turn, you create a Treasure token.", "Enchantment"))).toBe(true);
    expect(sameUse(tithe, spell("Whenever this creature attacks, create a Treasure token.", "Creature"))).toBe(false);
    // An opponent hands you the permanent, so it still waits on you; a payoff counted per opponent does not.
    expect(sameUse(tithe, spell("Whenever an opponent gains control of a permanent from you, you create a Treasure token.", "Creature"))).toBe(false);
    expect(sameUse(tithe, spell("At the beginning of your upkeep, each opponent may create a Treasure token. For each opponent who does, you create a Treasure token.", "Artifact"))).toBe(true);
    // One of its triggers is yours, so either kind will do.
    const both = spell("Whenever you draw a card, you gain 2 life.\nWhenever an opponent draws a card, they lose 2 life.", "Creature");
    expect(sameUse(both, spell("Whenever you draw a card, you gain 1 life.", "Creature"))).toBe(true);
  });

  it("rejects mana made once for mana that keeps coming, and never the other way round", () => {
    const engine = spell("Whenever this creature attacks, create a Treasure token.", "Creature");
    const once = spell("When this creature enters, create a Treasure token.", "Creature");
    expect(sameUse(engine, once)).toBe(false);
    expect(sameUse(engine, spell("{2}, {T}: Create a Treasure token.", "Creature"))).toBe(true);
    expect(sameUse(spell("{T}: Add {C}{C}.", "Artifact"), spell("Sacrifice this artifact: Add {C}{C}{C}.", "Artifact"))).toBe(false);
    // It names itself rather than saying `this artifact`.
    expect(sameUse(spell("{T}: Add {C}{C}.", "Artifact"), { name: "Old Petal", ...spell("Sacrifice Old Petal: Add {C}{C}{C}.", "Artifact") })).toBe(false);
    expect(sameUse(once, engine)).toBe(true);
  });

  // Three wrong picks the landing demo's own deck turned up (Dec 27, 2026).
  it("rejects a card that works only beside something the original never asks for", () => {
    const opal = spell("Metalcraft — {T}: Add one mana of any color. Activate only if you control three or more artifacts.", "Legendary Artifact");
    const jasper = spell("{T}: Add one mana of any color. Activate only if you control a Dragon.", "Legendary Artifact");
    expect(sameUse(opal, jasper)).toBe(false);
    expect(sameUse(jasper, jasper)).toBe(true);
    expect(sameUse(jasper, spell("{T}: Add one mana of any color.", "Artifact"))).toBe(true);
  });

  it("rejects a card that can only be suspended for one cast at once", () => {
    const petal = { ...spell("{T}, Sacrifice this artifact: Add one mana of any color.", "Artifact"), cmc: 0 };
    const bloom = { ...spell("Suspend 3—{0}\n{T}, Sacrifice this artifact: Add three mana of any one color.", "Artifact"), cmc: 0 };
    expect(sameUse(petal, bloom)).toBe(false);
    expect(sameUse(bloom, petal)).toBe(true);
    // It can be cast from hand too.
    expect(sameUse(petal, { ...bloom, cmc: 5 })).toBe(true);
  });
});

describe("guardsOnlyItself", () => {
  it("is a bare keyword on the card, never a guard it gives away", () => {
    const only = (text: string) => guardsOnlyItself(spell(text, "Artifact"));
    expect(only("Indestructible\nEquipped creature gets +3/+3 and has vigilance.\nEquip {3}")).toBe(true);
    expect(only("Flying, protection from red")).toBe(true);
    expect(only("Equipped creature has hexproof and haste.\nEquip {1}")).toBe(false);
    expect(only("Indestructible\nEquipped creature has indestructible.\nEquip {2}")).toBe(false);
    expect(only("Flying\nWard—Pay 2 life.")).toBe(true);
    expect(only("Menace, ward—Discard a card.")).toBe(true);
    expect(only("Draw a card.")).toBe(false);
  });

  it("counts every guard the protection label does", () => {
    const only = (text: string) => guardsOnlyItself(spell(text, "Artifact"));
    expect(only("Indestructible\n{T}: Regenerate target creature.")).toBe(false);
    expect(only("Hexproof\n{2}: Target creature you control phases out.")).toBe(false);
    expect(only("Enchant creature\nUmbra armor")).toBe(false);
    expect(guards(spell("Regenerate target creature. Draw a card."))).toBe(true);
    expect(guards(spell("Destroy all creatures. They can't be regenerated."))).toBe(false);
  });
});
