import { z } from "zod";

import { playerText, PLAYER_TEXT_SYSTEM_RULE } from "../model/player-text";
import { deckNameIndex, normalizeName, type SynopsisFacts } from "../synopsis/facts";
import { stagesResponseSchemaWireV3, turnNumbers } from "../synopsis/stages";
import { marksIn, rendered, strengthClaim } from "../synopsis/validate";
import type { CheckedSynopsis } from "../synopsis/types";
import type { DeckGroup } from "./groups";
import type { UsualPlay } from "./usual";
import { WIN_NOTE_MAX } from "./words";

/**
 * "How this deck wins" (`design/design_handoff_the99_how_this_deck_wins/`): the plan a player's Overview is written with, in the
 * same call. One short paragraph and up to four groups of the deck's cards, each under a short label. It is not a section: a plan
 * that fails its check is left out, the Overview stands without it, and no repair is sent for it. A precon's gets its plan afterwards (`scripts/write-win-plans.mts`).
 */
export type WinPlanPart = { label: string; cards: { oracleId: string; name: string }[] };
export type WinPlan = { text: string; parts: WinPlanPart[] };

export const WIN_PLAN = {
  /** The paragraph: about three lines in the Overview's column on desktop and five on a phone. */
  text: 260,
  /** A label holds one line over its cards; the prompt asks for `label`, and a little over still fits. */
  label: 22,
  labelMax: 28,
  parts: { min: 2, max: 4 },
  /** Thumbnails a group shows beside its neighbor on a phone. */
  cards: 3,
} as const;

// No cap here, on purpose: a reply over one fails to parse, which would take the whole Overview with it. `readWinPlan` cuts instead.
const winPlanReply = z.object({ text: z.string(), parts: z.array(z.object({ label: z.string(), cards: z.array(z.string()) })) });
export type WinPlanReply = z.infer<typeof winPlanReply>;
/** A player's Overview reply with the plan in it, for a call whose prompt asks for one. */
export const overviewWithPlanSchema = stagesResponseSchemaWireV3.extend({ wins: winPlanReply });
/** The plan alone, for an Overview written before plans were (`alone.ts`). */
export const planAloneSchema = z.object({ wins: winPlanReply });

/** What the player said about the deck: their note on how it wins, and the tagline, which counts only with no note. */
export type WinWords = { note: string | null; tagline: string | null };

/** What a prompt is told: the player's words, how the commander is usually played (`readUsual`), the deck's cards counted by what they do (`readGroups`), and on a repair or a section retry the plan already written, which stands. */
export type WinAsk = { words: WinWords; usual?: readonly UsualPlay[]; groups?: readonly DeckGroup[]; keep?: WinPlan };

/** What the reply's two fields hold, wherever a plan is asked for. */
export const PLAN_SHAPE = [
  `- wins.text: one paragraph of two sentences, at most ${WIN_PLAN.text} characters (aim for about ${Math.floor(WIN_PLAN.text * 0.7)}; one character over and the whole plan is thrown away). Plain words a new player follows: what the deck does, what that forces on the other players, and what ends the game. Name no card but the commander, not even as an example, by its short name and with no brackets. No turn number, no figures, no promise of winning.`,
  `- wins.parts: ${WIN_PLAN.parts.min} to ${WIN_PLAN.parts.max} groups, one for each part of the plan, in the order it happens. Each has a "label" of at most ${WIN_PLAN.label} characters saying what the part does as an order ("Fill your graveyard", "Make them fight"), and "cards": the 1 to ${WIN_PLAN.cards} cards of this decklist that carry that part best, by their exact names with no brackets. Read a card's rules text before you place it: it must do what the label says (a card that stops creatures from attacking never goes under one about making them attack, nor one that adds 2 damage under one about doubling it). Never the commander, never a land unless it carries the part, never a card marked "universal staple", and no card in two groups. These cards may also be named in the other sections, so the rule that each card is explained once does not cover them, and "wins" does not count toward the length limit on everything else.`,
] as const;

/** What no plan may claim, whichever ask wrote it: the check cannot tell. */
export const PLAN_LIMITS = [
  "- A card that gives its creatures or cards to the opponents does not build your own board: never place it under a part about yours.",
  "- An endless loop wins only when a card in it hurts the opponents or ends it. One the facts call a mandatory loop, or whose cards leave no choice to stop, is a draw: never call it a way to win.",
] as const;

