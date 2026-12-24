import type { ComboPieceState } from "../synopsis/facts-extra";

/**
 * The combo rule Suggested changes v2 and Proposed cuts share (Hugh, 2026-12-24): a piece of a combo the deck already
 * assembles is never offered as a cut unless the player asks. A Kratos run offered Grafted Exoskeleton, a piece of three
 * of the deck's combos, because v2 was never told what the combos were. Pure.
 */

const COMBO = /\b(?:combos?|infinites?|(?:infinite )?loops?)\b/gi;
/** "no infinite combos", "fewer loops", "I don't like combos". Never "without breaking my combos", which asks for them to stay. */
const FEWER = /(?:\b(?:no|fewer|less|avoid(?:ing)?|hates?|dislikes?|tired of|(?:don't|do not|doesn't) (?:want|like|need|play|run))\b[^,]{0,30}|\bwithout (?:any |the |an? )?(?:\w+ )?)$/i;
const TAKE_OUT = /\b(?:cut(?:s|ting)?|remov(?:e|es|ing)|drop(?:s|ping)?|tak(?:e|ing) out|get(?:ting)? rid of|swap(?:s|ping)?(?: out)?|replac(?:e|es|ing))\b[^,]{0,30}$/i;
const STAYS = /\b(?:not|never|don't|keep|keeping)\b[^,]{0,30}$/i;
/** "without breaking my combos": a verb after "without" means the combos stay. */
const WITHOUT_DOING = /\bwithout (?:\w+ing)\b[^,]{0,30}$/i;

/** Whether the player's own words ask for fewer combos, or for one to go. A card asked out by NAME is `swappedOutByRequest`'s. */
export function asksFewerCombos(words: string | null): boolean {
  const text = (words ?? "").replace(/[\u2018\u2019]/g, "'");
  return [...text.matchAll(COMBO)].some((m) => {
    const before = text.slice(0, m.index).split(/[.!?;\n]/).at(-1)!;
    if (WITHOUT_DOING.test(before)) return false;
    return FEWER.test(before) || (TAKE_OUT.test(before) && !STAYS.test(before.replace(TAKE_OUT, "")));
  });
}

type Candidate = { oracleId: string; typeLine: string };

/**
 * The cards never to be cut because each is a piece of an assembled combo, by oracle id. `candidates` are the cards the run
 * could otherwise cut, and `needed` the most cuts it asks for: when the cards outside the combos cannot fill that, none is
 * protected, since a list the rule would empty helps nobody (the prompt still says to cut a piece last). A basic land is
 * never protected. `exempt`: cards the player asked out by name.
 */
export function protectedCombo(input: {
  pieces: ReadonlyMap<string, ComboPieceState> | null;
  candidates: readonly Candidate[];
  needed: number;
  /** The player asked for fewer combos, in this run or in what the deck is for, or for a lower bracket. */
  fewerCombos: boolean;
  exempt?: ReadonlySet<string>;
}): string[] {
  const { pieces, candidates, needed, fewerCombos, exempt } = input;
  if (!pieces || fewerCombos) return [];
  const held = candidates.filter((c) => pieces.get(c.oracleId) === "assembled" && !exempt?.has(c.oracleId) && !/\bbasic\b/i.test(c.typeLine));
  return candidates.length - held.length >= needed ? held.map((c) => c.oracleId) : [];
}
