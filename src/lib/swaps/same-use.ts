/**
 * Whether a spell can be USED the way the original is, read from the two cards' text: the misses a shared job and
 * alike words both let through, each found by grading picks by hand (Dec 27, 2026). A card that fails one still
 * reaches the sheet's longer list; it is only never a pick.
 */
import { frontFaceOracle } from "../recs/faces";

type Text = { name?: string; typeLine: string; oracleText: string | null; cmc?: number };

const typeOf = (card: Text) => card.typeLine.split(" // ")[0].toLowerCase();
const front = (card: Text) => frontFaceOracle(card.oracleText).toLowerCase().replace(/\([^)]*\)/g, "");
/** `front`, with a card that sacrifices or exiles itself by name read as `this card`. */
function selfNamed(card: Text): string {
  const self = card.name?.split(" // ")[0].toLowerCase();
  if (!self) return front(card);
  return [self, self.split(",")[0]].reduce(
    (text, name) => text.replaceAll(`sacrifice ${name}:`, "sacrifice this card:").replaceAll(`exile ${name}:`, "exile this card:"), front(card));
}

/** A color word, unless it only paints a token (`a 1/1 green Elf creature token`). */
const COLOR_WORD = /\b(white|blue|black|red|green)\b(?!(?: and \w+)*(?: [\w-]+){0,4} tokens?\b)/g;
const colorWords = (text: string) => new Set([...text.matchAll(COLOR_WORD)].map((m) => m[1]));

const FINDABLE = ["creature", "artifact", "enchantment", "instant", "sorcery", "planeswalker", "land", "aura", "equipment", "permanent"];

export type Search = {
  /** Finds any card at all: `a card`. */
  any: boolean;
  /** The kinds of card it names. */
  kinds: string[];
  to: "graveyard" | "elsewhere";
  /** What it finds, in the card's own words: `an instant or sorcery card`. */
  words: string;
};
/** What a card's first library search finds, or null when it searches for nothing. */
export function searchOf(card: Text): Search | null {
  const text = front(card);
  const m = /search your library for ([^.,]*?)\bcards?\b/.exec(text);
  if (!m) return null;
  // `a card named Wretched Throng`, `a card with the same name`: narrowed after the word, not before it.
  const narrowed = /^ (?:named|with|that)\b/.test(text.slice(m.index + m[0].length));
  return {
    any: !narrowed && /^(?:an?|x|\w+|up to \w+) $/.test(m[1]),
    kinds: FINDABLE.filter((kind) => m[1].includes(kind)),
    to: text.slice(m.index, m.index + m[0].length + 120).includes("into your graveyard") ? "graveyard" : "elsewhere",
    words: m[0].slice("search your library for ".length),
  };
}

