/**
 * The guided-build eval runner (plan "Guided build v2", Phase 1). Runs the eval set through the guided build AS THE APP
 * RUNS IT (`app.mts`) on staging's cloned eval account, scores every run with the code scorers (`score.mts`), and
 * writes, under `--out`:
 *  - `scores.jsonl`: one line per run (the case, mode, words, deck id, strategy, the score, the model calls' meters);
 *  - `report.md`: the arm's roll-up, overall and per mode.
 * Neither names a card or a price of the collection (the repository is public): the score's filler suspects are
 * written as a count, never by name. The decks themselves stay parked on staging for the review page, which reads
 * them there.
 *
 * SPEND. Every run's worst case is checked against the ledger's hard cap before the run starts (`ledger-guided-v2.jsonl`,
 * $60, Hugh's pre-approval 2026-12-20), recorded pending, and settled with the measured cost after. A run whose worst
 * case would cross the cap is not started, and the runner stops there.
 *
 *   tsx scripts/eval/guided/run.mts --arm baseline --out <dir> [--cases thranduil,yuriko] [--repeats 1] [--dry-run]
 */
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { BUDGET_CENTS, CASES, MODES, planRuns, runKeyId } from "./cases.mjs";
import { openGuidedApp, type CallUsage } from "./app.mjs";
import { failedScore, scoreRun, summarize, type Score } from "./score.mjs";
import { readLedger, record, refusal } from "../lib/ledger.mjs";
import { LEDGER_LIMITS } from "../../../src/lib/eval/ledger-limits";

const { values: args } = parseArgs({
  options: {
    arm: { type: "string", default: "baseline" },
    out: { type: "string" },
    cases: { type: "string" },
    repeats: { type: "string", default: "1" },
    ledger: { type: "string", default: "docs/superpowers/eval/ledger-guided-v2.jsonl" },
    "dry-run": { type: "boolean", default: false },
    // Lift a case's bracket to the free fill's own where the app would refuse it (see `app.mts`); the scores say which runs.
    "raise-bracket": { type: "boolean", default: false },
  },
});
if (!args.out) throw new Error("run: --out is required");
const out = args.out;
mkdirSync(out, { recursive: true });

const wanted = args.cases ? new Set(args.cases.split(",").map((s) => s.trim())) : null;
const cases = CASES.filter((c) => !wanted || wanted.has(c.id));
if (wanted && cases.length !== wanted.size) throw new Error(`run: unknown case in --cases (${[...wanted].filter((w) => !CASES.some((c) => c.id === w)).join(", ")})`);
const plan = planRuns(cases, { repeats: Number(args.repeats) });
console.log(`run: arm ${args.arm}, ${plan.length} runs over ${cases.length} cases`);
if (args["dry-run"]) {
  for (const k of plan) console.log(`  ${runKeyId(k)}`);
  process.exit(0);
}

const limits = LEDGER_LIMITS["ledger-guided-v2.jsonl"];
const url = process.env.EVAL_DATABASE_URL;
if (!url) throw new Error("run: EVAL_DATABASE_URL (staging) is not set");
const app = await openGuidedApp({ url, userId: process.env.EVAL_GUIDED_USER_ID ?? "", parkUserId: process.env.EVAL_GUIDED_PARK_USER_ID ?? "" });
const { UPGRADE_INPUT_CEILING_TOKENS, UPGRADE_MAX_TOKENS, UPGRADE_MODEL } = await import("../../../src/lib/precons/upgrade/constants");
const { worstCaseMicroUsd } = await import("../../../src/lib/model/prices");
// Two upgrade calls (the draft and its repair) at their ceilings, plus a cent for the note call.
const worstUsd = (2 * worstCaseMicroUsd(UPGRADE_MODEL, UPGRADE_INPUT_CEILING_TOKENS, UPGRADE_MAX_TOKENS, { cacheWrite: true })) / 1_000_000 + 0.01;
const runId = `${args.arm}-${new Date().toISOString()}`;
const scores: (Score & { mode: string; caseId: string; style: boolean })[] = [];
// Runs `--raise-bracket` lifted, by key, so the report can say which of its runs were judged at the fill's bracket.
const raised: string[] = [];
const lines = join(out, "scores.jsonl");
const spentOn = (calls: readonly CallUsage[]) => calls.reduce((n, x) => n + x.usd, 0);

