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
 * Without --write it counts and sends nothing. Idempotent: a deck with a plan is never read again, so a plan that failed its check is
 * tried again by running it once more. The update takes nothing but the row it read: same list, same note, still no plan.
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

// A failed query's message carries its parameters (card and account ids), so an error is named and never printed.
console.error = console.warn = () => { process.stderr.write("a shared read logged an error\n"); };
const named = (err: unknown) => (err instanceof Error ? err.name : "unknown");
process.on("uncaughtException", (err) => { console.log(`write-win-plans FAILED: ${named(err)}`); process.exit(1); });

/** The plan's own reply is about 300 tokens; the rest is room to think at the Overview's effort. */
const MAX_TOKENS = 8_000;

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
const jobs = new Map<string, { deckId: string; userId: string; list: string; note: string | null; facts: Awaited<ReturnType<typeof factsWithSource>>["facts"]; content: NonNullable<Awaited<ReturnType<typeof readShownSynopsis>>>["content"]; request: Priced }>();
let passed = 0;
for (const { id: deckId, user_id: userId } of candidates) {
  if (jobs.size === limit) break;
  const head = await loadProfileHead(deckId, userId);
  const list = head && listFingerprint(head);
  const shown = list ? await readShownSynopsis(deckId, userId, list) : null;
  const words = await readWinWords(deckId, userId);
  if (!head || !list || !shown || shown.fingerprint !== list || shown.content.wins || noteMoved(shown.winNote, words.note)) { passed += 1; continue; }
  // Counting is the dry run's whole job: a reading is slow, and only a request needs one.
  if (!args.write) { jobs.set(shown.id, {} as never); continue; }
  const { facts } = await factsWithSource(await loadDeckProfileFromHead(head, await resolveFlagsStrict(userId)), true);
  const prompt = buildPlanAlonePrompt(facts, shown.content, words);
  jobs.set(shown.id, {
    deckId, userId, list, note: words.note, facts, content: shown.content,
    request: {
      customId: shown.id,
      params: buildParams({ model: model.model, maxTokens: MAX_TOKENS, schema: planAloneSchema, ...prompt }, { effort: model.effort }),
      // Three characters a token overstates English and card names, so this is the most a plan can bill.
      worstUsd: ((Math.ceil((prompt.system.length + prompt.user.length) / 3) + 1_000) * r.input + MAX_TOKENS * r.output) / 1e6,
      usdOf: (usage, batch) => costUsd(model.model, usage, { batch }),
    },
  });
}
console.log(`${candidates.length} decks have a current Overview without a plan; ${jobs.size} taken, ${passed} passed over (changed, or a note is waiting).`);
if (!args.write || jobs.size === 0) {
  console.log(args.write ? "Nothing to write." : "Dry run: nothing sent or written.");
  process.exit(0);
}
await assertModelCallsOn();

const { got, usd } = await sendPriced([...jobs.values()].map((j) => j.request), "direct", {
  ledger: join(mkdtempSync(join(tmpdir(), "win-plans-")), "ledger.jsonl"), capUsd, task: "win-plan", log: (line) => console.log(line),
});
const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
let written = 0;
let unfit = 0;
let failed = 0;
let moved = 0;
for (const g of got) {
  const job = jobs.get(g.customId)!;
  if (!g.ok) { failed += 1; continue; }
  tokens.input += g.message.usage.input_tokens;
  tokens.output += g.message.usage.output_tokens;
  const reply = parseReply(planAloneSchema, g.message);
  if (!reply.ok) { failed += 1; continue; }
  const wins = readWinPlan(reply.value.wins, job.facts);
  if (!wins) { unfit += 1; continue; }
  // One statement, so a press that landed while the model answered keeps what it wrote.
  try {
    const done = await db.execute(sql`
      update deck_synopses s set content = s.content || ${JSON.stringify(planColumns(job.content, wins))}::jsonb
      from decks d, deck_profiles p
      where s.id = ${g.customId}::uuid and s.status = 'done' and s.content -> 'wins' is null and s.fingerprint = ${job.list}
        and d.id = s.deck_id and p.deck_id = d.id and not p.dirty and p.fingerprint = s.fingerprint
        and coalesce(btrim(d.win_note), '') = ${(job.note ?? "").trim()}
      returning s.id
    `);
    if (done.rows.length > 0) written += 1;
    else moved += 1;
  } catch (err) {
    failed += 1;
    console.log(`a plan was not stored: ${named(err)}`);
  }
}
await recordSystemSpend({ feature: "synopsis", model: model.model, usd, tokens });
console.log(`${written} plans written, ${unfit} did not pass the plan's check, ${moved} decks moved meanwhile, ${failed} failed, ${jobs.size - got.length} not sent (cap $${capUsd}).`);
console.log(`spent $${usd.toFixed(4)}, ${got.length > 0 ? ((usd / got.length) * 100).toFixed(1) : "0"} cents a plan; ${Math.round(tokens.input / Math.max(1, got.length))} tokens in and ${Math.round(tokens.output / Math.max(1, got.length))} out on average.`);
process.exit(written === 0 ? 1 : 0);
