import { describe, expect, it } from "vitest";
import { card, job, land, line, padded } from "./fixtures";
import { killTurn, manaOf } from "./kill-turn";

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
});
