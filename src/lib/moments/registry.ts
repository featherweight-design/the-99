import type { SwitchName } from "../flags/registry";

/**
 * The seventeen moments (discovery R1, plus M17 Sample hand and M18 Guided build from their own handoffs, plan `2026-10-16-moments.md`), in the FIXED ORDER that breaks a tie: the order a
 * deck is made (handoff README, Q2). M16, the Friends Home card, is not a moment (Hugh, 2026-10-16): Home gets a
 * permanent Friends section instead, in a PR of its own. `tool` is the switch the moment's tool lives behind, or null
 * for a surface that has none (Top off, Card assignments; the friends moments since `SOCIAL_FRIENDS_ENABLED` retired; Stand-ins and Find a
 * deck since the swap tools' switch retired; Help me choose since its own did; Proposed cuts, Suggested changes and Mana Balance since
 * the Analysis tab's did):
 * off for a reader, the moment is absent. `after` names a moment that must be spent first, which is how Mana Balance
 * always takes a later visit than Suggested changes.
 *
 * Client-safe: a type import only.
 */
export const MOMENTS = [
  { id: "precons", m: "M14", tool: null },
  { id: "help-me-choose", m: "M12", tool: null },
  // Guided build (design_handoff_the99_final_refresh M1): on the Decks page's New deck button, for a reader with a deck and no run yet.
  { id: "guided-build", m: "M18", tool: "PRECON_UPGRADE_ENABLED" },
  { id: "top-off", m: "M1", tool: null },
  { id: "proposed-cuts", m: "M3", tool: null },
  { id: "suggested-changes", m: "M2", tool: null },
  { id: "mana-balance", m: "M4", tool: null, after: "suggested-changes" },
  // Sample hand (design_handoff_the99_sample_hand E4): on the deck header's Sample hand button, for a deck of 7+ cards.
  { id: "sample-hand", m: "M17", tool: null },
  { id: "card-assignments", m: "M7", tool: null },
  { id: "stand-ins", m: "M5", tool: null },
  { id: "friend-spares", m: "M6", tool: null },
  { id: "find-a-deck", m: "M8", tool: null },
  { id: "wishlist", m: "M9", tool: null },
  { id: "collection-sync", m: "M15", tool: null },
  { id: "lineup", m: "M13", tool: null },
  { id: "matchups", m: "M10", tool: null },
  { id: "friends-after-game", m: "M11", tool: null },
] as const satisfies readonly { id: string; m: string; tool: SwitchName | null; after?: string }[];

export type MomentId = (typeof MOMENTS)[number]["id"];

const RANK = new Map<string, number>(MOMENTS.map((m, i) => [m.id, i]));
const AFTER = new Map<string, string>(
  MOMENTS.flatMap((m) => ("after" in m ? [[m.id, m.after] as [string, string]] : [])),
);

export function isMomentId(v: unknown): v is MomentId {
  return typeof v === "string" && RANK.has(v);
}

/**
 * Which moment takes the visit, or none (STATES-moments, "A moment's life").
 *
 * - `onScreen`: the eligible anchors on screen when the tie window closed (the first one on screen, plus 600ms).
 * - `live`: the moments whose tool switch is on for this reader.
 * - `spent`: the reader's spent set, for good.
 * - `visitTaken`: this visit already showed a moment, on any screen, in any tab.
 *
 * One per visit; a spent moment never returns; a moment waiting on `after` is not yet eligible; and among what is left,
 * the fixed order decides. A loser is not spent.
 */
export function pickMoment(input: {
  onScreen: readonly string[];
  live: ReadonlySet<string>;
  spent: ReadonlySet<string>;
  visitTaken: boolean;
}): MomentId | null {
  if (input.visitTaken) return null;
  let best: MomentId | null = null;
  for (const id of input.onScreen) {
    if (!isMomentId(id) || !input.live.has(id) || input.spent.has(id)) continue;
    const after = AFTER.get(id);
    if (after !== undefined && !input.spent.has(after)) continue;
    if (best === null || RANK.get(id)! < RANK.get(best)!) best = id;
  }
  return best;
}
