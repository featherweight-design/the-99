/**
 * Writes "How this deck wins" for decks whose Overview was written before plans were (Hugh's launch plan, 2026-12-25): the plan
 * ALONE, onto the stored Overview, which is otherwise left as it is. No credit, no new Overview, no run row.
 *
 *   BACKFILL_TARGET_URL=<url> BACKFILL_TARGET_BRANCH=br-... pnpm db:write-win-plans [--who switched-on|everyone] [--limit n] [--cap usd] [--write]
 *     [--decks id,id [--again]] [--precons all|file,file [--again]] [--send batch] [--try --seal key [--bare]]
 *
 * `--decks` keeps to those decks; with `--again` a plan they already have is replaced, which needs the decks named. `--try` sends the calls
 * and stores no plan: the plans are printed sealed to the key passed (`eval/lib/seal.mts`), and a deck counts even when its Overview is older
 * than its list or has a plan, so a change to the plan's rules is read before it is used. Its spend is recorded like any other.
 * `--bare` leaves out what the player said and the Overview (which the deck need not have), so a try shows what the plan makes of the cards alone.
 * `--precons` is the pre-written precon Overviews instead of players' decks (`precon_synopses`), by file name or all of them: a deck started
 * from a precon carries its Overview over, plan and all. No player's words, so the plan has to be right for a deck nobody has edited or
 * described. Written on STAGING alone, where those Overviews are written; `db:copy:precon-overviews` takes the plans to production. A row is
 * written to only while its Overview is current and this database still builds the request it answered, so the plan reads the cards the Overview read.
 * `--send batch` sends each step as batches, at half price: a batch can take hours, so it is for a run nobody waits on.
 *
 * WHICH DECKS. The Overview the page shows, when it has no plan and still describes the deck's list, and no note has been saved
 * since (that one already offers Re-analyze). `switched-on` keeps to the accounts whose own row turns How this deck wins on;
 * `everyone` is every account, and waits for Hugh to have read his own decks' plans. A deck that changed since its Overview gets its plan at the
 * next Re-analyze.
 *
 * With neither --write nor --try it counts and sends nothing. Idempotent: without `--again` an Overview with a plan is never written to, so a plan that failed its check is
 * tried again by running it once more. The update takes nothing but the row it read: same list, same note, and still no plan or the one read. A current
 * Proposed cuts result follows the plan, so nobody loses one they paid for. A deck started from a precon is a player's deck, and gets one.
 *
 * SPEND. One `model_calls` row a call (two for a plan asked again), `system` and `synopsis`, stored as the plans are: a few at a time, so a run cut short keeps both.
 *
 * FAILS CLOSED: the target is never defaulted, and the database must report the branch the caller named. The app-wide model-call
 * switch is checked first, and no call is sent that could take the run past `--cap`. THIS REPOSITORY'S LOGS ARE PUBLIC: counts only, and a try's plans sealed.
 */
import "./lib/env.mjs";
import "./lib/target-as-database.mjs";

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { sendPriced, type Priced } from "./eval/lib/direct.mjs";
import { BATCH_DISCOUNT, costUsd, rates } from "./eval/lib/pricing.mjs";
import { buildParams, parseReply } from "./eval/lib/request.mjs";
import { sealed, sealKeyOf } from "./eval/lib/seal.mjs";
import type { WinPlan } from "../src/lib/how-deck-wins/plan";
import type { CheckedSynopsis } from "../src/lib/synopsis/types";
import { assertModelCallsOn } from "./lib/model-calls-gate.mjs";
import { STAGING_BRANCH } from "./lib/scratch-branch.mjs";

