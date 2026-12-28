/**
 * What the model is asked about one expensive card (docs/agents/stand-ins-read.md): which of a shortlist of cheaper cards
 * really replace it, best first. Catalog text only: no deck, player or commander is in it, so one answer serves every deck.
 * The wording is the one tested on 30 cards on Dec 27, 2026: 87% of the first three picks were good, 25 of 25 first picks.
 */
import { z } from "zod";

import type { SavedPick } from "./saved";

/** Bump with any change to the prompt. A stored list keeps the version that made it, and is not read again by itself. */
export const READ_PROMPT_VERSION = "s1";
export const READ_MODEL = "claude-sonnet-5-6";
/** Four times the longest reply the test saw (934 tokens, its thinking included). */
export const READ_MAX_TOKENS = 4_000;

export const READ_SYSTEM = `You help Magic: The Gathering Commander players who cannot afford a card find a cheaper card to run in its place.

You are given the expensive card and a numbered list of cheaper cards, each with its rules text. The list was gathered by a computer from shared words and shared labels, so many cards on it are not replacements at all. Keep the ones that are.

A card is a replacement when a player who wanted the expensive card for what it is mainly played for would be satisfied running this one in the same slot. Work out that main reason first, from the rules text. Then judge each card on:
- Does it do that main thing? Sharing a side effect, a card type, a creature type or a keyword is not enough.
- Does it do it about as often? A card that pays off every turn, or whenever opponents act, is not replaced by one that does it once.
- Does it do it for the same side? Helping you is not replaced by helping or hurting an opponent, nor protecting your cards by removing theirs.
- Is it usable in most of the decks that run the expensive card? A card that needs a narrow theme, creature type or other setup the expensive card does not need is a poor replacement.
- Is it reasonably castable? A mana or two more is fine; much more is not, unless the expensive card costs that much too.

Rate each card you keep: "close" when it does the main thing nearly as well, "fair" when it does the main thing but is clearly weaker or narrower. Leave out everything else. List the best first. Keep good cards in every color, because the list is later cut down to the colors of the player's deck: do not judge a card on its color. Keep at most 15. Many expensive cards have only a few replacements, and some have none: then return a short list or an empty one. Never pad it.

Judge only by the rules text given.`;

export const READ_SCHEMA = z.object({
  mainReason: z.string(),
  keep: z.array(z.object({ card: z.number().int(), fit: z.enum(["close", "fair"]) })),
});

export type ReadCard = { oracleId: string; name: string; manaCost: string | null; typeLine: string; oracleText: string | null };

const text = (c: ReadCard) => `${c.name} | ${c.manaCost || "no mana cost"} | ${c.typeLine}\n${c.oracleText ?? ""}`;

export const readUser = (original: ReadCard, list: readonly ReadCard[]): string =>
  `The expensive card:\n${text(original)}\n\nThe cheaper cards:\n\n${list.map((c, i) => `${i + 1}. ${text(c)}`).join("\n\n")}\n\nIn "mainReason", say in a few words what the expensive card is mainly played for. In "keep", give the number and fit of each replacement, best first.`;

/** The reply's numbers as cards, in its order. A number the list does not hold, or one given twice, is dropped. */
export function picksOf(keep: z.infer<typeof READ_SCHEMA>["keep"], listIds: readonly string[]): SavedPick[] {
  const picks = new Map<string, SavedPick>();
  for (const k of keep) {
    const id = listIds[k.card - 1];
    if (id !== undefined && !picks.has(id)) picks.set(id, { id, fit: k.fit });
  }
  return [...picks.values()];
}
