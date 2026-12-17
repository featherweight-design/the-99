import type { DeckProfile } from "../profile/types";
import { producesInfiniteTurns } from "../spellbook/combo-features";
import {
  EXTRA_TURN_LIMIT,
  FAST_MANA_LIMIT,
  GAME_CHANGER_LIMIT,
  MASS_LAND_DENIAL_LIMIT,
  permitsFor,
  violationsFor,
} from "./rules";
import type {
  Bracket,
  BracketLimitReport,
  BracketVerdict,
  CardRef,
  ComboRef,
  Violation,
} from "./types";

/**
 * The deck's Permanent Fast Mana: the profile's own group, or none for a profile cached before
 * `PROFILE_VERSION` 6 (the version bump rebuilds those; this keeps a stale one from throwing).
 */
export function fastManaOf(profile: Pick<DeckProfile, "brackets">): CardRef[] {
  return profile.brackets.fastMana ?? [];
}

/**
 * Which brackets a deck is PERMITTED, with every receipt behind the answer.
 *
 * A pure function over the profile — no reads, no clock. The whole ruling this feature
 * turns on is here in one line each: the app never produces a single power number, so the
 * answer is a RANGE, and a player's own declaration is reported beside it and never
 * corrected, inferred or defaulted.
 *
 * THE SLOT IS THE LOWEST SATISFIED BRACKET. See `permitsFor`.
 */
export function slotDeck(
  profile: DeckProfile,
  /**
   * What the player told us — handed in AT THE DRAW rather than read off the profile.
   *
   * It is not a property of the deck's cards, and the profile is a cached document keyed on
   * a fingerprint over them. Carrying it there meant one declaration retired the whole cache
   * and rebuilt the flags, combos, staples, composition and population — 630ms median, 2.2s
   * on the largest deck — to recompute figures that are identical either side of the press.
   * Here it costs nothing: this function is pure, and these are the only two lines that read
   * it.
   *
   * NEVER inferred and never defaulted. The default is null because "not asked" is the
   * honest absence, not because any caller may omit an answer the player gave.
   */
  declared: Bracket | null = null,
): BracketVerdict {
  const b = profile.brackets;
  const gc = b.gameChangers;
  const mld = b.massLandDenial;
  const turns = b.extraTurns;
  const combos = b.twoCardCombos;

  // A LOOP, by Spellbook's own measured data rather than by reading a card. This is the one
  // extra-turns clause that violates above bracket 1, and the combo is the receipt.
  const loops = combos.filter((c) => producesInfiniteTurns(c.produces));

  const fast = fastManaOf(profile);
  const { violatesB1, violatesB2, violatesB3, violatesB4 } = violationsFor({
    gameChangers: gc.length, massLandDenial: mld.length, extraTurns: turns.length,
    combos: combos.length, loops: loops.length, fastMana: fast.length,
  });

  const permits = permitsFor({ violatesB1, violatesB2, violatesB3, violatesB4 });

  const comboCards = (list: ComboRef[]): CardRef[] =>
    [...new Map(list.flatMap((c) => c.cards).map((c) => [c.oracleId, c])).values()];

  const violations: Violation[] = [];
  const add = (v: Violation) => {
    if (v.have > v.limit) violations.push(v);
  };

  for (const bracket of [1, 2, 3, 4] as const) {
    add({ rule: "gameChangers", bracket, cards: gc, have: gc.length, limit: GAME_CHANGER_LIMIT[bracket] });
    if (bracket >= 3) add({ rule: "fastMana", bracket, cards: fast, have: fast.length, limit: FAST_MANA_LIMIT[bracket as 3 | 4] });
    add({ rule: "massLandDenial", bracket, cards: mld, have: mld.length, limit: MASS_LAND_DENIAL_LIMIT });
    if (bracket <= 3) {
      add({ rule: "twoCardCombos", bracket, cards: comboCards(combos), combos, have: combos.length, limit: 0 });
      add({ rule: "extraTurns", bracket, cards: turns, have: turns.length, limit: EXTRA_TURN_LIMIT });
    }
  }

  const limitsFor = (bracket: 1 | 2 | 3 | 4): BracketLimitReport => ({
    bracket,
    gameChangers: { have: gc.length, limit: GAME_CHANGER_LIMIT[bracket], violated: gc.length > GAME_CHANGER_LIMIT[bracket], cards: gc },
    fastMana: bracket >= 3
      ? { have: fast.length, limit: FAST_MANA_LIMIT[bracket as 3 | 4], violated: fast.length > FAST_MANA_LIMIT[bracket as 3 | 4], cards: fast }
      : null,
    massLandDenial: { have: mld.length, violated: mld.length > 0, cards: mld },
    extraTurns: bracket <= 3
      ? { counted: true, have: turns.length, violated: turns.length > EXTRA_TURN_LIMIT, cards: turns }
      : { counted: false, have: turns.length, cards: turns, loopCombos: [], violated: false },
    twoCardCombos: bracket <= 3
      ? { policy: "forbidden", have: combos.length, violated: combos.length > 0, combos }
      : { policy: "allowed", have: combos.length, combos },
  });

  return {
    permits,
    declared,
    declaredOutsidePermits: declared !== null && !permits.includes(declared),
    lean: null,
    limits: { bracket1: limitsFor(1), bracket2: limitsFor(2), bracket3: limitsFor(3), bracket4: limitsFor(4) },
    violations,
    // Extra turns above Clash have no limit: reported, never scored.
    unquantified: { extraTurns: permits[0] >= 4 ? turns : [] },
    detection: b.detection,
  };
}