const { values: args } = parseArgs({
  options: { who: { type: "string", default: "switched-on" }, limit: { type: "string", default: "100" }, cap: { type: "string", default: "2" }, write: { type: "boolean", default: false },
    decks: { type: "string", default: "" }, again: { type: "boolean", default: false }, try: { type: "boolean", default: false }, seal: { type: "string", default: "" }, precons: { type: "string", default: "" }, bare: { type: "boolean", default: false }, send: { type: "string", default: "direct" } },
});
const limit = Number(args.limit);
const capUsd = Number(args.cap);
if (args.who !== "switched-on" && args.who !== "everyone") throw new Error("--who is switched-on or everyone");
if (!Number.isInteger(limit) || limit < 1) throw new Error("--limit is not a whole number of decks");
if (!(capUsd > 0 && capUsd <= 5)) throw new Error("--cap is over 0 and at most 5 dollars");
const only = args.decks.split(",").map((id) => id.trim()).filter(Boolean);
if (only.some((id) => !/^[0-9a-f-]{36}$/.test(id))) throw new Error("--decks is a comma-separated list of deck ids");
if (args.try && args.write) throw new Error("--try stores nothing: pass it or --write, not both");
const sealKey = sealKeyOf(args.seal);
const precons = args.precons.split(",").map((f) => f.trim()).filter(Boolean);
if (precons.some((f) => !/^\w+$/.test(f))) throw new Error("--precons is a comma-separated list of precon file names");
if (args.bare && !args.try) throw new Error("--bare only goes with --try: a stored plan reads what the player said");
const everyPrecon = precons.length === 1 && precons[0] === "all";
if (precons.length > 0 && only.length > 0 && !args.try) throw new Error("--precons and --decks are two runs when plans are stored");
if (precons.length > 0 && args.write && process.env.BACKFILL_TARGET_BRANCH !== STAGING_BRANCH) throw new Error("--precons writes on staging alone: db:copy:precon-overviews takes the plans to production");
if (args.again && only.length === 0 && (precons.length === 0 || everyPrecon)) throw new Error("--again replaces plans, so it needs the decks or precons named");
if (args.send !== "direct" && args.send !== "batch") throw new Error("--send is direct or batch");
if (args.try && (!sealKey || only.length + precons.length === 0)) throw new Error("--try needs --seal, since the log is public, and --decks or --precons");
/** Whether anything is paid for. */
const sends = args.write || args.try;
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

/** Sent and stored together. A batch's whole worst case is held at once, so 40 of them fit the $5 a run may spend. */
const CHUNK = args.send === "batch" ? 40 : 6;

const { sql } = await import("drizzle-orm");
const { db } = await import("../src/db");
const { resolveFlagsStrict } = await import("../src/lib/flags/snapshot");
const { buildPlanAlonePrompt, buildSecondPlanPrompt } = await import("../src/lib/how-deck-wins/alone");
const { planAloneSchema, planColumns, readWinPlan } = await import("../src/lib/how-deck-wins/plan");
const { readWinWords } = await import("../src/lib/how-deck-wins/store");
const { betterPlan, gapsIn, readGroups } = await import("../src/lib/how-deck-wins/groups");
const { readUsual } = await import("../src/lib/how-deck-wins/usual");
const { noteMoved } = await import("../src/lib/how-deck-wins/words");
const { listFingerprint } = await import("../src/lib/profile/fingerprint");
const { loadDeckProfileFromHead, loadProfileHead } = await import("../src/lib/profile/load");
const { factsWithSource, readShownSynopsis, synopsisCallSettings } = await import("../src/lib/synopsis/generate");
const { synopsisPreconContractVersion } = await import("../src/lib/synopsis/limits");
const { cutsFollowPlan } = await import("../src/lib/tuning/cuts-verdicts");
const { recordSystemSpend } = await import("./lib/system-spend");

const [{ branch }] = (await db.execute(sql`select current_setting('neon.branch_id', true) as branch`)).rows as { branch: string | null }[];
if (branch !== process.env.BACKFILL_TARGET_BRANCH) {
  console.log(`refusing: the database reports branch ${branch ?? "(unknown)"}, not the one named. Nothing was read or written.`);
  process.exit(2);
}

const candidates = precons.length > 0 && only.length === 0 ? [] : (await db.execute(sql`
  select d.id, d.user_id from decks d ${args.bare ? sql`left` : sql``} join deck_profiles p on p.deck_id = d.id
  where ${args.try ? sql`true` : sql`not p.dirty and exists (
      select 1 from deck_synopses s where s.deck_id = d.id and s.status = 'done' and s.fingerprint = p.fingerprint and s.content is not null
        ${args.again ? sql`` : sql`and s.content -> 'wins' is null`})`}
    ${only.length > 0 ? sql`and d.id in (${sql.join(only.map((id) => sql`${id}::uuid`), sql`, `)})` : sql``}
    and d.user_id not like 'eval%'
    ${args.who === "switched-on" ? sql`and d.user_id in (select f.user_id from flag_overrides f where f.switch = 'HOW_DECK_WINS_ENABLED' and f.scope = 'user' and f.value = 'on')` : sql``}
  order by md5(d.id::text)
`)).rows as { id: string; user_id: string }[];

