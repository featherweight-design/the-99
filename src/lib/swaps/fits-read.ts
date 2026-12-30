import { z } from "zod";

import { FIGURES, RANKS, SCORE_WORDS } from "../intake/the-read";
import { ROLES, THEMES } from "../labels/types";
import { keywordClaims } from "../synopsis/claims";
import { mendAbility } from "./close-abilities";
import { normalizeName, type FactCard } from "../synopsis/facts";
import { isPartOf } from "../tuning/quote-match";
import { FITS_READ_INPUT_CEILING, FITS_READ_TOP } from "./fits-read-limits";
import type { FitDeck, FitsRead } from "./fits";

export * from "./fits-read-limits";

/**
 * FIND A DECK, WITH A READ (brief `docs/superpowers/design-briefs/2026-10-11-find-a-deck-read.md`).
 * Pure: who the candidates are, the prompt in both layouts, the reply's shape, and the validator.
 * The loader is `fits-read-load.ts`. What a deck gives up is NOT chosen here: the player picks one
 * of the decks and its cut is found with Proposed cuts' evidence, prompt and checks (`fits-cut.ts`; Hugh, 2026-12-28).
 *
 * CANDIDATES are `loadFits`' own `open` set (its `fits`: no copy held, not led by the card, inside
 * the deck's colors) and nothing else, refused outright when the card is not commander-legal
 * (default 2). Each candidate's `need` is `shapeFits`'s. There is no second candidate rule here.
 *
 * DECKS AND CARDS BY KEY (lock 1; Help me choose's F5). Decks go in as `D1`, `D2`..., never by
 * name, because a deck's name is player-typed: no player text reaches this prompt, so `playerText`
 * is not needed. Cards go in as `C1`, `C2`..., one key per card across every block shown, and the
 * sentence names one only as the token `{C12}`; the app draws the name.
 *
 * NOTHING THE MODEL RETURNS IS TRUSTED (locks 1 to 3 and 10). Each failure drops that deck and is
 * counted by its reason (`FitsDropReason`); the rest move up.
 */

/**
 * Stored on each row (`prompt_version`). 4 (2026-12-28): the cut left this call for its own (`fits-cut.ts`).
 * 5 (2026-12-29): a sentence no longer has to name a card. Made to, it hung what is true of the whole deck on one card of it, and wrongly:
 * ninjutsu was said to put an unblockable Rogue into play. What a sentence rests on goes in `basis`, which is checked and never drawn.
 * 6 (2026-12-30): says what the card wants from a deck, then weighs every candidate, and only a real fit is listed (`REAL_FITS`). Each deck comes with
 * how many of its cards do each job by our labels. On ten cards run on real decks, 5 seldom said no and passed over decks that fed the card.
 */
export const FITS_READ_PROMPT_VERSION = 6;
/**
 * A sentence's drawn length, card tokens drawn as names. Refused over it, never cut. It was 240, and a true sentence a few words over that
 * failed a whole run when it was the only deck named (2026-12-29): the row wraps, so a longer line costs a line, not the reader's run.
 */
export const FITS_READ_SENTENCE_MAX_CHARS = 320;
/** What the prompt asks for. Well under what the validator allows, since replies run long. */
const SENTENCE_ASK_CHARS = 200;

/** The closed list a cite's job comes from: every label kind, role and theme space alike. */
export const FITS_READ_JOBS = [...new Set<string>([...ROLES, ...THEMES])] as [string, ...string[]];

export type FitsReadLayout = "per-press" | "cached-decks";

// ---- candidates --------------------------------------------------------------------------------

/**
 * The decks a read runs over: `loadFits`' open set, in its order, or none when the card is not
 * commander-legal (the door draws none either, but the read checks it itself).
 */
export function fitsReadCandidates(read: Pick<FitsRead, "card" | "fits">): FitDeck[] {
  if (!read.card.commanderLegal) return [];
  return read.fits;
}

// ---- inputs ------------------------------------------------------------------------------------

/** A card as the prompt shows it. `kinds` are its fresh label kinds (`card_labels`), maybe none. */
export type ReadCardFacts = {
  oracleId: string; name: string; typeLine: string; kinds: readonly string[];
  /** The validator's facts for a keyword claim (lock 2), and the text a Key card is printed with. Absent, the
   *  keyword rule decides nothing for the card (`claims.ts` `cardHas`). */
  oracleText?: string | null;
  keywords?: readonly string[];
};
export type ReadTextCard = ReadCardFacts & { oracleText: string };