export const NOTE_RULE = "- The player's note says how they mean this deck to win. Build the plan on it, every part of it, and let the overview and the stage lines agree with it. It rarely says everything: a way to win that several cards serve and the note leaves out stays in the plan beside it (\"also\" means there is more), unless the note speaks against it. When it can be read two ways, take the reading that several cards of the deck already serve. Never quote it, and never credit the deck with a card or an effect it does not have, even when the note names one.";
export const TAGLINE_RULE = "- The deck's tagline is a line the player wrote for fun. When any of it says how the deck plays, that part is the plan and outranks the commander: open wins.text with it, cover every part of it, and never say the opposite. A deck said to have several big creatures is not about one attacker; a deck said not to lean on its commander opens with its creatures or spells, and the commander is at most a help named after them. The cards still decide what the deck can do: set aside any part they do not serve, and never credit the deck with a card or an effect it does not have. When it says nothing about that (a joke, a boast, a story), set it aside and read the plan off the cards. Never quote it.";

/** The rule for the plan in the Overview's system prompt. */
export function winPlanRules({ words, usual = [], groups = [], keep }: WinAsk): string {
  if (keep) {
    return [
      "HOW THIS DECK WINS. The facts give the plan already written for this deck, which is kept as it is. What you rewrite agrees with it and never describes another way to win. Do not reply with it.",
      ...(saysWords(words) ? [PLAYER_TEXT_SYSTEM_RULE] : []),
    ].join("\n");
  }
  return [
    `HOW THIS DECK WINS. Also reply "wins": { text, parts }, shown in a box of its own under the overview. It says how this deck means to win, so that a player who has never seen the list gets the idea.`,
    ...PLAN_SHAPE,
    "- Say what the commander really does. Before you write wins.text, settle from the commander's own text what sets it off, how often (once each combat is not once for every spell), what it gives, and what decides the size of that. When the deck runs through the commander, wins.text says what has to happen and what the player gets for it: \"fills the board\" or \"makes value\" says neither. When most of the deck's cards win without the commander, open with what the creatures or spells do instead. Never say the deck builds up one creature unless its cards reward having just one: Auras, Equipment and counters go on whichever creatures it has. When the size of what it gives comes from one thing (the costliest spell, the damage of one hit), the plan is to make that one thing big, and wins.text says so.",
    "- Ask what several cards do TOGETHER that none of them says alone: small tokens beside effects that trade a creature for the next one in the library, or spells that can cost far less than their mana value beside a card that counts mana value. That is the heart of a deck, so it is in wins.text and has its own group. Mana, card draw and removal are a group only when they are what the deck is built to do; mana rocks that anyone would play are never one.",
    ...PLAN_LIMITS,
    "- Read the plan off the cards, not off the commander alone. A plan can have a half that seems to work against the other (giving opponents creatures, then stopping them from attacking), and a commander that punishes others for NOT doing something is fed by every card that stops them from doing it: when several cards serve such a half, it is part of the plan and gets its own group.",
    ...(usual.length > 0
      ? ["- The facts give the usual ways of playing this commander, its most common themes first. They are what many decks do, so they show what the cards may be for when no card says it alone. Go through every theme and count the cards of THIS list that serve it. One that several cards serve, above all one the commander's own abilities feed or finish, is part of the plan: wins.text says how it works from start to end (what goes in, what turns it into something better, what comes out), and it gets its own group. One that few cards serve is not this deck's: leave it out. The cards decide over the themes, and the player's own words over both. Never say or hint that this comes from other decks."]
      : []),
    ...(groups.some((g) => g.main)
      ? ["- The facts count this deck's cards by what they do, the most telling first, and mark the MAIN groups. Before you write, go through every main group and settle what it does for this deck. Each one is in the plan, in plain words in wins.text and as a part of wins.parts with cards from that group, unless its cards only do it on the way to something else the plan says. When two main groups are the same cards doing one thing, one part covers both. The groups marked support help the plan along and are not parts of it. The ones marked also are smaller: one is part of the plan when the player's note, the commander's text or its usual themes point to it, and may be left out otherwise. The group names are the app's own: never repeat them as labels, and say what the cards do here."]
      : []),
    ...(words.note?.trim()
      ? [NOTE_RULE]
      : words.tagline?.trim()
        ? [TAGLINE_RULE]
        : []),
    ...(saysWords(words) ? [PLAYER_TEXT_SYSTEM_RULE] : []),
  ].join("\n");
}

export const saysWords = (words: WinWords) => Boolean(words.note?.trim() || words.tagline?.trim());