try {
  for (const [i, k] of plan.entries()) {
    const c = cases.find((x) => x.id === k.caseId)!;
    const stop = refusal(readLedger(args.ledger), worstUsd, i / plan.length, { hardCapUsd: limits.hardCapUsd, askAtUsd: limits.askAtUsd ?? Number.POSITIVE_INFINITY });
    if (stop) {
      console.log(`run: stopping before ${runKeyId(k)}: ${stop}`);
      break;
    }
    const pending = `${runId}:${runKeyId(k)}`;
    record(args.ledger, { at: new Date().toISOString(), runId, source: "realtime:guided", usd: worstUsd, requests: 2, pending, note: "worst case" });
    const reference = c.reference ? await app.parkReference(c.reference) : [];
    // Filled by the run as each call returns, so a run that throws after a paid call still settles what it spent.
    const calls: CallUsage[] = [];
    try {
      const r = await app.runOne(c, k.mode, k.withWords, BUDGET_CENTS, calls, args["raise-bracket"]);
      const score = r.facts ? scoreRun(r.facts) : failedScore(r.begin);
      scores.push({ ...score, mode: k.mode, caseId: c.id, style: c.use === "style" });
      if (r.bracketRaisedFrom) raised.push(`${runKeyId(k)} (from ${r.bracketRaisedFrom})`);
      appendFileSync(lines, `${JSON.stringify({ arm: args.arm, key: runKeyId(k), ...k, deckId: r.deckId, strategy: r.strategy, offered: r.offered, begin: r.begin, bracketRaisedFrom: r.bracketRaisedFrom ?? null, score: { ...score, fillerSuspects: score.fillerSuspects.length }, calls: r.calls })}\n`);
      console.log(`  ${runKeyId(k)}: ${r.begin}${r.bracketRaisedFrom ? ` (bracket raised from ${r.bracketRaisedFrom})` : ""}, ${score.status}, ${score.swaps} swaps, $${(score.realBuyCents / 100).toFixed(2)} real buys, ${(score.latencyMs / 1000).toFixed(0)} s, $${spentOn(calls).toFixed(3)}${score.checks.length === 0 ? "" : `, checks ${score.checks.filter((x) => x.pass).length}/${score.checks.length}`}`);
    } catch (err) {
      console.log(`  ${runKeyId(k)}: error ${err instanceof Error ? err.message : String(err)}`);
      scores.push({ ...failedScore("error"), mode: k.mode, caseId: c.id, style: c.use === "style" });
      appendFileSync(lines, `${JSON.stringify({ arm: args.arm, key: runKeyId(k), ...k, error: err instanceof Error ? err.message : String(err) })}\n`);
    } finally {
      await app.unpark(reference);
      record(args.ledger, { at: new Date().toISOString(), runId, source: "realtime:guided", usd: spentOn(calls), requests: calls.length, settles: pending });
    }
  }
} finally {
  await app.close();
}

const table = (rows: Record<string, string>) => Object.entries(rows).map(([k, v]) => `| ${k} | ${v} |`).join("\n");
// Style reads (decks built from old cards, expected to differ) run and reach the review page but stay out of the roll-up.
const scored = scores.filter((s) => !s.style);
// Each per-deck check, by case: finished runs that passed it, and the values it read (land count, share, count).
const checkRows = cases.flatMap((c) => {
  const runs = scores.filter((s) => s.caseId === c.id && s.status === "done");
  const ids = [...new Set(runs.flatMap((s) => s.checks.map((k) => k.id)))];
  return ids.map((id) => {
    const hits = runs.flatMap((s) => s.checks.filter((k) => k.id === id));
    return `| ${c.id}${c.use === "style" ? " (style)" : ""} | ${id} | ${hits.filter((k) => k.pass).length}/${hits.length} | ${hits.map((k) => k.value).join(", ")} |`;
  });
});
const report = [
  `# Guided eval: ${args.arm}`,
  "",
  `${scores.length} scored runs, ${new Date().toISOString().slice(0, 10)}. Whole-deck money, held copies at a new copy's price.`,
  "",
  ...(raised.length === 0 ? [] : [`Bracket raised to the free fill's own on ${raised.length} runs, judged at that bracket: ${raised.join(", ")}.`, ""]),
  ...(scored.length === scores.length ? [] : [`Style reads (${scores.length - scored.length} runs) are left out of the roll-up below.`, ""]),
  "| Measure | All |", "|---|---|", table(summarize(scored)),
  ...MODES.flatMap((m) => ["", `## ${m}`, "", "| Measure | Value |", "|---|---|", table(summarize(scored.filter((s) => s.mode === m)))]),
  ...(checkRows.length === 0 ? [] : ["", "## Per-deck checks", "", "| Case | Check | Passed | Values |", "|---|---|---|---|", ...checkRows]),
  "",
].join("\n");
writeFileSync(join(out, "report.md"), report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
console.log(report);