/** Where a deck's plan text came from: a v2 Overview (contracts 11, 12, 13), an older one, or none. */
export type PlanSource = "v2" | "older" | "none";

/** One of the player's decks, independent of the card asked about: the cached layout's block. */
export type FitsDeckBlock = {
  deckId: string;
  commanders: readonly ReadTextCard[];
  /** The newest passing Overview's prose and strategy, marks drawn as names; null with none. */
  plan: { source: Exclude<PlanSource, "none">; text: string } | null;
  /** The leading themes of a deck with no plan. Not in the prompt since 6, which counts every deck's cards by job; kept because the stored
   *  hashes hold them (`candidateHashes`), and without them every such deck's reads would show as out of date. */
  themes: readonly { kind: string; n: number }[];
  /** The 99, one row per card, commanders not included. */
  list: readonly ReadCardFacts[];
  /** The Overview's Key cards, resolved to this list (never cut). */
  keyCardIds: readonly string[];
  /** The deck's never-cut cards (`liveLockedIds`), for the read's staleness (`candidateHashes`). Never in this prompt. */
  lockedIds: readonly string[];
};

/** What a candidate deck carries about THIS card: its need in the card's role and the inclusion. */
export type CandidateFacts = {
  deckId: string; need: FitDeck["need"]; inclusion: number | null;
  /** The basic lands, by oracle id, this deck may cut for the card (`fits-read-basics.ts`, Hugh's rule:
   *  lands over the target, and the basic's color not left short). Absent or empty, no basic may go. */
  basicCuts?: readonly string[];
};

export type FitsReadInputs = {
  card: ReadTextCard;
  /** Every deck a prompt may show, in a stable order. */
  decks: readonly FitsDeckBlock[];
  /** The candidates, in the free list's order. */
  candidates: readonly CandidateFacts[];
};

// ---- the prompt --------------------------------------------------------------------------------

/** What a card would be in one deck. The first three are fits, and the app lists no other (`REAL_FITS`). */
const FITS = ["commander", "several", "better", "anywhere", "little"] as const;
const REAL_FITS: ReadonlySet<string> = new Set(["commander", "several", "better"] satisfies (typeof FITS)[number][]);

export const fitsReadSchema = z.object({
  /** What a deck has to have for the card to do more than usual, written before any deck is judged by it. */
  wants: z.string(),
  /** Every candidate, weighed before any is picked: asked for the picks alone, the model passed over decks and argued for weak ones. */
  weighed: z.array(z.object({ deck: z.string(), here: z.string(), fit: z.enum(FITS) })),
  // Unbounded, as Help me choose's: a sixth pick or a long sentence must not fail the whole reply.
  picks: z.array(z.object({
    deck: z.string(),
    /** The deck's cards that show the sentence true, by key: checked to be that deck's, never drawn. Asked for first, so the sentence follows from them. */
    basis: z.array(z.string()),
    sentence: z.string(),
    cites: z.array(z.object({ key: z.string(), job: z.enum(FITS_READ_JOBS) })),
  })),
});
type AskedReply = z.infer<typeof fitsReadSchema>;
/** The reply as the validator takes it. The model must weigh the decks; the stand-in read and the tests, which call no model, need not. */
export type FitsReadReply = Pick<AskedReply, "picks"> & Partial<AskedReply>;

