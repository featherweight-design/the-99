import { PLAYER_TEXT_SYSTEM_RULE, playerText } from "../model/player-text";
import { CREATURE_TYPES } from "../strategy/creature-types.generated";
import { DIRECTION_MAX_CHARS } from "./constants";

/**
 * The note-to-themes call's prompt (guided build PR 4; measured in PR 3 by `pnpm measure:note-themes`). Pure and client-free, so
 * `model/prices.ts` can price the call from the same numbers the call is made with. The player's words reach the prompt only
 * through `playerText`; the system prompt carries `PLAYER_TEXT_SYSTEM_RULE`; nothing about who the player is is in either.
 */

/** The cheapest model in `RATES`: mapping a note onto a closed list is a small classification, not reasoning. */
export const NOTE_MODEL = "claude-haiku-5-5";
/** Room for the reply AND any reasoning the model bills as output: 120 truncated 10 of 14 replies in the first measurement. */
export const NOTE_MAX_TOKENS = 1500;
/** The most types the model is asked for; the run keeps the first `NOTE_TYPES_MAX` of them. */
export const NOTE_REPLY_TYPES_MAX = 6;
/** One deadline across both attempts. The press waits on this call before it answers, so it is short: a miss falls back to the lookup. */
export const NOTE_DEADLINE_MS = 10_000;

/** The same rough token estimate the measure script used (3 characters a token, high on purpose). */
const tokens = (chars: number) => Math.ceil(chars / 3);

export function noteSystem(): string {
  return [
    "You turn a player's note about the Commander deck they want into creature types.",
    `Reply with JSON {"types": [...]}: up to ${NOTE_REPLY_TYPES_MAX} creature types the note is asking for, most wanted first, each copied exactly from the list below.`,
    "Read fuzzy wording as the types it points at (sea creatures: Shark, Fish, Whale, Octopus and so on). Leave out any type the note turns down, and reply {\"types\": []} when the note names no creature theme.",
    `Creature types: ${CREATURE_TYPES.join(", ")}`,
    PLAYER_TEXT_SYSTEM_RULE,
  ].join("\n");
}

export const noteUser = (note: string): string => playerText("Player note", note, DIRECTION_MAX_CHARS);

/** The call's input at its largest: the system prompt, a note at its cap, and the framing `playerText` adds. Prices the reservation. */
export const NOTE_INPUT_CEILING_TOKENS = tokens(noteSystem().length) + tokens(DIRECTION_MAX_CHARS) + 60;
