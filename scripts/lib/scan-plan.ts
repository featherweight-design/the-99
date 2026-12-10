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

import { TOKEN_SCAN_LAYOUTS } from "../../src/lib/cards/game-card";

/** Layouts that are not cards a player holds (`NON_GAME_LAYOUTS` in the lab's `common.py`). */
export const NON_GAME_LAYOUTS: ReadonlySet<string> = new Set([
  "planar", "scheme", "vanguard", "front_card", "token", "double_faced_token", "art_series", "emblem",
]);

/** Layouts whose one card has two faces to scan (`DFC` in the lab's `plan_sets.py`). */
export const DFC_LAYOUTS: ReadonlySet<string> = new Set(["transform", "modal_dfc", "meld", "reversible_card"]);

/** The bulk entry's facts that decide whether its image may be indexed. */
export type BulkImageFacts = { games?: string[]; oversized?: boolean; image_status?: string };

/**
 * Which indexes a Scryfall bulk entry's image may enter. A card needs a `highres_scan`, so a spoiler-week card waits
 * for the next run. A TOKEN also takes a `lowres` image: Scryfall holds some tokens (163 of 3,216 printings on
 * 2026-12-09, among them TDM 0008, 0009, 0010 and 0016) at `lowres` for months, and their art is simple enough that
 * the lowres embedding still lands near the player's frame (measured 0.48 to 0.72 against saved scans of those four,
 * where the nearest other row scored 0.36 to 0.38). A `placeholder` or missing image is never indexed.
 */
export function scanEligibility(raw: BulkImageFacts): { card: boolean; token: boolean } {
  const paper = Array.isArray(raw.games) && raw.games.includes("paper") && !raw.oversized;
  return { card: paper && raw.image_status === "highres_scan", token: paper && (raw.image_status === "highres_scan" || raw.image_status === "lowres") };
}

export type PlanOracle = { oracleId: string; layout: string; imageUri: string | null };
export type PlanPrinting = {
  scryfallId: string;
  oracleId: string;
  imageUri: string | null;
  backImageUri: string | null;
};
export type PlanKey = { scryfallId: string; face: "front" | "back"; oracleId: string; url: string };

/** `paper`: Scryfall ids whose bulk entry is on paper, not oversized, with a high-resolution scan (`scanEligibility().card`). */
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

export type PlanToken = { oracleId: string; layout: string };

/**
 * Keys for token printings (token PR 5). Opt-in: `scan-index-plan.ts` reads tokens only under `--tokens`, which the
 * workflow passes on the staging leg alone, so the production index stays free of token rows until the owner
 * publishes them. A token has no image of its own, so only the printing's counts. A printing is indexed when it is
 * paper and eligible as a token (`scanEligibility().token`: a `lowres` image counts, unlike a card's) and its token's layout is in `TOKEN_SCAN_LAYOUTS`; a `double_faced_token`
 * printing with a back image also gets a back row. `PlanPrinting.oracleId` is the TOKEN oracle id.
 */
export function planTokenScanKeys(tokens: readonly PlanToken[], printings: readonly PlanPrinting[], paper: ReadonlySet<string>): PlanKey[] {
  const layout = new Map<string, string>();
  for (const t of tokens) if (TOKEN_SCAN_LAYOUTS.has(t.layout)) layout.set(t.oracleId, t.layout);
  const out: PlanKey[] = [];
  for (const p of printings) {
    const l = layout.get(p.oracleId);
    if (l === undefined || !p.imageUri || !paper.has(p.scryfallId)) continue;
    out.push({ scryfallId: p.scryfallId, face: "front", oracleId: p.oracleId, url: p.imageUri });
    if (l === "double_faced_token" && p.backImageUri) out.push({ scryfallId: p.scryfallId, face: "back", oracleId: p.oracleId, url: p.backImageUri });
  }
  return out;
}

/** The planned keys the index does not hold. `held` is `"<scryfall id> <face>"`. */
export function missingScanKeys(planned: readonly PlanKey[], held: ReadonlySet<string>): PlanKey[] {
  return planned.filter((k) => !held.has(`${k.scryfallId} ${k.face}`));
}

/** The most index rows whose printing the catalog may lack (as a share of the index) before a run trusts nothing it says. */
export const MAX_UNKNOWN_SHARE = 0.01;

/**
 * Why a plan must not be acted on, or null. `printingIds` is every scryfall id in the catalog's `printings`; `held` is
 * `"<scryfall id> <face>"`. An index row the catalog plans no longer is normal and large (measured 12-05 on staging:
 * 3.4% of rows, digital or low-resolution printings the lab's gallery included), so the plan's own gap cannot signal a
 * bad catalog. A printing the catalog does not hold at all is the signal: staging has none, and more than 1% of the
 * index missing from `printings` means a truncated refresh or the wrong database, and a delta computed from it is not
 * to be trusted with production.
 */
export function catalogShortfall(printingIds: ReadonlySet<string>, held: ReadonlySet<string>): string | null {
  let unknown = 0;
  for (const k of held) if (!printingIds.has(k.slice(0, k.indexOf(" ")))) unknown++;
  if (held.size > 0 && unknown > held.size * MAX_UNKNOWN_SHARE) {
    return `the catalog lacks the printing of ${unknown} of the index's ${held.size} rows (over ${MAX_UNKNOWN_SHARE * 100}%): it is partial or wrong`;
  }
  return null;
}