/** Every mana ability it has pays mana to add one: it changes a color and makes nothing (Prophetic Prism). */
function onlyFiltersMana(text: string): boolean {
  const makes = text.split("\n").filter((line) => line.includes(":") && /\badd\b/.test(line));
  return makes.length > 0 && makes.every((line) =>
    /\{[\dwubrgc]+\}/.test(line.slice(0, line.indexOf(":"))) && /\badd (?:one mana|\{[wubrgc]\})(?!\{)/.test(line));
}

/** What each repeating trigger waits for, up to its comma (`whenever an opponent draws a card`), or on to a `for each opponent who`. */
const triggersOf = (text: string) => text.match(/\b(?:whenever|at the beginning of)\b[^,.\n]*(?:.*\bfor each opponent who\b)?/g) ?? [];
/** An opponent sets it off by themselves: not `whenever an opponent gains control of a permanent from you`. */
const waitsOnOpponent = (trigger: string) => /opponent|enchanted player/.test(trigger) && !/you control|from you/.test(trigger);
const MAKES_MANA = /treasure tokens?\b|\badds? (?:\{|x |an? |one |two |three )/;
/** A trigger that can happen again, or an ability that can be paid for again: not one that uses the card up. */
const REPEATS = /\bwhenever\b|\bat the beginning of\b|^(?!.*(?:sacrifice|exile) this[^:]*:).*:/;

/** Whether the mana it makes keeps coming, or null when it makes none (Smothering Tithe does; Wily Goblin makes one). */
function manaRepeats(text: string): boolean | null {
  const makes = text.split("\n").filter((line) => MAKES_MANA.test(line));
  return makes.length === 0 ? null : makes.some((line) => REPEATS.test(line));
}

/** The words the `protection` label covers (labels/prompt.ts). `regenerate`, not Damnation's "can't be regenerated". */
const GUARDS = /\b(?:hexproof|indestructible|shroud|ward|protection from|regenerate|phases? out|(?:totem|umbra) armor)\b/;
/** Its text names a guard at all, on itself or another card. */
export const guards = (card: Text): boolean => GUARDS.test(front(card));
/**
 * It guards itself and nothing else: its guard is a bare keyword line (`Indestructible`, `Flying, hexproof`), never
 * given to another card. Lotus Ring is indestructible, and the creature wearing it is not.
 */
export function guardsOnlyItself(card: Text): boolean {
  const lines = front(card).split("\n").filter((line) => GUARDS.test(line));
  // A ward's own cost is a sentence (`Ward—Pay 2 life.`), and a protection names what it stops: neither gives a guard away.
  const bare = (line: string) => line.replace(/\bward—.*$/, "ward").replace(/protection from [^,]*/g, "");
  return lines.length > 0 && lines.every((line) => !/[.:"]/.test(bare(line))
    && !/\b(?:you|have|has|gains?|creatures?|equipped|enchanted|target|armor)\b/.test(bare(line)));
}

/** What it asks you to control before it works at all: `a dragon`, `three or more artifacts`. */
const conditionsOf = (text: string) => [...text.matchAll(/\bonly if you control ([^.]*)/g)].map((m) => m[1]);

export function sameUse(original: Text, card: Text): boolean {
  const a = front(original);
  const b = front(card);
  // It names a color the original does not: Emerald Medallion for Ruby Medallion, Virtue's Ruin for Damnation.
  const named = colorWords(a);
  if ([...colorWords(b)].some((color) => !named.has(color))) return false;
  // A search that finds less, or puts it somewhere else: Merchant Scroll for Eladamri's Call, Entomb for Demonic Tutor.
  const wants = searchOf(original);
  if (wants) {
    const finds = searchOf(card);
    if (!finds || finds.to !== wants.to) return false;
    if (!finds.any && (wants.any || wants.kinds.length === 0 !== (finds.kinds.length === 0) || !wants.kinds.every((k) => finds.kinds.includes(k)))) return false;
  }
  // It works only beside a card the original never asks for: Mox Jasper wants a Dragon, Mox Opal does not.
  const asks = conditionsOf(a);
  if (conditionsOf(b).some((condition) => !asks.includes(condition))) return false;
  // It can only be suspended, so it arrives turns later: Lotus Bloom for Lotus Petal.
  const onlySuspends = (text: string, cmc: number | undefined) => cmc === 0 && /^suspend\b/m.test(text);
  if (onlySuspends(b, card.cmc) && !onlySuspends(a, original.cmc)) return false;
  if (onlyFiltersMana(b) && !onlyFiltersMana(a)) return false;
  // It pays off when an opponent does something, and the other waits on you: Sailor of Means for Smothering Tithe.
  const waits = triggersOf(a);
  if (waits.length > 0 && waits.every(waitsOnOpponent) && !triggersOf(b).some(waitsOnOpponent)) return false;
  if (manaRepeats(a) && manaRepeats(selfNamed(card)) === false) return false;
  // One use is not a permanent that stays: Mire in Misery for Dictate of Erebos.
  const stays = /\b(artifact|enchantment|planeswalker)\b/.test(typeOf(original)) && !/\bcreature\b/.test(typeOf(original));
  return !(stays && /\b(instant|sorcery)\b/.test(typeOf(card)));
}
