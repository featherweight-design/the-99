/** A Tuning tool the hub can draw a tile for, in the hub's fixed order. */
export type HubTool = "suggested" | "mana" | "cuts";

/**
 * The tools the Tuning hub draws, in its fixed order. None has a switch of its own (Suggested changes'
 * retired 2026-11-01, Proposed cuts' 2026-10-31, the hub's never existed: orchestrator, 2026-10-11), and
 * the Analysis tab's is retired too (2026-11-01), so all three are always tools, and the hub (the `Tuning` section with
 * a tile per tool, the tools opening in place, and the trim line's `Proposed cuts →`) always draws.
 */
export const HUB_TOOLS: readonly HubTool[] = ["suggested", "mana", "cuts"];
