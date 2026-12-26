/**
 * `pnpm eval:ai-cost-overview [--spend] [--full] [--arm name] [--n 40] [--ledger file] [--seal key]`: writes the Overview's FIRST DRAFT
 * for `n` staging decks and says why each one would be sent back for its repair.
 *
 * The repair is a second whole call, about the cost of the first, so what a first draft is refused for is what the Overview
 * overspends on. Everything here is the app's own: the facts, prompt, schema, call settings, the check and the repair targets
 * (`run` in `src/lib/synopsis/generate.ts`). Two differences: the reading is built fresh from the deck rather than read as
 * stored, and the drafts go through the Batch API at half price, or direct at the full one (`--send`). No repair is sent,
 * unless `--full` asks for what a whole Overview costs: then each draft's repair and its plan's one more try are sent too, as the app
 * sends them, and the log gives the cost a deck. `--full` sends direct and finishes a deck before it starts the next, so the cap ends the run
 * between decks.
 *
 * READS staging only, through `connectStaging` (read-only, refused anywhere else); writes to no database. The same `n` gives
 * the same decks while no deck's note or tagline changes and both arms run this file's deck order: dispatch the `AI cost eval`
 * workflow from main, then from the branch. Runs before 2026-12-25 10:00Z took the decks in another order.
 *
 * THIS REPOSITORY IS PUBLIC, and so are its Actions logs: the log carries counts only. The drafts name cards an account owns,
 * so they leave the runner sealed (`lib/seal.mts`).
 *
 * SPEND: dry by default (`spend-flag.mts`), under the hard cap the `ai-cost` evals share. A worst case is on the ledger
 * before anything is sent, and the meters replace it after (`lib/direct.mts`).
 */
import "../lib/env.mjs";

import { parseArgs } from "node:util";

import type { z } from "zod";

import { LEDGER_LIMITS } from "../../src/lib/eval/ledger-limits";
import type { WinAsk } from "../../src/lib/how-deck-wins/plan";
import type { SynopsisFacts } from "../../src/lib/synopsis/facts";
import type { SynopsisReply } from "../../src/lib/synopsis/response-schema";
import type { StagesReply } from "../../src/lib/synopsis/stages";
import type { Got } from "./lib/batch.mjs";
import { sendPriced, type Priced } from "./lib/direct.mjs";
import { acquireRunLock, readLedger, spent } from "./lib/ledger.mjs";
import { costUsd, rates } from "./lib/pricing.mjs";
import { buildParams, parseReply } from "./lib/request.mjs";
import { sealed, sealKeyOf } from "./lib/seal.mjs";
import { isDryRun, SPEND_OPTIONS } from "./lib/spend-flag.mjs";

const CAP_USD = LEDGER_LIMITS["ledger-ai-cost.jsonl"].hardCapUsd;

const { values: args } = parseArgs({
  options: {
    ...SPEND_OPTIONS, arm: { type: "string", default: "main" }, n: { type: "string", default: "40" }, send: { type: "string", default: "batch" }, seal: { type: "string", default: "" }, full: { type: "boolean", default: false },
    ledger: { type: "string", default: "docs/superpowers/eval/ledger-ai-cost.jsonl" },
  },
});
const n = Number(args.n);
if (!Number.isInteger(n) || n < 1 || n > 60) throw new Error("eval:ai-cost-overview: --n is not 1 to 60");
if (args.full && args.send !== "direct") throw new Error("eval:ai-cost-overview: --full needs --send direct");
const log = (line: string) => console.log(line);

if (isDryRun(args)) {
  log(`${n} first drafts. Hard cap $${CAP_USD}, spent $${spent(readLedger(args.ledger)).toFixed(2)}. Dry run: nothing read or called; pay with --spend.`);
  process.exit(0);
}

