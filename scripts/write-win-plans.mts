/**
 * Writes "How this deck wins" for decks whose Overview was written before plans were (Hugh's launch plan, 2026-12-25): the plan
 * ALONE, onto the stored Overview, which is otherwise left as it is. No credit, no new Overview, no run row.
 *
 *   BACKFILL_TARGET_URL=<url> BACKFILL_TARGET_BRANCH=br-... pnpm db:write-win-plans [--who switched-on|everyone] [--limit n] [--cap usd] [--write]
 *
 * WHICH DECKS. The Overview the page shows, when it has no plan and still describes the deck's list, and no note has been saved
 * since (that one already offers Re-analyze). `switched-on` keeps to the accounts whose own row turns How this deck wins on;
 * `everyone` is every account, and waits for Hugh to have read his own decks' plans. A deck that changed since its Overview gets its plan at the
 * next Re-analyze.
 *
 * Without --write it counts and sends nothing. Idempotent: an Overview with a plan is never written to, so a plan that failed its check is
 * tried again by running it once more. The update takes nothing but the row it read: same list, same note, still no plan. A current
 * Proposed cuts result follows the plan, so nobody loses one they paid for. A deck started from a precon is a player's deck, and gets one.
 *
 * SPEND. One `model_calls` row a plan, `system` and `synopsis`, stored as the plans are: a few at a time, so a run cut short keeps both.
 *
 * FAILS CLOSED: the target is never defaulted, and the database must report the branch the caller named. The app-wide model-call
 * switch is checked first, and no call is sent that could take the run past `--cap`. THIS REPOSITORY'S LOGS ARE PUBLIC: counts only.
 */
import "./lib/env.mjs";
import "./lib/target-as-database.mjs";

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { sendPriced, type Priced } from "./eval/lib/direct.mjs";
import { costUsd, rates } from "./eval/lib/pricing.mjs";
import { buildParams, parseReply } from "./eval/lib/request.mjs";
import type { WinPlan } from "../src/lib/how-deck-wins/plan";
import { assertModelCallsOn } from "./lib/model-calls-gate.mjs";

const { values: args } = parseArgs({
  options: { who: { type: "string", default: "switched-on" }, limit: { type: "string", default: "100" }, cap: { type: "string", default: "2" }, write: { type: "boolean", default: false } },
});
const limit = Number(args.limit);
const capUsd = Number(args.cap);
if (args.who !== "switched-on" && args.who !== "everyone") throw new Error("--who is switched-on or everyone");
if (!Number.isInteger(limit) || limit < 1) throw new Error("--limit is not a whole number of decks");
if (!(capUsd > 0 && capUsd <= 5)) throw new Error("--cap is over 0 and at most 5 dollars");
if (!process.env.BACKFILL_TARGET_URL || !process.env.BACKFILL_TARGET_BRANCH) {
  console.error("BACKFILL_TARGET_URL and BACKFILL_TARGET_BRANCH are both required and never defaulted.");
  process.exit(2);
}

// A failed query's message carries its parameters (card and account ids), so an error is named and never printed, and the shared
// reads' own logs are silenced while they run. The gate and the spend record log no id, and are heard.
const loud = { error: console.error, warn: console.warn };
const hush = (on: boolean) => { const quiet = () => { process.stderr.write("a shared read logged an error\n"); }; console.error = on ? quiet : loud.error; console.warn = on ? quiet : loud.warn; };
const named = (err: unknown) => (err instanceof Error ? err.name : "unknown");
process.on("uncaughtException", (err) => { console.log(`write-win-plans FAILED: ${named(err)}`); process.exit(1); });

/** The plan's own reply is about 300 tokens; the rest is room to think at the Overview's effort. */
const MAX_TOKENS = 8_000;

/** Sent and stored together. */
const CHUNK = 6;

