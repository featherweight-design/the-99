import { z } from "zod";

import { DIRECTION_MAX_CHARS } from "../guided/constants";
import { PLAYER_TEXT_SYSTEM_RULE, playerText } from "../model/player-text";

/**
 * The read-back chips' call (guided build v2, decision 9): a player's typed words in, a raw reading out, names and phrases as the
 * words say them. Pure and client-free, so `model/prices.ts` can price it from the same numbers the call is made with. The words
 * reach the prompt only through `playerText`; the system prompt carries `PLAYER_TEXT_SYSTEM_RULE`; nothing about who the player
 * is, and no deck name, is in either. What comes back is resolved against the catalog (`rules.ts`) before anything is drawn.
 */

/** The cheapest model: sorting a sentence into a few buckets is classification, not reasoning (as the note call measured). */
export const WORDS_MODEL = "claude-haiku-5-5";
/** Room for the reply and the reasoning billed as output (the note call's measured figure). */
export const WORDS_MAX_TOKENS = 1500;
/** The press waits on this, so it is short: a miss draws no chips and the words reach the build as soft text. */
export const WORDS_DEADLINE_MS = 10_000;
/** Names and phrases asked for per bucket at most. */
export const WORDS_BUCKET_MAX = 6;

const names = z.array(z.string().max(120)).max(WORDS_BUCKET_MAX);
export const wordsReply = z.object({
  sets: names,
  keep: names,
  avoid: names,
  want: names,
  lands: z.enum(["fewer", "more", "none"]),
  themes: names,
  styles: names,
});
export type WordsReply = z.infer<typeof wordsReply>;

const tokens = (chars: number) => Math.ceil(chars / 3);

export function wordsSystem(): string {
  return [
    "You read what a player typed about the Commander deck they want built, and sort its asks into buckets. You never build the deck.",
    "Reply with JSON:",
    '{"sets": [], "keep": [], "avoid": [], "want": [], "lands": "none", "themes": [], "styles": []}',
    "- sets: a set, block or Universes Beyond property the player wants the deck's cards LIMITED to (\"only Avatar cards\" gives \"Avatar: The Last Airbender\"). Only when the words limit the deck to it, never when they only mention it.",
    "- keep: card names the player says must stay in or must be in the deck.",
    "- avoid: card names the player turns down (\"no Sol Ring\", \"I hate Cyclonic Rift\").",
    "- want: card names the player would like but does not insist on.",
    "- lands: \"fewer\" or \"more\" when the player asks for fewer or more lands than usual, else \"none\".",
    "- themes: what the deck should do or be about, a few words each (\"equipment and auras\", \"sea creatures\", \"self-mill to win\").",
    "- styles: how it should play or feel, a few words each (\"fast and aggressive\", \"old cards only\", \"flavour over power\").",
    `At most ${WORDS_BUCKET_MAX} entries in a bucket. Copy card and set names as the player wrote them; do not invent cards the words do not name. Leave a bucket empty when the words say nothing for it.`,
    PLAYER_TEXT_SYSTEM_RULE,
  ].join("\n");
}

export const wordsUser = (words: string): string => playerText("Player's words", words, DIRECTION_MAX_CHARS);

/** The call's input at its largest: the system prompt, words at their cap, and the framing `playerText` adds. Prices the call. */
export const WORDS_INPUT_CEILING_TOKENS = tokens(wordsSystem().length) + tokens(DIRECTION_MAX_CHARS) + 60;
