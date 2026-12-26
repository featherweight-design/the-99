import type { SynopsisFacts } from "../synopsis/facts";
import { buildSynopsisPrompt } from "../synopsis/prompt";
import { stagesPromptOption } from "../synopsis/stages-run";
import type { CheckedSynopsis } from "../synopsis/types";
import type { DeckGroup } from "./groups";
import { winPlanRules, type WinAsk, type WinPlan } from "./plan";

/**
 * The plan ALONE, for an Overview written before plans were (`scripts/write-win-plans.mts`). The Overview stands as it is, so the
 * model is given it with the facts every Overview is written from, and answers with the plan and nothing else. The plan's own rules
 * and check are the Overview's (`plan.ts`).
 */
export function buildPlanAlonePrompt(facts: SynopsisFacts, overview: Pick<CheckedSynopsis, "overview" | "primer">, ask: Omit<WinAsk, "keep">, /** A first plan and the main groups it left out, for the one more try. */ draft?: { plan: WinPlan; gaps: readonly DeckGroup[] }): { system: string; user: string } {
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
    user: [user, ...(kept.length > 0 ? ["", "The Overview already written (kept as it is):", ...kept] : []), ...(draft ? draftLines(draft) : [])].join("\n"),
  };
}

function draftLines({ plan, gaps }: { plan: WinPlan; gaps: readonly DeckGroup[] }): string[] {
  return [
    "", `A first draft of the plan: ${plan.text}`, ...plan.parts.map((p) => `- ${p.label}: ${p.cards.map((c) => c.name).join(", ")}`),
    `It leaves out ${gaps.map((g) => `${g.name} (${g.cards.map((c) => c.name).join(", ")})`).join("; ")}. Read those cards again. When they are one of the things this deck is built to do, write the whole plan with that in wins.text and in a part, joining or dropping the part that matters least when there are already four, and keep what the draft has right. When they only do it on the way to something the draft already says, reply with the draft as it is.`,
  ];
}