const { sql } = await import("drizzle-orm");
const { db } = await import("../src/db");
const { resolveFlagsStrict } = await import("../src/lib/flags/snapshot");
const { buildPlanAlonePrompt } = await import("../src/lib/how-deck-wins/alone");
const { planAloneSchema, planColumns, readWinPlan } = await import("../src/lib/how-deck-wins/plan");
const { readWinWords } = await import("../src/lib/how-deck-wins/store");
const { noteMoved } = await import("../src/lib/how-deck-wins/words");
const { listFingerprint } = await import("../src/lib/profile/fingerprint");
const { loadDeckProfileFromHead, loadProfileHead } = await import("../src/lib/profile/load");
const { factsWithSource, readShownSynopsis, synopsisCallSettings } = await import("../src/lib/synopsis/generate");
const { cutsFollowPlan } = await import("../src/lib/tuning/cuts-verdicts");
const { recordSystemSpend } = await import("./lib/system-spend");

const [{ branch }] = (await db.execute(sql`select current_setting('neon.branch_id', true) as branch`)).rows as { branch: string | null }[];
if (branch !== process.env.BACKFILL_TARGET_BRANCH) {
  console.log(`refusing: the database reports branch ${branch ?? "(unknown)"}, not the one named. Nothing was read or written.`);
  process.exit(2);
}

const candidates = (await db.execute(sql`
  select d.id, d.user_id from decks d join deck_profiles p on p.deck_id = d.id and not p.dirty
  where exists (select 1 from deck_synopses s where s.deck_id = d.id and s.status = 'done' and s.fingerprint = p.fingerprint and s.content is not null and s.content -> 'wins' is null)
    and d.user_id not like 'eval%'
    ${args.who === "switched-on" ? sql`and d.user_id in (select f.user_id from flag_overrides f where f.switch = 'HOW_DECK_WINS_ENABLED' and f.scope = 'user' and f.value = 'on')` : sql``}
  order by md5(d.id::text)
`)).rows as { id: string; user_id: string }[];

const model = synopsisCallSettings(true);
const r = rates(model.model);
type Job = {
  deckId: string; userId: string; list: string; note: string | null; request: Priced;
  shown: NonNullable<Awaited<ReturnType<typeof readShownSynopsis>>>;
  facts: Awaited<ReturnType<typeof factsWithSource>>["facts"];
};
/** By the Overview's id. A dry run only counts them. */
const jobs = new Map<string, Job | null>();
let passed = 0;
let unread = 0;
if (args.write) await assertModelCallsOn();
hush(true);
for (const { id: deckId, user_id: userId } of candidates) {
  if (jobs.size === limit) break;
  try {
    const head = await loadProfileHead(deckId, userId);
    const list = head && listFingerprint(head);
    const shown = list ? await readShownSynopsis(deckId, userId, list) : null;
    const words = await readWinWords(deckId, userId);
    if (!head || !list || !shown || shown.fingerprint !== list || shown.content.wins || noteMoved(shown.winNote, words.note)) { passed += 1; continue; }
    // Counting is the dry run's whole job: a reading is slow, and only a request needs one.
    if (!args.write) { jobs.set(shown.id, null); continue; }
    const { facts } = await factsWithSource(await loadDeckProfileFromHead(head, await resolveFlagsStrict(userId)), true);
    const prompt = buildPlanAlonePrompt(facts, shown.content, words);
    jobs.set(shown.id, {
      deckId, userId, list, shown, facts, note: words.note,
      request: {
        customId: shown.id,
        params: buildParams({ model: model.model, maxTokens: MAX_TOKENS, schema: planAloneSchema, ...prompt }, { effort: model.effort }),
        // Three characters a token overstates English and card names, so this is the most a plan can bill.
        worstUsd: ((Math.ceil((prompt.system.length + prompt.user.length) / 3) + 1_000) * r.input + MAX_TOKENS * r.output) / 1e6,
        usdOf: (usage, batch) => costUsd(model.model, usage, { batch }),
      },
    });
  } catch (err) {
    unread += 1;
    console.log(`a deck could not be read: ${named(err)}`);
  }
}
hush(false);
console.log(`${candidates.length} decks looked at: ${jobs.size} taken, ${passed} passed over (a newer Overview has a plan, the deck changed, or a note is waiting), ${unread} not read.`);
if (!args.write || jobs.size === 0) {
  console.log(args.write ? "Nothing to write." : "Dry run: nothing sent or written.");
  process.exit(unread > 0 ? 1 : 0);
}

