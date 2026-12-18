import { describe, expect, it } from "vitest";
import { card, job, land, line, padded } from "./fixtures";
import { killTurn, landBackIdsOf, manaOf } from "./kill-turn";

const forest = (quantity: number) => land("Forest", { quantity, oracleText: "({T}: Add {G}.)" });
/** A 99 with 38 lands, the named cards, and blanks for the rest. */
function deck(named: ReturnType<typeof card>[], lands = 38) {
  const used = named.filter((c) => !c.commander).reduce((n, c) => n + c.quantity, 0);
  return [...named, forest(lands), card("Blank", { manaValue: 4, quantity: Math.max(0, 99 - used - lands) })];
}

const thoracle = card("Thassa's Oracle", { typeLine: "Creature — Merfolk Wizard", manaValue: 2 });
const consult = card("Demonic Consultation", { typeLine: "Instant", manaValue: 1 });
const solRing = card("Sol Ring", {
  typeLine: "Artifact", manaValue: 1, oracleText: "{T}: Add {C}{C}.",
  jobs: [job({ kind: "ramp", rampKind: "tapsForMana" })],
});

describe("manaOf", () => {
  it("reads what one activation adds, less what it costs", () => {
    expect(manaOf("{T}: Add {C}{C}.")).toBe(2);
    expect(manaOf("{1}, {T}: Add {W}{U}.")).toBe(1);
    expect(manaOf("{T}: Add one mana of any color.")).toBe(1);
    expect(manaOf("Add {B}{B}{B}.")).toBe(3);
    expect(manaOf("{T}, Sacrifice Jeweled Lotus: Add three mana of any one color.")).toBe(3);
    expect(manaOf(null)).toBe(1);
    // A choice adds one of its options, never their sum.
    expect(manaOf("{T}: Add {W} or {U}.")).toBe(1);
    expect(manaOf("{T}: Add {G}, {W}, or {U}.")).toBe(1);
    expect(manaOf("{T}: Add {C}{C} or {R}.")).toBe(2);
  });
});