const model = synopsisCallSettings(true);
const r = rates(model.model);
type Facts = Awaited<ReturnType<typeof factsWithSource>>["facts"];
type Job = {
  deckId: string; userId: string; list: string; note: string | null; request: Priced; facts: Facts;
  ask: Parameters<typeof buildPlanAlonePrompt>[2]; overview: Parameters<typeof buildPlanAlonePrompt>[1];
  /** The plan that left something out, on its one more try. */
  draft?: { plan: WinPlan; gaps: ReturnType<typeof gapsIn>; usd: number };
  /** Null for a precon, and for a deck with no Overview in a bare try: neither is stored. */
  shown: NonNullable<Awaited<ReturnType<typeof readShownSynopsis>>> | null;
  /** The precon Overview the plan goes onto, and the request it answered. */
  precon?: { file: string; hash: string; content: CheckedSynopsis };
};
const NOTHING = { words: { note: null, tagline: null }, overview: { overview: null, primer: null } };
const priced = (customId: string, prompt: { system: string; user: string }): Priced => ({
  customId,
  params: buildParams({ model: model.model, maxTokens: MAX_TOKENS, schema: planAloneSchema, ...prompt }, { effort: model.effort }),
  // Three characters a token overstates English and card names, so this is the most a plan can bill.
  worstUsd: ((Math.ceil((prompt.system.length + prompt.user.length) / 3) + 1_000) * r.input + MAX_TOKENS * r.output) / 1e6,
  usdOf: (usage, batch) => costUsd(model.model, usage, { batch }),
});
/** By the Overview's id; a precon by its file, and a deck with no Overview or in a dry run by its own id. A dry run only counts them. */
const jobs = new Map<string, Job | null>();
let passed = 0;
let unread = 0;
let looked = candidates.length;
if (sends) await assertModelCallsOn();
hush(true);
for (const { id: deckId, user_id: userId } of candidates) {
  if (jobs.size === limit) break;
  try {
    const head = await loadProfileHead(deckId, userId);
    const list = head && listFingerprint(head);
    const shown = list ? await readShownSynopsis(deckId, userId, list) : null;
    const words = await readWinWords(deckId, userId);
    const settled = args.try || (shown?.fingerprint === list && (args.again || !shown?.content.wins) && !noteMoved(shown?.winNote ?? null, words.note));
    if (!head || !list || (!shown && !args.bare) || !settled) { passed += 1; continue; }
    // Counting is the dry run's whole job: a reading is slow, and only a request needs one.
    if (!sends) { jobs.set(deckId, null); continue; }
    const { facts } = await factsWithSource(await loadDeckProfileFromHead(head, await resolveFlagsStrict(userId)), true);
    const ask = { words: args.bare ? NOTHING.words : words, usual: await readUsual(facts), groups: await readGroups(facts) };
    const overview = args.bare || !shown ? NOTHING.overview : shown.content;
    const id = shown?.id ?? deckId;
    jobs.set(id, { deckId, userId, list, shown, facts, ask, overview, note: words.note, request: priced(id, buildPlanAlonePrompt(facts, overview, ask)) });
  } catch (err) {
    unread += 1;
    console.log(`a deck could not be read: ${named(err)}`);
  }
}
if (precons.length > 0) {
  const { buildPreconRequest } = await import("./lib/precon-overview-request");
  const rows = (await db.execute(sql`
    select precon_file as file, input_hash as hash, content from precon_synopses
    where current and contract_version = ${synopsisPreconContractVersion()} and role_basis = 'labels'
    order by md5(precon_file)
  `)).rows as { file: string; hash: string; content: CheckedSynopsis }[];
  const held = new Map(rows.map((row) => [row.file, row]));
  const files = everyPrecon ? rows.map((row) => row.file) : precons;
  looked += files.length;
  for (const file of files) {
    if (jobs.size === limit) break;
    const row = held.get(file);
    if (!args.try && (!row || (row.content.wins && !args.again))) { passed += 1; continue; }
    if (!sends) { jobs.set(file, null); continue; }
    const built = await buildPreconRequest(file);
    // The file name is public; the reason can carry a query, so it is not printed.
    if (!built.ok) { unread += 1; console.log(`the precon ${file} could not be read`); continue; }
    // Its Overview was written from other card text or another list: the next Precon overviews run rewrites it, and a plan waits for that.
    if (!args.try && row?.hash !== built.hash) { passed += 1; continue; }
    const { facts } = built;
    const ask = { words: NOTHING.words, usual: await readUsual(facts), groups: await readGroups(facts) };
    const overview = args.bare || !row ? NOTHING.overview : row.content;
    jobs.set(file, { deckId: file, userId: "catalog", list: built.list, shown: null, facts, ask, overview, note: null, request: priced(file, buildPlanAlonePrompt(facts, overview, ask)), ...(row ? { precon: { file, hash: row.hash, content: row.content } } : {}) });
  }
}
hush(false);
console.log(`${looked} decks looked at: ${jobs.size} taken, ${passed} passed over (${args.try ? "no Overview" : `${args.again ? "" : "a newer Overview has a plan, "}the deck changed, or a note is waiting`}), ${unread} not read.`);
if (!sends || jobs.size === 0) {
  console.log(sends ? "Nothing to write." : "Dry run: nothing sent or written.");
  process.exit(unread > 0 ? 1 : 0);
}

