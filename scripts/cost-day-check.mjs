// The daily cost check (`.github/workflows/cost-check-daily.yml`). READ-ONLY: one GET against Vercel's billing charges.
// Exits 1 when one of the last two complete billing days is over `vercelDayUsd`, or when the charges cannot be read.
import { appendFileSync } from "node:fs";
import { completeDays, fetchCharges } from "./lib/cost-sources.mjs";
import { THRESHOLDS } from "./lib/cost-thresholds.mjs";

const token = process.env.VERCEL_USAGE_TOKEN, teamId = process.env.COST_CHECK_VERCEL_TEAM_ID;
if (!token || !teamId) throw new Error("VERCEL_USAGE_TOKEN or COST_CHECK_VERCEL_TEAM_ID is not set");

const now = new Date();
const rows = await fetchCharges({ token, teamId, from: new Date(now.getTime() - 4 * 86_400_000), to: now });
// Two days, not one: a charge that reaches the bill late is still caught the next morning.
const days = completeDays(rows, now).slice(-2);
const limit = THRESHOLDS.vercelDayUsd;
const red = days.some((d) => d.costUsd > limit);

const lines = [`## Daily cost check: ${red ? "**RED**" : "green"}`, "", `Vercel usage, team-wide, without the plan seat. Limit: $${limit} a day.`, ""];
for (const d of days) {
  lines.push(`- **${d.day}: $${d.costUsd.toFixed(2)}**${d.costUsd > limit ? " (over)" : ""}`);
  for (const s of d.services.slice(0, 5)) lines.push(`  - ${s.name}: $${s.costUsd.toFixed(2)}`);
}
const md = lines.join("\n") + "\n";
console.log(md);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
process.exit(red ? 1 : 0);