describe("killTurn", () => {
  it("reads no turn for a deck with no line", () => {
    const k = killTurn(padded([]), []);
    expect(k.median).toBeNull();
    expect(k.byTurn.every((p) => p === 0)).toBe(true);
    expect(k.manaByTurn[2]).toBe(3);
  });

  it("is the same for the same list in any order", () => {
    const cards = deck([thoracle, consult]);
    const lines = [line("v", [thoracle, consult])];
    expect(killTurn(cards, lines)).toEqual(killTurn([...cards].reverse(), lines));
  });

  it("wins faster when the pieces are everywhere", () => {
    const rare = killTurn(deck([thoracle, consult]), [line("v", [thoracle, consult])]);
    const many = killTurn(
      deck([{ ...thoracle, quantity: 15 }, { ...consult, quantity: 15 }]),
      [line("v", [thoracle, consult])],
    );
    expect(many.median).not.toBeNull();
    expect(many.median!).toBeLessThanOrEqual(5);
    expect(many.byTurn[4]).toBeGreaterThan(rare.byTurn[4] * 5);
  });

  it("counts a commander piece as castable from the command zone", () => {
    const cmd = card("Commander", { commander: true, typeLine: "Legendary Creature", manaValue: 3 });
    const piece = { ...card("Piece", { typeLine: "Artifact", manaValue: 2 }), quantity: 10 };
    const k = killTurn(deck([cmd, piece]), [line("v", [cmd, piece])]);
    // The piece goes out on turn 2, the commander on turn 3: never sooner without ramp.
    expect(k.byTurn[1]).toBe(0);
    expect(k.byTurn[2]).toBeGreaterThan(0.3);
  });

  it("moves an expensive line earlier with fast mana", () => {
    const big = { ...card("Big", { typeLine: "Artifact", manaValue: 3 }), quantity: 10 };
    const other = { ...card("Other", { typeLine: "Artifact", manaValue: 3 }), quantity: 10 };
    const lines = [line("v", [big, other])];
    const slow = killTurn(deck([big, other]), lines);
    const fast = killTurn(deck([big, other, { ...solRing, quantity: 10 }]), lines);
    expect(fast.byTurn[4]).toBeGreaterThan(slow.byTurn[4]);
  });

  it("lets a search in hand find a missing piece, at its own cost", () => {
    const tutor = card("Demonic Tutor", {
      manaValue: 2, oracleText: "Search your library for a card, put that card into your hand, then shuffle.", quantity: 15,
    });
    const lines = [line("v", [thoracle, consult])];
    const without = killTurn(deck([thoracle, consult]), lines);
    const withTutors = killTurn(deck([thoracle, consult, tutor]), lines);
    expect(withTutors.byTurn[5]).toBeGreaterThan(without.byTurn[5] * 3);
  });

  it("takes a spell//land back as a land drop only for a modal DFC", () => {
    const ids = landBackIdsOf([
      { oracleId: "mdfc", typeLine: "Sorcery // Land", layout: "modal_dfc" },
      { oracleId: "flip", typeLine: "Legendary Creature — God // Land", layout: "transform" },
    ]);
    expect([...ids]).toEqual(["mdfc"]);
    // A deck whose only lands are spell//land backs still makes mana with them, and none without.
    const backs = card("Back", { typeLine: "Sorcery // Land", manaValue: 3, quantity: 38 });
    const cards = [backs, card("Blank", { manaValue: 4, quantity: 61 })];
    expect(killTurn(cards, [], new Set([backs.oracleId])).manaByTurn[2]).toBe(3);
    expect(killTurn(cards, []).manaByTurn[2]).toBe(0);
  });

  it("finds a piece with a search to the top, for the next draw", () => {
    const toTop = card("Vampiric Tutor", {
      manaValue: 1, oracleText: "Search your library for a card, then shuffle and put that card on top.", quantity: 20,
    });
    const lines = [line("v", [thoracle, consult])];
    const without = killTurn(deck([thoracle, consult]), lines);
    const top = killTurn(deck([thoracle, consult, toTop]), lines);
    expect(top.byTurn[5]).toBeGreaterThan(without.byTurn[5] * 3);
    // On turn 1 a search to the top can only set up turn 2: no win from it then.
    expect(top.byTurn[0]).toBeCloseTo(without.byTurn[0], 2);
  });

  it("puts a land piece out only as the land drop", () => {
    const depths = land("Dark Depths", { typeLine: "Legendary Snow Land", oracleText: null, quantity: 10 });
    const stage = land("Thespian's Stage", { typeLine: "Land", oracleText: "{T}: Add {C}.", quantity: 10 });
    const k = killTurn(deck([depths, stage], 18), [line("v", [depths, stage])]);
    // Two land drops: never on turn 1.
    expect(k.byTurn[0]).toBe(0);
    expect(k.byTurn[1]).toBeGreaterThan(0);
  });

  it("spends a mana source that sacrifices itself once, never every turn", () => {
    const lotus = card("Jeweled Lotus", {
      typeLine: "Artifact", manaValue: 0, quantity: 30, oracleText: "{T}, Sacrifice Jeweled Lotus: Add three mana of any one color.",
      jobs: [job({ kind: "ramp", rampKind: "tapsForMana" })],
    });
    const plain = killTurn(deck([]), []);
    const withLotus = killTurn(deck([lotus]), []);
    expect(withLotus.manaByTurn[4]).toBe(plain.manaByTurn[4]);
  });

  it("never wins with a search to the top on the turn it is cast", () => {
    const cmd = card("Free Commander", { commander: true, typeLine: "Legendary Creature", manaValue: 0 });
    const piece = card("Free Piece", { typeLine: "Artifact", manaValue: 0 });
    const vampiric = card("Vampiric Tutor", {
      typeLine: "Instant", manaValue: 0, quantity: 60, oracleText: "Search your library for a card, then shuffle and put that card on top.",
    });
    const k = killTurn([cmd, piece, vampiric, forest(38)], [line("v", [cmd, piece])]);
    // Turn 1 wins only when the piece itself was drawn; turn 2 wins off the search.
    expect(k.byTurn[0]).toBeLessThan(0.2);
    expect(k.byTurn[1]).toBeGreaterThan(0.9);
  });

  it("pays the line's own execution cost", () => {
    const a = { ...card("A", { typeLine: "Instant", manaValue: 1 }), quantity: 15 };
    const b = { ...card("B", { typeLine: "Instant", manaValue: 1 }), quantity: 15 };
    const free = killTurn(deck([a, b]), [line("v", [a, b])]);
    const costs = killTurn(deck([a, b]), [{ ...line("v", [a, b]), mana: { kind: "costs", pips: "{3}", value: 3 } }]);
    expect(free.byTurn[1]).toBeGreaterThan(0.2);
    expect(costs.byTurn[3]).toBe(0);
    expect(costs.byTurn[4]).toBeGreaterThan(0.2);
  });

  it("counts a ritual's net mana on the winning turn", () => {
    const a = { ...card("A", { typeLine: "Instant", manaValue: 3 }), quantity: 12 };
    const b = { ...card("B", { typeLine: "Instant", manaValue: 3 }), quantity: 12 };
    const ritual = card("Dark Ritual", {
      typeLine: "Instant", manaValue: 1, quantity: 20, oracleText: "Add {B}{B}{B}.", jobs: [job({ kind: "ramp", rampKind: "burstMana" })],
    });
    const lines = [line("v", [a, b])];
    const plain = killTurn(deck([a, b]), lines);
    const withRituals = killTurn(deck([a, b, ritual]), lines);
    // Six mana: turn 6 at the earliest without help.
    expect(plain.byTurn[4]).toBe(0);
    expect(withRituals.byTurn[4]).toBeGreaterThan(0.1);
  });
});
