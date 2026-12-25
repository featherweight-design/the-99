import type { ComboFact, ComboPieceState } from "../synopsis/facts-extra";

/** The deck's assembled combos as both tuning tools carry them. `pieces` covers every held piece, `list` only the leading combos. */
export type DeckCombos = { list: ComboFact[]; pieces: ReadonlyMap<string, ComboPieceState> };

/** One combo as both tuning prompts list it. */
export const comboLine = (c: ComboFact): string =>
  `- ${c.pieces.join(" + ")} -> ${c.produces.join(", ")}${c.manaNeeded === null ? "" : `, mana needed ${c.manaNeeded}`}${c.usesCommander ? ", uses the commander" : ""}`;
