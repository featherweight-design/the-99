import { z } from "zod";

import { withoutStrayClose } from "../../model/stray-close";

/**
 * Guided build v2's commander read: before the pool is drafted, one small call reads the commander's own rules text (both, beside a
 * partner) and says what its deck must carry: one to three weighted themes, each with a card word code can count (a type or subtype
 * on the type line: Aura, Equipment, Ninja), and short notes on how the commander plays (Yuriko reveals the top card for damage, so
 * its big cards are revealed, never cast). PURE apart from nothing: catalog facts in, `{ system, user }` out, and the reply cleaned.
 *
 * The read takes NO player text and no deck name, only the commanders' catalog lines, so it is the same for every player and is
 * meant to be cached per commander once the create calls it (the eval calls it every run).
 *
 * Why its own call: the draft prompt already asks the model to "carry every theme the commander rewards", and the eval showed it
 * still built Dogmeat (Equipment AND Auras) as Equipment alone. A read with counts gives code a target it can check, and the critic
 * a shortfall it must fix first (`readShortfalls`).
 */

export const READ_THEMES_MAX = 3;
export const READ_NOTES_MAX = 3;
/** At most this many type-line words name the cards a commander puts into play for free. */
export const READ_FREE_KINDS_MAX = 3;
export const READ_WINS_MAX = 2;
/** About how many cards protect the commander and the player's creatures when the read says the deck must protect them. */
export const PROTECT_TARGET = 6;
export const READ_TARGET_MAX = 30;
const TEXT_MAX = 200;

export const commanderReadSchema = z.object({
  themes: z.array(z.object({
    label: z.string(),
    /** One of the offered strategy keys that names this theme, or null: the chips and Ready draw the strategy icon from it. */
    key: z.string().nullish(),
    /** One word on the type line of the theme's cards (Aura, Equipment, Ninja), or null when the theme is not a card type. */
    cardWord: z.string().nullish(),
    /** About how many nonland cards of the theme the deck should hold. */
    target: z.number().int(),
    why: z.string(),
  })),
  notes: z.array(z.string()),
  /** Each note again in ten words or fewer, in the same order, for Built around to draw (Hugh, 2026-12-21: the full notes ran long on Ready). */
  notesShort: z.array(z.string()).nullish(),
  /** How the deck closes games: the draft must carry a card for each, so a theme count never crowds out the win. */
  wins: z.array(z.string()).nullish(),
  /** The commander gets value from cards' mana value without casting them (it reveals them, or puts them into play free). */
  uncast: z.boolean().nullish(),
  /** Words on the type line of the cards the commander's own text puts onto the battlefield from hand or library in place of a
   *  cast (Kaalia: Angel, Demon, Dragon): their mana value is mostly not paid, so the land count weighs them as mid-curve cards. */
  freeKinds: z.array(z.string()).nullish(),
  /** The deck needs cards that protect the commander and its own creatures (it must attack, or one piece carries the plan). */
  protect: z.boolean().nullish(),
});
export type CommanderReadReply = z.infer<typeof commanderReadSchema>;

export type ReadTheme = { label: string; key: string | null; cardWord: string | null; target: number; why: string };
/** A strategy the Strategy step offers: a theme may name it by key. */
export type OfferedStrategy = { key: string; label: string };
/** `wins` is absent on a read made before it existed. */
/** `notesShort` lines up with `notes` (null where the read gave none); absent on a read made before it existed. */
export type CommanderRead = { themes: ReadTheme[]; notes: string[]; notesShort?: (string | null)[]; wins?: string[]; uncast?: boolean; freeKinds?: string[]; protect?: boolean };

/** A short line's word cap, for Built around on the Strategy step and on Ready. */
export const READ_SHORT_WORDS = 10;

