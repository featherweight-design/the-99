import type { SynopsisFacts } from "../synopsis/facts";
import { buildSynopsisPrompt } from "../synopsis/prompt";
import { stagesPromptOption } from "../synopsis/stages-run";
import type { CheckedSynopsis } from "../synopsis/types";
import { winPlanRules, type WinAsk } from "./plan";

/**
 * The plan ALONE, for an Overview written before plans were (`scripts/write-win-plans.mts`). The Overview stands as it is, so the
 * model is given it with the facts every Overview is written from, and answers with the plan and nothing else. The plan's own rules
 * and check are the Overview's (`plan.ts`).
 */
export function buildPlanAlonePrompt(facts: SynopsisFacts, overview: Pick<CheckedSynopsis, "overview" | "primer">, ask: Pick<WinAsk, "words" | "usual">): { system: string; user: string } {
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