export const FITS_READ_RULES = [
  "You help a Magic: The Gathering Commander player see which of their decks a card actually serves, and how.",
  "Decks are named only by key (D1, D2...). Cards are named only by key (C1, C2...): every card shown has one, and the same card has the same key in every deck.",
  "You are given one card, and candidate decks that could legally run it. For each candidate where the card does a real job for that deck's plan, write ONE sentence on specifically how it serves that plan: what it does together with that deck's own cards or commander, or which part of the deck's written plan it advances.",
  "Before each sentence, fill `basis`: the keys of one to four cards of that deck, its commander included, that show the sentence is true. The player never sees them. A deck where you can name none is not a fit.",
  "Say what is true at the level it is true. When the reason holds for the whole deck, its commander or a kind of card it runs many of, say that and name no card: \"You gain life on most turns, so this pays you without any setup.\" Name a card only when that card does something here the deck's others do not. Test it: if the sentence would hold as well with another card of the deck in that place, leave the name out.",
  "Name a card in a sentence only as its key in braces, for instance {C12}, and only a card from that deck's list, its commander, or the card being asked about. Never write a card's name yourself, and never write a deck's name.",
  "The commander is given with its text, and so are the Key cards where it is shown, the rest of the list with type and labels only. Take what a card does from its text. Of a card without text, say only what its type line and labels show, and leave its name out when you are not certain. Check the type line before you say a mechanic works on a card: a mechanic that belongs to one creature type says nothing about a creature of another.",
  "An ability belongs to the cards that print it: say the commander's own of the commander alone, and of the other cards only what they have.",
  "Quote only the plan text shown for that same deck, exactly as written. Never invent a quote.",
  `A sentence is at most ${SENTENCE_ASK_CHARS} characters with the card names drawn in. It never contains a digit, a percentage, a score, a rank, or words like best, great, strong or perfect. That includes rules notation: never write "+1/+1" or "3 damage"; write "a +1/+1 counter" as "a counter" and "3 damage" as "damage".`,
  "In `cites`, give every card your sentence names, and the card being asked about, each with the one job it does in your sentence. The job must be one of the labels shown beside that card; a card shown with no labels cannot be cited.",
  "First write `wants`, at most 50 words: from the card's own text alone, what a deck has to have for this card to do more than usual. Take each part of the text in turn: what feeds it or turns it on, every way a deck could do that, and what pays off what it does. For a card that works from the graveyard, that is every way to put it there: mill, discard and sacrifice.",
  "Then fill `weighed`, one entry for every candidate, in order. `here`, at most 15 words: which of the things in `wants` that deck has, on its commander, in its counts or in its list. A deck need not name the card's theme in its plan to have them: look for the cards. \"Cards by job\" says how many of that deck's cards do each job, so it shows what the deck runs many of when its plan does not say. Look for the decks that feed what this card needs, and for those that pay off what it does. A count is only a sign: the card's own text has to do something with those cards.",
  "Then `fit`, by the first of these that is true. \"commander\": it feeds what the commander's own text does, or the commander makes it do more than it would in most decks. \"several\": it does more there because of a whole group of the deck's cards, not one or two of them. \"better\": it does a job the deck needs clearly better than the cards the deck already has for it, never said of a deck that has only a few of the things in `wants`. \"anywhere\": it would do about the same in most decks, such as removal, damage, mana, cards or a body, or its only tie is one that any card of its type or cost would have, such as a trigger that every spell sets off. \"little\": less than that. Only the first three are fits. When you would have to add that it is slow, small or replaceable there, it is \"anywhere\".",
  `List at most ${FITS_READ_TOP} decks, the deck it helps most first, from those three kinds of fit alone. Most cards fit one to three decks and many fit none: then return no picks, which is a good answer.`,
].join("\n");

/** Rules text on one line, as the prompts carry it. */
export function oneLine(text: string): string {
  return text.replace(/\s*\n\s*/g, " / ").trim();
}

/** One key per card across every block, in block order, then the card asked about. Pure and stable. */
export function assignCardKeys(card: { oracleId: string }, decks: readonly FitsDeckBlock[]): Map<string, string> {
  const out = new Map<string, string>();
  const add = (id: string) => { if (!out.has(id)) out.set(id, `C${out.size + 1}`); };
  for (const d of decks) {
    for (const c of d.commanders) add(c.oracleId);
    for (const c of d.list) add(c.oracleId);
  }
  add(card.oracleId);
  return out;
}

const kindsOf = (k: readonly string[]) => (k.length > 0 ? ` [${k.join(", ")}]` : " [no labels]");

/** How many of a deck's cards, commander included, our labels give each job, the most first. A card with a job twice counts once. */
export function jobCounts(d: Pick<FitsDeckBlock, "commanders" | "list">): { kind: string; n: number }[] {
  const n = new Map<string, number>();
  for (const c of [...d.commanders, ...d.list]) for (const k of new Set(c.kinds)) if (k !== "land") n.set(k, (n.get(k) ?? 0) + 1);
  return [...n].map(([kind, count]) => ({ kind, n: count })).sort((a, b) => b.n - a.n || a.kind.localeCompare(b.kind));
}

