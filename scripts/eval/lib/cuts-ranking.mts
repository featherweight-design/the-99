/**
 * The tier-1 cut RANKING's baseline entry, kept so `pnpm eval:cuts` keeps reproducing what the model tier is scored against (free tier:
 * 10 of Hugh's 58 cuts, 1.1x chance). The ranking itself is the app's (`src/lib/tuning/cuts-ranking.ts`). Every flag is scored
 * (declared bracket null), as the baseline did.
 */
import { cutFacts, type CutSupport } from "../../../src/lib/tuning/cuts";
import { rankCuts, type CutWeights, type RankedCuts } from "../../../src/lib/tuning/cuts-ranking";
import type { DeckProfile } from "../../../src/lib/profile/types";

export { CUT_WEIGHTS, rankCuts, type CutCandidate, type CutReason, type CutWeights, type RankedCuts } from "../../../src/lib/tuning/cuts-ranking";

/** The baseline's entry point: facts with every flag named, then ranked. */
export function proposeCuts(input: {
  profile: DeckProfile;
  locked: ReadonlySet<string>;
  support: CutSupport | null;
  weights?: CutWeights;
}): RankedCuts {
  return rankCuts(cutFacts({ ...input, declaredBracket: null }), input.weights);
}