const sealKey = sealKeyOf(args.seal);
acquireRunLock(args.ledger);
// The direct host, not the pooler: `connectStaging`'s read-only setting is the session's (as `tuning-compare.mts`).
process.env.THE_99_NEON_STAGING_DIRECT = process.env.THE_99_NEON_STAGING_DIRECT?.replace("-pooler.", ".");
const { connectStaging } = await import("./lib/staging.mjs");
const db = await connectStaging();
const { sql } = await import("drizzle-orm");
const { loadDeckProfileFromHead, loadProfileHead } = await import("../../src/lib/profile/load");
const { holdsIllegalCard } = await import("../../src/lib/notices/read");
const { resolveFlagsStrict } = await import("../../src/lib/flags/snapshot");
const { applyRepair, checkReply, factsWithSource, refusedSections, repairPrompt, synopsisCallSettings } = await import("../../src/lib/synopsis/generate");
const { fixPartsOf, fixPrompt, fixSchema, withFix } = await import("../../src/lib/synopsis/fix");
const { buildSynopsisPrompt } = await import("../../src/lib/synopsis/prompt");
const { overviewWithPlanSchema, planAloneSchema, readWinPlan } = await import("../../src/lib/how-deck-wins/plan");
const { buildSecondPlanPrompt } = await import("../../src/lib/how-deck-wins/alone");
const { FIX_MAX_TOKENS, PLAN_MAX_TOKENS } = await import("../../src/lib/synopsis/limits");
const { stagesSchemaFor } = await import("../../src/lib/synopsis/stages");
const { betterPlan, gapsIn, readGroups } = await import("../../src/lib/how-deck-wins/groups");
const { readUsual } = await import("../../src/lib/how-deck-wins/usual");
const { stagesPromptOption, stagesRepairTargets } = await import("../../src/lib/synopsis/stages-run");

// The app's own logs can carry a failed query with its parameters (card and account ids), so only a log's opening tag is kept.
console.error = console.warn = (first: unknown) => { process.stderr.write(`${/^\[[\w.-]+\] \w+/.exec(String(first))?.[0] ?? "a shared read logged an error"}\n`); };
// Node prints an uncaught error whole, a failed query's parameters with it, so one that ends the run is logged by its name.
process.on("uncaughtException", (err) => { console.log(`eval:ai-cost-overview FAILED: ${err instanceof Error ? err.name : "unknown"}`); process.exit(1); });

/** Players' own decks at about full size, in an order that is stable and says nothing about them. Guided build's eval account holds many copies of few decks.
 *  The ones whose player said something about the deck come first, since How this deck wins reads that. */
const decks = (await db.execute(sql`
  select d.id, d.user_id, d.win_note as note, d.intent as tagline from decks d join deck_cards dc on dc.deck_id = d.id
  where d.user_id not like 'eval%'
  group by d.id having sum(dc.quantity) between 98 and 102
  order by coalesce(nullif(d.win_note, ''), d.intent) is null, md5(d.id::text)
`)).rows as { id: string; user_id: string; note: string | null; tagline: string | null }[];

const settings = synopsisCallSettings(true);
const schema = overviewWithPlanSchema;
const drafts = new Map<string, { facts: SynopsisFacts; ask: WinAsk; params: ReturnType<typeof buildParams>; chars: number }>();
for (const d of decks) {
  if (drafts.size === n) break;
  // The app writes no Overview for a deck holding a card that is not legal.
  if (await holdsIllegalCard(d.id, d.user_id)) continue;
  const head = await loadProfileHead(d.id, d.user_id);
  if (!head) throw new Error("eval: a staging deck is not readable");
  const { facts } = await factsWithSource(await loadDeckProfileFromHead(head, await resolveFlagsStrict(d.user_id)), true);
  const ask: WinAsk = { words: d, usual: await readUsual(facts), groups: await readGroups(facts) };
  const p = buildSynopsisPrompt(facts, undefined, { v2: true, contract8: true, stages: stagesPromptOption(facts, undefined, ask) });
  const params = buildParams({ model: settings.model, maxTokens: settings.maxTokens, schema, ...p }, { effort: settings.effort });
  drafts.set(d.id, { facts, ask, params, chars: p.system.length + p.user.length });
}

