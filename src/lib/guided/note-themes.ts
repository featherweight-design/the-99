import { creatureTypePlural } from "../copy/strategy-focus";
import { parseBody } from "../decks/notes-body";
import { frontFaceTypeLine } from "../recs/faces";
import { creatureTypesIn } from "../strategy/axes";
import { CREATURE_TYPES } from "../strategy/creature-types.generated";

/**
 * A theme the player's note names (guided build PR 2, no model call): a creature type, read off the note's own words against
 * Scryfall's creature-type catalog. "I want a Shark deck" names Shark; "sharks" does too (the plural form). Only the words
 * the player TYPED are read: a tagged card's name ("Cat Burglar") is not the player naming a type. What comes out is a catalog
 * name from `CREATURE_TYPES`, never the player's text, so it is safe to put in a prompt.
 */

/** Types a note can name at most: more than two would crowd the pool's theme block. */
export const NOTE_TYPES_MAX = 2;

/** The deck's own cards of a named type held as never-cut: at most this many, so a deck full of the type still has cuts to make. */
export const THEME_HOLD_MAX = 25;

/** A word before a type that turns it down ("no humans"). */
const NEGATORS = ["no", "not", "without", "avoid", "never", "less", "fewer", "except"];
/** Types that are also everyday words: named only when the note says it means a deck of them. */
const EVERYDAY = new Set(["Wall", "Spirit", "Mount", "Pest", "Shade", "Army", "Construct", "Illusion", "Nightmare", "Plant", "Rogue", "Horror", "Advisor", "Scout", "Assassin", "Archer", "Pilot", "Citizen"]);
const DECK_WORDS = [" deck ", " tribal ", " typal ", " tribe ", " theme ", " themed ", " creatures "];

const typedWords = (note: string): string => {
  const typed = parseBody(note).map((s) => (s.kind === "text" ? s.text : " ")).join("");
  return ` ${typed.toLowerCase().replace(/[^a-z0-9'-]+/g, " ").replace(/\s+/g, " ").trim()} `;
};

/** The note's own typed words, tags dropped and case kept: what the model reads, so a tagged card's name is never the player naming a type. */
export const typedNote = (note: string): string => parseBody(note).map((s) => (s.kind === "text" ? s.text : " ")).join("").replace(/\s+/g, " ").trim();

/** The creature types the note's typed words name, first-named first, at most `NOTE_TYPES_MAX`. */
export function creatureTypesNamed(note: string | null | undefined): string[] {
  if (!note) return [];
  const hay = typedWords(note);
  const hits: { type: string; at: number }[] = [];
  for (const type of CREATURE_TYPES) {
    if (EVERYDAY.has(type) && !DECK_WORDS.some((w) => hay.includes(w))) continue;
    const at = [type, creatureTypePlural(type)]
      .map((form) => hay.indexOf(` ${form.toLowerCase()} `))
      .filter((i) => i >= 0 && !NEGATORS.some((n) => hay.slice(0, i + 1).endsWith(` ${n} `)));
    if (at.length > 0) hits.push({ type, at: Math.min(...at) });
  }
  return hits.sort((a, b) => a.at - b.at || a.type.localeCompare(b.type)).slice(0, NOTE_TYPES_MAX).map((h) => h.type);
}

/** Whether a card is one of the named types, by its front face's subtypes (a Changeling is every type, so it counts). */
export function isOfTypes(card: { typeLine: string; keywords: readonly string[] }, types: readonly string[]): boolean {
  if (types.length === 0) return false;
  const front = frontFaceTypeLine(card.typeLine);
  if (!/\bCreature\b|\bKindred\b/.test(front.split("—")[0])) return false;
  if (card.keywords.some((k) => k.toLowerCase() === "changeling")) return true;
  const subs = front.split("—")[1];
  if (!subs) return false;
  const named = creatureTypesIn(subs.trim().split(/\s+/).filter(Boolean));
  return named.some((t) => types.includes(t));
}
