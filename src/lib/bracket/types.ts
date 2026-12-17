import type { Bracket, CardRef, ComboRef, DetectionCoverage, FlaggedCardRef } from "../profile/types";

export type { Bracket, CardRef, ComboRef, DetectionCoverage, FlaggedCardRef };

/**
 * The four things the bracket system quantifies. Tutors are deliberately NOT here: the
 * profile reports them as a fact and no bracket rule counts them.
 */
export type RuleId = "gameChangers" | "fastMana" | "massLandDenial" | "extraTurns" | "twoCardCombos";

export type Violation = {
  rule: RuleId;
  bracket: 1 | 2 | 3 | 4;
  /** Receipts, never a count alone — a figure the reader cannot check is an assertion. */
  cards: CardRef[];
  /** When the RECEIPT is a combo: the twoCardCombos rule, and the B3 looping-extra-turns
   *  clause, where the combo IS the evidence the bracket fell. */
  combos?: ComboRef[];
  have: number;
  /** 0 where the bracket forbids the thing outright. */
  limit: number;
};

export type BracketLimitReport = {
  bracket: 1 | 2 | 3 | 4;
  gameChangers: { have: number; limit: number; violated: boolean; cards: CardRef[] };
  /** The Permanent Fast Mana Game Changers among them (Dec 14, 2026): 0 at Clash, up to 3 at High-Power. Null below
   *  Clash, where no Game Changer is allowed at all. */
  fastMana: { have: number; limit: number; violated: boolean; cards: CardRef[] } | null;
  massLandDenial: { have: number; violated: boolean; cards: FlaggedCardRef[] };
  extraTurns:
    | { counted: true; have: number; violated: boolean; cards: FlaggedCardRef[] }
    | {
        /** B2 and B3 do not count extra turns. The figure is REPORTED with no verdict
         *  attached, and only a measured loop violates. */
        counted: false;
        have: number;
        cards: FlaggedCardRef[];
        /** An assembled combo producing infinite turns — Spellbook's own data, and the
         *  receipt. The self-recurring single card is NOT detected, and the detection copy
         *  says so rather than letting the absence read as a clean deck. */
        loopCombos: ComboRef[];
        violated: boolean;
      };
  twoCardCombos:
    | { policy: "forbidden"; have: number; violated: boolean; combos: ComboRef[] }
    /** B3 permits an early-game combo and not a late one, and LATENESS IS NOT COMPUTABLE
     *  from anything stored. So this widens the permitted range and never violates. */
    | { policy: "earlyGameOnly"; have: number; combos: ComboRef[] }
    /** High-Power allows them (Dec 14, 2026). */
    | { policy: "allowed"; have: number; combos: ComboRef[] };
};

export type BracketLean = {
  likely: 3 | 4;
  /** `reachable` — the deck's tutors cover EVERY piece of a combo (a commander piece counts,
   *  being in the zone every game), so it slotted at 4. `drawOnly` — they do not, so it
   *  stayed at 3 and the combo has to be drawn into. */
  reason: "reachable" | "drawOnly";
  /**
   * WHICH combo decided it. A deck can hold several and the reasoning modal draws exactly one,
   * so without this a consumer has no rule for choosing and would pick by array order — which
   * is the order the combo join returned, not the order anything reasoned in.
   *
   * Null when the lean is `drawOnly`: nothing was assembled, so no combo decided anything.
   */
  decidedBy: ComboRef | null;
  /**
   * Every card behind the lean, so a reader who disagrees can see what it read — keyed BY THE
   * PIECE each tutor can find, because that is the question the modal asks of each half of a
   * combo ("what finds this one?"). A flat tutor list per combo cannot answer it, and the
   * association is not re-derived: `ComboReach.reaches` already carries `{ tutor, combo, piece }`
   * and the previous shape discarded `piece` while deduping.
   */
  receipts: { combo: ComboRef; pieces: { piece: CardRef; tutors: CardRef[] }[] }[];
};

/** Facts the system reports and refuses to score. */
export type UnquantifiedFacts = { extraTurns: FlaggedCardRef[] };

export type BracketVerdict = {
  /** `[1,2] | [2] | [3] | [4] | [4,5]`. A range ONLY where the rules hand the question to
   *  the player — 1-vs-2 and 4-vs-5 are statements of intent. The 3-vs-4 boundary is a
   *  question about the deck and resolves (`comboLandsEarly`); ruled 2026-09-20. */
  permits: Bracket[];
  declared: Bracket | null;
  /** Drift is its own finding: a declaration outside the permitted range is reported, and
   *  the declaration is never corrected, overridden or inferred. */
  declaredOutsidePermits: boolean;
  /** Why the combo boundary landed where it did. Drawn when a combo is present and the
   *  countable rules did not already decide the bracket — the one verdict here that moved on
   *  a judgement rather than a count, which is why §2.2 demands its cards. */
  lean: BracketLean | null;
  limits: Record<"bracket1" | "bracket2" | "bracket3" | "bracket4", BracketLimitReport>;
  violations: Violation[];
  unquantified: UnquantifiedFacts;
  detection: DetectionCoverage;
};
