/**
 * Reads again, free, the Find a deck reads made before a read included a cut (Hugh, 2026-12-28: "let's re-process those cards").
 *
 *   BACKFILL_TARGET_URL=(url) BACKFILL_TARGET_BRANCH=br-... pnpm db:refresh-fits-reads [--cap usd] [--write]
 *
 * WHICH. Each reader's newest finished read of a card from a prompt before 4 that listed decks and whose included cut is unused. One whose
 * decks have not moved since is left as it is: its cut is already on offer. One whose decks moved asks for Read again, which costs a
 * credit, so it is read again here at 0 credits.
 *
 * With no --write it counts and sends nothing. The call is made before anything is stored, and only a read that would keep its credit is
 * stored, so a failure leaves what the reader has. A card read again is on prompt 4 and is passed by after; one that failed or found nothing
 * better is asked, and paid for, again by another run. A call that is not stored is recorded as `system` spend.
 *
 * FAILS CLOSED: the target is never defaulted, and the database must report the branch the caller named. The app-wide model-call
 * switch is checked first, and no call is sent that could take the run past `--cap`. THIS REPOSITORY'S LOGS ARE PUBLIC: counts only.
 */
import "./lib/env.mjs";
import "./lib/target-as-database.mjs";

import { parseArgs } from "node:util";

import { assertModelCallsOn } from "./lib/model-calls-gate.mjs";

const { values: args } = parseArgs({ options: { cap: { type: "string", default: "2" }, write: { type: "boolean", default: false } } });
const capUsd = Number(args.cap);
if (!(capUsd > 0 && capUsd <= 2)) throw new Error("--cap is over 0 and at most 2 dollars");
if (!process.env.BACKFILL_TARGET_URL || !process.env.BACKFILL_TARGET_BRANCH) {
  console.error("BACKFILL_TARGET_URL and BACKFILL_TARGET_BRANCH are both required and never defaulted.");
  process.exit(2);
}
// The real model, as production asks it: a script is never NODE_ENV production.
process.env.FITS_READ_LIVE = "1";

// A failed query's message carries its parameters (card and account ids), so an error is named and never printed.
const named = (err: unknown) => (err instanceof Error ? err.name : "unknown");
process.on("uncaughtException", (err) => { console.log(`refresh-fits-reads FAILED: ${named(err)}`); process.exit(1); });
const quiet = () => { process.stderr.write("a shared read logged an error\n"); };

const { sql } = await import("drizzle-orm");
const { db } = await import("../src/db");
const { costMicroUsd, worstCaseMicroUsd } = await import("../src/lib/model/prices");
const { resolveFlagsStrict } = await import("../src/lib/flags/snapshot");
const { buildFitsReadPrompt, validFitsRead } = await import("../src/lib/swaps/fits-read");
const { FITS_READ_INPUT_CEILING, FITS_READ_MAX_TOKENS } = await import("../src/lib/swaps/fits-read-limits");
const { LIVE_DEPS, pressFitsRead } = await import("../src/lib/swaps/fits-read-run");
const { candidateHashes, readFitsReadRows } = await import("../src/lib/swaps/fits-read-store");
const { fitsReadView, readRefunds } = await import("../src/lib/swaps/fits-read-state");
const { recordSystemSpend } = await import("./lib/system-spend");

const [{ branch }] = (await db.execute(sql`select current_setting('neon.branch_id', true) as branch`)).rows as { branch: string | null }[];
if (branch !== process.env.BACKFILL_TARGET_BRANCH) {
  console.log(`refusing: the database reports branch ${branch ?? "(unknown)"}, not the one named. Nothing was read or written.`);
  process.exit(2);
}
if (args.write) await assertModelCallsOn();

const { rows: reads } = await db.execute<{ user_id: string; oracle_id: string }>(sql`
  select user_id, oracle_id from (
    select distinct on (user_id, oracle_id) user_id, oracle_id, prompt_version from fits_reads
    where status = 'done' and model <> 'stub' order by user_id, oracle_id, created_at desc) newest
  where prompt_version < 4 order by md5(user_id || oracle_id::text)`);

const n = { ready: 0, done: 0, moved: 0, noDeck: 0, stored: 0, noBetter: 0, failed: 0, overCap: 0 };
let usd = 0;
console.error = quiet;
console.warn = quiet;
for (const { user_id: userId, oracle_id: oracleId } of reads) {
  try {
    const load = await LIVE_DEPS.load(userId, oracleId, "manapool");
    if (!load || load.inputs.candidates.length === 0) { n.noDeck += 1; continue; }
    const { inputs } = load;
    const model = LIVE_DEPS.model();
    const view = fitsReadView(
      await readFitsReadRows(userId, oracleId), candidateHashes(inputs, model), new Set(load.fits.holds.map((h) => h.id)), (v) => candidateHashes(inputs, model, v),
    );
    if (view.pending || !view.stored || view.stored.outcome === "noFit" || view.stored.cut) { n.done += 1; continue; }
    if (view.stored.current) { n.ready += 1; continue; }
    n.moved += 1;
    if (!args.write) continue;
    const prompt = buildFitsReadPrompt(inputs, "per-press");
    const tokens = Math.ceil((prompt.system.length + prompt.user.length) / 3);
    const worst = worstCaseMicroUsd(model, tokens, FITS_READ_MAX_TOKENS) / 1e6;
    if (tokens > FITS_READ_INPUT_CEILING || usd + worst > capUsd) { n.overCap += 1; continue; }
    const outcome = await LIVE_DEPS.call({ inputs, prompt, model });
    // A call that answers with no usage may still have been billed, so the cap counts it at its worst.
    usd += outcome.usage ? costMicroUsd(model, outcome.usage) / 1e6 : worst;
    const unstored = async () => { if (outcome.usage) await recordSystemSpend({ feature: "fits_read", model, usd: costMicroUsd(model, outcome.usage) / 1e6 }); };
    if (!outcome.ok) { await unstored(); n.failed += 1; continue; }
    const checked = validFitsRead({ reply: outcome.value, prompt, inputs });
    if (checked.outcome !== "picks" || readRefunds("picks", checked.picks.length, outcome.value.picks.length)) { await unstored(); n.noBetter += 1; continue; }
    const pressed = await pressFitsRead(
      userId, oracleId, { ...LIVE_DEPS, load: async () => load, call: async () => outcome, units: 0 }, await resolveFlagsStrict(userId), "manapool",
    );
    if (pressed.ok && pressed.panel.view.stored && pressed.panel.view.stored.readId !== view.stored.readId && !pressed.panel.view.pending) { n.stored += 1; continue; }
    // The player pressed Read again meanwhile, or the month's share is used: the reply is not theirs, and nothing after it would be either.
    await unstored();
    n.failed += 1;
    if (!pressed.ok && (pressed.reason === "ownerShare" || pressed.reason === "paused")) break;
  } catch (err) {
    n.failed += 1;
    process.stderr.write(`one read failed: ${named(err)}\n`);
  }
}
console.log(`${reads.length} past reads. ${n.ready} stand as they are, with their cut on offer. ${n.done} have no cut to offer (a no fit, or one already used or running). ${n.moved} have decks that moved since. ${n.noDeck} have no deck left that could take the card.`);
if (args.write) console.log(`Read again: ${n.stored} stored, ${n.noBetter} kept as they were (no new pick held up), ${n.failed} failed, ${n.overCap} not sent (over the cap or too big). $${usd.toFixed(2)} spent at most.`);
process.exit(n.failed > 0 ? 1 : 0);
