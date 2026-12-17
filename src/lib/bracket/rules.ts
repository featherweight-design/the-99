import { COMBO_DETECTION } from "../spellbook/combo-features";
import { EXTRA_TURN_DETECTION, MLD_DETECTION, TUTOR_DETECTION } from "./oracle-rules";
import type { Bracket } from "./types";

/**
 * WotC's Commander Brackets, transcribed. One module so a verdict consumer imports one
 * thing, while every detection string stays beside the classifier that earned it.
 *
 * REPORT, NEVER WEIGHT. Nothing here scores; the limits decide which brackets a deck is
 * PERMITTED, and the deck's own declaration is a separate field that is never corrected.
 */

/**
 * The Game Changer allowance per bracket (Dec 14, 2026): none at Exhibition and Battlecruiser,
 * three at Clash, six at High-Power. Unlimited has none.
 */
export const GAME_CHANGER_LIMIT: Record<1 | 2 | 3 | 4, number> = {
  1: 0,
  2: 0,
  3: 3,
  4: 6,
};

/**
 * Permanent Fast Mana, the one Game Changer category with a limit of its own (Dec 14, 2026):
 * none at Clash, three at High-Power. Exhibition and Battlecruiser allow no Game Changers at
 * all, so the figure never decides them. Which cards count is Scryfall's
 * `game_changer_category: "fastmana"` (`cards.game_changer_category`), never a list kept here.
 */
export const FAST_MANA_LIMIT: Record<3 | 4, number> = { 3: 0, 4: 3 };

/** Mass land denial is out at every bracket below Unlimited, High-Power included since Dec 14, 2026. */
export const MASS_LAND_DENIAL_LIMIT = 0;

/**
 * One extra-turn card at Exhibition, Battlecruiser and Clash alike (Dec 14, 2026). Counted card by
 * card; High-Power and Unlimited have no limit. A measured LOOP (a combo Spellbook records as
 * producing infinite turns) is a two-card combo, which is out below High-Power on its own.
 */
export const EXTRA_TURN_LIMIT = 1;

/**
 * Two-card combos (a loop, a lock or a win, as Commander Spellbook records them) are out at
 * Exhibition, Battlecruiser and Clash, and allowed from High-Power up (Dec 14, 2026). The 3-vs-4
 * boundary no longer asks whether the deck can ASSEMBLE the combo; the September 2026 lean that
 * resolved it (`comboLandsEarly`) no longer decides a bracket.
 */
export const COMBO_POLICY = { 1: "forbidden", 2: "forbidden", 3: "forbidden" } as const;

/**
 * §6.5 provenance, re-exported so verdict consumers import one module. The definitions live
 * beside the classifiers and are re-measured whenever a classifier changes.
 */
export { COMBO_DETECTION, EXTRA_TURN_DETECTION, MLD_DETECTION, TUTOR_DETECTION };

/**
 * A stored `declared_bracket` column, validated into a `Bracket`.
 *
 * The check constraint makes a bad WRITE loud; this makes a bad READ impossible, on a column
 * an older row could already carry anything in. It lives here rather than in the profile
 * loader because the declaration is handed to `slotDeck` at the draw — so whoever reads the
 * column is whoever needs this, and the alternative is each caller writing its own cast.
 */
export function bracketOf(value: number | null): Bracket | null {
  return value !== null && value >= 1 && value <= 5 ? (value as Bracket) : null;
}

/**
 * Which brackets' limits a deck's counts break. The ONE statement of the rules above as
 * arithmetic, which `slotDeck`, `bracketDelta` and Help me choose's filter all call.
 *
 * `fastMana` counts cards that are also in `gameChangers`: a Mana Vault is one Game Changer and
 * one fast mana card at once. `loops` is kept for callers that report it; a loop is a combo and
 * already breaks the low brackets through `combos`.
 */
export function violationsFor(counts: {
  gameChangers: number;
  fastMana: number;
  massLandDenial: number;
  extraTurns: number;
  combos: number;
  loops: number;
}): { violatesB1: boolean; violatesB2: boolean; violatesB3: boolean; violatesB4: boolean } {
  const { gameChangers, fastMana, massLandDenial, extraTurns, combos } = counts;
  const low = (b: 1 | 2 | 3) => gameChangers > GAME_CHANGER_LIMIT[b] || massLandDenial > MASS_LAND_DENIAL_LIMIT
    || extraTurns > EXTRA_TURN_LIMIT || combos > 0;
  return {
    violatesB1: low(1),
    violatesB2: low(2),
    violatesB3: low(3) || fastMana > FAST_MANA_LIMIT[3],
    violatesB4: gameChangers > GAME_CHANGER_LIMIT[4] || fastMana > FAST_MANA_LIMIT[4] || massLandDenial > MASS_LAND_DENIAL_LIMIT,
  };
}

/**
 * The permitted range: the lowest bracket whose limits hold, widened where the rules make the
 * answer a matter of intent. `[1, 2]` and `[4, 5]` are ranges because Exhibition and Unlimited
 * are statements of how a deck is played, which only the player can make; two decks with
 * identical contents can sit either side. A deck past High-Power's limits is Unlimited alone.
 */
export function permitsFor(input: {
  violatesB1: boolean;
  violatesB2: boolean;
  violatesB3: boolean;
  violatesB4: boolean;
}): Bracket[] {
  if (!input.violatesB1) return [1, 2];
  if (!input.violatesB2) return [2];
  if (!input.violatesB3) return [3];
  if (!input.violatesB4) return [4, 5];
  return [5];
}

/**
 * Can this deck ASSEMBLE a combo, rather than draw into it? No longer a bracket question
 * (Dec 14, 2026); still what the upgrade path and Tuning read to say which cut breaks a combo.
 *
 * True when the deck's tutors cover EVERY piece of at least one assembled combo — one tutor
 * that finds both halves, or two that each find a different one. A tutor reaching one half of
 * a two-card combo leaves the other to chance, which is the deck the boundary calls a 3.
 *
 * **This is not an invented threshold, and the distinction matters** (§2.4a): the number of
 * pieces that must be covered is the COMBO's, not ours. "More than N tutors" would be a
 * figure we chose and would have to defend — and it is precisely the clause WotC deleted in
 * October 2025, having found that not all tutors are created equal.
 *
 * A piece in the command zone counts as covered without being tutored: `usesCommander` means
 * it is available every game by the format's own rules, so requiring a tutor for it would
 * make a commander combo harder to detect than an identical one in the 99.
 */
export function comboLandsEarly(
  combos: readonly {
    variantId: string;
    cards: readonly { oracleId: string }[];
  }[],
  reaches: readonly { combo: { variantId: string }; piece: { oracleId: string } }[],
  commanderOracleIds: readonly string[],
): boolean {
  const inCommandZone = new Set(commanderOracleIds);
  return combos.some((combo) => {
    const reached = new Set(
      reaches.filter((r) => r.combo.variantId === combo.variantId).map((r) => r.piece.oracleId),
    );
    // A piece is covered when a tutor finds it OR it sits in the command zone, where it is
    // available every game by the format's own rules.
    //
    // COUNTED PER PIECE, not deducted once from the total. `buildDeckProfile` skips a reach
    // for EVERY commander piece, so a partner deck whose combo is its two commanders has two
    // uncoverable pieces — subtracting a flat one would leave it needing a tutor for a combo
    // that assembles in the command zone every single game.
    return combo.cards.every(
      (c) => reached.has(c.oracleId) || inCommandZone.has(c.oracleId),
    );
  });
}
