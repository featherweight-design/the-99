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

/** A deck card that may give the suggested card a keyword, by its listed rules text (`rulesText`). */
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
/** A keyword before one of these names OTHER cards ("other lifelink creatures"). "A hasty threat" is the card itself, so those count in the plural only. */
const OTHERS = /^(?:\s+|-)(?:(?:and|or)\s+\w+\s+)?(?:creatures?|permanents?|cards?|spells?|sources?|decks?|commanders?|blockers|attackers|tokens|threats|bodies|targets)\b/i;
/** The ability itself is the subject: "indestructible does not save the target". */
const ITS_LIMIT = /^\s+(?:(?:does|do|is|will|can|would)\s+not|cannot|(?:does|do|is|wo|ca|would)n['’]t)\b/i;
/** "Your flying dragons": the player's other cards. */
const YOURS = /\b(?:your|their|other|opposing|enemy)\s+$/i;
const PLURAL = /^\s+(?!is\b|has\b|gives\b|makes\b)\w+s\b/i;
const KEYWORD = KEYWORDS.map((k) => `${k.words}|${k.keyword}`).join("|");
/** The keywords already named in a list that ends in this one: "flying, haste or ". */
const LISTED = String.raw`(?:(?:${KEYWORD})(?:,\s*(?:(?:or|nor|and)\s+)?|\s+(?:or|nor|and)\s+))*$`;
/** Words before a keyword that put it on another card: "around hexproof", "to a flyer", "your dragons have flying", "any opposing creature with". */
const ELSEWHERE = new RegExp(
  String.raw`\b(?:(?:around|past|against|to an?|on an? (?:\w+ )?(?:creature|commander|body) with)|(?:your|their|other|opposing|enemy)\s+(?:(?!it\b|this\b|so\b|and\b)[\w-]+\s+){1,4}?(?:have|has|with|bring|carry))\s+${LISTED}`, "i",
);
/**
 * A keyword denied or wished for, across a list of them ("no flying, haste or trample", "you want flying or haste"), invents nothing. Only the
 * list is read past: "it never sits idle, since it has double strike" denies nothing.
 */
const DENIED = new RegExp(
  String.raw`\b(?:no|not(?! only)|without|lacks?|lacking|never|neither|(?:is|does|do|ca)n['’]t|cannot|needs?|wants?|misses|anything)\s+(?:(?!with\b|has\b|and\b|but\b|it\b|gives\b)\w+\s+){0,2}?${LISTED}`, "i",
);

/**
 * The first evergreen keyword `text` says the card has that the card's keywords and rules text do not hold, or null. A
 * keyword a card only GRANTS ("creatures you control have haste") is in its text, so it passes. A card with no facts
 * read (`keywords` and `oracleText` both absent) is never judged. `deck`: a keyword the commander gives creatures, or a deck
 * card `said` names gives, may be true of the card in this deck ("with Kratos's haste it taps at once"), and one a named deck card has itself
 * may be about that card ("Kratos has double strike, so ..."). `said` is the text itself, or the
 * full reason beside a short one with no room for the name.
 */
export function unsupportedKeyword(text: string, card: CardFacts, deck: readonly KeywordGiver[] = [], said: string = text): string | null {
  if (card.oracleText === undefined && card.keywords === undefined) return null;
  const held = `${(card.keywords ?? []).join(" ")} ${card.oracleText ?? ""}`.toLowerCase();
  // Double strike is first strike too (rule 702.4): a card with it may be said to have both.
  const implied = held.includes("double strike") ? `${held} first strike` : held;
  for (const { keyword, words, ambiguous } of KEYWORDS) {
    if (new RegExp(String.raw`\b(?:${words}|${keyword})\b`).test(implied)) continue;
    if (deck.some((c) => gives(c, `${words}|${keyword}`, said))) continue;
    for (const m of text.matchAll(new RegExp(String.raw`${ambiguous ? HAS : ""}\b(?:${words})\b`, "gi"))) {
      const after = text.slice(m.index + m[0].length);
      if (OTHERS.test(after) || ITS_LIMIT.test(after)) continue;
      // Up to the keyword itself: an ambiguous one is matched with the "has" or "with" in front of it.
      const before = text.slice(0, m.index + (ambiguous ? m[0].search(/\S+$/) : 0));
      if (DENIED.test(before) || ELSEWHERE.test(before) || (YOURS.test(before) && PLURAL.test(after))) continue;
      // Named beside the keyword, or anywhere in the full reason a short one leans on.
      const beside = said.includes(text) ? sentenceAt(text, m.index) : said;
      if (deck.some((c) => names(c, beside) && new RegExp(String.raw`\b(?:${words}|${keyword})\b`, "i").test(c.text ?? ""))) continue;
      return keyword;
    }
  }
  return null;
}

/** The words between "have" and the keyword: a stat bonus ("+1/+1") holds the one slash that does not end the line. */
const GRANT_GAP = String.raw`(?:[+-][\dX]+\/[+-][\dX]+|[^./])*?`;
/** "Creatures you control", "all creatures": nothing before it that picks out some of them ("Dragon creatures", "attacking creatures"). */
const EVERY_CREATURE = String.raw`(?:^|[/.,:]\s*|\b(?:all|other|each|and)\s+)creatures?(?: you control)?`;
/** Cards other than the giver itself, so "whenever this creature attacks, it gains trample" gives nothing away. */
const ANOTHER_CARD = String.raw`\b(?:(?:equipped|enchanted|target|other|each|all|those|that) creatures?|(?:creatures?|permanents?|\w+s) you control)`;

/**
 * Whether a deck card's text gives the suggested card the keyword. The commander's counts when every creature gets it; any other gift only when the
 * reason (`said`) names the card that gives it, since whether it reaches this card is then the claim itself, which the second look reads.
 */
function gives(giver: KeywordGiver, words: string, said: string): boolean {
  if (!giver.text) return false;
  const granted = (subject: string) => new RegExp(String.raw`${subject}\s+(?:have|has|gains?|gets?)\b${GRANT_GAP}\b(?:${words})\b`, "i").test(giver.text!);
  if (giver.commander && granted(EVERY_CREATURE)) return true;
  return granted(ANOTHER_CARD) && names(giver, said);
}

/** Whether `said` names a deck card, by its whole name, its front face or its short name, or as "your commander". */
function names(card: KeywordGiver, said: string): boolean {
  if (card.commander && /\b(?:your|the) commander\b/i.test(said)) return true;
  return [card.name, card.name.split(" // ")[0], card.name.split(", ")[0]].some((n) => new RegExp(String.raw`(?<!\w)${escapeRegExp(n)}(?!\w)`).test(said));
}

/** The sentence of `text` that holds the character at `at`. */
function sentenceAt(text: string, at: number): string {
  const from = text.lastIndexOf(". ", at) + 1;
  const end = text.indexOf(". ", at);
  return text.slice(from, end < 0 ? undefined : end);
}

/** An effect that reaches whichever player it finds, the card's own controller included. Each is read inside one sentence. */
const HITS_ANYONE = [
  /\b(?:whenever|when) (?:a|any) player\b[^.]*?(?:\bdamage\b[^.]*\bto (?:them|that player|the player)\b|\b(?:that player|they) loses? (?:[\dX]|half|a third))/i,
  /\bat the beginning of each player's\b[^.]*?(?:\bdamage\b[^.]*\bto (?:them|that player|the player)\b|\b(?:that player|they) loses? (?:[\dX]|half|a third))/i,
  /\bdamage\b[^.]*(?:\bto|\band) each player\b(?!\s+(?:gains?|draws?|may|creates?|discards?|sacrifices?|puts?|searches))/i,
  /\beach player loses (?:[\dX]|half|a third)/i,
];
/** A condition that leaves the card's controller out, or no damage at all ("prevent the next 3 damage") ("a player other than you", "attacks you", "if they're an opponent"). */
const SPARES_YOU = /\b(?:prevent\w*|other than you|each other player|attacks? you|opponents?|players? you attacked)\b/i;
/** Words that already tell the player it reaches them. */
const SAYS_SO = /\b(?:you too|you (?:also|can also|both)|yourself|(?:each|every|any|all) players?|every(?:one|body)|any(?:one|body)|whoever|both sides|cuts both ways|symmetric\w*|you (?:can |will |still |also )*take|(?:includ\w+|hits?|hitting|hurts?|hurting|damages?|burns?|pings?|drains?|punish\w*) you)\b/i;
export const HITS_YOU = "It can hit you too.";

/**
 * An addition's reason that says a card punishes opponents when its text punishes any player, with the rest of the truth added (Hugh's
 * Kratos runs: Scytheclaw Raptor was "dealing 4 damage to them" with eight instants in the deck, and the second look let it by). A reason with
 * no room for it under `max` is left as it is: cutting it could take the words a citation rests on.
 */
export function withOwnHit(reason: string, oracleText: string | null | undefined, max: number): string {
  if (!oracleText || !/\bopponents?\b/i.test(reason) || SAYS_SO.test(reason)) return reason;
  const sentences = oracleText.replace(/\([^)]*\)/g, "").split(/\n|(?<=\.)\s+/);
  if (!sentences.some((t) => !SPARES_YOU.test(t) && HITS_ANYONE.some((r) => r.test(t)))) return reason;
  const whole = `${/[.!?]$/.test(reason) ? reason : `${reason}.`} ${HITS_YOU}`;
  return whole.length <= max ? whole : reason;
}