/** A deck as the model reads it: independent of the card asked about. `keyTexts`: its Key cards with their rules text, so a sentence that leans on one has it to read. */
export function deckBlock(deckKey: string, d: FitsDeckBlock, keyOf: ReadonlyMap<string, string>, keyTexts = true): string {
  const k = (id: string) => keyOf.get(id) ?? "?";
  const lines = [`${deckKey}`];
  for (const c of d.commanders) lines.push(`Commander ${k(c.oracleId)} ${c.name} (${c.typeLine})${kindsOf(c.kinds)}: ${oneLine(c.oracleText)}`);
  if (d.plan) lines.push(`Plan (the deck's written Overview): ${d.plan.text}`);
  else lines.push("Plan: none written.");
  lines.push(`Cards by job: ${jobCounts(d).map((t) => `${t.kind} ${t.n}`).join(", ") || "none labeled"}.`);
  const factsOf = new Map(d.list.map((c) => [c.oracleId, c]));
  const textOf = (id: string) => (keyTexts ? factsOf.get(id)?.oracleText : null);
  const withText = d.keyCardIds.filter((id) => textOf(id));
  if (d.keyCardIds.length > 0) lines.push(`Key cards: ${d.keyCardIds.map(k).join(", ")}.`);
  for (const id of withText) lines.push(`${k(id)} text: ${oneLine(textOf(id)!)}`);
  lines.push("List:");
  for (const c of d.list) lines.push(`${k(c.oracleId)} ${c.name} (${c.typeLine})${kindsOf(c.kinds)}`);
  return lines.join("\n");
}

function cardBlock(card: ReadTextCard, keyOf: ReadonlyMap<string, string>): string {
  return `The card: ${keyOf.get(card.oracleId)} ${card.name} (${card.typeLine})${kindsOf(card.kinds)}: ${oneLine(card.oracleText)}`;
}

function candidateLine(deckKey: string, c: CandidateFacts): string {
  const need = c.need ? `has ${c.need.have} ${c.need.role} cards against a target of ${c.need.target}` : "no measured need in the card's role";
  const inc = c.inclusion === null ? "no inclusion figure is recorded for the card with this commander" : `the card is run by ${Math.round(c.inclusion)}% of decks with this commander`;
  return `${deckKey}: ${need}; ${inc}.`;
}

export type FitsReadPrompt = {
  system: string;
  user: string;
  /** Whether the system prompt is the cacheable prefix (the cached-decks layout). */
  cacheSystem: boolean;
  /** Every deck key the call was shown, to its deck id. */
  deckOf: ReadonlyMap<string, string>;
  /** Every card key the call was shown, to its oracle id. */
  cardOf: ReadonlyMap<string, string>;
};

/**
 * The prompt. `per-press`: the rules alone as the system prompt, and the card with the candidates'
 * blocks in the user message. `cached-decks`: the rules and EVERY deck's block as a byte-stable,
 * cacheable system prompt, and the card with the candidates' keys in the user message.
 */
export function buildFitsReadPrompt(inputs: FitsReadInputs, layout: FitsReadLayout): FitsReadPrompt {
  // A reader with many decks is read without the Key cards' text rather than refused.
  const whole = promptWith(inputs, layout, true);
  return fitsReadTokens(whole) > FITS_READ_INPUT_CEILING ? promptWith(inputs, layout, false) : whole;
}

/** A prompt's size as the ceiling counts it: over what it comes to. */
export const fitsReadTokens = (p: Pick<FitsReadPrompt, "system" | "user">) => Math.ceil((p.system.length + p.user.length) / 3);

function promptWith(inputs: FitsReadInputs, layout: FitsReadLayout, keyTexts: boolean): FitsReadPrompt {
  const byId = new Map(inputs.decks.map((d) => [d.deckId, d]));
  const shown = layout === "cached-decks"
    ? inputs.decks
    : inputs.candidates.flatMap((c) => byId.get(c.deckId) ?? []);
  const keyOf = assignCardKeys(inputs.card, shown);
  const deckKeyOf = new Map(shown.map((d, i) => [d.deckId, `D${i + 1}`]));
  const blocks = shown.map((d) => deckBlock(deckKeyOf.get(d.deckId)!, d, keyOf, keyTexts));
  const candidates = inputs.candidates.filter((c) => deckKeyOf.has(c.deckId));
  const candidateLines = candidates.map((c) => candidateLine(deckKeyOf.get(c.deckId)!, c));
  const card = cardBlock(inputs.card, keyOf);
  const system = layout === "cached-decks"
    ? `${FITS_READ_RULES}\n\nThe player's decks:\n\n${blocks.join("\n\n")}`
    : FITS_READ_RULES;
  const user = layout === "cached-decks"
    ? [card, "", `Candidate decks: ${candidates.map((c) => deckKeyOf.get(c.deckId)).join(", ")}. Only these may be listed.`, ...candidateLines].join("\n")
    : [card, "", "Candidate decks:", ...candidateLines, "", blocks.join("\n\n")].join("\n");
  return {
    system,
    user,
    cacheSystem: layout === "cached-decks",
    deckOf: new Map([...deckKeyOf].map(([id, k]) => [k, id])),
    cardOf: new Map([...keyOf].map(([id, k]) => [k, id])),
  };
}

