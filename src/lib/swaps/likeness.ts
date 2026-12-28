/**
 * How alike two cards' rules text is, 0 to 1: what tells a real stand-in from a card that merely shares a job.
 * A job label is broad (Craterhoof Behemoth and Centaur Chieftain both pump and grant haste); the words are not.
 *
 * Each card is the set of words and word pairs on its front face, reminder text and its own name set aside. A term
 * weighs what its rarest word does across the catalog (`word-counts.generated.ts`), so `target creature` counts for
 * little and `extra turn` for a lot, and the figure is the cosine of the two sets. Pure, and never drawn: it orders
 * the sheet and decides what it calls a close match.
 */
import { frontFaceOracle } from "../recs/faces";
import { CATALOG_CARDS, WORD_COUNTS } from "./word-counts.generated";

export type RulesText = { name: string; oracleText: string | null };

const SELF = /\bthis (?:creature|artifact|enchantment|land|aura|equipment|vehicle|spell|card)\b/g;

/** The words of a card's front face, in order: its own name and `this creature` both read as `~`. */
export function rulesWords(card: RulesText): string[] {
  const name = card.name.split(" // ")[0].toLowerCase();
  const text = frontFaceOracle(card.oracleText).toLowerCase().replaceAll(name, "~").replace(/\([^)]*\)/g, "").replace(SELF, "~");
  return text.match(/\{[^}]+\}|[a-z0-9'+\-/~−]+/g) ?? [];
}

const counts = new Map<string, number>(Object.entries(WORD_COUNTS));
/** A word the catalog barely prints, or had not printed when the counts were taken, is as rare as a word gets. */
const wordWeight = (word: string) => Math.log(CATALOG_CARDS / (1 + (counts.get(word) ?? 1)));

/** Every term with its squared weight, and the length of the whole. */
export type Terms = { weights: Map<string, number>; length: number };

export function rulesTerms(card: RulesText): Terms {
  const words = rulesWords(card);
  const weights = new Map<string, number>();
  words.forEach((word, i) => {
    const w = wordWeight(word);
    weights.set(word, w * w);
    if (i === 0) return;
    const pair = Math.max(w, wordWeight(words[i - 1]));
    weights.set(`${words[i - 1]} ${word}`, pair * pair);
  });
  let sum = 0;
  for (const w of weights.values()) sum += w;
  return { weights, length: Math.sqrt(sum) };
}

export function likeness(a: Terms, b: Terms): number {
  if (a.length === 0 || b.length === 0) return 0;
  const [small, large] = a.weights.size <= b.weights.size ? [a, b] : [b, a];
  let both = 0;
  for (const [term, w] of small.weights) if (large.weights.has(term)) both += w;
  return both / (a.length * b.length);
}