export const COMMANDER_READ_SYSTEM = `You read a Magic: The Gathering commander's rules text and say what a Commander deck built around it must carry. You see only the commander (two, when they are partners).

- Name one to ${READ_THEMES_MAX} themes the commander's own text rewards, most important first. Name every theme the text pays off: a commander that rewards both equipment and auras has two themes, not one.
- For each theme give "key": the key of the STRATEGY KEYS line that names that theme, or null when none does. Use only a key listed there.
- For each theme give "cardWord": ONE word that appears on the type line of that theme's cards (for example Aura, Equipment, Ninja, Wizard, God, Artifact, Enchantment, Instant), or null when the theme is not a kind of card (blink, tokens, card draw).
- Give "target": about how many of the deck's roughly 62 nonland cards should be that theme's cards, as a whole number. Leave room for ramp, card draw and removal.
- Give "why": one short sentence, at most 20 words, naming the words of the commander's text that ask for it.
- Give "notes": up to ${READ_NOTES_MAX} short sentences, at most 25 words each, on how the commander plays that a deckbuilder could miss. Say when the commander gets value from cards it reveals or puts into play without casting them, so their mana value is a payoff and not a cost (a commander that deals damage equal to a revealed card's mana value wants a few very expensive cards it never casts). Say when the deck must protect the commander or a single win condition. Never advise on the land count: code sets it from the curve.
- Give "notesShort": each note again, in the same order, in ${READ_SHORT_WORDS} words or fewer, as a plain phrase a player reads at a glance (for example "Reveals cards for damage: big spells pay off unseen").
- Give "uncast": true only when the commander's own text reveals cards and pays off their mana value, so any expensive card is a payoff whether or not it is ever cast; else false. A commander that puts only some kinds of cards into play for free is false.
- Give "freeKinds": the words on the type line of the cards the commander's own text puts onto the battlefield from your hand or library IN PLACE OF casting them, at most ${READ_FREE_KINDS_MAX} (for example ["Angel", "Demon", "Dragon"] for a commander that puts one of those from your hand onto the battlefield attacking); [] when its text does not. Returning cards from the graveyard, or blinking cards already in play, does not count: those were cast first.
- Give "protect": true when the deck must keep its commander or its own creatures alive to win (the commander must attack or connect, or one piece carries the whole plan); else false.
- Give "wins": one or two short sentences, at most 25 words each, on how a deck around this commander closes out games. Name the kind of card that does it (an alternate win condition, a mass pump, a drain, a self-mill win such as a card that wins with an empty library) when the commander's colours and text support one.
- Reply with one JSON object and nothing else, no code fence: {"themes": [{"label": "Equipment", "key": "equipment", "cardWord": "Equipment", "target": 12, "why": "<short>"}], "notes": ["<short>"], "notesShort": ["<ten words>"], "wins": ["<short>"], "uncast": false, "freeKinds": [], "protect": true}`;

const oracle = (t: string | null) => (t ?? "").replace(/\s+/g, " ").trim();

/** `offered` are the strategies the Strategy step offers; a cache of the read keys on the commanders AND these keys. */
export function buildCommanderReadPrompt(
  commanders: readonly { name: string; manaCost: string | null; typeLine: string; oracleText: string | null }[],
  offered: readonly OfferedStrategy[] = [],
): { system: string; user: string } {
  const keys = offered.length > 0 ? offered.map((o) => `${o.key} (${clip(o.label, 40)})`).join(", ") : "none";
  const user = `COMMANDER
${commanders.map((c) => `${c.name} | ${c.manaCost ?? ""} | ${c.typeLine} | ${oracle(c.oracleText)}`).join("\n")}
STRATEGY KEYS: ${keys}`;
  return { system: COMMANDER_READ_SYSTEM, user };
}

const clip = (s: string, max: number) => [...withoutStrayClose(s.replace(/\s+/g, " "))].slice(0, max).join("");

/** The reply held to its limits: at most three themes with a sane target, a single-word card word, and short notes. */
export function cleanRead(reply: CommanderReadReply, offeredKeys: ReadonlySet<string> = new Set()): CommanderRead {
  const themes: ReadTheme[] = [];
  for (const t of reply.themes) {
    if (themes.length >= READ_THEMES_MAX) break;
    const label = clip(t.label, 40);
    if (!label) continue;
    const word = (t.cardWord ?? "").trim();
    const cardWord = /^[A-Za-z][A-Za-z-]{1,19}$/.test(word) ? word : null;
    const key = t.key && offeredKeys.has(t.key) ? t.key : null;
    themes.push({ label, key, cardWord, target: Math.min(READ_TARGET_MAX, Math.max(0, t.target)), why: clip(t.why, TEXT_MAX) });
  }
  // Notes and their short lines are kept as pairs, so a dropped empty note never shifts the lines after it onto the wrong note.
  const pairs = reply.notes.map((n, i) => ({ note: clip(n, TEXT_MAX), line: shortLine(reply.notesShort?.[i]) })).filter((x) => x.note).slice(0, READ_NOTES_MAX);
  const notes = pairs.map((x) => x.note);
  const notesShort = pairs.map((x) => x.line);
  const wins = (reply.wins ?? []).map((n) => clip(n, TEXT_MAX)).filter(Boolean).slice(0, READ_WINS_MAX);
  // Single type-line words only, as a theme's card word: a phrase would never match a type line.
  const freeKinds = [...new Set((reply.freeKinds ?? []).map((w) => w.trim()).filter((w) => /^[A-Za-z][A-Za-z-]{1,19}$/.test(w)))].slice(0, READ_FREE_KINDS_MAX);
  return { themes, notes, notesShort, wins, uncast: reply.uncast === true, freeKinds, protect: reply.protect === true };
}

/** A short line, trimmed: null when empty or over `READ_SHORT_WORDS`, so a reader falls back to the full note. */
function shortLine(s: string | null | undefined): string | null {
  const line = clip(s ?? "", TEXT_MAX);
  if (!line) return null;
  return line.split(" ").length > READ_SHORT_WORDS ? null : line;
}

