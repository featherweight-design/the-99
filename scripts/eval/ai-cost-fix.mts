/**
 * `pnpm exec tsx scripts/eval/ai-cost-fix.mts [--spend] [--n 12] [--arm name] [--ledger file]`: does the Overview's BRIEF CORRECTION
 * (`src/lib/synopsis/fix.ts`) mend what it is sent, and what does it cost?
 *
 * Only about one draft in five is sent back, so waiting for real ones means paying for whole drafts. This takes stored precon
 * Overviews, which passed, breaks one part of each the way real drafts broke (`BREAKS`), and sends the app's own correction. It counts
 * how many pass the app's own checks after it, how many lines that were not at fault came back word for word, and the cost.
 *
 * READS staging only (`connectStaging`, read-only); writes to no database. Precons are public lists, so the corrections are printed.
 * SPEND: dry by default, under the `ai-cost` evals' shared cap, direct (one call each, minutes).
 */
import "../lib/env.mjs";

import { parseArgs } from "node:util";

import { LEDGER_LIMITS } from "../../src/lib/eval/ledger-limits";
import type { FixPart } from "../../src/lib/synopsis/fix";
import type { StagesReply } from "../../src/lib/synopsis/stages";
import type { CheckedSynopsis, SectionId } from "../../src/lib/synopsis/types";
import { sendPriced, type Priced } from "./lib/direct.mjs";
import { acquireRunLock, readLedger, spent } from "./lib/ledger.mjs";
import { costUsd, rates } from "./lib/pricing.mjs";
import { buildParams, parseReply } from "./lib/request.mjs";
import { isDryRun, SPEND_OPTIONS } from "./lib/spend-flag.mjs";

const CAP_USD = LEDGER_LIMITS["ledger-ai-cost.jsonl"].hardCapUsd;
const { values: args } = parseArgs({
  options: {
    ...SPEND_OPTIONS, arm: { type: "string", default: "main" }, n: { type: "string", default: "12" },
    ledger: { type: "string", default: "docs/superpowers/eval/ledger-ai-cost.jsonl" },
    // The workflow passes these to every task. Nothing here is batched or private.
    send: { type: "string", default: "direct" }, seal: { type: "string", default: "" },
  },
});
const n = Number(args.n);
if (!Number.isInteger(n) || n < 1 || n > 60) throw new Error("eval:ai-cost-fix: --n is not 1 to 60");
const log = (line: string) => console.log(line);
if (isDryRun(args)) {
  log(`${n} corrections. Hard cap $${CAP_USD}, spent $${spent(readLedger(args.ledger)).toFixed(2)}. Dry run: nothing read or called; pay with --spend.`);
  process.exit(0);
}
acquireRunLock(args.ledger);
process.env.THE_99_NEON_STAGING_DIRECT = process.env.THE_99_NEON_STAGING_DIRECT?.replace("-pooler.", ".");
const { connectStaging } = await import("./lib/staging.mjs");
const db = await connectStaging();
const { sql } = await import("drizzle-orm");
const { buildPreconRequest } = await import("../lib/precon-overview-request");
const { refOf } = await import("../../src/lib/synopsis/claims");
const { fixPartsOf, fixPrompt, fixSchema, withFix } = await import("../../src/lib/synopsis/fix");
const { applyRepair, checkReply, synopsisCallSettings } = await import("../../src/lib/synopsis/generate");
const { CHAR_BUDGETS } = await import("../../src/lib/synopsis/limits");
const { stagesRepairTargets } = await import("../../src/lib/synopsis/stages-run");
const { ASSESSMENT_TOPICS } = await import("../../src/lib/synopsis/types");

// As `ai-cost-overview.mts`: the log is public, and a failed query prints its parameters.
console.error = console.warn = (line: unknown) => { process.stderr.write(`${/^\[[\w.-]+\] \w+/.exec(String(line))?.[0] ?? "a shared read logged an error"}\n`); };
process.on("uncaughtException", (err) => { console.log(`eval:ai-cost-fix FAILED: ${err instanceof Error ? err.name : "unknown"}`); process.exit(1); });