// ---- validation --------------------------------------------------------------------------------

export type FitsDropReason =
  /** 1. The deck key was never shown, or names a deck that is not a candidate, or repeats one. */
  | "unknownDeck" | "notCandidate" | "duplicateDeck"
  /** 2. A card key (sentence or cite) that is not that deck's, its commander's or the card's. */
  | "cardOutsideDeck"
  /** 4. A quoted phrase that is not in the deck's stored plan. */
  | "falseQuote"
  /** 5. Nothing of the deck's behind it: no card by key, no plan quote and no card in `basis`. */
  | "noCitation"
  /** 6. Over length, a figure or score word, or a stray brace. */
  | "tooLong" | "figureOrScore" | "malformed"
  /** 7. A cite's job the card's labels do not carry, or a keyword credited to a card whose text and
   *  keywords lack it (lock 2, the Overview's `keyword_not_on_card` rule). */
  | "jobMismatch" | "keywordClaim"
  | "tooMany"
  /** The reply weighed its decks, and not this one as a real fit. Left out as if never named, so it is not in `returned` either. */
  | "weakFit";

export type FitsSentencePart = { text: string } | { card: string } | { quote: string };
export type FitsPick = {
  deckId: string;
  parts: FitsSentencePart[];
  /** The card that made room, on a read from before prompt 4. Null since: the read's one cut is on its row (`IncludedCut`). */
  cut: string | null;
  cites: { oracleId: string; job: string }[];
};
/**
 * `outcome` (handoff audit F5): `picks` when at least one deck survived; `noFit` when the model named
 * no deck, or only ones it weighed as no real fit, a real answer that may be stored; `failed` when it named decks and every one failed
 * validation, which is a failed read (refunded, never stored as a no-fit).
 */
export type FitsReadOutcome = "picks" | "noFit" | "failed";
/** `returned`: how many decks the reply put forward as real fits, what a thin read is measured against (`readRefunds`). */
export type FitsReadValidated = { outcome: FitsReadOutcome; picks: FitsPick[]; returned: number; drops: Partial<Record<FitsDropReason, number>> };

