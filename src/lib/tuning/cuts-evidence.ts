import { WIN_NOTE_MAX } from "../how-deck-wins/words";
import { deckNameIndex, normalizeName } from "../synopsis/facts";
import { playerText } from "../model/player-text";
import type { MixRole } from "../decks/mix";
import { cutsAsk, cutsDrafted, cutsNamed } from "./cuts-ask";
import type { BracketFlag, CardCutFacts, CutFacts, MissingSignal, RoleFact } from "./cuts";
import { asksFewerCombos, protectedCombo } from "./combo-guard";
import { cheapReturns, heldPlan, protectedPlan, revealHits, wordsWithPlan, type HeldPlan, type WrittenPlan } from "./plan-line";
import { frontText } from "../cards/facet";
import type { ComboFact, ComboPieceState, NearComboFact } from "../synopsis/facts-extra";

/**
 * The evidence a Proposed cuts call is built from. Pure and client-safe. The facts are passed
 * through as counted figures with NO ranking and NO score: cards stay in the facts' name order, so
 * nothing anchors the model on an engine order. Ownership and price are never in the pack.
 *
 * Optional fields are ABSENT when they do not apply, so the prompt and the validator read presence.
 * A commander or locked card is already absent from `facts.cards`.
 */
/**
 * The deck's PLAN, as facts (prompt v2). Hugh's ruling of 2026-10-10: the plan is the best signal for
 * a cut, then the card's quality against the alternatives. Read by `readCutsPlan` from the same
 * Spellbook-backed layer the Overview uses, plus the commander's text and the colours the deck
 * actually leans on. Every field is optional in effect: a read that failed leaves it out.
 */
export type CutsPlan = {
  /** Infinite or game-ending combos the deck assembles, as the Overview facts name them. Null when the read failed. */
  combos: ComboFact[] | null;
  /** The ones it is exactly one card short of. */
  nearCombos: NearComboFact[] | null;
  /**
   * Every card the deck holds that is a piece of a combo it assembles or is one card short of, by
   * oracle id, read before the two lists above are capped. Null when the read failed. The lists
   * are what the prompt names; this is what a card's combo state is checked against.
   */
  comboPieces: ReadonlyMap<string, ComboPieceState> | null;
  /** The commander's (and partner's) own text, "Name: text", for the engine it asks the deck to run. */
  commanderText: string[];
  /** Nonland cards in the 99 whose mana cost needs each colour, most first. */
  colourNeeds: { colour: string; cards: number }[];
  /** Basic lands the deck holds, by type. */
  basics: { type: string; count: number }[];
  /** The colours each nonland card's mana cost asks for. A colourless card is absent. */
  needs: ReadonlyMap<string, string[]>;
};

export type CutsPackCard = {
  oracleId: string;
  name: string;
  quantity: number;
  typeLine: string;
  /** Mana value. */
  mv: number;
  /** Oracle text, when the caller supplied it. Catalog data: no player can type it. */
  text?: string;
  roles: MixRole[];
  inclusion?: { pct: number } | "offList";
  roleSurplus?: RoleFact;
  opensGap?: MixRole;
  curve?: { cmc: number; have: number; average: number };
  flags?: BracketFlag[];
  /** Set when the card is a piece of a combo the deck assembles, or a held piece of one a card short: from `plan.comboPieces`, so a combo the lists' cap left out still counts. */
  comboState?: ComboPieceState;
  /** A land that enters tapped: always, or only under a condition (a check land, a fast land). */
  entersTapped?: "always" | "sometimes";
  /** The colours the card's mana cost asks for. */
  needs?: string[];
  /** The strategies of the player's focus the card counts toward. */
  focus?: string[];
  /** Named with its type and cost alone (`BRIEF_LINE`). Find a deck for it's cut sets it on all but the likeliest cuts (`swaps/fits-cut.ts`). */
  brief?: true;
};

