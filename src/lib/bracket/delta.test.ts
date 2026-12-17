import { describe, expect, it } from "vitest";

import { buildDeckProfile, type ProfileCardRow, type ProfileInput } from "../profile/build";
import type { ComboRef, DetectionCoverage, FlagSource } from "../profile/types";
import { bracketDelta, type CandidateFacts } from "./delta";

const DETECTION: DetectionCoverage = {
  massLandDenial: { methods: ["m"], basis: "t" },
  extraTurn: { methods: ["m"], basis: "t" },
  twoCardCombos: { methods: ["m"], basis: "t" },
};

const card = (oracleId: string): ProfileCardRow => ({
  oracleId, name: oracleId, typeLine: "Creature — Human", oracleText: null, keywords: [],
  cmc: 2, colorIdentity: [], manaCost: "{1}{G}", quantity: 1, commanderLegal: true, layout: "normal",
});

const combo = (variantId: string, produces: string[]): ComboRef => ({
  variantId,
  cards: [{ oracleId: "p1", name: "p1" }, { oracleId: "p2", name: "p2" }],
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

function profile(over: Partial<ProfileInput> = {}) {
  return buildDeckProfile({
    deckId: "d", fingerprint: "f", cards: [], commanderOracleIds: ["cmd"], identity: ["G"],
    condition: "G",
    composition: { pair: null, commander: null, identity: null, count: null },
    roles: { pair: null, commander: null, identity: null, count: null },
    thinCondition: false,
    staples: [], commanderDeckCount: null, population: null,
    mldFlags: new Map<string, FlagSource[]>(), extraTurnFlags: new Map<string, FlagSource[]>(),
    gameChangerIds: new Set<string>(),
    fastManaIds: new Set<string>(), twoCardCombos: [], tutorIds: new Set<string>(),
    detection: DETECTION,
    ...over,
  });
}

const candidate = (over: Partial<CandidateFacts> = {}): CandidateFacts => ({
  card: { oracleId: "cand", name: "Candidate" },
  gameChanger: false, fastMana: false, massLandDenial: false, extraTurn: false, tutor: false,
  completesCombos: [],
  ...over,
});

/** A deck sitting at exactly [3]: three Game Changers, nothing else. */
const atThree = () => {
  const ids = ["gc1", "gc2", "gc3"];
  return profile({ cards: ids.map(card), gameChangerIds: new Set(ids) });
};

describe("moves", () => {
  it("Armageddon on a [3] deck moves it to [5], named as massLandDenial at High-Power", () => {
    const d = bracketDelta(atThree(), candidate({ massLandDenial: true }));
    expect(d).toMatchObject({ kind: "moves", from: [3], to: [5] });
    expect(d.kind === "moves" && d.rule.rule).toBe("massLandDenial");
    expect(d.kind === "moves" && d.rule.bracket).toBe(4);
    expect(d.kind === "moves" && d.rule.cards[0].oracleId).toBe("cand");
  });

  // Dec 14, 2026: a two-card combo is out at Clash whether the deck can tutor for it or not,
  // so completing one moves a [3] deck to [4,5].
  it("a card completing a combo moves a [3] deck to [4,5], named as twoCardCombos", () => {
    const c = combo("v1", ["Infinite mana"]);
    const d = bracketDelta(atThree(), candidate({ completesCombos: [c] }));
    expect(d).toMatchObject({ kind: "moves", from: [3], to: [4, 5] });
    expect(d.kind === "moves" && d.rule).toMatchObject({ rule: "twoCardCombos", bracket: 3, combos: [c] });
  });

  // An infinite-turns combo is a two-card combo like any other: Clash allows one extra-turn
  // card, so naming it under extra turns would say a limit the deck never crossed.
  it("a card completing an infinite-turns combo moves a [3] deck to [4,5], named as twoCardCombos", () => {
    const d = bracketDelta(
      atThree(),
      candidate({ completesCombos: [combo("v1", ["Infinite turns"])] }),
    );
    expect(d).toMatchObject({ kind: "moves", to: [4, 5] });
    expect(d.kind === "moves" && d.rule).toMatchObject({ rule: "twoCardCombos", bracket: 3, limit: 0 });
    expect(d.kind === "moves" && d.rule.combos?.[0].variantId).toBe("v1");
  });

  // One extra-turn card is allowed through Clash; the second moves the range.
  it("a second extra-turn card on a clean deck moves [1,2] to [4,5]", () => {
    const p = profile({ cards: [card("t1")], extraTurnFlags: new Map([["t1", ["oracle_rule"] as FlagSource[]]]) });
    const d = bracketDelta(p, candidate({ extraTurn: true }));
    expect(d).toMatchObject({ kind: "moves", from: [1, 2], to: [4, 5] });
    expect(d.kind === "moves" && d.rule).toMatchObject({ rule: "extraTurns", bracket: 3, have: 2, limit: 1 });
  });

  it("a first extra-turn card on a clean deck moves nothing", () => {
    expect(bracketDelta(profile(), candidate({ extraTurn: true }))).toEqual({ kind: "none" });
  });

  // Fast mana is a Game Changer, but at Clash its own allowance (none) is the one it crosses.
  it("a fast mana Game Changer on a [3] deck with room moves it, named as fastMana", () => {
    const p = profile({ cards: [card("gc1")], gameChangerIds: new Set(["gc1"]) });
    const d = bracketDelta(p, candidate({ gameChanger: true, fastMana: true }));
    expect(d).toMatchObject({ kind: "moves", from: [3], to: [4, 5] });
    expect(d.kind === "moves" && d.rule).toMatchObject({ rule: "fastMana", bracket: 3, have: 1, limit: 0 });
  });
});

describe("counts", () => {
  // §7.2's own second example. It MOVES as well, and the count is still the sentence a
  // reader needs — "4 of 3", not "the range widened".
  it("a fourth Game Changer counts, even though it also moves", () => {
    // It CROSSED bracket 3, so that is the allowance the count is measured against —
    // "your 4th game changer, and Clash allows 3", which is §7.2's own example.
    expect(bracketDelta(atThree(), candidate({ gameChanger: true }))).toEqual({
      kind: "counts", rule: "gameChangers", now: 4,
      bindingBracket: 3, limit: 3,
      from: [3], to: [4, 5], combos: [],
    });
  });

  it("a second Game Changer counts and does not move", () => {
    const p = profile({ cards: [card("gc1")], gameChangerIds: new Set(["gc1"]) });
    expect(bracketDelta(p, candidate({ gameChanger: true }))).toEqual({
      kind: "counts", rule: "gameChangers", now: 2,
      bindingBracket: 3, limit: 3,
      from: [3], to: [3], combos: [],
    });
  });

  it("names the limit that BIT, not bracket 3's, when the first one costs Exhibition", () => {
    // The defect the field replaces: `limit` was bracket 3's always, so a deck losing
    // Exhibition on its FIRST Game Changer read "your 1st, and Clash allows 3" — naming
    // an allowance it was nowhere near and staying silent about the one it crossed.
    const d = bracketDelta(profile({ cards: [card("x")] }), candidate({ gameChanger: true }));
    expect(d).toMatchObject({ kind: "counts", now: 1, bindingBracket: 2, limit: 0, from: [1, 2] });
  });

  it("measures a [4,5] deck's count against High-Power's six", () => {
    const p = profile({
      cards: Array.from({ length: 4 }, (_, i) => card(`gc${i}`)),
      gameChangerIds: new Set(["gc0", "gc1", "gc2", "gc3"]),
    });
    expect(bracketDelta(p, candidate({ gameChanger: true }))).toMatchObject({
      kind: "counts", now: 5, bindingBracket: 4, limit: 6, from: [4, 5], to: [4, 5],
    });
  });

  it("names NO limit on a deck already past every bracket that states one", () => {
    // A [5] deck adding a Game Changer crosses nothing, and Unlimited states no allowance.
    const ids = Array.from({ length: 7 }, (_, i) => `gc${i}`);
    const p = profile({ cards: ids.map(card), gameChangerIds: new Set(ids) });
    expect(bracketDelta(p, candidate({ gameChanger: true }))).toMatchObject({
      kind: "counts", now: 8, bindingBracket: null, limit: null, from: [5], to: [5],
    });
  });

  it("a tutor on a deck whose tutors already assemble a combo says so", () => {
    // `ruleless` is returned either way; the FLAG is what lets the sentence stop asserting an
    // absence that is not there.
    const ids = ["demonic"];
    const p = profile({
      cards: [card("p1"), card("p2"), card("demonic")],
      tutorIds: new Set(ids),
      twoCardCombos: [combo("v1", ["Infinite mana"])],
      tutorReaches: () => true,
    });
    expect(bracketDelta(p, candidate({ tutor: true }))).toMatchObject({
      kind: "ruleless", coversACombo: true,
    });
  });

  // Underworld Breach: a Game Changer that also completes a combo. The precedence is
  // explicit so the shape does not depend on which branch was written first.
  it("a Game Changer that also completes a combo still counts", () => {
    const d = bracketDelta(
      atThree(),
      candidate({ gameChanger: true, completesCombos: [combo("v1", ["Infinite mana"])] }),
    );
    expect(d.kind).toBe("counts");
  });
});

describe("unquantified", () => {
  // High-Power and Unlimited state no extra-turn limit. The card is reported and refused a
  // verdict, and it never moves the range.
  it("an extra-turn card on a [4,5] deck is unquantified, not a move", () => {
    const p = profile({
      cards: [card("p1"), card("p2"), card("t1")],
      twoCardCombos: [combo("v1", ["Infinite mana"])],
      extraTurnFlags: new Map([["t1", ["oracle_rule"] as FlagSource[]]]),
    });
    expect(bracketDelta(p, candidate({ extraTurn: true }))).toEqual({
      kind: "unquantified", rule: "extraTurns", now: 2, bracket: 4,
    });
  });
});

describe("ruleless", () => {
  // The three variants read alike in prose and mean different things. A tutor is not
  // unquantified — that would imply a rule we cannot measure — and not `none`, which would
  // hide the fact entirely.
  it("an eighth tutor is ruleless: never unquantified, never a move", () => {
    const ids = Array.from({ length: 7 }, (_, i) => `t${i}`);
    const p = profile({ cards: ids.map(card), tutorIds: new Set(ids) });
    expect(bracketDelta(p, candidate({ tutor: true }))).toEqual({
      kind: "ruleless", fact: "tutors", now: 8, coversACombo: false,
    });
  });
});

describe("none", () => {
  it("an ordinary card on a [3] deck changes nothing", () => {
    expect(bracketDelta(atThree(), candidate())).toEqual({ kind: "none" });
  });

  it("a second combo on a deck that already holds one is inert, and says which", () => {
    const p = profile({
      cards: [card("p1"), card("p2")],
      twoCardCombos: [combo("v1", ["Infinite mana"])],
    });
    const added = combo("v2", ["Infinite mana"]);
    const d = bracketDelta(p, candidate({ completesCombos: [added] }));
    // The COMPLETED combo, not the one the deck already had — the sentence names what the
    // card just did, and naming the standing one would describe a different event.
    expect(d).toMatchObject({ kind: "inert", fact: "combo", combos: [added] });
  });

  it("an ordinary card is still silent — `none` survives as a drawn absence", () => {
    // `inert` widens what speaks; it must not swallow the case that should say nothing.
    expect(bracketDelta(atThree(), candidate())).toEqual({ kind: "none" });
  });
});

// Underworld Breach: a Game Changer that also completes a combo. The precedence sends it to
// `counts` — the count is the sentence a reader needs — but the combo receipts have to come
// with it, or the consumer is told "4 of 3" and cannot explain the rest of what the card did.
describe("a counts result carries its co-fired combo receipts", () => {
  it("names the combos a Game Changer also completes", () => {
    const completed = combo("v1", ["Infinite mana"]);
    const d = bracketDelta(
      atThree(),
      candidate({ gameChanger: true, completesCombos: [completed] }),
    );
    expect(d.kind).toBe("counts");
    expect(d.kind === "counts" && d.combos.map((c) => c.variantId)).toEqual(["v1"]);
  });

  it("is an empty list when the Game Changer completes nothing", () => {
    const d = bracketDelta(atThree(), candidate({ gameChanger: true }));
    expect(d.kind === "counts" && d.combos).toEqual([]);
  });
});
