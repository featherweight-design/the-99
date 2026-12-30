/**
 * What the stack guide needs to know about a card picked from search. Pure, and read from the card's own text, so nothing
 * is guessed: `counters` decides whether the guide asks "Did it counter anything?" once it resolves. A miss would skip a
 * question that matters and a false hit asks one that doesn't, so the pattern leans towards asking.
 */
export type StackCard = { name: string; art: string | null; counters: boolean; permanent: boolean; splitSecond: boolean };

/** The keyword as Scryfall lists it on a card. */
export const SPLIT_SECOND = "Split second";

/** "Counter target spell", "counter it unless": the verb, never a +1/+1 counter. */
const COUNTERS = /(?<!\+\d\/[+-]\d |-\d\/-\d )\bcounter (?:target|that|it|all|each|up to|any|the|those|one|a spell|a noncreature)\b/i;
export const countersSomething = (text: string | null): boolean => COUNTERS.test(text ?? "");
export const isPermanent = (typeLine: string): boolean => !/\b(?:Instant|Sorcery)\b/.test(typeLine.split(" // ")[0]);

/** A permanent spell only puts the card onto the battlefield: a counterspell on it is its ability or trigger. */
export const countersAs = (card: StackCard, kind: "spell" | "ability" | "trigger"): boolean => card.counters && !(kind === "spell" && card.permanent);