/** The plan's lines in the Overview's user message: how the commander is usually played, the player's words (the note over the tagline), or the plan that is kept. */
export function winWordLines({ words, usual = [], groups = [], keep }: WinAsk): string[] {
  const plan = keep ? ["", `How this deck wins (kept): ${keep.text}`, ...keep.parts.map((p) => `- ${p.label}: ${p.cards.map((c) => c.name).join(", ")}`)] : [];
  // A plan that is kept stands, so nothing is left to read these for.
  return [...(keep ? [] : [...usualLines(usual), ...groupLines(groups)]), ...saidLines(words), ...plan];
}

function usualLines(usual: readonly UsualPlay[]): string[] {
  return usual.flatMap(({ commander, themes, line }) => [
    "",
    `Usual ways of playing ${commander} (many decks, not this one):${themes.length > 0 ? ` ${themes.join(", ")}.` : ""}${line ? ` ${line}` : ""}`,
  ]);
}

function groupLines(groups: readonly DeckGroup[]): string[] {
  if (groups.length === 0) return [];
  return ["", "This deck's cards by what they do (a card can be in several):", ...groups.map((g) => `- ${g.main ? "MAIN" : g.support ? "support" : "also"}: ${g.name}, ${g.copies} cards: ${g.cards.map((c) => c.name).join(", ")}`)];
}

function saidLines(words: WinWords): string[] {
  if (words.note?.trim()) return ["", playerText("The player's note on how this deck wins", words.note, WIN_NOTE_MAX)];
  if (words.tagline?.trim()) return ["", playerText("The deck's tagline, in the player's own words", words.tagline, WIN_NOTE_MAX)];
  return [];
}

/** The paragraph without the commander's name, whole or short ("Strong" for Strong, the Brutish Thespian): a name claims nothing. */
function withoutCommander(text: string, commanders: readonly string[]): string {
  const names = commanders.flatMap((n) => n.split(" // ")).flatMap((n) => [n, n.split(",")[0]]);
  return names.reduce((t, n) => t.replaceAll(n, " "), text);
}

/**
 * The plan as it is stored, or null when it does not hold up: a paragraph that is empty, too long, unfinished, states a turn or
 * talks about strength, or marks a card other than the commander, or fewer than two groups left once the cards the deck does not hold, the commander and repeats are out.
 */
export function readWinPlan(reply: WinPlanReply | undefined, facts: Pick<SynopsisFacts, "cards" | "commanders">): WinPlan | null {
  if (!reply) return null;
  const text = rendered(reply.text).replace(/\s+/g, " ").trim();
  if (text.length === 0 || text.length > WIN_PLAN.text || !/[.!?]["')\u2019\u201d]?$/.test(text)) return null;
  const deck = deckNameIndex(facts.cards);
  if (turnNumbers(text).length > 0 || strengthClaim(withoutCommander(text, facts.commanders))) return null;
  const used = new Set(facts.commanders.flatMap((n) => deck.get(normalizeName(n))?.oracleId ?? []));
  // Only the commander may be named, so a marked card is one the paragraph should not lean on, or one the deck does not hold.
  if (marksIn(reply.text).some((n) => !used.has(deck.get(normalizeName(n))?.oracleId ?? ""))) return null;
  const parts: WinPlanPart[] = [];
  for (const part of reply.parts) {
    const label = rendered(part.label).replace(/\s+/g, " ").trim().replace(/[.:]$/, "");
    if (label.length === 0 || label.length > WIN_PLAN.labelMax || strengthClaim(withoutCommander(label, facts.commanders))) continue;
    const cards: WinPlanPart["cards"] = [];
    for (const name of part.cards) {
      const card = deck.get(normalizeName(rendered(name)));
      if (!card || used.has(card.oracleId) || cards.length === WIN_PLAN.cards) continue;
      used.add(card.oracleId);
      cards.push({ oracleId: card.oracleId, name: card.name });
    }
    if (cards.length > 0) parts.push({ label, cards });
    if (parts.length === WIN_PLAN.parts.max) break;
  }
  return parts.length >= WIN_PLAN.parts.min ? { text, parts } : null;
}

/** What an Overview gains with its plan: the plan, and its cards in the Overview's card map (a card already there stands), so whatever reads that map (the preview art) covers them. */
export function planColumns(content: Pick<CheckedSynopsis, "cards">, wins: WinPlan): Pick<CheckedSynopsis, "wins" | "cards"> {
  const added = Object.fromEntries(wins.parts.flatMap((p) => p.cards.map((c) => [normalizeName(c.name), c])));
  return { wins, cards: { ...added, ...content.cards } };
}