/** One transaction, so a press that landed while the model answered keeps what it wrote. */
async function store(id: string, job: Job, wins: WinPlan): Promise<boolean> {
  const { shown, precon } = job;
  if (precon) {
    const held = precon.content.wins;
    const done = await db.execute(sql`
      update precon_synopses set content = content || ${JSON.stringify(planColumns(precon.content, wins))}::jsonb
      where precon_file = ${precon.file} and current and input_hash = ${precon.hash} and contract_version = ${synopsisPreconContractVersion()} and role_basis = 'labels'
        and ${held ? sql`content -> 'wins' = ${JSON.stringify(held)}::jsonb` : sql`content -> 'wins' is null`}
      returning precon_file
    `);
    return done.rows.length > 0;
  }
  if (!shown) return false;
  return db.transaction(async (tx) => {
    await tx.execute(sql`select 1 from decks where id = ${job.deckId}::uuid for update`);
    const done = await tx.execute(sql`
      update deck_synopses s set content = s.content || ${JSON.stringify(planColumns(shown.content, wins))}::jsonb
      from decks d, deck_profiles p
      where s.id = ${id}::uuid and s.status = 'done' and s.fingerprint = ${job.list}
        and ${shown.content.wins ? sql`s.content -> 'wins' = ${JSON.stringify(shown.content.wins)}::jsonb` : sql`s.content -> 'wins' is null`}
        and d.id = s.deck_id and p.deck_id = d.id and not p.dirty and p.fingerprint = s.fingerprint
        and coalesce(btrim(d.win_note), '') = ${(job.note ?? "").trim()}
      returning s.content -> 'wins' as wins
    `);
    if (done.rows.length === 0) return false;
    const note = shown.winNote ?? null;
    await cutsFollowPlan(tx, job.deckId, job.userId, { ...(done.rows[0] as { wins: WinPlan }).wins, note }, shown.content.wins ? { ...shown.content.wins, note } : null);
    return true;
  });
}

