import { describe, expect, it } from "vitest";

import { buildDeckProfile, type ProfileCardRow, type ProfileInput } from "../profile/build";
import type { Bracket, ComboRef, DetectionCoverage, FlagSource } from "../profile/types";
import { slotDeck } from "./slot";

const DETECTION: DetectionCoverage = {
  massLandDenial: { methods: ["m"], basis: "22 of 24 on a curated set" },
  extraTurn: { methods: ["m"], basis: "no misses among the 56" },
  twoCardCombos: { methods: ["m"], basis: "Spellbook's index" },
};

const card = (oracleId: string): ProfileCardRow => ({
  oracleId,
  name: oracleId,
  layout: "normal",
  typeLine: "Creature — Human",
  oracleText: null,
  keywords: [],
  cmc: 2,
  colorIdentity: [],
  manaCost: "{1}{G}",
  quantity: 1,
  commanderLegal: true,
});

const combo = (variantId: string, produces: string[], pieces = ["p1", "p2"]): ComboRef => ({
  variantId,
  cards: pieces.map((p) => ({ oracleId: p, name: p })),
  produces,
  bracketTag: "casual",
  usesCommander: false,
  // Null on every fixture here: these suites assert bracket RULES, and no rule reads
  // the modal's payload. `probe:bracket` covers the loader that populates them.
  manaValueNeeded: null,
  manaNeeded: null,
  steps: null,
  notablePrerequisites: null,
});

// The verdict is a pure function over a profile, so every case is built as a real profile
// rather than a hand-written object. A hand-written one can hold a state the builder cannot
// produce, and then the test proves something about a deck that cannot exist.
function verdict(over: Partial<ProfileInput> & { declared?: Bracket | null } = {}) {
  const { declared = null, ...rest } = over;
  const input: ProfileInput = {
    deckId: "d",
    fingerprint: "f",
    cards: [],
    commanderOracleIds: ["cmd"],
    identity: ["G"],
    condition: "G",
    composition: { pair: null, commander: null, identity: null, count: null },
    roles: { pair: null, commander: null, identity: null, count: null },
    thinCondition: false,
    staples: [],
    commanderDeckCount: null,
    population: null,
    mldFlags: new Map<string, FlagSource[]>(),
    extraTurnFlags: new Map<string, FlagSource[]>(),
    gameChangerIds: new Set<string>(),
    fastManaIds: new Set<string>(),
    twoCardCombos: [],
    tutorIds: new Set<string>(),
    detection: DETECTION,
    ...rest,
  };
  // The declaration is handed to the verdict, not baked into the profile — it is not a
  // property of the deck's cards. `over.declared` is lifted out before the input is built.
  return slotDeck(buildDeckProfile(input), declared);
}

