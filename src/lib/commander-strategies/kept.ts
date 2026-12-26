import { FAST_MANA_LIMIT, GAME_CHANGER_LIMIT } from "../bracket/rules";
import { CARD_CAP_CENTS } from "../precons/upgrade/constants";
import type { PoolMode } from "../guided/constants";
import type { StrategyKind } from "./types";

/** What decides whether a build can keep a strategy's card. `cents`: what a new copy costs now (`cheapestNow`); null when nobody sells one. */
export type StrategyCardFacts = { cents: number | null; gameChanger: boolean; fastMana: boolean; landDenial: boolean; extraTurn: boolean };
export type KeepLimits = { mode: PoolMode; bracket: 1 | 2 | 3 | 4 | 5; budgetCents: number | null;
  /** Cards the build keeps whatever the strategies say (the player's own and Keep cards): they use the limits up first. */
  first?: readonly string[] };
type Strategy = { kind: StrategyKind; hingeOracleId: string | null; cards: readonly { oracleId: string }[] };

/**
 * The strategies' cards a build keeps, by oracle id. PURE, and the one rule for the sheet's count, the create and the run's pool, so
 * the count is what the build does. A strategy is picked whole, not card by card, so its cards stay inside every limit the player set:
 * the bracket's ceilings, $12 for a card they have no free copy of (`docs/agents/held-copies.md` H2) and the budget's total. The whole
 * deck goes first and the card it leans on ahead of the rest, so that is what a small budget pays for.
 */
export function keptStrategyCards(strategies: readonly Strategy[], limits: KeepLimits, free: (id: string) => boolean, factsOf: (id: string) => StrategyCardFacts | undefined): Set<string> {
  const { mode, bracket } = limits;
  const gcMax = bracket === 5 ? Infinity : GAME_CHANGER_LIMIT[bracket];
  const fastMax = bracket >= 5 ? Infinity : bracket === 4 ? FAST_MANA_LIMIT[4] : 0;
  let room = mode === "budget" && limits.budgetCents !== null ? limits.budgetCents : Infinity;
  let gcs = 0, fast = 0;
  const kept = new Set<string>();
  const cost = (id: string, f: StrategyCardFacts) => (free(id) ? 0 : f.cents);
  const keep = (id: string, f: StrategyCardFacts) => { kept.add(id); room -= cost(id, f) ?? 0; gcs += Number(f.gameChanger); fast += Number(f.fastMana); };
  for (const id of new Set(limits.first)) { const f = factsOf(id); if (f && (mode !== "owned" || free(id))) keep(id, f); }
  const ids = [...strategies].sort((a, b) => Number(a.kind === "add") - Number(b.kind === "add"))
    .flatMap((s) => [...(s.hingeOracleId ? [s.hingeOracleId] : []), ...s.cards.map((c) => c.oracleId)]);
  for (const id of new Set(ids)) {
    const f = factsOf(id);
    if (!f || kept.has(id)) continue;
    if ((f.landDenial && bracket < 5) || (f.gameChanger && gcs >= gcMax) || (f.fastMana && fast >= fastMax) || (f.extraTurn && bracket < 4)) continue;
    const c = cost(id, f);
    if (c === null || c > room || (!free(id) && (mode === "owned" || c > CARD_CAP_CENTS))) continue;
    keep(id, f);
  }
  return new Set(ids.filter((id) => kept.has(id)));
}