type Break = { name: string; section: SectionId; /** Which line of the part is at fault; the rest should come back word for word. */ at: number; of: (r: StagesReply) => StagesReply };
const plain = (text: string, from: number) => { let i = 0; return text.replace(/\[\[[^\]]+\]\]/g, (m) => (i++ < from ? m : "another card")); };
/** The four faults newest drafts were sent back for, tips first since most are one. */
const BREAKS: Break[] = [
  { name: "a tip about one card", section: "primer", at: 1, of: (r) => ({ ...r, primer: { ...r.primer, tips: r.primer.tips.map((t, i) => (i === 1 ? { text: plain(t.text, 1), evidence: t.evidence.slice(0, 1) } : t)) } }) },
  { name: "an overlong stage line", section: "primer", at: 1, of: (r) => ({ ...r, primer: { ...r.primer, strategy: r.primer.strategy.map((l, i) => (i === 1 ? { ...l, text: `${l.text.replace(/\.$/, "")}, ${"and that keeps the whole engine running for the rest of the game ".repeat(3).trim()}.` } : l)) } }) },
  { name: "a tip whose cards and refs differ", section: "primer", at: 0, of: (r) => ({ ...r, primer: { ...r.primer, tips: r.primer.tips.map((t, i) => (i === 0 ? { ...t, evidence: [...t.evidence.slice(0, 1), r.primer.tips[1].evidence[0]] } : t)) } }) },
  { name: "too few Key cards", section: "keyCards", at: -1, of: (r) => ({ ...r, keyCards: r.keyCards.slice(0, 4) }) },
];

const settings = synopsisCallSettings(true);
const r = rates(settings.model);
const rows = (await db.execute(sql`
  select precon_file as file, input_hash as hash, content from precon_synopses
  where current and contract_version = 13 and role_basis = 'labels' order by md5(precon_file)
`)).rows as { file: string; hash: string; content: CheckedSynopsis }[];

/** The reply a stored Overview was read from, near enough: its lines with the refs they cite. The checklist is not stored whole, and no break touches it. */
function replyOf(c: CheckedSynopsis, refs: ReadonlyMap<string, string>): StagesReply | null {
  const e = c.evidence;
  if (!c.overview || !c.primer || !c.keyCards || !e) return null;
  const cite = (ids: readonly string[] | undefined) => (ids ?? []).flatMap((id) => refs.get(id) ?? []);
  const lines = (texts: readonly string[], ids: readonly string[][]) => texts.map((text, i) => ({ text, evidence: cite(ids[i]) }));
  return {
    plans: { primary: "The commander's own plan.", backups: [] },
    overview: c.overview,
    primer: {
      strategy: lines(c.primer.strategy, e.strategy),
      mulligan: { keep: lines(c.primer.mulligan.keep, e.keep), sendBack: lines(c.primer.mulligan.sendBack, e.sendBack) },
      tips: lines(c.primer.tips.map((t) => t.text), e.tips),
    },
    keyCards: c.keyCards.map((k, i) => ({ ...k, evidence: cite(e.keyCards[i]) })),
    assessment: ASSESSMENT_TOPICS.map((topic) => ({ topic, verdict: "unknown", evidence: [] })),
    tipKinds: c.primer.tips.map(() => "plan" as const),
  };
}

