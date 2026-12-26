import { FAST_MANA_LIMIT, GAME_CHANGER_LIMIT } from "../bracket/rules";
import { CARD_CAP_CENTS } from "../precons/upgrade/constants";
import type { PoolMode } from "../guided/constants";
import type { StrategyKind } from "./types";

/** What decides whether a build can keep a strategy's card. `cents`: what a new copy costs now (`cheapestNow`); null when nobody sells one. */
export type StrategyCardFacts = { cents: number | null; gameChanger: boolean; fastMana: boolean; landDenial: boolean; extraTurn: boolean };
export type KeepLimits = { mode: PoolMode; bracket: 1 | 2 | 3 | 4 | 5; budgetCents: number | null;
  /** Cards the build keeps whatever the strategies say (the player's own and Keep cards): they use the limits up first. */
  first?: readonly string[] };
/** Why a strategy's card is not in the deck, as Ready says it. `held`: the only copies are in the player's other decks. */
export type StrategyOut = "owned" | "held" | "price" | "unsold" | "budget" | "bracket" | "words";
type Strategy = { kind: StrategyKind; hingeOracleId: string | null; cards: readonly { oracleId: string }[] };

/**
 * Each of the strategies' cards, by oracle id, with what keeps it out, or null for one the build keeps. PURE, and the one rule for the
 * sheet's count, the create and the run's pool, so the count is what the build does. A strategy is picked whole, not card by card, so its cards stay inside every limit the player set:
 * the bracket's ceilings, $12 for a card they have no free copy of (`docs/agents/held-copies.md` H2) and the budget's total. The whole
 * deck goes first and the card it leans on ahead of the rest, so that is what a small budget pays for.
 */
export function judgeStrategyCards(strategies: readonly Strategy[], limits: KeepLimits, free: (id: string) => boolean, factsOf: (id: string) => StrategyCardFacts | undefined): Map<string, StrategyOut | null> {
  const { mode, bracket } = limits;
  const gcMax = bracket === 5 ? Infinity : GAME_CHANGER_LIMIT[bracket];
  const fastMax = bracket >= 5 ? Infinity : bracket === 4 ? FAST_MANA_LIMIT[4] : 0;
  let room = mode === "budget" && limits.budgetCents !== null ? limits.budgetCents : Infinity;
  let gcs = 0, fast = 0;
  const judged = new Map<string, StrategyOut | null>();
  const cost = (id: string, f: StrategyCardFacts) => (free(id) ? 0 : f.cents);
  const keep = (id: string, f: StrategyCardFacts) => { judged.set(id, null); room -= cost(id, f) ?? 0; gcs += Number(f.gameChanger); fast += Number(f.fastMana); };
  for (const id of new Set(limits.first)) { const f = factsOf(id); if (f && (mode !== "owned" || free(id))) keep(id, f); }
  const ids = [...strategies].sort((a, b) => Number(a.kind === "add") - Number(b.kind === "add"))
    .flatMap((s) => [...(s.hingeOracleId ? [s.hingeOracleId] : []), ...s.cards.map((c) => c.oracleId)]);
  for (const id of new Set(ids)) {
    const f = factsOf(id);
    if (!f || judged.has(id)) continue;
    if (mode === "owned" && !free(id)) { judged.set(id, "owned"); continue; }
    if ((f.landDenial && bracket < 5) || (f.gameChanger && gcs >= gcMax) || (f.fastMana && fast >= fastMax) || (f.extraTurn && bracket < 4)) { judged.set(id, "bracket"); continue; }
    const c = cost(id, f);
    if (c === null || c > CARD_CAP_CENTS || c > room) judged.set(id, c === null ? "unsold" : c > CARD_CAP_CENTS ? "price" : "budget");
    else keep(id, f);
  }
  return new Map(ids.flatMap((id) => (judged.has(id) ? [[id, judged.get(id) ?? null] as const] : [])));
}

/** The cards `judgeStrategyCards` keeps. */
export function keptStrategyCards(...args: Parameters<typeof judgeStrategyCards>): Set<string> {
  return new Set([...judgeStrategyCards(...args)].flatMap(([id, out]) => (out === null ? [id] : [])));
}
