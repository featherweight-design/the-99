import type { DeckProfile } from "../profile/types";
import { COMBO_POLICY, EXTRA_TURN_LIMIT, FAST_MANA_LIMIT, GAME_CHANGER_LIMIT } from "./rules";
import { fastManaOf } from "./slot";
import type { CardRef, ComboRef } from "./types";

/**
 * What a deck would have to give up to reach a bracket — as CANDIDATES, never as choices.
 *
 * The distinction is the whole feature. A count rule is determined in CARDINALITY and
 * undetermined in IDENTITY: a deck holding four Game Changers must lose one to reach
 * bracket 3, and WHICH one is the player's call over four equally valid answers. Naming one
 * would dress a coin toss as a recommendation, so every candidate is listed with the count
 * that must come out of them.
 *
 * It is a CONSEQUENCE, not a recommendation: every candidate is a card the deck holds
 * against a rule the target states.
 *
 * A COMMANDER IS NEVER A CANDIDATE, on any rule. The commanders-are-cards rule has a
 * converse — they are cards you cannot remove — so a count whose excess sits on the
 * commander, or a combo whose every piece is a commander, cannot be cleared by removals at
 * all. That sets `blocked`, with the shortfall visible rather than stated: fewer candidates
 * than `removeCount`, or an empty per-combo candidate list.
 */

export type UpgradeItem =
  | {
      rule: "gameChangers" | "fastMana" | "massLandDenial" | "extraTurns";
      /** How many copies must leave — the excess over the target's limit. */
      removeCount: number;
      /** Every card the count could come from. No pick made. */
      candidates: CardRef[];
    }
  | {
      rule: "twoCardCombos";
      /**
       * One entry per combo; at least one piece of each has to go.
       *
       * `reason` is WHY this combo is on the list, because at Upgraded two different rules put
       * one there — a loop of extra turns, or a combo the deck's tutors can assemble — and a
       * surface explaining one with the other's sentence would be wrong about the deck.
       */
      combos: { combo: ComboRef; candidates: CardRef[]; reason: "forbidden" | "loop" | "assembled" }[];
    };

export type UpgradePath = {
  target: 1 | 2 | 3 | 4;
  /** Empty means the deck already satisfies the target. */
  items: UpgradeItem[];
  /** Some violation cannot be cleared by removals alone. */
  blocked: boolean;
};

export function upgradePath(profile: DeckProfile, target: 1 | 2 | 3 | 4): UpgradePath {
  const b = profile.brackets;
  const commanders = new Set(profile.commanderOracleIds);
  const cuttable = <T extends CardRef>(cards: readonly T[]) =>
    cards.filter((c) => !commanders.has(c.oracleId));

  const items: UpgradeItem[] = [];
  let blocked = false;

  const countRule = (
    rule: "gameChangers" | "fastMana" | "massLandDenial" | "extraTurns",
    held: readonly CardRef[],
    limit: number,
  ) => {
    const removeCount = held.length - limit;
    if (removeCount <= 0) return;
    const candidates = cuttable(held).map((c) => ({ oracleId: c.oracleId, name: c.name }));
    // Fewer cards than the count demands means the excess sits on a commander. The
    // shortfall is left VISIBLE in the item rather than replaced by a message: a reader
    // comparing `candidates.length` to `removeCount` can see exactly how short it is.
    if (candidates.length < removeCount) blocked = true;
    items.push({ rule, removeCount, candidates });
  };

  const fast = fastManaOf(profile);
  if (target >= 3) countRule("fastMana", fast, FAST_MANA_LIMIT[target as 3 | 4]);
  countRule("gameChangers", b.gameChangers, GAME_CHANGER_LIMIT[target]);
  countRule("massLandDenial", b.massLandDenial, 0);
  if (target <= 3) countRule("extraTurns", b.extraTurns, EXTRA_TURN_LIMIT);

  const combosToBreak = target <= 3 && COMBO_POLICY[target as 1 | 2 | 3] === "forbidden" ? b.twoCardCombos : [];
  if (combosToBreak.length > 0) {
    const combos = combosToBreak.map((combo) => {
      const candidates = cuttable(combo.cards);
      if (candidates.length === 0) blocked = true;
      return { combo, candidates, reason: "forbidden" as const };
    });
    items.push({ rule: "twoCardCombos", combos });
  }

  return { target, items, blocked };
}

/**
 * Locked, F6: what the PLAYER'S locks put out of reach. Pure over one candidate list and the
 * deck's lock set, which is a display read and never part of the stored profile (D5): a lock is
 * a choice the player can undo, so it is decided at the view, not baked into the reading.
 *
 * A target is unreachable when the UNLOCKED candidates are fewer than the count that must come
 * out. Exactly `removeCount` unlocked is still reachable; one fewer is not. A combo is the same
 * rule at a count of one: every cuttable piece locked.
 *
 * `blocked` stays distinct and is not repeated here: a list already shorter than the count is
 * short because of the commanders, which no unlock can fix, so it returns null.
 */
export function unreachable(
  candidates: readonly CardRef[],
  removeCount: number,
  locked: ReadonlySet<string>,
): { locked: number; total: number } | null {
  if (candidates.length < removeCount) return null;
  const n = candidates.filter((c) => locked.has(c.oracleId)).length;
  return candidates.length - n < removeCount ? { locked: n, total: candidates.length } : null;
}

/** Locked candidates last, every other order kept: they are listed and still count, never hidden. */
export function lockedLast<T extends CardRef>(candidates: readonly T[], locked: ReadonlySet<string>): T[] {
  return [
    ...candidates.filter((c) => !locked.has(c.oracleId)),
    ...candidates.filter((c) => locked.has(c.oracleId)),
  ];
}