export type CutsPack = {
  over: number;
  /** The cuts the deck NEEDS from this run: `over`, up to `MAX_CUTS_PER_RUN` (`cutsAsk`). */
  ask: number;
  /** The most cuts this run SHOWS, so the player chooses `ask` of them: `ask` plus three, up to the same cap (`cutsNamed`). */
  named: number;
  /** The cuts the model is asked for: `named` and the stand-ins for what the checks take off (`cutsDrafted`). */
  drafted: number;
  commander: string;
  /** Names. Never cut. */
  keyCards: string[];
  /** The Key cards that are cut candidates, by oracle id: a Key card may be stored under one face
   *  name (`Fire` for `Fire // Ice`), so the validator compares ids, not spellings. */
  keyCardIds: string[];
  /** The player's words as a ready-to-embed `playerText` block, plus the raw text the validator quotes against. */
  intent: { raw: string; block: string } | null;
  /** How the deck wins, written with its Overview, with the cards it still holds, and the ones no cut may take (`protectedPlan`). */
  wins?: { plan: HeldPlan; kept: string[] };
  missing: MissingSignal[];
  support: { deckCount: number | null; listed: number } | null;
  roles: RoleFact[];
  curve: { cmc: number; have: number; average: number }[] | null;
  brackets: { flag: BracketFlag; cards: string[] }[];
  cards: CutsPackCard[];
  /** The pieces of assembled combos no cut may take, by oracle id: the rule Suggested changes v2 holds too (`protectedCombo`). */
  comboKept: string[];
  /** The expensive cards held to be revealed for their mana value, which no cut may take (`revealHits`). Absent with none. */
  hitsKept?: string[];
  /** The few cheap spells that bring a creature back in a creature deck, which no cut may take (`cheapReturns`). Absent with none. */
  returnsKept?: string[];
  /** The player's focus: its strategies, and the cards that carry them which no cut may take (`protectedFocus`). Absent with none. */
  focus?: { names: string[]; kept: string[] };
  /** The deck's plan; absent when the caller supplied none. */
  plan: CutsPlan | null;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** A land's tapped-ness from its text: "enters tapped" alone is always; any condition on it is sometimes. */
export function landEntersTapped(typeLine: string, text: string | undefined): "always" | "sometimes" | undefined {
  if (!/\bland\b/i.test(typeLine) || !text) return undefined;
  const sentences = text.split(/(?<=[.\n])\s*/).filter((t) => /enters( the battlefield)? tapped|enter tapped/i.test(t));
  if (sentences.length === 0) return undefined;
  const unconditional = sentences.some((t) => !/\b(unless|if you|you may pay|if a|if an|if there|if it|you may)\b/i.test(t) && !/untapped/i.test(t));
  return unconditional ? "always" : "sometimes";
}

function packCard(c: CardCutFacts, text: string | undefined, plan: CutsPlan | null, focus: string[]): CutsPackCard {
  // The front face alone: a spell with a tapped land on its back is not a land that enters tapped.
  const tapped = landEntersTapped(c.typeLine.split(" // ")[0], text === undefined ? undefined : frontText(text));
  const needs = plan?.needs.get(c.oracleId);
  const comboState = plan?.comboPieces?.get(c.oracleId);
  return {
    oracleId: c.oracleId,
    name: c.name,
    quantity: c.quantity,
    typeLine: c.typeLine,
    mv: c.cmc,
    ...(text ? { text } : {}),
    roles: c.roles,
    ...(c.inclusion ? { inclusion: c.inclusion.kind === "pct" ? { pct: round1(c.inclusion.pct) } : ("offList" as const) } : {}),
    ...(c.roleSurplus ? { roleSurplus: c.roleSurplus } : {}),
    ...(c.opensGap ? { opensGap: c.opensGap } : {}),
    ...(c.curve ? { curve: { cmc: c.curve.cmc, have: c.curve.have, average: round1(c.curve.average) } } : {}),
    ...(c.flags.length > 0 ? { flags: c.flags } : {}),
    ...(comboState ? { comboState } : {}),
    ...(tapped ? { entersTapped: tapped } : {}),
    ...(needs && needs.length > 0 ? { needs } : {}),
    ...(focus.length > 0 ? { focus } : {}),
  };
}

/**
 * How many other nonland cards the deck needs for each cut the run names before a focus card is closed to it. Below that
 * the focus IS most of the deck (a Goblin deck's Goblins), and keeping every one would only send the cuts to its ramp and
 * its answers: the prompt then prefers other cards and forbids none.
 */
export const FOCUS_KEEP_SPARE = 3;

/** The cards that carry the player's focus and no cut may take. Pure. `candidates` are the cards nothing else protects. */
export function protectedFocus(input: { carriers: ReadonlySet<string>; candidates: readonly { oracleId: string; typeLine: string }[]; needed: number }): string[] {
  const nonland = input.candidates.filter((c) => !/\bland\b/i.test(c.typeLine.split(" // ")[0]));
  const kept = nonland.filter((c) => input.carriers.has(c.oracleId));
  return nonland.length - kept.length >= input.needed * FOCUS_KEEP_SPARE ? kept.map((c) => c.oracleId) : [];
}

export function buildCutsPack(input: {
  facts: CutFacts;
  commanderName: string;
  keyCards: string[];
  intent: string | null;
  /** Whether `intent` is the player's note, not the deck's tagline. */
  intentIsNote?: boolean;
  /** How the deck wins, as its Overview holds it. */
  wins?: WrittenPlan | null;
  /** Every card of the list, locked ones included. */
  inDeck?: ReadonlySet<string>;
  /** Oracle text by oracle id, for the cards that should carry it. */
  texts?: ReadonlyMap<string, string>;
  /** The deck's plan (prompt v2). */
  plan?: CutsPlan;
  /** The player's focus: each strategy with the cards that count toward it. */
  focus?: readonly { name: string; oracleIds: readonly string[] }[];
}): CutsPack {
  const { facts, commanderName, keyCards, texts } = input;
  const plan = input.plan ?? null;
  // Resolved as the overview's own validator resolves a Key card: case, spacing and curly quotes
  // folded, and a face answering for its card unless two cards share it.
  const byName = deckNameIndex(facts.cards);
  const keyCardIds = [...new Set(keyCards.flatMap((k) => { const hit = byName.get(normalizeName(k)); return hit ? [hit.oracleId] : []; }))];
  // A locked card has no line in the prompt and still carries the plan, so the plan is held to the whole list.
  const wins = heldPlan(input.wins, input.inDeck ?? new Set(facts.cards.map((c) => c.oracleId)), input.intentIsNote ? input.intent : null);
  const intent = wordsWithPlan(input.intent, input.intentIsNote ?? false, wins);
  const pieces = plan?.comboPieces ?? null;
  const fewerCombos = asksFewerCombos(intent);
  const planKept = protectedPlan({ plan: wins, pieces, fewerCombos });
  const held = new Set([...keyCardIds, ...planKept]);
  // On the focus rule's terms, so a run always has other cards to name (`protectedFocus`).
  const hitsKept = protectedFocus({
    carriers: new Set(revealHits((plan?.commanderText ?? []).join("\n"), facts.cards.map((c) => ({ oracleId: c.oracleId, typeLine: c.typeLine, mv: c.cmc })))),
    candidates: facts.cards.filter((c) => !held.has(c.oracleId)),
    needed: cutsDrafted(facts.over),
  });
  const returnsKept = protectedFocus({
    carriers: new Set(cheapReturns(facts.cards.map((c) => ({ oracleId: c.oracleId, typeLine: c.typeLine, mv: c.cmc, text: texts?.get(c.oracleId) })))),
    candidates: facts.cards.filter((c) => !held.has(c.oracleId) && !hitsKept.includes(c.oracleId)),
    needed: cutsDrafted(facts.over),
  });
  const spokenFor = new Set([...held, ...hitsKept, ...returnsKept]);
  const comboKept = protectedCombo({
    pieces,
    candidates: facts.cards.filter((c) => !spokenFor.has(c.oracleId)),
    needed: cutsDrafted(facts.over),
    fewerCombos,
  });
  const focus = input.focus ?? [];
  return {
    over: facts.over,
    ask: cutsAsk(facts.over),
    named: cutsNamed(facts.over),
    drafted: cutsDrafted(facts.over),
    commander: commanderName,
    keyCards: [...keyCards],
    keyCardIds,
    comboKept,
    ...(hitsKept.length > 0 ? { hitsKept } : {}),
    ...(returnsKept.length > 0 ? { returnsKept } : {}),
    ...(wins ? { wins: { plan: wins, kept: planKept } } : {}),
    ...(focus.length === 0 ? {} : { focus: {
      names: focus.map((f) => f.name),
      kept: protectedFocus({
        carriers: new Set(focus.flatMap((f) => f.oracleIds)),
        candidates: facts.cards.filter((c) => !spokenFor.has(c.oracleId) && !comboKept.includes(c.oracleId)),
        needed: cutsDrafted(facts.over),
      }),
    } }),
    intent: intent === null ? null : {
      raw: intent,
      block: playerText("What the deck is for, in the player's own words", intent, WIN_NOTE_MAX),
    },
    missing: facts.missing,
    support: facts.support,
    roles: facts.roles,
    curve: facts.curve ? facts.curve.map((b) => ({ cmc: b.cmc, have: b.have, average: round1(b.average) })) : null,
    brackets: facts.brackets.map((b) => ({ flag: b.flag, cards: b.cards.map((c) => c.name) })),
    cards: facts.cards.map((c) => packCard(c, texts?.get(c.oracleId), plan, focus.filter((f) => f.oracleIds.includes(c.oracleId)).map((f) => f.name))),
    plan,
  };
}