// Three characters a token overstates English and card names, and nothing is sent twice, so this is the most a draft can bill.
const r = rates(settings.model);
const priced = (customId: string, params: ReturnType<typeof buildParams>, chars: number): Priced => ({
  customId, params, worstUsd: ((Math.ceil(chars / 3) + 4_000) * r.input + params.max_tokens * r.output) / 1e6,
  usdOf: (usage, batch) => costUsd(settings.model, usage, { batch }),
});
const send = (requests: readonly Priced[]) => sendPriced(requests, args.send, { ledger: args.ledger, capUsd: CAP_USD, task: "overview", log });
const results: Got[] = [];
let usd = 0;
/** The drafts as they come back: all at once, or, for whole Overviews, one deck at a time, each after the last deck's other calls. */
async function* arriving() {
  const all = [...drafts].map(([customId, d]) => priced(customId, d.params, d.chars));
  for (const some of args.full ? all.map((one) => [one]) : [all]) {
    const sent = await send(some);
    usd += sent.usd;
    if (sent.got.length === 0) return;
    results.push(...sent.got);
    yield* sent.got;
  }
}

/** What each deck's Overview has cost so far, by step (`--full`). */
type Bill = { draft: number; repair: number; plan: number };
const bills = new Map<string, Bill>();
/** One more call for a deck, as the app makes it; null when it was not sent or did not parse. A deck with one of those is left out of the average (`partial`). */
const partial = new Set<string>();
async function another<T>(id: string, step: "repair" | "plan", p: { system: string; user: string }, replySchema: z.ZodType<T>, maxTokens: number): Promise<T | null> {
  const sent = await send([priced(id, buildParams({ model: settings.model, maxTokens, schema: replySchema, ...p }, { effort: settings.effort }), p.system.length + p.user.length)]);
  usd += sent.usd;
  bills.get(id)![step] += sent.usd;
  const got = sent.got[0];
  const read = got?.ok ? parseReply(replySchema, got.message) : null;
  if (!read?.ok) { partial.add(id); log(`a ${step} did not come back`); }
  return read?.ok ? (read.value as T) : null;
}

/** What a repair target's reason is about, with no card in it. */
function kindOf(reason: string): string {
  if (/Key cards, not /.test(reason)) return "keyCards: too few once a card a stage explains is dropped";
  if (/ gives turn \d+ with /.test(reason)) return `${reason.split(":")[0]}: a turn its ramp card cannot reach`;
  if (/^primer: tip \d+ needs /.test(reason)) return "primer: a tip names no two cards of its own";
  if (/ is explained in /.test(reason)) return `${reason.split(":")[0]}: a card explained twice`;
  return `${reason.split(":")[0]}: the lead tip or its tags`;
}

