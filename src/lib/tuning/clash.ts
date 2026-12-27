/**
 * Cuts that undo an addition (Hugh's run 91a84985, 2026-12-26: a card that pays off instants and sorceries came in while all eight cuts were
 * instants and sorceries, each sound alone). Which additions work off a kind of card is read here from their own words, so a run with no such
 * addition asks the model nothing extra: weighing it on every run cost a quarter more. Pure.
 */
import { CLASH_CUTS_KEPT } from "./limits";

/** A kind as a payoff names it: what happens when you cast or make one, or how many you have. A card that only answers the kind, or a
 *  reason that calls its own card "a cheap enchantment", works off none. */
const payoffOf = (one: string, many: string) => new RegExp([
  String.raw`\b(?:whenever|when|each time|every time) (?:you|a player)\b[^.,]*\b(?:${one}|${many})\b`,
  String.raw`\bwhenever (?:an?|another|one or more) (?:\w+ ){0,2}(?:${one}|${many})\b[^.,]*\b(?:you control|your control)\b`,
  String.raw`\b(?:for each|for every|number of) (?:other )?(?:${one}|${many})\b(?![^.]*\bopponents? controls?\b)`,
  String.raw`\b(?:each|every) (?:${one})(?: or \w+)?(?: spell)? (?:you|cast)\b`,
  String.raw`\b(?:many|your(?: other)?|affinity for) (?:cheap )?(?:${many})\b`,
  String.raw`\b(?:${one}|${many})(?: (?:and|or) \w+)? spells you cast\b`,
].join("|"), "i");
const KINDS = [
  { name: "instants and sorceries", worksOff: payoffOf("instant(?! speed)|sorcery(?! speed)|magecraft", "instants|sorceries"), is: (type: string) => /\b(?:Instant|Sorcery)\b/.test(type) },
  { name: "artifacts", worksOff: payoffOf("artifact", "artifacts"), is: (type: string) => /\bArtifact\b/.test(type) },
  { name: "enchantments", worksOff: payoffOf("enchantment", "enchantments"), is: (type: string) => /\bEnchantment\b/.test(type) },
] as const;

/** How many of `cuts` cuts may be of a kind an addition works off: three, or a third of a long list. */
export const clashCap = (cuts: number): number => Math.max(CLASH_CUTS_KEPT, Math.floor(cuts / 3));

type Said = { card: string; words: string };

/** Each kind of card some addition works off, with those additions. */
export function kindsWorkedOff(adds: readonly Said[]): { kind: string; cards: string[] }[] {
  return KINDS.flatMap((k) => {
    const cards = adds.filter((a) => k.worksOff.test(a.words)).map((a) => a.card);
    return cards.length > 0 ? [{ kind: k.name, cards }] : [];
  });
}

/** Whether more cuts are of a kind an addition works off than may go: the second look is asked to settle it. */
export function mayClash(adds: readonly Said[], cutTypes: readonly string[]): boolean {
  return kindsWorkedOff(adds).some(({ kind }) => cutTypes.filter(KINDS.find((k) => k.name === kind)!.is).length > clashCap(cutTypes.length));
}