describe("the permitted range", () => {
  // The lowest bracket is never silently floored: a clean deck permits 1 AND 2, because
  // nothing about it rules out the lower table.
  it("permits [1,2] on a clean deck", () => {
    expect(verdict().permits).toEqual([1, 2]);
  });

  it("permits [1,2] on an empty deck", () => {
    expect(verdict({ cards: [] }).permits).toEqual([1, 2]);
  });

  // Dec 14, 2026: one extra-turn card is allowed at Exhibition, Battlecruiser and Clash alike,
  // counted card by card; a second puts the deck at High-Power.
  it("permits [1,2] on one extra-turn card, and [4,5] on two", () => {
    const one = verdict({
      cards: [card("time-warp")],
      extraTurnFlags: new Map([["time-warp", ["oracle_rule"] as FlagSource[]]]),
    });
    expect(one.permits).toEqual([1, 2]);
    expect(one.limits.bracket1.extraTurns).toMatchObject({ counted: true, violated: false });
    const two = verdict({
      cards: [card("time-warp"), card("temporal")],
      extraTurnFlags: new Map([
        ["time-warp", ["oracle_rule"] as FlagSource[]],
        ["temporal", ["oracle_rule"] as FlagSource[]],
      ]),
    });
    expect(two.permits).toEqual([4, 5]);
    expect(two.limits.bracket3.extraTurns).toMatchObject({ counted: true, have: 2, violated: true });
    expect(two.limits.bracket4.extraTurns).toMatchObject({ counted: false, violated: false });
  });

  it("permits [3] at exactly three Game Changers and no combo", () => {
    const ids = ["gc1", "gc2", "gc3"];
    const v = verdict({ cards: ids.map(card), gameChangerIds: new Set(ids) });
    expect(v.permits).toEqual([3]);
    expect(v.limits.bracket3.gameChangers).toMatchObject({ have: 3, limit: 3, violated: false });
  });

  it("permits [4,5] at a fourth Game Changer, and names the excess", () => {
    const ids = ["gc1", "gc2", "gc3", "breach"];
    const v = verdict({ cards: ids.map(card), gameChangerIds: new Set(ids) });
    expect(v.permits).toEqual([4, 5]);
    const b3 = v.violations.find((x) => x.bracket === 3 && x.rule === "gameChangers");
    expect(b3).toMatchObject({ have: 4, limit: 3 });
    expect(b3!.cards.map((c) => c.oracleId)).toContain("breach");
  });

  it("permits [5] alone at a seventh Game Changer", () => {
    const ids = ["gc1", "gc2", "gc3", "gc4", "gc5", "gc6", "gc7"];
    const v = verdict({ cards: ids.map(card), gameChangerIds: new Set(ids) });
    expect(v.permits).toEqual([5]);
    expect(v.violations.find((x) => x.bracket === 4 && x.rule === "gameChangers")).toMatchObject({ have: 7, limit: 6 });
  });

  // Permanent Fast Mana, read from Scryfall's `game_changer_category`: none at Clash, three at
  // High-Power, and each card is a Game Changer too.
  it("permits [4,5] on one fast mana Game Changer, and [5] on a fourth", () => {
    const one = verdict({ cards: [card("vault")], gameChangerIds: new Set(["vault"]), fastManaIds: new Set(["vault"]) });
    expect(one.permits).toEqual([4, 5]);
    expect(one.violations.find((x) => x.bracket === 3 && x.rule === "fastMana")).toMatchObject({ have: 1, limit: 0 });
    expect(one.limits.bracket2.fastMana).toBeNull();
    const ids = ["vault", "tomb", "crypt", "opal"];
    const four = verdict({ cards: ids.map(card), gameChangerIds: new Set(ids), fastManaIds: new Set(ids) });
    expect(four.permits).toEqual([5]);
    expect(four.limits.bracket4.fastMana).toMatchObject({ have: 4, limit: 3, violated: true });
  });

  it("counts a fast mana id only when it is also a Game Changer", () => {
    const v = verdict({ cards: [card("vault")], fastManaIds: new Set(["vault"]) });
    expect(v.permits).toEqual([1, 2]);
  });

  // Dec 14, 2026: two-card combos are out at Clash and below, whether or not the deck's tutors
  // can assemble them; the September 2026 tutor-coverage lean no longer decides a bracket.
  it("permits [4,5] on any two-card combo, drawn or tutored", () => {
    const drawn = verdict({
      cards: [card("p1"), card("p2")],
      twoCardCombos: [combo("v1", ["Infinite mana"])],
    });
    expect(drawn.permits).toEqual([4, 5]);
    expect(drawn.limits.bracket3.twoCardCombos).toMatchObject({ policy: "forbidden", have: 1, violated: true });
    expect(drawn.limits.bracket4.twoCardCombos).toMatchObject({ policy: "allowed", have: 1 });
    const tutored = verdict({
      cards: [card("p1"), card("p2"), card("demonic")],
      tutorIds: new Set(["demonic"]),
      twoCardCombos: [combo("v1", ["Infinite mana"])],
    });
    expect(tutored.permits).toEqual([4, 5]);
    expect(tutored.lean).toBeNull();
  });

  it("permits [4,5] on a combo that loops turns", () => {
    const v = verdict({
      cards: [card("p1"), card("p2")],
      twoCardCombos: [combo("v1", ["Infinite turns"])],
    });
    expect(v.permits).toEqual([4, 5]);
  });

  it("permits [4,5] when the combo IS the two commanders", () => {
    const v = verdict({
      cards: [card("cmd1"), card("cmd2")],
      commanderOracleIds: ["cmd1", "cmd2"],
      twoCardCombos: [
        { ...combo("v1", ["Infinite mana"], ["cmd1", "cmd2"]), usesCommander: true },
      ],
    });
    expect(v.permits).toEqual([4, 5]);
  });

  it("mass land denial puts a deck at Unlimited on its own", () => {
    const v = verdict({
      cards: [card("armageddon")],
      mldFlags: new Map([["armageddon", ["spellbook_sweep", "oracle_rule"] as FlagSource[]]]),
    });
    expect(v.permits).toEqual([5]);
    expect(v.limits.bracket4.massLandDenial.cards[0].sources).toEqual([
      "spellbook_sweep",
      "oracle_rule",
    ]);
  });

  // The commanders-are-cards rule, at the verdict. A Kinnan-led deck with a clean 99 is
  // not a bracket 1 deck, and the profile is what folds the commander in.
  it("a Game Changer COMMANDER counts against every limit", () => {
    const v = verdict({ cards: [card("cmd")], gameChangerIds: new Set(["cmd"]) });
    expect(v.permits).toEqual([3]);
  });
});