/** The card word on a type line, as written or as its singular (a read may say "Auras" or "Ninjas"; type lines say Aura, Ninja). */
export const hasWord = (typeLine: string, word: string) => {
  const forms = [word, word.replace(/ves$/i, "f"), word.replace(/es$/i, ""), word.replace(/s$/i, "")].filter((w) => w.length >= 2);
  return forms.some((w) => new RegExp(`(^|[^A-Za-z])${w}([^A-Za-z]|$)`, "i").test(typeLine));
};

/** The read's countable themes the drafted nonland cards fall short of: what the critic must fix first. */
export function themeShortfalls(read: CommanderRead | null, nonland: readonly { typeLine: string }[]): { label: string; cardWord: string; have: number; target: number }[] {
  if (!read) return [];
  return read.themes.flatMap((t) => {
    if (!t.cardWord || t.target <= 0) return [];
    const have = nonland.filter((c) => hasWord(c.typeLine, t.cardWord!)).length;
    return have < t.target ? [{ label: t.label, cardWord: t.cardWord, have, target: t.target }] : [];
  });
}

/**
 * A card that protects the commander or the player's other creatures: it gives hexproof, shroud, ward, indestructible or protection
 * to something else (equipped, enchanted, target, other, or what you control), phases them out, counters a spell or ability, or taxes
 * attacks on you. A creature that only protects itself (Paradise Druid's hexproof, Iron-Shield Elf's or Tyvar's indestructible) does
 * not count: Hugh's Thranduil rebuild (2026-12-22) counted three of those, read 6 of 6, and never added his spare Lightning Greaves.
 * The gaps stop at a colon or a full stop, so "Tap another creature you control: Tyvar gains indestructible" is the creature's own.
 */
const KEEPS_SAFE = "(hexproof|shroud|ward|indestructible|protection from)";
const PROTECTS = new RegExp([
  `\\b(equipped|enchanted|target|another|other|each|all|(creatures|permanents) you control)\\b[^.:]{0,60}\\b(gains?|has|have|gets?)\\b[^.:]{0,40}\\b${KEEPS_SAFE}`,
  "\\b(target|creatures you control|permanents you control)\\b[^.:]{0,40}\\bphases? out",
  // Snakeskin Veil: "…on target creature you control. It gains hexproof…"
  `\\btarget\\b[^.:]{0,60}\\. (it|they) gains?\\b[^.:]{0,40}\\b${KEEPS_SAFE}`,
  "counter target ([\\w-]+ )*(spell|ability)",
  "can't attack you",
  "unless (its|their) controller pays",
].join("|"), "i");
/** A card protects when its text says so, or when the draft picked it to protect (role "protection"). */
export const protects = (c: { oracleText: string | null; role?: string | null }) => c.role === "protection" || PROTECTS.test(c.oracleText ?? "");

/** A shortfall the critic must fix first: a theme the read counts by type line, or protection the read asks for. */
export type Shortfall = { label: string; what: string; have: number; target: number; test: (c: { typeLine: string; oracleText: string | null; role?: string | null }) => boolean };

/** The read's countable needs the drafted nonland cards fall short of. */
export function readShortfalls(read: CommanderRead | null, nonland: readonly { typeLine: string; oracleText: string | null; role?: string | null }[]): Shortfall[] {
  const themes: Shortfall[] = themeShortfalls(read, nonland).map((t) => ({ label: t.label, what: `whose type line says ${t.cardWord}`, have: t.have, target: t.target, test: (c) => hasWord(c.typeLine, t.cardWord) }));
  if (!read?.protect) return themes;
  const have = nonland.filter(protects).length;
  return have < PROTECT_TARGET ? [...themes, { label: "Protection", what: "that protect the commander or your creatures (hexproof, indestructible, counters, attack taxes)", have, target: PROTECT_TARGET, test: protects }] : themes;
}

/** The read as the draft prompt shows it; empty when there is nothing to show. */
export function readBlock(read: CommanderRead | null): string {
  const wins = read?.wins ?? [];
  if (!read || (read.themes.length === 0 && read.notes.length === 0 && wins.length === 0)) return "";
  // A theme with no count is one the player added on the Strategy step: the read never weighed it, so no number is asked for.
  const themes = read.themes.map((t) => `- ${t.label}: ${t.target > 0 ? `about ${t.target} cards` : "a real share of the deck"}${t.cardWord ? ` (type line says ${t.cardWord})` : ""}. ${t.why}`);
  const notes = read.notes.map((n) => `- ${n}`);
  const asks = `WHAT THE COMMANDER'S TEXT ASKS FOR (read before the draft; carry every theme listed)\n${[...themes, ...notes].join("\n")}`;
  if (wins.length === 0) return asks;
  return `${asks}\nHOW IT WINS (carry at least one pool card for each, and list it in "winCons")\n${wins.map((w) => `- ${w}`).join("\n")}`;
}
