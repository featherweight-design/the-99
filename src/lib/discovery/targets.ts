import { MOMENTS, type MomentId } from "../moments/registry";

/**
 * Every control a halo can land on (discovery R2/R3, plan `2026-10-16-discovery-r2-r3.md`, decision 2): one closed set
 * for the landing (E11), Show me (C4) and the tour (E20). A moment's control is a target under the moment's own id. The
 * one tool with no moment, C2's Friends and pods, is named by the About entry that explains it (Stats for your decks
 * has one: `lineup`, M13). The tour's stops carry a `tour:` prefix.
 *
 * Client-safe: the moments registry is a constant.
 */
export const TOOL_TARGETS_WITHOUT_MOMENT = ["friends"] as const;

export const TOUR_TARGETS = [
  "tour:step-one",
  "tour:collection",
  "tour:commanders",
  "tour:decks",
  "tour:account",
  "tour:rules",
  "tour:banner",
  "tour:welcome",
  "tour:friends",
  "tour:install",
  // Collection's tour (walkthroughs plan, PR C): its five tabs and Add cards.
  "tour:collection-cards",
  "tour:collection-sets",
  "tour:collection-proxies",
  "tour:collection-history",
  "tour:collection-wishlist",
  "tour:collection-add",
  "tour:collection-update",
  // The deck tour (walkthroughs plan, PR D): the next-step box, Recommended mix and four tabs.
  "tour:deck-next",
  "tour:deck-mix",
  "tour:deck-deck",
  "tour:deck-analysis",
  "tour:deck-tuning",
  "tour:deck-games",
  // The Friends tour (walkthroughs plan, PR E): the head, Add a friend, the requests box, the friends list and Pods.
  "tour:friends-head",
  "tour:friends-add",
  "tour:friends-requests",
  "tour:friends-list",
  "tour:friends-pods",
  // A friend's page tour (walkthroughs plan, PR F): the friend strip's Decks, Spares and Wishlist tabs.
  "tour:friend-decks",
  "tour:friend-wishlist",
  "tour:friend-spares",
  // Commanders' tour (discovery r4): the place strip's Discover and Help me choose tabs.
  "tour:commanders-discover",
  "tour:commanders-choose",
] as const;

export type TargetId = MomentId | (typeof TOOL_TARGETS_WITHOUT_MOMENT)[number] | (typeof TOUR_TARGETS)[number];

export const TARGETS: readonly TargetId[] = [
  ...MOMENTS.map((m) => m.id),
  ...TOOL_TARGETS_WITHOUT_MOMENT,
  ...TOUR_TARGETS,
];

const KNOWN = new Set<string>(TARGETS);

export function isTargetId(v: unknown): v is TargetId {
  return typeof v === "string" && KNOWN.has(v);
}