const kinds = new Map<string, number>();
let repaired = 0;
let malformed = 0;
let plans = 0;
let returned = 0;
let tokensIn = 0;
let tokensOut = 0;
for await (const got of arriving()) {
  if (!got.ok) { malformed += 1; log(`a draft failed: ${got.reason}`); continue; }
  returned += 1;
  tokensIn += got.message.usage.input_tokens;
  tokensOut += got.message.usage.output_tokens;
  const { facts, ask } = drafts.get(got.customId)!;
  bills.set(got.customId, { draft: costUsd(settings.model, got.message.usage, { batch: args.send !== "direct" }), repair: 0, plan: 0 });
  const read = parseReply(schema, got.message);
  // The parse error can quote the reply, so the public log gets the stop reason alone.
  if (!read.ok) { malformed += 1; partial.add(got.customId); log(`a draft did not parse (${got.message.stop_reason})`); continue; }
  const reply = read.value as StagesReply;
  const content = await checkReply(reply, facts, true, true);
  const extra = stagesRepairTargets(content, reply, facts);
  if (content.wins) plans += 1;
  const refused = content.verdicts.filter((v) => v.status === "refused");
  const why = new Set([...refused.map((v) => `${v.section}: refused, ${v.reason}`), ...extra.reasons.map(kindOf)]);
  if (refusedSections(content).length > 0 || extra.sections.length > 0) repaired += 1;
  for (const k of why) kinds.set(k, (kinds.get(k) ?? 0) + 1);
  const plan: { draft: unknown; gaps: string[]; second: unknown; kept: unknown } = { draft: content.wins ?? null, gaps: [], second: null, kept: content.wins ?? null };
  if (args.full) {
    let full = content;
    const failing = [...new Set([...refused.map((v) => v.section), ...extra.sections])];
    if (failing.length > 0) {
      const again: WinAsk = { ...ask, ...(full.wins ? { keep: full.wins } : {}) };
      const parts = fixPartsOf(full, failing, extra);
      const fix = parts && await another(got.customId, "repair", fixPrompt(facts, full, reply, parts, extra, again), fixSchema(parts), FIX_MAX_TOKENS);
      const value = parts ? fix && withFix(reply, fix) : await another<SynopsisReply>(got.customId, "repair", repairPrompt(facts, full, failing, true, reply, { reasons: extra.reasons, wins: again }), again.keep ? stagesSchemaFor(3, []) : schema, settings.maxTokens);
      if (value) full = await applyRepair(full, { ok: true, value, usage: undefined } as unknown as Parameters<typeof applyRepair>[1], failing, facts, true, true);
    }
    const gaps = full.wins ? gapsIn(full.wins, ask.groups ?? []) : [];
    if (full.wins && gaps.length > 0) {
      const value = await another(got.customId, "plan", buildSecondPlanPrompt(facts, ask, { plan: full.wins, gaps }), planAloneSchema, PLAN_MAX_TOKENS);
      const second = value ? readWinPlan(value.wins, facts) : null;
      Object.assign(plan, { draft: full.wins, gaps: gaps.map((g) => g.name), second, kept: betterPlan(full.wins, second, ask.groups ?? []) });
    }
  }
  if (sealKey) log(sealed({ arm: args.arm, deckId: got.customId, facts, reply, content, extra, plan, bill: bills.get(got.customId), usage: got.message.usage }, sealKey));
}
const checked = results.length - malformed;
log(`${args.arm}: ${checked} drafts checked, ${repaired} would be repaired (${checked === 0 ? 0 : Math.round((repaired / checked) * 100)}%), ${malformed} failed`);
log(`${plans} of ${checked} came with a plan for How this deck wins that held up`);
log(`tokens a draft: ${Math.round(tokensIn / Math.max(1, returned))} in, ${Math.round(tokensOut / Math.max(1, returned))} out`);
if (args.full && bills.size > partial.size) {
  const all = [...bills].filter(([id]) => !partial.has(id)).map(([, b]) => b);
  const cents = (of: (b: Bill) => number) => (all.reduce((sum, b) => sum + of(b), 0) / all.length * 100).toFixed(2);
  log(`a whole Overview: ${cents((b) => b.draft + b.repair + b.plan)}c on average over ${all.length}: ${cents((b) => b.draft)}c draft, ${cents((b) => b.repair)}c repair (${all.filter((b) => b.repair > 0).length} decks), ${cents((b) => b.plan)}c for the plan's one more try (${all.filter((b) => b.plan > 0).length} decks); ${partial.size} left out, a call of theirs did not come back`);
  for (const b of all) log(`  ${((b.draft + b.repair + b.plan) * 100).toFixed(1)}c = ${(b.draft * 100).toFixed(1)} + ${(b.repair * 100).toFixed(1)} + ${(b.plan * 100).toFixed(1)}`);
}
for (const [k, count] of [...kinds].sort((a, b) => b[1] - a[1])) log(`  ${count} × ${k}`);
log(`spent $${usd.toFixed(2)}; ledger $${spent(readLedger(args.ledger)).toFixed(2)} of $${CAP_USD}`);
process.exit(malformed === results.length ? 1 : 0);
