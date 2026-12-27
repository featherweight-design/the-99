/**
 * Cuts that undo an addition (Hugh's run 91a84985, 2026-12-26: a card that pays off instants and sorceries came in while all eight cuts were
 * instants and sorceries, each sound alone). Which additions work off a kind of card is read here from their own words, so a run with no such
 * addition asks the model nothing extra: weighing it on every run cost a quarter more. Pure.
 */
import { CLASH_CUTS_KEPT } from "./limits";

/** A kind as a payoff names it, in the plural or after "whenever" or "each": a reason may also call its own card "a cheap enchantment". */
const payoffOf = (one: string, many: string) => new RegExp(`\\b(?:${many})\\b|\\b(?:whenever|each|every|another)\\b[^.]*\\b(?:${one})\\b`, "i");
const KINDS = [
  { name: "instants and sorceries", worksOff: payoffOf("instant|sorcery", "instants|sorceries|instant (?:or|and) sorcery|magecraft"), is: (type: string) => /\b(?:Instant|Sorcery)\b/.test(type) },
  { name: "noncreature spells", worksOff: payoffOf("noncreature spell", "noncreature spells"), is: (type: string) => !/\b(?:Creature|Land)\b/.test(type) },
  { name: "artifacts", worksOff: payoffOf("artifact", "artifacts"), is: (type: string) => /\bArtifact\b/.test(type) },
  { name: "enchantments", worksOff: payoffOf("enchantment", "enchantments|constellation"), is: (type: string) => /\bEnchantment\b/.test(type) },
] as const;
/** An answer to a kind of card names it too, and works off none. */
const ANSWERS = /\b(?:destroy|exile|counter|return|remove)s? [^.]*?\b(?:instant|sorcery|artifact|enchantment|noncreature)s?\b(?:(?:,| or|, or| and) (?:instant|sorcery|artifact|enchantment|creature)s?\b)*/gi;

type Said = { card: string; words: string };

/** Each kind of card some addition works off, with those additions. */
export function kindsWorkedOff(adds: readonly Said[]): { kind: string; cards: string[] }[] {
  return KINDS.flatMap((k) => {
    const cards = adds.filter((a) => k.worksOff.test(a.words.replace(ANSWERS, ""))).map((a) => a.card);
    return cards.length > 0 ? [{ kind: k.name, cards }] : [];
  });
}

/** Whether more cuts are of a kind an addition works off than may go: the second look is asked to settle it. */
export function mayClash(adds: readonly Said[], cutTypes: readonly string[]): boolean {
  return kindsWorkedOff(adds).some(({ kind }) => cutTypes.filter(KINDS.find((k) => k.name === kind)!.is).length > CLASH_CUTS_KEPT);
}
