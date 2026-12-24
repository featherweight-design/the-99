/**
 * The second look (Hugh, 2026-12-24): one small call that reads a finished set of suggestions against the real card text
 * before the player sees it, for Suggested changes and Proposed cuts alike. A rule can check a keyword or a combo; it cannot
 * see that a reason calls a three-mana card four mana, or that a cut takes out what an addition's reason leans on. Pure.
 *
 * The reply holds only the lines that are wrong, so a clean set costs a few tokens. A `reword` brings the corrected reason;
 * a `drop` says the card itself is the mistake.
 */
import { z } from "zod";

import { deckDescriptionCopy } from "../copy/deck-description";
import { playerText, PLAYER_TEXT_SYSTEM_RULE } from "../model/player-text";

/** One card as the look reads it: its real facts, on one line. */
export type LookCard = { name: string; manaCost: string | null; typeLine: string; text: string | null };
/** One suggested line: the card and the reason the player would read. */
export type LookLine = { card: LookCard; reason: string };

export const LOOK_REPLY_TOKENS = 2_500;
/** It judges lines already written, so it thinks no harder than the call that describes them. */
export const LOOK_EFFORT = "low" as const;

const flag = z.object({
  list: z.enum(["in", "out"]),
  card: z.string(),
  problem: z.string(),
  // Asked after the problem is written out: a model that has argued a line is fine says so here, and the app lets it stand.
  weight: z.enum(["misleads", "minor"]),
  fix: z.enum(["reword", "drop"]),
  reason: z.string().optional(),
});
export const lookSchema = z.object({ flags: z.array(flag) });
export type LookFlag = z.infer<typeof flag>;

const SYSTEM = [
  "You check a finished set of suggested deck changes for a Magic: The Gathering Commander player before they see it. The cards are already chosen. You are given each card's real rules text, and you look only for mistakes.",
  PLAYER_TEXT_SYSTEM_RULE,
  "Flag a line only when a player who acts on it would be misled, and you can point to the words that prove it:",
  "- Its reason says something about a card that the card's listed text, cost or type contradicts: what it does, who it affects, when it works, what it costs.",
  "- It misses that a card coming in works against this commander or the player's request.",
  "- It takes out a card that does what this commander rewards, or what the player asked for or asked to keep. Read the commander's text first and ask what each card going out gives it to work with.",
  "- It goes against another line: a cut takes out a card that an addition's reason depends on, or a card going out does the job asked for better than one coming in.",
  "Do not flag a reason that is true but leaves something out, loose wording a player would read rightly, matters of taste, a claim about the rest of the deck that you were not given the cards to check, a combo it names (those come from a combo database), or a line you merely would not have chosen. Most sets have no mistake, and an empty list is the usual answer.",
  'fix: "reword" when the card is still a sound suggestion and only its reason is wrong, with the corrected reason in "reason": one or two short sentences, plain words, American English, no em-dashes, never a promise of winning, never a bracket. "drop" when, read correctly, the suggestion no longer makes sense.',
  "problem: at most 20 words, quoting the card's text.",
  'weight: "misleads" when the player would make a worse choice for believing the line, else "minor".',
  "card: the name exactly as it is listed.",
].join("\n");

const cardFacts = (c: LookCard) => `${c.name}${c.manaCost ? ` ${c.manaCost}` : ""} (${c.typeLine}): ${c.text ?? "no rules text"}`;

/** The look's prompt. `named`: deck cards the reasons lean on, so a claim about how two cards work together can be checked. */
export function buildLookPrompt(input: {
  commanders: readonly LookCard[]; request: string | null; intent: string | null;
  adds: readonly LookLine[]; cuts: readonly LookLine[]; named: readonly LookCard[];
}): { system: string; user: string } {
  const list = (heading: string, lines: readonly LookLine[]) =>
    lines.length === 0 ? [] : ["", heading, ...lines.map((l) => `- ${cardFacts(l.card)}\n  Reason given: ${l.reason}`)];
  const words = (heading: string, text: string | null, max: number) => (text && text.trim() !== "" ? ["", playerText(heading, text, max)] : []);
  return {
    system: SYSTEM,
    user: [
      "Commander:", ...input.commanders.map((c) => `- ${cardFacts(c)}`),
      ...words("What the deck is for, in the player's own words", input.intent, deckDescriptionCopy.description.maxLength),
      ...words("What the player asked for this run, in their own words", input.request, deckDescriptionCopy.notes.maxLength),
      ...list('Coming in (list "in"):', input.adds),
      ...list('Going out (list "out"):', input.cuts),
      ...(input.named.length === 0 ? [] : ["", "Cards staying in the deck that the reasons name:", ...input.named.map((c) => `- ${cardFacts(c)}`)]),
    ].join("\n"),
  };
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The deck cards the reasons name: whole, by a front face, or a legend by the name before its comma. */
export function namedInReasons<T extends { name: string }>(cards: readonly T[], reasons: readonly string[]): T[] {
  const text = reasons.join("\n");
  const has = (name: string) => new RegExp(`(?<!\\w)${escapeRegExp(name)}(?!\\w)`).test(text);
  return cards.filter((c) => [c.name, c.name.split(" // ")[0], c.name.split(", ")[0]].some(has));
}
