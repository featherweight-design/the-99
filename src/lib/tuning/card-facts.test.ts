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

  it("passes one another deck card gives only when the reason names that card", () => {
    expect(unsupportedKeyword("Lightning Greaves gives it haste.", altisaur, [greaves])).toBeNull();
    expect(unsupportedKeyword("A hasty pinger.", altisaur, [greaves])).toBe("haste");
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
  });

  it("leaves a reason that already says so, and a card that spares its player", () => {
    for (const said of ["Punishes opponents, and you too.", "Hits each player, opponents most of all."]) expect(withOwnHit(said, raptor, 400)).toBe(said);
    for (const spares of [
      "Whenever another creature you control enters, this creature deals 1 damage to each opponent.",
      "Whenever this creature deals combat damage to a player, that player loses 2 life.",
      "Whenever a player other than you casts a spell, this creature deals 2 damage to them.",
    ]) expect(withOwnHit(claim, spares, 400)).toBe(claim);
    expect(withOwnHit(claim, null, 400)).toBe(claim);
  });

  it("gives up its last sentences to stay inside the cap, and leaves one long sentence alone", () => {
    const long = `${claim} ${"It is steady here. ".repeat(20)}`.trim().slice(0, 398);
    const out = withOwnHit(long, raptor, 400);
    expect(out.length).toBeLessThanOrEqual(400);
    expect(out.endsWith(`here. ${HITS_YOU}`)).toBe(true);
    const single = `Punishes opponents ${"and again ".repeat(38)}`.trim();
    expect(withOwnHit(single, raptor, 400)).toBe(single);
  });
});
