/**
 * `pnpm eval:ai-cost-shortlist [--spend] [--n 6] [--ledger file] [--seal key]`: Help me choose with no filter, its commander
 * list read in one call (as until 2026-12-25, but uncached: the app then also paid 1.25x to write a cache no press read) and dealt across calls under Haiku's long-prompt rate (as the app does now),
 * over the same asks. The split runs twice, so its difference from the one call can be read against its own run-to-run change.
 *
 * The app's own pieces in its order (`finishTheRead` in `src/lib/intake/the-read-run.ts`): inputs, shortlist, merge, judgement.
 * READS staging only, through `connectStaging`; reserves no credit and writes to no database. The asks are written for this
 * eval, never a player's own words.
 *
 * THIS REPOSITORY IS PUBLIC, and so are its Actions logs: the log carries counts only, and the picks leave sealed
 * (`lib/seal.mts`), since a reason can name a deck an account owns.
 *
 * SPEND: dry by default (`spend-flag.mts`), under the hard cap the `ai-cost` evals share. Each call's worst case is on the
 * ledger before it is sent, and its meter replaces it after.
 */
import "../lib/env.mjs";

import { parseArgs } from "node:util";

import { LEDGER_LIMITS } from "../../src/lib/eval/ledger-limits";
import type { ReadFilters } from "../../src/lib/intake/the-read";
import { acquireRunLock, readLedger, record, spent } from "./lib/ledger.mjs";
import { sealed, sealKeyOf } from "./lib/seal.mjs";
import { isDryRun, SPEND_OPTIONS } from "./lib/spend-flag.mjs";

const CAP_USD = LEDGER_LIMITS["ledger-ai-cost.jsonl"].hardCapUsd;

const ASKS = [
  "a horrors deck that's scary and a little nasty",
  "a Landfall deck that feels different from the usual ones",
  "something political where I help other players and still win",
  "an artifact deck that builds up slowly and then does everything at once",
  "a sacrifice deck with lots of small creatures",
  "I like casting big splashy spells and copying them",
];
/** One call for the whole list, then the split twice. */
const ARMS = [{ id: "one", perCall: Infinity }, { id: "split", perCall: undefined }, { id: "split-again", perCall: undefined }] as const;

const { values: args } = parseArgs({
  options: {
    ...SPEND_OPTIONS, arm: { type: "string", default: "main" }, n: { type: "string", default: String(ASKS.length) }, send: { type: "string", default: "direct" }, seal: { type: "string", default: "" },
    ledger: { type: "string", default: "docs/superpowers/eval/ledger-ai-cost.jsonl" },
  },
});
const n = Number(args.n);
if (!Number.isInteger(n) || n < 1) throw new Error("eval:ai-cost-shortlist: --n is not 1 or more");
const asks = ASKS.slice(0, n);
const log = (line: string) => console.log(line);

if (isDryRun(args)) {
  log(`${asks.length} asks x ${ARMS.length} arms. Hard cap $${CAP_USD}, spent $${spent(readLedger(args.ledger)).toFixed(2)}. Dry run: nothing read or called; pay with --spend.`);
  process.exit(0);
}

const sealKey = sealKeyOf(args.seal);
acquireRunLock(args.ledger);
// The direct host, not the pooler: `connectStaging`'s read-only setting is the session's (as `tuning-compare.mts`).
process.env.THE_99_NEON_STAGING_DIRECT = process.env.THE_99_NEON_STAGING_DIRECT?.replace("-pooler.", ".");
const { connectStaging } = await import("./lib/staging.mjs");
const db = await connectStaging();
const { sql } = await import("drizzle-orm");
const { callModel } = await import("../../src/lib/model/client");
const { costMicroUsd, worstCaseMicroUsd } = await import("../../src/lib/model/prices");
const lim = await import("../../src/lib/intake/limits");
const { loadJudgeCandidates, loadTheReadInputs, shortlistPrefixes } = await import("../../src/lib/intake/the-read-run");
const read = await import("../../src/lib/intake/the-read");

// The app's own logs can carry a failed query with its parameters (card and account ids), so only a log's opening tag is kept.
console.error = console.warn = (first: unknown) => { process.stderr.write(`${/^\[[\w.-]+\] \w+/.exec(String(first))?.[0] ?? "a shared read logged an error"}\n`); };
/** A message of this script's own, safe for the public log; any other error is logged by its name alone. */
class Told extends Error {}
// Node prints an uncaught error whole, a failed query's parameters with it.
process.on("uncaughtException", (err) => { console.log(`eval:ai-cost-shortlist FAILED: ${err instanceof Told ? err.message : err instanceof Error ? err.name : "unknown"}`); process.exit(1); });

/** One call, its worst case on the ledger before it is sent and its meter after. */
async function call<T>(label: string, req: Parameters<typeof callModel<T>>[0]): Promise<{ value: T; usd: number; tokensIn: number }> {
  const worst = worstCaseMicroUsd(req.model, Math.ceil((req.system.length + req.user.length) / 1.5), req.maxTokens) / 1e6;
  const now = spent(readLedger(args.ledger));
  if (now + worst > CAP_USD) throw new Told(`STOP before ${label}: worst case $${worst.toFixed(2)} would cross the $${CAP_USD} cap (spent $${now.toFixed(2)})`);
  const id = `shortlist-${label}-${Date.now()}`;
  record(args.ledger, { at: new Date().toISOString(), runId: id, source: "pending", usd: worst, requests: 1, pending: id });
  const o = await callModel(req);
  const usd = o.usage ? costMicroUsd(req.model, o.usage) / 1e6 : worst;
  record(args.ledger, { at: new Date().toISOString(), runId: id, source: "realtime:1", usd, requests: 1, settles: id });
  if (!o.ok) throw new Told(`${label} failed (${o.errorClass})`);
  return { value: o.value, usd, tokensIn: o.usage?.inputTokens ?? 0 };
}

