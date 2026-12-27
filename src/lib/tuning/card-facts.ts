// What a suggestion may say about a card's rules (Suggested changes v2, run 77d6f29a: Vengeful Ancestor called "a hasty flyer"
// when it has Flying and Goad). Two halves: the one-line rules text the prompt lists beside a card, and the check that a reason
// never names an evergreen keyword the card does not have. Pure.

import { escapeRegExp } from "./quote-match";

/**
 * A card's rules text as every tuning prompt lists it: whole, on one line, reminder text and both faces included. It was cut
 * near 160 characters with its reminder text stripped until prompt v19, which hid the end of a long card's text and
 * what an uncommon keyword does. Null for a card with no text (a vanilla creature, a
 * basic land), so its line carries nothing.
 */
export function rulesText(oracleText: string | null | undefined): string | null {
  const flat = (oracleText ?? "")
    .replace(/\s*\n\/\/\n\s*/g, " // ")
    .replace(/\s*\n\s*/g, " / ")
    .replace(/\s+/g, " ")
    .trim();
  return flat === "" || flat === "//" ? null : flat;
}

/** `{ text }` for a card with listed rules text, else nothing: spread into a candidate so a card with none carries no key. */
export const listedText = (oracleText: string | null | undefined): { text?: string } => {
  const text = rulesText(oracleText);
  return text === null ? {} : { text };
};

/** A deck card that may give the suggested card a keyword: the commander always, another only where the reason names it. */
export type KeywordGiver = { name: string; text?: string; commander: boolean };

/** The facts a card line is checked against. Absent text means the row carries none: nothing can be called wrong. */
export type CardFacts = { keywords?: readonly string[]; oracleText?: string | null };

/**
 * Each keyword with the words a rationale uses for it. `ambiguous` words are also ordinary verbs or nouns ("reach for",
 * "a flash of", "toward"), so they count only after a word that says a card has or gives the ability.
 */
const KEYWORDS: { keyword: string; words: string; ambiguous?: true }[] = [
  { keyword: "haste", words: "haste|hasty" },
  { keyword: "flying", words: "flying|flyer" },
  { keyword: "trample", words: "trample|tramples" },
  { keyword: "lifelink", words: "lifelink" },
  { keyword: "deathtouch", words: "deathtouch" },
  { keyword: "vigilance", words: "vigilance|vigilant" },
  { keyword: "menace", words: "menace" },
  { keyword: "first strike", words: "first strike" },
  { keyword: "double strike", words: "double strike" },
  { keyword: "indestructible", words: "indestructible" },
  { keyword: "hexproof", words: "hexproof" },
  { keyword: "ward", words: "ward", ambiguous: true },
  { keyword: "flash", words: "flash", ambiguous: true },
  { keyword: "reach", words: "reach", ambiguous: true },
];

const HAS = String.raw`(?:has|have|with|gains?|gives?|grants?)\s+`;
/** A keyword before a plural noun names OTHER cards ("other lifelink creatures"). */
const OTHERS = /^\s+(?:creatures?|permanents?|cards?|spells?|sources?|decks?)\b/i;
/** "no"/"without" before a keyword denies it, and a denial states a fact rather than inventing one. */
const DENIED = /\b(?:no|not|without|lacks?|lacking|never|isn't|doesn't|don't)\s+(?:\w+\s+)?$/i;

/**
 * The first evergreen keyword `text` says the card has that the card's keywords and rules text do not hold, or null. A
 * keyword a card only GRANTS ("creatures you control have haste") is in its text, so it passes. A card with no facts
 * read (`keywords` and `oracleText` both absent) is never judged. `deck`: a keyword the commander gives creatures, or a deck
 * card the text names gives, is true of the card in this deck ("with Kratos's haste it taps at once").
 */
export function unsupportedKeyword(text: string, card: CardFacts, deck: readonly KeywordGiver[] = []): string | null {
  if (card.oracleText === undefined && card.keywords === undefined) return null;
  const held = `${(card.keywords ?? []).join(" ")} ${card.oracleText ?? ""}`.toLowerCase();
  // Double strike is first strike too (rule 702.4): a card with it may be said to have both.
  const implied = held.includes("double strike") ? `${held} first strike` : held;
  for (const { keyword, words, ambiguous } of KEYWORDS) {
    if (new RegExp(String.raw`\b(?:${words}|${keyword})\b`).test(implied)) continue;
    if (deck.some((c) => gives(c, `${words}|${keyword}`, text))) continue;
    for (const m of text.matchAll(new RegExp(String.raw`${ambiguous ? HAS : ""}\b(?:${words})\b`, "gi"))) {
      if (OTHERS.test(text.slice(m.index + m[0].length))) continue;
      if (DENIED.test(text.slice(0, m.index))) continue;
      return keyword;
    }
  }
  return null;
}

/** Whether a deck card's text gives creatures the keyword, and the reason may lean on it. Opponents' creatures do not count. */
function gives(giver: KeywordGiver, words: string, text: string): boolean {
  const granted = (subject: string) => new RegExp(String.raw`\b${subject}\s+(?:have|has|gains?|gets?)\b[^./]*\b(?:${words})\b`, "i").test(giver.text ?? "");
  if (giver.commander && granted(String.raw`creatures(?: you control)?`)) return true;
  const names = [giver.name, giver.name.split(" // ")[0], giver.name.split(", ")[0]];
  return granted(String.raw`(?:creatures?|you control|it)`) && names.some((n) => new RegExp(String.raw`(?<!\w)${escapeRegExp(n)}(?!\w)`).test(text));
}

/** A trigger or effect that damages or drains whichever player it finds, the card's own controller included. */
const HITS_ANYONE = [
  /\b(?:whenever|when|if) (?:a|any) player\b(?! other than)[^/]*?(?:\bdamage\b[^./]*\bto (?:them|that player)\b|\b(?:that player|they) loses?\b)/i,
  /\bat the beginning of each player's\b[^/]*?(?:\bdamage\b[^./]*\bto (?:them|that player)\b|\b(?:that player|they) loses?\b)/i,
  /\bdamage\b[^./]*\bto each (?:creature and each )?player\b/i,
  /\beach player loses\b/i,
];
/** Words that already tell the player it reaches them. */
const SAYS_SO = /\b(?:you too|yourself|(?:each|every|any|all) players?|a player|every(?:one|body)|any(?:one|body)|both sides|symmetrical(?:ly)?|(?:includ\w+|hits?|hurts?|damages?|costs?|affects?|against|punish\w*) you)\b/i;
export const HITS_YOU = "It can hit you too.";

/**
 * An addition's reason that says a card punishes opponents when its text punishes any player, with the rest of the truth added (Hugh's
 * Kratos runs: Scytheclaw Raptor was "dealing 4 damage to them" with eight instants in the deck, and the second look let it by). Its
 * last sentences give way when the whole would pass `max`; a reason of one long sentence is left as it is.
 */
export function withOwnHit(reason: string, oracleText: string | null | undefined, max: number): string {
  const text = rulesText(oracleText);
  if (text === null || !/\bopponents?\b/i.test(reason) || SAYS_SO.test(reason) || !HITS_ANYONE.some((r) => r.test(text))) return reason;
  const room = max - HITS_YOU.length - 1;
  const ends = [...reason.matchAll(/[.!?](?=\s|$)/g)].filter((m) => m.index < room);
  const whole = reason.length <= room ? reason : ends.length > 0 ? reason.slice(0, ends.at(-1)!.index + 1) : null;
  return whole === null ? reason : `${/[.!?]$/.test(whole) ? whole : `${whole}.`} ${HITS_YOU}`;
}