/** The lines of the parts asked for, in order: only these can change. */
const textsOf = (reply: StagesReply, parts: readonly FixPart[]): string[] => parts.flatMap((p) => {
  const { strategy, mulligan, tips } = reply.primer;
  if (p === "overview") return [reply.overview];
  if (p === "keyCards") return reply.keyCards.map((k) => `${k.card}: ${k.job}`);
  return (p === "tips" ? tips : [...strategy, ...mulligan.keep, ...mulligan.sendBack, ...tips]).map((l) => l.text);
});
const totals = new Map<string, { sent: number; mended: number; usd: number; in: number; out: number; kept: number; standing: number }>();
let usd = 0;
let taken = 0;
let skipped = 0;
let failed = 0;
for (const row of rows) {
  if (taken === n) break;
  const built = await buildPreconRequest(row.file);
  // An Overview of another list or card text would be judged on facts it was not written from.
  if (!built.ok || built.hash !== row.hash) { skipped += 1; continue; }
  const { facts } = built;
  const good = replyOf(row.content, new Map(facts.cards.map((c, i) => [c.oracleId, refOf(i)])));
  const fault = BREAKS[taken % BREAKS.length];
  if (!good) { skipped += 1; continue; }
  const standing = (await checkReply(good, facts, true, true)).verdicts.find((v) => v.section === fault.section);
  const first = fault.of(good);
  const broken = await checkReply(first, facts, true, true);
  const verdict = broken.verdicts.find((v) => v.section === fault.section)!;
  if (standing?.status !== "ok" || verdict.status !== "refused") { skipped += 1; continue; }
  // Everything else stood. A player's deck comes with its plan, whose rules and lines go with the correction: a precon has none, so its overview stands in for one.
  const wins = { text: row.content.overview!.replace(/\[\[|\]\]/g, ""), parts: [{ label: "Run the engine", cards: row.content.keyCards!.slice(0, 3).map((k) => ({ oracleId: facts.cards.find((c) => c.name === k.card)?.oracleId ?? "", name: k.card })) }] };
  const content: CheckedSynopsis = { ...broken, wins, verdicts: broken.verdicts.map((v) => (v.section === fault.section ? v : { section: v.section, status: "ok", failed: 0, total: v.total })) };
  const failing = [fault.section];
  const none = { sections: [] as SectionId[], reasons: [] as string[] };
  const parts = fixPartsOf(content, first, failing, none) as FixPart[];
  const p = fixPrompt(facts, content, first, parts, none, { words: { note: null, tagline: null }, keep: wins });
  const request: Priced = {
    customId: `fix-${taken}`,
    params: buildParams({ model: settings.model, maxTokens: settings.maxTokens, schema: fixSchema(parts), ...p }, { effort: settings.effort }),
    worstUsd: ((Math.ceil((p.system.length + p.user.length) / 3) + 1_000) * r.input + settings.maxTokens * r.output) / 1e6,
    usdOf: (usage, batch) => costUsd(settings.model, usage, { batch }),
  };
  taken += 1;
  const sent = await sendPriced([request], "direct", { ledger: args.ledger, capUsd: CAP_USD, task: "fix", log });
  usd += sent.usd;
  const got = sent.got[0];
  if (!got) break;
  const read = got.ok ? parseReply(fixSchema(parts), got.message) : null;
  const t = totals.get(fault.name) ?? { sent: 0, mended: 0, usd: 0, in: 0, out: 0, kept: 0, standing: 0 };
  totals.set(fault.name, t);
  t.sent += 1;
  t.usd += sent.usd;
  if (!got.ok || !read?.ok) { failed += 1; continue; }
  t.in += got.message.usage.input_tokens;
  t.out += got.message.usage.output_tokens;
  const value = withFix(first, read.value);
  const after = await applyRepair(content, { ok: true, value, usage: { inputTokens: 0, outputTokens: 0 } } as unknown as Parameters<typeof applyRepair>[1], failing, facts, true, true);
  const verdictAfter = after.verdicts.find((v) => v.section === fault.section)!;
  const extra = stagesRepairTargets(after, value, facts);
  const mended = verdictAfter.status === "ok" && !extra.sections.includes(fault.section);
  if (mended) t.mended += 1;
  const before = textsOf(first, parts);
  const now = new Set(textsOf(value, parts));
  const untouched = before.filter((_, i) => i !== fault.at);
  t.standing += untouched.length;
  t.kept += untouched.filter((line) => now.has(line)).length;
  log(`\n${row.file}: ${fault.name}; asked for ${parts.join(", ")}; ${mended ? "mended" : `NOT mended (${verdictAfter.status === "refused" ? verdictAfter.reason : extra.reasons.join("; ")})`}, ${(sent.usd * 100).toFixed(1)}c`);
  for (const line of now) if (!before.includes(line)) log(`  new: ${line}`);
}
log("");
for (const [name, t] of totals) log(`${name}: ${t.mended} of ${t.sent} mended, ${((t.usd / t.sent) * 100).toFixed(2)}c each (${Math.round(t.in / t.sent)} tokens in, ${Math.round(t.out / t.sent)} out), ${t.kept} of ${t.standing} lines not at fault kept word for word`);
log(`${args.arm}: ${taken} corrections, ${failed} did not come back, ${skipped} precons passed over; a stage line's limit is ${CHAR_BUDGETS.strategy}`);
log(`spent $${usd.toFixed(2)}; ledger $${spent(readLedger(args.ledger)).toFixed(2)} of $${CAP_USD}`);
process.exit(taken === 0 || failed === taken ? 1 : 0);