const ledger = join(mkdtempSync(join(tmpdir(), "win-plans-")), "ledger.jsonl");
const total = { written: 0, read: 0, unfit: 0, failed: 0, moved: 0, again: 0, gaps: 0, answered: 0, usd: 0, input: 0, output: 0, unrecorded: 0 };
const queue = [...jobs.values()].filter((j) => j !== null);
/** Decks on their second try, whose first plan stands if that never comes back. */
const waiting = new Map<string, Job>();
/** Stores the deck's plan, or prints it on a try. The second try stands only when it left out less. */
async function settle(id: string, job: Job, fresh: WinPlan | null, usd: number, reply: unknown): Promise<void> {
  waiting.delete(id);
  const groups = job.ask.groups ?? [];
  const wins = job.draft ? betterPlan(job.draft.plan, fresh, groups) : fresh;
  const left = wins ? gapsIn(wins, groups) : [];
  if (left.length > 0) total.gaps += 1;
  if (args.try) {
    const counted = groups.map((x) => ({ name: x.name, cards: x.copies, main: x.main }));
    console.log(sealed({ deckId: job.deckId, commander: job.facts.commanders[0], usd: usd + (job.draft?.usd ?? 0), wins, reply, groups: counted, left: left.map((x) => x.name), first: job.draft && { plan: job.draft.plan, gaps: job.draft.gaps.map((x) => x.name) } }, sealKey!));
  }
  if (!wins) { total.unfit += 1; return; }
  if (args.try) { total.read += 1; return; }
  try {
    if (await store(id, job, wins)) total.written += 1;
    else total.moved += 1;
  } catch (err) {
    total.failed += 1;
    console.log(`a plan was not stored: ${named(err)}`);
  }
}
let asked = queue.length;
let sent = 0;
while (queue.length > 0) {
  const chunk = queue.splice(0, CHUNK);
  // A batch past the cap ends the process inside the sender, and the first plans still waiting on their second try would go with it.
  if (args.send === "batch" && total.usd + chunk.reduce((sum, j) => sum + j.request.worstUsd * BATCH_DISCOUNT, 0) > capUsd) break;
  const { got } = await sendPriced(chunk.map((j) => j.request), args.send, { ledger, capUsd, task: "win-plan", log: (line) => console.log(line) });
  sent += got.length;
  for (const g of got) {
    if (!g.ok) { total.failed += 1; const held = jobs.get(g.customId); if (held?.draft) await settle(g.customId, held, null, 0, null); continue; }
    const { input_tokens: input, output_tokens: output } = g.message.usage;
    const usd = costUsd(model.model, g.message.usage, { batch: args.send === "batch" });
    total.answered += 1;
    total.usd += usd;
    total.input += input;
    total.output += output;
    if (!(await recordSystemSpend({ feature: "synopsis", model: model.model, usd, key: `win-plan:${g.message.id}`, tokens: { input, output, cacheRead: 0, cacheWrite: 0 } }))) total.unrecorded += 1;
    const job = jobs.get(g.customId)!;
    const reply = parseReply(planAloneSchema, g.message);
    const fresh = reply.ok ? readWinPlan(reply.value.wins, job.facts) : null;
    const gaps = fresh ? gapsIn(fresh, job.ask.groups ?? []) : [];
    if (fresh && gaps.length > 0 && !job.draft) {
      // Its one more try, told what it left out.
      const draft = { plan: fresh, gaps, usd };
      const second = { ...job, draft, request: priced(g.customId, buildSecondPlanPrompt(job.facts, job.ask, draft)) };
      jobs.set(g.customId, second);
      queue.push(second);
      waiting.set(g.customId, second);
      asked += 1;
      total.again += 1;
      continue;
    }
    await settle(g.customId, job, fresh, usd, reply.ok ? reply.value.wins : null);
  }
  // Fewer answers than asked: the cap stopped the sender.
  if (got.length < chunk.length) break;
}
// A first plan whose second try was never sent is still a plan, and it is paid for.
for (const [id, job] of [...waiting]) await settle(id, job, null, 0, null);
const per = Math.max(1, total.answered);
console.log(`${args.try ? `${total.read} plans read and not stored` : `${total.written} plans written`}, ${total.unfit} did not pass the plan's check, ${total.again} asked again for a main group left out, ${total.gaps} still without one, ${total.moved} decks moved meanwhile, ${total.failed} failed, ${asked - sent} not sent (cap $${capUsd}).`);
console.log(`spent $${total.usd.toFixed(4)}: ${((total.usd / per) * 100).toFixed(1)} cents a call, ${Math.round(total.input / per)} tokens in and ${Math.round(total.output / per)} out.`);
if (total.unrecorded > 0) console.log(`${total.unrecorded} calls are missing from model_calls: add their spend by hand.`);
process.exit(total.written + total.read === 0 || total.unrecorded > 0 || unread > 0 ? 1 : 0);
