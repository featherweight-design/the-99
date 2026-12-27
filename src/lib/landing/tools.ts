import { landingCopy } from "../copy/landing";
import { GUIDED_V2_UNITS } from "../guided/constants";
import { RUN_UNITS } from "../tuning/v2/charge";

const TOOLS = landingCopy.tools;
export type Tool = (typeof TOOLS)[number] | typeof landingCopy.upgradeTool | typeof landingCopy.guidedTool;

/** What one run of a tool takes: 2 for Suggested changes under v2.
 *  Upgrade this precon charges what the caller carries (`UPGRADE_UNITS`) and the Guided build `GUIDED_V2_UNITS` (the launch build), never a figure typed here. */
export function runCost(tool: Tool, suggestedTwo: boolean, upgradeUnits: number): number {
  return tool.id === "upgrade" ? upgradeUnits : tool.id === "guided" ? GUIDED_V2_UNITS : tool.id === "suggested" && suggestedTwo ? RUN_UNITS : 1;
}

/**
 * The paid tools, by what a run costs (Hugh, 2026-12-26): the landing page lists the most credits first (`down`), Where
 * credits work the fewest (`up`). Tools that cost the same keep the copy's order. The Guided build and Upgrade this precon
 * are listed only while Upgrade's switch is on (addendum credits, call 6; About refresh R2, G7).
 */
export function listedTools(upgrade: { units: number } | null, order: "down" | "up" = "down"): readonly Tool[] {
  const tools: Tool[] = upgrade ? [...TOOLS, landingCopy.upgradeTool, landingCopy.guidedTool] : [...TOOLS];
  // A small Suggested changes run takes 1, so it sits between the 1-credit tools and the ones that always take 2.
  const cost = (t: Tool) => runCost(t, true, upgrade?.units ?? 0) - (t.id === "suggested" ? 0.5 : 0);
  return tools.sort((a, b) => (order === "up" ? cost(a) - cost(b) : cost(b) - cost(a)));
}
