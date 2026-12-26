/**
 * `pnpm eval:ai-cost-overview [--spend] [--arm name] [--n 40] [--ledger file] [--seal key]`: writes the Overview's FIRST DRAFT
 * for `n` staging decks and says why each one would be sent back for its repair.
 *
 * The repair is a second whole call, about the cost of the first, so what a first draft is refused for is what the Overview
 * overspends on. Everything here is the app's own: the facts, prompt, schema, call settings, the check and the repair targets
 * (`run` in `src/lib/synopsis/generate.ts`). Two differences: the reading is built fresh from the deck rather than read as
 * stored, and the drafts go through the Batch API at half price, or direct at the full one (`--send`). No repair is sent.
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

import { LEDGER_LIMITS } from "../../src/lib/eval/ledger-limits";
import type { SynopsisFacts } from "../../src/lib/synopsis/facts";
import type { StagesReply } from "../../src/lib/synopsis/stages";
import { sendPriced } from "./lib/direct.mjs";
import { acquireRunLock, readLedger, spent } from "./lib/ledger.mjs";
import { costUsd, rates } from "./lib/pricing.mjs";
import { buildParams, parseReply } from "./lib/request.mjs";
import { sealed, sealKeyOf } from "./lib/seal.mjs";
import { isDryRun, SPEND_OPTIONS } from "./lib/spend-flag.mjs";

const CAP_USD = LEDGER_LIMITS["ledger-ai-cost.jsonl"].hardCapUsd;

const { values: args } = parseArgs({
  options: {
    ...SPEND_OPTIONS, arm: { type: "string", default: "main" }, n: { type: "string", default: "40" }, send: { type: "string", default: "batch" }, seal: { type: "string", default: "" },
    ledger: { type: "string", default: "docs/superpowers/eval/ledger-ai-cost.jsonl" },
  },
});
const n = Number(args.n);
if (!Number.isInteger(n) || n < 1 || n > 60) throw new Error("eval:ai-cost-overview: --n is not 1 to 60");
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
const { checkReply, factsWithSource, refusedSections, synopsisCallSettings } = await import("../../src/lib/synopsis/generate");
const { buildSynopsisPrompt } = await import("../../src/lib/synopsis/prompt");
const { overviewWithPlanSchema } = await import("../../src/lib/how-deck-wins/plan");
const { readGroups } = await import("../../src/lib/how-deck-wins/groups");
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
const drafts = new Map<string, { facts: SynopsisFacts; params: ReturnType<typeof buildParams>; chars: number }>();
for (const d of decks) {
  if (drafts.size === n) break;
  // The app writes no Overview for a deck holding a card that is not legal.
  if (await holdsIllegalCard(d.id, d.user_id)) continue;
  const head = await loadProfileHead(d.id, d.user_id);
  if (!head) throw new Error("eval: a staging deck is not readable");
  const { facts } = await factsWithSource(await loadDeckProfileFromHead(head, await resolveFlagsStrict(d.user_id)), true);
  const p = buildSynopsisPrompt(facts, undefined, { v2: true, contract8: true, stages: stagesPromptOption(facts, undefined, { words: d, usual: await readUsual(facts), groups: await readGroups(facts) }) });
  const params = buildParams({ model: settings.model, maxTokens: settings.maxTokens, schema, ...p }, { effort: settings.effort });
  drafts.set(d.id, { facts, params, chars: p.system.length + p.user.length });
}

// Three characters a token overstates English and card names, and nothing is sent twice, so this is the most a draft can bill.
const r = rates(settings.model);
const { got: results, usd } = await sendPriced([...drafts].map(([customId, d]) => ({
  customId, params: d.params, worstUsd: ((Math.ceil(d.chars / 3) + 4_000) * r.input + settings.maxTokens * r.output) / 1e6,
  usdOf: (usage, batch) => costUsd(settings.model, usage, { batch }),
})), args.send, { ledger: args.ledger, capUsd: CAP_USD, task: "overview", log });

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
for (const got of results) {
  if (!got.ok) { malformed += 1; log(`a draft failed: ${got.reason}`); continue; }
  returned += 1;
  tokensIn += got.message.usage.input_tokens;
  tokensOut += got.message.usage.output_tokens;
  const { facts } = drafts.get(got.customId)!;
  const read = parseReply(schema, got.message);
  // The parse error can quote the reply, so the public log gets the stop reason alone.
  if (!read.ok) { malformed += 1; log(`a draft did not parse (${got.message.stop_reason})`); continue; }
  const reply = read.value as StagesReply;
  const content = await checkReply(reply, facts, true, true);
  const extra = stagesRepairTargets(content, reply, facts);
  if (content.wins) plans += 1;
  const refused = content.verdicts.filter((v) => v.status === "refused");
  const why = new Set([...refused.map((v) => `${v.section}: refused, ${v.reason}`), ...extra.reasons.map(kindOf)]);
  if (refusedSections(content).length > 0 || extra.sections.length > 0) repaired += 1;
  for (const k of why) kinds.set(k, (kinds.get(k) ?? 0) + 1);
  if (sealKey) log(sealed({ arm: args.arm, deckId: got.customId, facts, reply, content, extra, usage: got.message.usage }, sealKey));
}
const checked = results.length - malformed;
log(`${args.arm}: ${checked} drafts checked, ${repaired} would be repaired (${checked === 0 ? 0 : Math.round((repaired / checked) * 100)}%), ${malformed} failed`);
log(`${plans} of ${checked} came with a plan for How this deck wins that held up`);
log(`tokens a draft: ${Math.round(tokensIn / Math.max(1, returned))} in, ${Math.round(tokensOut / Math.max(1, returned))} out`);
for (const [k, count] of [...kinds].sort((a, b) => b[1] - a[1])) log(`  ${count} × ${k}`);
log(`spent $${usd.toFixed(2)}; ledger $${spent(readLedger(args.ledger)).toFixed(2)} of $${CAP_USD}`);
process.exit(malformed === results.length ? 1 : 0);
