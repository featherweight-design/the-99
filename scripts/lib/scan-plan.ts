// Which images card scanning's server index should hold, as keys. The rule is the research lab's
// (`scripts/research/card-scan/build_catalog.py` + `plan_sets.py`, gallery `all`) restated over the app's own
// catalog tables plus Scryfall's `default_cards` facts the tables do not store (paper, oversized, image quality; the planner CLI folds the last into `paper`):
//
//   - an oracle is indexed only when its layout is a game layout and the catalog holds an image for it;
//   - a printing is indexed only when it is a paper printing, not oversized, and has an image;
//   - an oracle with no indexed printing is dropped, and so is its every printing;
//   - every indexed printing has a front row; a back row only for a double-faced layout whose printing has a
//     back image.
//
// Pure: `scripts/scan-index-plan.ts` supplies the rows, and `scan-plan.test.mts` pins each rule.

/** Layouts that are not cards a player holds (`NON_GAME_LAYOUTS` in the lab's `common.py`). */
export const NON_GAME_LAYOUTS: ReadonlySet<string> = new Set([
  "planar", "scheme", "vanguard", "front_card", "token", "double_faced_token", "art_series", "emblem",
]);

/** Layouts whose one card has two faces to scan (`DFC` in the lab's `plan_sets.py`). */
export const DFC_LAYOUTS: ReadonlySet<string> = new Set(["transform", "modal_dfc", "meld", "reversible_card"]);

export type PlanOracle = { oracleId: string; layout: string; imageUri: string | null };
export type PlanPrinting = {
  scryfallId: string;
  oracleId: string;
  imageUri: string | null;
  backImageUri: string | null;
};
export type PlanKey = { scryfallId: string; face: "front" | "back"; oracleId: string; url: string };

/** `paper`: Scryfall ids whose bulk entry is on paper and not oversized. */
export function planScanKeys(oracles: readonly PlanOracle[], printings: readonly PlanPrinting[], paper: ReadonlySet<string>): PlanKey[] {
  const layout = new Map<string, string>();
  for (const o of oracles) if (!NON_GAME_LAYOUTS.has(o.layout) && o.imageUri) layout.set(o.oracleId, o.layout);
  const out: PlanKey[] = [];
  for (const p of printings) {
    const l = layout.get(p.oracleId);
    if (l === undefined || !p.imageUri || !paper.has(p.scryfallId)) continue;
    out.push({ scryfallId: p.scryfallId, face: "front", oracleId: p.oracleId, url: p.imageUri });
    if (DFC_LAYOUTS.has(l) && p.backImageUri) out.push({ scryfallId: p.scryfallId, face: "back", oracleId: p.oracleId, url: p.backImageUri });
  }
  return out;
}

/** The planned keys the index does not hold. `held` is `"<scryfall id> <face>"`. */
export function missingScanKeys(planned: readonly PlanKey[], held: ReadonlySet<string>): PlanKey[] {
  return planned.filter((k) => !held.has(`${k.scryfallId} ${k.face}`));
}

/** The most index rows the catalog may fail to plan (as a share of the index) before a run trusts nothing it says. */
export const MAX_UNPLANNED_SHARE = 0.01;

/**
 * Why a plan must not be acted on, or null. An index row the catalog no longer plans is normal in small numbers (a
 * printing went digital-only, an image was withdrawn); a catalog that fails to plan more than 1% of the index is a
 * partial or wrong one (a truncated refresh, the wrong bulk file), and a delta computed from it is not to be trusted
 * with production.
 */
export function catalogShortfall(planned: readonly PlanKey[], held: ReadonlySet<string>): string | null {
  const plannedKeys = new Set(planned.map((k) => `${k.scryfallId} ${k.face}`));
  let unplanned = 0;
  for (const k of held) if (!plannedKeys.has(k)) unplanned++;
  if (held.size > 0 && unplanned > held.size * MAX_UNPLANNED_SHARE) {
    return `the catalog plans ${plannedKeys.size} keys but fails to plan ${unplanned} of the index's ${held.size} rows (over ${MAX_UNPLANNED_SHARE * 100}%): it is partial or wrong`;
  }
  return null;
}
