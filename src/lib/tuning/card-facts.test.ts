import { describe, expect, it } from "vitest";
import { HITS_YOU, rulesText, unsupportedKeyword, withOwnHit } from "./card-facts";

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

describe("unsupportedKeyword with the deck", () => {
  const altisaur = { keywords: ["Reach"], oracleText: "Reach\n{T}: This creature deals 2 damage to each opponent." };
  const kratos = { name: "Kratos, God of War", commander: true, text: "Double strike / All creatures have haste." };
  const greaves = { name: "Lightning Greaves", commander: false, text: "Equipped creature has haste and shroud. / Equip {0}" };

  it("passes a keyword the commander gives every creature, not one it only has itself", () => {
    expect(unsupportedKeyword("With haste it deals 2 the turn it lands.", altisaur, [kratos])).toBeNull();
    expect(unsupportedKeyword("It hits hard with double strike.", altisaur, [kratos])).toBe("double strike");
    expect(unsupportedKeyword("With haste it deals 2 the turn it lands.", altisaur)).toBe("haste");
  });

  it("reads past a stat bonus, and only a gift to every creature", () => {
    const from = (text: string) => unsupportedKeyword("With haste it taps at once.", altisaur, [{ name: "Leader", commander: true, text }]);
    expect(from("Creatures you control get +1/+1 and have haste.")).toBeNull();
    expect(from("Each creature you control has haste.")).toBeNull();
    expect(from("Dragon creatures you control have haste.")).toBe("haste");
    expect(from("Attacking creatures have haste.")).toBe("haste");
  });

  it("passes one another deck card gives only when the reason names that card", () => {
    expect(unsupportedKeyword("Lightning Greaves gives it haste.", altisaur, [greaves])).toBeNull();
    expect(unsupportedKeyword("A hasty pinger.", altisaur, [greaves])).toBe("haste");
    // The short reason leans on the name in the full one.
    expect(unsupportedKeyword("A hasty pinger.", altisaur, [greaves], "Lightning Greaves gives it haste.")).toBeNull();
  });

  it("passes a keyword the sentence gives to a deck card that has it, or to the commander", () => {
    expect(unsupportedKeyword("Kratos has double strike, so the extra power counts twice.", altisaur, [{ ...kratos, name: "Kratos, God of War" }])).toBeNull();
    expect(unsupportedKeyword("Your commander has double strike, so it counts twice.", altisaur, [kratos])).toBeNull();
    expect(unsupportedKeyword(`${kratos.name} wants damage. This one has double strike.`, altisaur, [kratos])).toBe("double strike");
  });

  it("reads a denial to the end of its clause, and a keyword put on other cards", () => {
    for (const said of ["It has no menace or haste.", "Menace blockers do not matter.", "It gets around hexproof.", "Best on a creature with trample.", "Best on a creature with flash.", "Your menace dragons outclass it.", "Other six drops here bring menace or haste.", "You want menace or haste, and it has neither."]) {
      expect(unsupportedKeyword(said, altisaur)).toBeNull();
    }
    // A denial of one thing excuses no keyword named after it, and "a menace threat" is the card itself.
    for (const said of ["It is not a Vampire but has menace.", "It never sits idle, since it has menace.", "It doesn't cost much and has menace.", "It is a menace threat."]) {
      expect(unsupportedKeyword(said, altisaur)).toBe("menace");
    }
  });

  it("does not count what a card gives opponents' creatures", () => {
    const giver = { name: "Giver", commander: true, text: "Creatures your opponents control have menace." };
    expect(unsupportedKeyword("It attacks with menace.", altisaur, [giver])).toBe("menace");
  });
});

describe("withOwnHit", () => {
  const raptor = "Whenever a player casts a spell, if it's not their turn, this creature deals 4 damage to them.";
  const claim = "Punishes opponents for casting off-turn, dealing 4 damage to them.";

  it("adds that the card can hit its own player when the reason names only opponents", () => {
    expect(withOwnHit(claim, raptor, 400)).toBe(`${claim} ${HITS_YOU}`);
    expect(withOwnHit("Drains opponents each turn.", "At the beginning of each player's upkeep, this enchantment deals 2 damage to that player.", 400)).toContain(HITS_YOU);
    expect(withOwnHit("Burns opponents.", "Price of Progress deals damage to each player equal to twice the number of nonbasic lands that player controls.", 400)).toContain(HITS_YOU);
    expect(withOwnHit("Burns opponents.", "Earthquake deals X damage to each creature without flying and each player.", 400)).toContain(HITS_YOU);
    expect(withOwnHit("Costs you nothing and burns opponents.", raptor, 400)).toContain(HITS_YOU);
  });

  it("leaves a reason that already says so, and a card that spares its player", () => {
    for (const said of ["Punishes opponents, and you too.", "Hits each player, opponents most of all.", "Hits opponents, though you take damage too."]) expect(withOwnHit(said, raptor, 400)).toBe(said);
    for (const spares of [
      "Whenever another creature you control enters, this creature deals 1 damage to each opponent.",
      "Whenever this creature deals combat damage to a player, that player loses 2 life.",
      "Whenever a player other than you casts a spell, this creature deals 2 damage to them.",
      "Whenever a player attacks you, that player loses 2 life.",
      "If a source would deal damage to each player, prevent 1 of that damage.",
      "This spell deals 5 damage to target creature and each player gains 1 life.",
      "Whenever this creature deals combat damage to a player, it deals that much damage to each creature that player controls.",
      "Whenever a player cycles a card, you may draw a card. Whenever an opponent draws a card, this creature deals 1 damage to that player.",
    ]) expect(withOwnHit(claim, spares, 400)).toBe(claim);
    expect(withOwnHit(claim, null, 400)).toBe(claim);
  });

  it("leaves a reason with no room for it whole, since a citation may rest on any part", () => {
    const long = `${claim} ${"It is steady here. ".repeat(20)}`.trim().slice(0, 390);
    expect(withOwnHit(long, raptor, 400)).toBe(long);
  });
});