const CARD_TOKEN = /\{(C\d+)\}/g;
/** A phrase in straight or curly double quotes. */
const QUOTE = /["“]([^"“”]+)["”]/g;

/** Whole-word, case-sensitive: whether `text` names `name` outright rather than by key. */
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A card name as a whole word, any case; a possessive (`Barrowgoyf's`) still names it. */
const nameSource = (name: string) => `(?<![\\p{L}\\p{N}'])${escapeRe(name)}(?![\\p{L}\\p{N}])`;

function namesOutright(text: string, name: string): boolean {
  return new RegExp(nameSource(name), "iu").test(text);
}

/**
 * Turns every card of `names` written outright in a text part into a card part, longest name first,
 * so the app draws it as it draws a key (lock 1: every card name in the line is the app's). A name
 * the reply spelled out is the same card as its key, and leaving it as prose would draw a name the
 * app did not.
 */
function tokenizeNames(parts: FitsSentencePart[], names: readonly { id: string; name: string }[]): FitsSentencePart[] {
  if (names.length === 0) return parts;
  const byLower = new Map(names.map((n) => [n.name.toLowerCase(), n.id]));
  const re = new RegExp([...names].sort((a, b) => b.name.length - a.name.length).map((n) => nameSource(n.name)).join("|"), "giu");
  return parts.flatMap((p): FitsSentencePart[] => {
    if (!("text" in p)) return [p];
    const out: FitsSentencePart[] = [];
    let last = 0;
    for (const m of p.text.matchAll(re)) {
      const id = byLower.get(m[0].toLowerCase());
      if (!id) continue;
      if (m.index! > last) out.push({ text: p.text.slice(last, m.index) });
      out.push({ card: id });
      last = m.index! + m[0].length;
    }
    if (last < p.text.length) out.push({ text: p.text.slice(last) });
    return out;
  });
}

const BASICS = new Set(["Plains", "Island", "Swamp", "Mountain", "Forest", "Wastes"]);

/**
 * The picks that count, in the reply's order, at most `FITS_READ_TOP`. Each rule that fails drops
 * that deck and is counted. Pure.
 */
export function validFitsRead(args: {
  reply: FitsReadReply;
  prompt: Pick<FitsReadPrompt, "deckOf" | "cardOf">;
  inputs: FitsReadInputs;
}): FitsReadValidated {
  const { reply, prompt, inputs } = args;
  const candidates = new Set(inputs.candidates.map((c) => c.deckId));
  const byId = new Map(inputs.decks.map((d) => [d.deckId, d]));
  const subject = inputs.card;
  // Every card shown: its name and labels, for drawing a token and checking a cite's job.
  const facts = new Map<string, ReadCardFacts>();
  for (const d of inputs.decks) for (const c of [...d.commanders, ...d.list]) facts.set(c.oracleId, c);
  facts.set(subject.oracleId, subject);
  const nameOf = new Map([...facts].map(([id, c]) => [id, c.name]));
  // The keyword rule's facts, keyed by ORACLE ID (two cards may share a name): the line is marked
  // by id below, so a claim is checked against the very card the key named. A card loaded without
  // its text decides nothing (`cardHas`).
  const factsOf = new Map([...facts.values()].map((c): [string, FactCard] => [normalizeName(c.oracleId), {
    oracleId: c.oracleId, name: c.name, typeLine: c.typeLine, quantity: 1, categories: [],
    oracleText: c.oracleText ?? null, ...(c.keywords ? { keywords: [...c.keywords] } : {}),
  }]));
  const shownNames = [...prompt.cardOf.values()].flatMap((id) => {
    const n = nameOf.get(id);
    return n && n.length >= 4 && !BASICS.has(n) ? [{ id, name: n }] : [];
  });

  const drops: Partial<Record<FitsDropReason, number>> = {};
  const drop = (r: FitsDropReason) => { drops[r] = (drops[r] ?? 0) + 1; };
  const seen = new Set<string>();
  const picks: FitsPick[] = [];

  const real = reply.weighed && new Set(reply.weighed.filter((w) => REAL_FITS.has(w.fit)).map((w) => w.deck.trim()));
  // A key that was never shown is left to `check`, which counts it as the invention it is.
  const offered = reply.picks.filter((p) => !real || real.has(p.deck.trim()) || !prompt.deckOf.has(p.deck.trim()));
  for (let i = offered.length; i < reply.picks.length; i++) drop("weakFit");
  for (const p of offered) {
    const fail = check(p);
    if (typeof fail === "string") { drop(fail); continue; }
    if (picks.length === FITS_READ_TOP) { drop("tooMany"); continue; }
    seen.add(fail.deckId);
    picks.push(fail);
  }
  const outcome: FitsReadOutcome = picks.length > 0 ? "picks" : offered.length === 0 ? "noFit" : "failed";
  return { outcome, picks, returned: offered.length, drops };

  function check(p: FitsReadReply["picks"][number]): FitsPick | FitsDropReason {
    // 1. A deck the call was shown, a candidate, once.
    const deckId = prompt.deckOf.get(p.deck.trim());
    if (!deckId) return "unknownDeck";
    if (!candidates.has(deckId)) return "notCandidate";
    if (seen.has(deckId)) return "duplicateDeck";
    const deck = byId.get(deckId);
    if (!deck) return "unknownDeck";
    const allowed = new Set([...deck.list.map((c) => c.oracleId), ...deck.commanders.map((c) => c.oracleId), subject.oracleId]);
    const ownDeck = new Set([...deck.list.map((c) => c.oracleId), ...deck.commanders.map((c) => c.oracleId)]);
    const resolve = (key: string) => prompt.cardOf.get(key.trim().replace(/^\{|\}$/g, ""));

    // Parse the sentence into text, card tokens and quotes.
    const text = p.sentence.trim().replace(/\s+/g, " ");
    const parts: FitsSentencePart[] = [];
    let last = 0;
    for (const m of text.matchAll(CARD_TOKEN)) {
      const id = prompt.cardOf.get(m[1]);
      // 2. Every card the sentence names is that deck's, its commander's or the card's.
      if (!id || !allowed.has(id)) return "cardOutsideDeck";
      const before = text.slice(last, m.index);
      if (before) parts.push(...splitQuotes(before));
      parts.push({ card: id });
      last = (m.index ?? 0) + m[0].length;
    }
    const tail = text.slice(last);
    if (tail) parts.push(...splitQuotes(tail));
    // A card of this deck's (or the card itself) written outright is drawn as the card.
    parts.splice(0, parts.length, ...tokenizeNames(parts, shownNames.filter((s) => allowed.has(s.id))));

    // An ability said of cards that have only its near namesake is set right, or the sentence goes.
    const named = parts.flatMap((x) => ("card" in x ? [facts.get(x.card) ?? {}] : []));
    const said = parts.flatMap((x) => ("text" in x ? [x.text] : [])).join(" ");
    const mended = mendAbility(said, named, [...deck.commanders, ...deck.list]);
    if (mended === null) return "keywordClaim";
    if (mended !== said) parts.splice(0, parts.length, ...parts.map((x) => ("text" in x ? { text: mendAbility(x.text, [], [...deck.commanders, ...deck.list]) ?? x.text } : x)));
    const own = parts.flatMap((x) => ("text" in x ? [x.text] : [])).join(" ");
    // 6. A stray brace is a token the parse did not take; a figure or score word reads as a rank. A
    // stray quote mark is a quote the parse did not take (unclosed, or spanning a card token), which
    // would otherwise reach the reader unchecked against the plan (4).
    if (/[{}"“”]/.test(own)) return "malformed";
    // 2, by name: a card shown in the prompt written outright must still be this deck's.
    for (const s of shownNames) if (!allowed.has(s.id) && namesOutright(own, s.name)) return "cardOutsideDeck";
    // The cites resolve inside the deck too (2).
    const cites: FitsPick["cites"] = [];
    for (const c of p.cites) {
      const id = resolve(c.key);
      if (!id || !allowed.has(id)) return "cardOutsideDeck";
      cites.push({ oracleId: id, job: c.job });
    }
    const basis = p.basis.map(resolve);
    if (basis.some((id) => !id || !allowed.has(id))) return "cardOutsideDeck";
    // 4. Every quote is a true quote of this deck's stored plan.
    const quotes = parts.flatMap((x) => ("quote" in x ? [x.quote] : []));
    for (const q of quotes) if (!isPartOf(deck.plan?.text ?? null, q)) return "falseQuote";
    // 5. At least one of this deck's cards (its commander included) behind it, named or in `basis`, or a plan quote.
    const citesDeck = parts.some((x) => "card" in x && ownDeck.has(x.card)) || basis.some((id) => id !== undefined && ownDeck.has(id));
    if (!citesDeck && quotes.length === 0) return "noCitation";
    // 6. No figure, score word or rank in the model's own words; a true quote may hold a figure.
    if (FIGURES.test(own) || SCORE_WORDS.test(own) || RANKS.test(own)) return "figureOrScore";
    const drawn = parts.map((x) => ("card" in x ? nameOf.get(x.card) ?? "" : "quote" in x ? `"${x.quote}"` : x.text)).join("");
    if (drawn.trim().length === 0 || drawn.length > FITS_READ_SENTENCE_MAX_CHARS) return "tooLong";
    // 7. A keyword the line credits to a card is on that card (`keywordClaims`, the Overview's rule).
    const marked = parts.map((x) => ("card" in x ? `[[${x.card}]]` : "quote" in x ? `"${x.quote}"` : x.text)).join("");
    if (keywordClaims(marked, factsOf).length > 0) return "keywordClaim";
    // 7. Each cite's job is a label kind that card carries.
    for (const c of cites) if (!(facts.get(c.oracleId)?.kinds ?? []).includes(c.job)) return "jobMismatch";
    return { deckId, parts, cut: null, cites };
  }
}

function splitQuotes(text: string): FitsSentencePart[] {
  const out: FitsSentencePart[] = [];
  let last = 0;
  for (const m of text.matchAll(QUOTE)) {
    const before = text.slice(last, m.index);
    if (before) out.push({ text: before });
    out.push({ quote: m[1] });
    last = (m.index ?? 0) + m[0].length;
  }
  const tail = text.slice(last);
  if (tail) out.push({ text: tail });
  return out;
}