/** The account with the most decks of its own: a full history for the judgement to read. */
const [owner] = (await db.execute(sql`
  select user_id from decks where user_id not like 'eval%' group by user_id order by count(*) desc limit 1
`)).rows as { user_id: string }[];
if (!owner) throw new Told("staging holds no account with decks");

const NO_FILTERS: ReadFilters = { colors: [], match: "contains", themes: [], budgetDollars: null, bracket: null };
const totals = new Map<string, number[]>();
let failures = 0;
for (const [i, words] of asks.entries()) {
  const inputs = await loadTheReadInputs(owner.user_id, "manapool", words, NO_FILTERS);
  const nameOf = new Map(inputs.list.text.split("\n").map((l) => { const [k, name] = l.split("|"); return [Number(k), name]; }));
  const allowed = read.allowedKeys(inputs.pool, inputs.cards);
  const user = read.shortlistRequest({ words, filters: NO_FILTERS, cards: inputs.cards });
  const answers: { arm: string; shortlist: number[]; picks: string[]; [k: string]: unknown }[] = [];
  for (const arm of ARMS) {
    try {
      const start = Date.now();
      // One after another, since the ledger is checked before each send; the app sends the parts together.
      const parts = [];
      for (const [part, system] of shortlistPrefixes(inputs, arm.perCall).entries()) {
        parts.push(await call(`ask${i + 1}-${arm.id}-${part + 1}`, {
          model: lim.READ_SHORTLIST_MODEL, system, user, maxTokens: lim.READ_SHORTLIST_MAX_TOKENS, effort: lim.READ_SHORTLIST_EFFORT,
          schema: read.shortlistSchema, deadlineMs: 2 * lim.READ_SHORTLIST_DEADLINE_MS,
        }));
      }
      const seconds = Math.round((Date.now() - start) / 1000);
      const shortlist = read.mergeShortlists(parts.map((p) => read.validShortlist(p.value, allowed)));
      let judged = { usd: 0, picks: [] as string[], reasons: [] as unknown[] };
      if (shortlist.length > 0) {
        const candidates = await loadJudgeCandidates(owner.user_id, shortlist, inputs.list);
        const j = await call(`ask${i + 1}-${arm.id}-judge`, {
          model: lim.READ_JUDGE_MODEL, system: read.JUDGE_SYSTEM, stream: true, maxTokens: lim.READ_JUDGE_MAX_TOKENS, effort: lim.READ_JUDGE_EFFORT,
          user: read.judgeRequest({ words, filters: NO_FILTERS, decks: inputs.decks, cards: inputs.cards, candidates }),
          schema: read.judgeSchema, deadlineMs: lim.READ_TOTAL_DEADLINE_MS,
        });
        const { picks } = read.validJudgement({ reply: j.value, shortlist, idOf: inputs.list.idOf, decks: inputs.decks, nameOf: new Map(candidates.map((c) => [c.key, c.name])) });
        judged = { usd: j.usd, picks: picks.map((p) => p.oracleId), reasons: picks.map((p) => p.reason) };
      }
      const listUsd = parts.reduce((sum, p) => sum + p.usd, 0);
      totals.set(arm.id, [...(totals.get(arm.id) ?? []), listUsd + judged.usd]);
      answers.push({
        arm: arm.id, words, shortlist, picks: judged.picks, reasons: judged.reasons,
        names: shortlist.map((k) => nameOf.get(k)), pickNames: judged.picks.map((id) => nameOf.get(inputs.list.keyOf.get(id) ?? -1)),
      });
      log(`ask ${i + 1} · ${arm.id}: ${parts.length} calls of ${parts.map((p) => p.tokensIn).join(" + ")} tokens in ${seconds}s, shortlist ${shortlist.length}, picks ${judged.picks.length}, list $${listUsd.toFixed(4)}, judgement $${judged.usd.toFixed(4)}`);
    } catch (err) {
      failures += 1;
      log(`ask ${i + 1} · ${arm.id} FAILED: ${err instanceof Told ? err.message : err instanceof Error ? err.name : "unknown"}`);
    }
  }
  const shared = (a: readonly unknown[], b: readonly unknown[]) => a.filter((x) => b.includes(x)).length;
  for (const [a, b] of [["one", "split"], ["split", "split-again"]] as const) {
    const [x, y] = [answers.find((r) => r.arm === a), answers.find((r) => r.arm === b)];
    if (x && y) log(`ask ${i + 1} · ${a} and ${b} share ${shared(x.shortlist, y.shortlist)} of the shortlist, ${shared(x.picks, y.picks)} picks`);
  }
  if (sealKey) for (const row of answers) log(sealed(row, sealKey));
}
for (const [arm, usd] of totals) log(`${arm}: $${(usd.reduce((a, b) => a + b, 0) / usd.length).toFixed(4)} a run over ${usd.length} finished runs`);
log(`ledger $${spent(readLedger(args.ledger)).toFixed(2)} of $${CAP_USD}`);
process.exit(failures > 0 ? 1 : 0);
