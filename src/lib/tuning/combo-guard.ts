import type { ComboPieceState } from "../synopsis/facts-extra";

/**
 * The combo rule Suggested changes v2 and Proposed cuts share (Hugh, 2026-12-24): a piece of a combo the deck already
 * assembles is never offered as a cut unless the player asks. A Kratos run offered Grafted Exoskeleton, a piece of three
 * of the deck's combos, because v2 was never told what the combos were. Pure.
 */

const COMBO = /\b(?:combos?|infinites?|(?:infinite )?loops?)\b/gi;
/** The only words allowed between a trigger and "combo". Anything else is its object: "cut lands to speed up the combo". */
const BETWEEN = "(?:(?:any|all|the|my|its|this|that|these|those|of|a|an|both|more|many|so|such|too|to|down|on|have|see|run|play|win|with|infinite|(?:two|three|2|3)-card|game-ending)\\s+)*$";
/** "no infinite combos", "fewer loops", "I don't like combos". Never "without breaking my combos", which asks for them to stay, nor
 *  "does nothing without the combo", which speaks of the deck's own. */
const FEWER = new RegExp(`\\b(?:no|fewer|less|without(?!\\s+(?:the|my|its|this|that|these|those)\\b)|avoid(?:ing)?|hates?|dislikes?|tired of|(?:don't|do not|doesn't|does not) (?:want|like|need|play|run))\\s+${BETWEEN}`, "i");
const TAKE_OUT = new RegExp(`\\b(?:cut(?:s|ting)?|remov(?:e|es|ing)|drop(?:s|ping)?|tak(?:e|ing) out|get(?:ting)? rid of|swap(?:s|ping)?(?: out)?|replac(?:e|es|ing))\\s+${BETWEEN}`, "i");
const STAYS = /\b(?:not|never|no|don't|doesn't|can't|cannot|shouldn't|won't|wouldn't|avoid|without|keep|keeping)\b.{0,40}$/i;
/** Words before a FEWER phrase that turn it round or make it a remark: "I don't want fewer", "cards that don't need the", "there is no". */
const NOT_ASKED = /(?:\b(?:don't|do not|not|never) (?:want|need|like)|\b(?:that|which|who)|\bthere(?:'s| is| are)|\b(?:deck|list|it) has)\s*$/i;
/** "take the combo out", "combo-free". */
const AFTER_OUT = /^\s*(?:pieces?\s+)?out\b/i;

/**
 * Whether the player's own words ask for fewer combos, or for one to go. Read narrowly: a miss keeps a combo the player
 * could still cut by hand or by name, while a false match offers up one they asked to keep. A card asked out by NAME is
 * `swappedOutByRequest`'s.
 */
export function asksFewerCombos(words: string | null): boolean {
  const text = (words ?? "").replace(/[\u2018\u2019]/g, "'");
  return [...text.matchAll(COMBO)].some((m) => {
    const before = text.slice(0, m.index).split(/[.!?;\n]/).at(-1)!;
    // "No combo pieces cut": the pieces are what is spoken of, not the combos.
    const after = text.slice(m.index + m[0].length);
    if (/^-free\b/i.test(after)) return true;
    if (/\btak(?:e|ing)\s+(?:\w+\s+){0,2}$/i.test(before) && AFTER_OUT.test(after)) return !STAYS.test(before);
    if (FEWER.test(before)) return !NOT_ASKED.test(before.replace(FEWER, "")) && !/^\s*(?:combos?\s+)?(?:pieces?|cards?)\b/i.test(after);
    return TAKE_OUT.test(before) && !STAYS.test(before.replace(TAKE_OUT, ""));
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