/** One transaction, so a press that landed while the model answered keeps what it wrote. */
async function store(id: string, job: Job, wins: WinPlan): Promise<boolean> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select 1 from decks where id = ${job.deckId}::uuid for update`);
    const done = await tx.execute(sql`
      update deck_synopses s set content = s.content || ${JSON.stringify(planColumns(job.shown.content, wins))}::jsonb
      from decks d, deck_profiles p
      where s.id = ${id}::uuid and s.status = 'done' and s.content -> 'wins' is null and s.fingerprint = ${job.list}
        and d.id = s.deck_id and p.deck_id = d.id and not p.dirty and p.fingerprint = s.fingerprint
        and coalesce(btrim(d.win_note), '') = ${(job.note ?? "").trim()}
      returning s.id
    `);
    if (done.rows.length === 0) return false;
    await cutsFollowPlan(tx, job.deckId, job.userId, { ...wins, note: job.shown.winNote ?? null });
    return true;
  });
}

const ledger = join(mkdtempSync(join(tmpdir(), "win-plans-")), "ledger.jsonl");
const total = { written: 0, unfit: 0, failed: 0, moved: 0, answered: 0, usd: 0, input: 0, output: 0, unrecorded: 0 };
const queue = [...jobs.values()].filter((j) => j !== null);
const asked = queue.length;
let sent = 0;
while (queue.length > 0) {
  const chunk = queue.splice(0, CHUNK);
  const { got } = await sendPriced(chunk.map((j) => j.request), "direct", { ledger, capUsd, task: "win-plan", log: (line) => console.log(line) });
  sent += got.length;
  for (const g of got) {
    if (!g.ok) { total.failed += 1; continue; }
    const { input_tokens: input, output_tokens: output } = g.message.usage;
    const usd = costUsd(model.model, g.message.usage, { batch: false });
    total.answered += 1;
    total.usd += usd;
    total.input += input;
    total.output += output;
    if (!(await recordSystemSpend({ feature: "synopsis", model: model.model, usd, key: `win-plan:${g.message.id}`, tokens: { input, output, cacheRead: 0, cacheWrite: 0 } }))) total.unrecorded += 1;
    const job = jobs.get(g.customId)!;
    const reply = parseReply(planAloneSchema, g.message);
    const wins = reply.ok ? readWinPlan(reply.value.wins, job.facts) : null;
    if (!wins) { total.unfit += 1; continue; }
    try {
      if (await store(g.customId, job, wins)) total.written += 1;
      else total.moved += 1;
    } catch (err) {
      total.failed += 1;
      console.log(`a plan was not stored: ${named(err)}`);
    }
  }
  // Fewer answers than asked: the cap stopped the sender.
  if (got.length < chunk.length) break;
}
const per = Math.max(1, total.answered);
console.log(`${total.written} plans written, ${total.unfit} did not pass the plan's check, ${total.moved} decks moved meanwhile, ${total.failed} failed, ${asked - sent} not sent (cap $${capUsd}).`);
console.log(`spent $${total.usd.toFixed(4)}: ${((total.usd / per) * 100).toFixed(1)} cents a call, ${Math.round(total.input / per)} tokens in and ${Math.round(total.output / per)} out.`);
if (total.unrecorded > 0) console.log(`${total.unrecorded} calls are missing from model_calls: add their spend by hand.`);
process.exit(total.written === 0 || total.unrecorded > 0 || unread > 0 ? 1 : 0);
