import { PLAYER_TEXT_SYSTEM_RULE } from "../model/player-text";
import { deckNameIndex, normalizeName, type FactCard, type SynopsisFacts } from "../synopsis/facts";
import { buildSynopsisPrompt } from "../synopsis/prompt";
import { stagesPromptOption } from "../synopsis/stages-run";
import type { CheckedSynopsis } from "../synopsis/types";
import type { DeckGroup } from "./groups";
import { NOTE_RULE, PLAN_LIMITS, PLAN_SHAPE, TAGLINE_RULE, saysWords, winPlanRules, winWordLines, type WinAsk, type WinPlan } from "./plan";

/**
 * The plan ALONE, for an Overview written before plans were (`scripts/write-win-plans.mts`). The Overview stands as it is, so the
 * model is given it with the facts every Overview is written from, and answers with the plan and nothing else. The plan's own rules
 * and check are the Overview's (`plan.ts`).
 */
export function buildPlanAlonePrompt(facts: SynopsisFacts, overview: Pick<CheckedSynopsis, "overview" | "primer">, ask: Omit<WinAsk, "keep">): { system: string; user: string } {
  const { user } = buildSynopsisPrompt(facts, undefined, { v2: true, contract8: true, stages: stagesPromptOption(facts, undefined, ask) });
  const kept = [overview.overview, ...(overview.primer?.strategy ?? [])].filter((line): line is string => Boolean(line?.trim()));
  return {
    system: [
      "You write one part of a synopsis of a Magic: The Gathering Commander deck, for a player who has never seen the list. The rest is already written and is kept as it is: reply with \"wins\" and nothing else.",
      "Say how the deck plays, never how strong it is. Never mention a bracket, power level, tier, score, rating or cEDH, and never call the deck or a card strong, powerful, efficient or similar. Write in US English. Claim only what the cards' rules text says.",
      winPlanRules(ask),
      ...(kept.length > 0
        ? ["The Overview already written for this deck is given so that the plan can stand beside it. It may be loose or wrong about a card and may have left a part of the plan out: where it and a card's rules text differ, the card is right, and the plan says it right. Do not copy its sentences, but never leave something out because it is already there: many readers read only the plan."]
        : []),
    ].join("\n"),
    user: [user, ...(kept.length > 0 ? ["", "The Overview already written (kept as it is):", ...kept] : [])].join("\n"),
  };
}

/** The most cards of one left-out group the second ask reads: enough to see what the group does, and a group can hold twenty. */
const GAP_CARDS = 8;

/**
 * THE ONE MORE TRY, for a first plan that left out a main group. It reads the draft, the cards it names and the ones it left out, never the whole
 * deck again: sent whole, this ask cost as much as a third of the Overview it finishes, on both of the first two real ones (Hugh, 2026-12-25).
 */
export function buildSecondPlanPrompt(facts: Pick<SynopsisFacts, "cards" | "commanders">, ask: Omit<WinAsk, "keep" | "groups">, { plan, gaps }: { plan: WinPlan; gaps: readonly DeckGroup[] }): { system: string; user: string } {
  const byId = new Map(facts.cards.map((c) => [c.oracleId, c]));
  const byName = deckNameIndex(facts.cards);
  const line = (c: FactCard | undefined) => (c ? [`- ${c.name} (${c.typeLine})${c.universalStaple ? " (universal staple)" : ""}${c.oracleText ? `: ${c.oracleText.replace(/\s*\n\s*/g, " / ")}` : ""}`] : []);
  const shown = new Set<string>();
  /** Each card's text once. */
  const once = (ids: readonly string[]) => ids.filter((id) => !shown.has(id)).flatMap((id) => { shown.add(id); return line(byId.get(id)); });
  const commanders = facts.commanders.flatMap((n) => byName.get(normalizeName(n))?.oracleId ?? []);
  return {
    system: [
      "You finish the plan of a Magic: The Gathering Commander deck, for a player who has never seen the list: how the deck means to win. A first draft left out something many of the deck's cards do. Reply with \"wins\" and nothing else.",
      "Say how the deck plays, never how strong it is. Never mention a bracket, power level, tier, score, rating or cEDH, and never call the deck or a card strong, powerful, efficient or similar. Write in US English. Claim only what the cards' rules text says.",
      ...PLAN_SHAPE,
      "- Read the cards left out. When they are one of the things this deck is built to do, write the whole plan again with that in wins.text and in a part, joining or dropping the part that matters least when there are already four, and keep what the draft has right. When they only do it on the way to something the draft already says, reply with the draft as it is. You see only some of the deck, so claim nothing about the rest and use only the cards listed here.",
      ...PLAN_LIMITS,
      ...(ask.usual?.length ? ["- The usual ways of playing the commander are what many decks do, not what this one does. Never say or hint that anything comes from other decks."] : []),
      ...(ask.words.note?.trim() ? [NOTE_RULE] : ask.words.tagline?.trim() ? [TAGLINE_RULE] : []),
      ...(saysWords(ask.words) ? [PLAYER_TEXT_SYSTEM_RULE] : []),
    ].join("\n"),
    user: [
      "Commander:", ...once(commanders),
      // Its words and usual themes alone: every group with all its cards would be named again, unread.
      ...winWordLines({ words: ask.words, usual: ask.usual }),
      "", `The first draft: ${plan.text}`, ...plan.parts.map((p) => `- ${p.label}: ${p.cards.map((c) => c.name).join(", ")}`),
      "", "The draft's cards:", ...once(plan.parts.flatMap((p) => p.cards.map((c) => c.oracleId))),
      ...gaps.flatMap((g) => ["", `Left out: ${g.name}, ${g.copies} cards of the deck, such as ${g.cards.slice(0, GAP_CARDS).map((c) => c.name).join(", ")}. The text of those not given above:`, ...once(g.cards.slice(0, GAP_CARDS).map((c) => c.oracleId))]),
    ].join("\n"),
  };
}