describe("the lean", () => {
  it("is null on every deck: tutor coverage no longer decides a bracket (Dec 14, 2026)", () => {
    expect(verdict().lean).toBeNull();
    expect(verdict({ cards: [card("p1"), card("p2")], twoCardCombos: [combo("v1", ["Infinite mana"])] }).lean).toBeNull();
  });
});

describe("the declaration", () => {
  // Never corrected, never inferred, never defaulted. Drift is its own finding.
  it("reports drift without changing the permitted range", () => {
    const v = verdict({
      cards: [card("p1"), card("p2")],
      declared: 2,
      twoCardCombos: [combo("v1", ["Infinite turns"])],
    });
    expect(v.declared).toBe(2);
    expect(v.permits).toEqual([4, 5]);
    expect(v.declaredOutsidePermits).toBe(true);
  });

  it("is not drift when the declaration is inside the range", () => {
    const v = verdict({ declared: 2 });
    expect(v.declaredOutsidePermits).toBe(false);
    // ALSO that the declaration arrived. `false` is what an ignored declaration gives too,
    // so without this the case passes on a verdict that dropped the value on the floor —
    // which is exactly the mutation this file exists to catch now that it travels as an
    // argument rather than on the profile.
    expect(v.declared).toBe(2);
  });

  it("no declaration is never drift", () => {
    const v = verdict({ declared: null });
    expect(v.declaredOutsidePermits).toBe(false);
    expect(v.declared).toBeNull();
  });
});

describe("what is reported and not scored", () => {
  // High-Power and Unlimited state no extra-turn limit. The count is carried so a reader sees
  // it, with no verdict attached.
  it("carries extra turns as unquantified once the deck reads High-Power or above", () => {
    const v = verdict({
      cards: [card("t1"), card("p1"), card("p2")],
      extraTurnFlags: new Map([["t1", ["oracle_rule"] as FlagSource[]]]),
      twoCardCombos: [combo("v1", ["Infinite mana"])],
    });
    expect(v.permits).toEqual([4, 5]);
    expect(v.unquantified.extraTurns.map((c) => c.oracleId)).toEqual(["t1"]);
    expect(verdict({
      cards: [card("t1")],
      extraTurnFlags: new Map([["t1", ["oracle_rule"] as FlagSource[]]]),
    }).unquantified.extraTurns).toEqual([]);
  });

  it("carries the detection coverage through unchanged — every detection is partial", () => {
    expect(verdict().detection).toEqual(DETECTION);
  });
});
