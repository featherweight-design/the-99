/**
 * `pnpm eval:ai-cost-stand-ins [--spend] [--n 30] [--ledger file] [--seal key]`: can a model, reading rules text once per
 * expensive card, choose better cheaper stand-ins than the wording rules do, and what does a card cost (Hugh, 2026-12-28)?
 *
 * Per card: a shortlist in every color (`lib/stand-ins-shortlist.mts`), then one call that keeps the real replacements, best
 * first. Two models read the same shortlist. Nothing here knows a deck, a player or a commander: the app would filter the kept
 * list by those when the sheet opens. The report is graded blind afterwards against `loadStandIns` on the same cards.
 *
 * READS staging only, through `connectStaging`; reserves no credit and writes to no database. THIS REPOSITORY IS PUBLIC, and
 * so are its Actions logs: the log carries counts, and the picks leave sealed (`lib/seal.mts`).
 *
 * SPEND: dry by default (`spend-flag.mts`), under this test's own hard cap. Each call's worst case is on the ledger before it
 * is sent, and its meter replaces it after; no call is retried, so one worst case covers it.
 */
import "../lib/env.mjs";

import { parseArgs } from "node:util";
import { z } from "zod";

import { LEDGER_LIMITS } from "../../src/lib/eval/ledger-limits";
import { acquireRunLock, readLedger, record, spent } from "./lib/ledger.mjs";
import { sealed, sealKeyOf } from "./lib/seal.mjs";
import { isDryRun, SPEND_OPTIONS } from "./lib/spend-flag.mjs";
import type { ListedCard } from "./lib/stand-ins-shortlist.mjs";

const CAP_USD = LEDGER_LIMITS["ledger-stand-ins.jsonl"].hardCapUsd;

/** Cards at $10 or more that no earlier grading round of the stand-ins read, and Smothering Tithe. */
const CARDS = [
  "Smothering Tithe", "Sword of Hearth and Home", "Anointed Procession", "Polyraptor", "Yawgmoth, Thran Physician", "Redirect Lightning",
  "Ichormoon Gauntlet", "Bone Miser", "Sensei's Divining Top", "Void Winnower", "The Lord of Pain", "Dáin of the Ancient Halls",
  "Grand Abolisher", "Halvar, God of Battle // Sword of the Realms", "Grand Arbiter Augustin IV", "Swan Song", "Contagion Engine",
  "Deflecting Swat", "Kratos, God of War", "Mystical Tutor", "Exquisite Blood", "Toxrill, the Corrosive", "Scroll Rack",
  "Caretaker's Talent", "Atraxa, Grand Unifier", "Elvish Champion", "Orcish Bowmasters", "Esper Sentinel", "Painter's Servant", "Misdirection",
];
const ARMS = [{ id: "sonnet", model: "claude-sonnet-5-6" }, { id: "haiku", model: "claude-haiku-5-5" }] as const;
const MAX_TOKENS = 10_000;
const DEADLINE_MS = 180_000;
const AT_ONCE = 4;

const SYSTEM = `You help Magic: The Gathering Commander players who cannot afford a card find a cheaper card to run in its place.

You are given the expensive card and a numbered list of cheaper cards, each with its rules text. The list was gathered by a computer from shared words and shared labels, so many cards on it are not replacements at all. Keep the ones that are.

A card is a replacement when a player who wanted the expensive card for what it is mainly played for would be satisfied running this one in the same slot. Work out that main reason first, from the rules text. Then judge each card on:
- Does it do that main thing? Sharing a side effect, a card type, a creature type or a keyword is not enough.
- Does it do it about as often? A card that pays off every turn, or whenever opponents act, is not replaced by one that does it once.
- Does it do it for the same side? Helping you is not replaced by helping or hurting an opponent, nor protecting your cards by removing theirs.
- Is it usable in most of the decks that run the expensive card? A card that needs a narrow theme, creature type or other setup the expensive card does not need is a poor replacement.
- Is it reasonably castable? A mana or two more is fine; much more is not, unless the expensive card costs that much too.

Rate each card you keep: "close" when it does the main thing nearly as well, "fair" when it does the main thing but is clearly weaker or narrower. Leave out everything else. List the best first. Keep good cards in every color, because the list is later cut down to the colors of the player's deck: do not judge a card on its color. Keep at most 15. Many expensive cards have only a few replacements, and some have none: then return a short list or an empty one. Never pad it.

Judge only by the rules text given.`;

const { values: args } = parseArgs({
  options: {
    ...SPEND_OPTIONS, arm: { type: "string", default: "main" }, n: { type: "string", default: String(CARDS.length) }, send: { type: "string", default: "direct" }, seal: { type: "string", default: "" },
    ledger: { type: "string", default: "docs/superpowers/eval/ledger-stand-ins.jsonl" },
  },
});
const n = Number(args.n);
if (!Number.isInteger(n) || n < 1) throw new Error("eval:ai-cost-stand-ins: --n is not 1 or more");
const names = CARDS.slice(0, n);
const log = (line: string) => console.log(line);

if (isDryRun(args)) {
  log(`${names.length} cards x ${ARMS.length} models. Hard cap $${CAP_USD}, spent $${spent(readLedger(args.ledger)).toFixed(2)}. Dry run: nothing read or called; pay with --spend.`);
  process.exit(0);
}

const sealKey = sealKeyOf(args.seal);
if (!sealKey) throw new Error("eval:ai-cost-stand-ins: --seal is needed: the picks are the whole result, and they only leave sealed");
acquireRunLock(args.ledger);
// The direct host, not the pooler: `connectStaging`'s read-only setting is the session's (as `tuning-compare.mts`).
process.env.THE_99_NEON_STAGING_DIRECT = process.env.THE_99_NEON_STAGING_DIRECT?.replace("-pooler.", ".");
const { connectStaging } = await import("./lib/staging.mjs");
const db = await connectStaging();
const { callModel } = await import("../../src/lib/model/client");
const { costMicroUsd, worstCaseMicroUsd } = await import("../../src/lib/model/prices");
const { loadCatalog } = await import("./lib/stand-ins-shortlist.mjs");

/** A message of this script's own, safe for the public log; any other error is logged by its name alone. */
class Told extends Error {}
// Node prints an uncaught error whole, a failed query's parameters with it.
process.on("uncaughtException", (err) => { console.log(`eval:ai-cost-stand-ins FAILED: ${err instanceof Told ? err.message : err instanceof Error ? err.name : "unknown"}`); process.exit(1); });

const schema = z.object({ mainReason: z.string(), keep: z.array(z.object({ card: z.number().int(), fit: z.enum(["close", "fair"]) })) });
const text = (c: ListedCard) => `${c.name} | ${c.manaCost || "no mana cost"} | ${c.typeLine}\n${c.oracleText ?? ""}`;
const ask = (original: ListedCard, list: readonly ListedCard[]) =>
  `The expensive card:\n${text(original)}\n\nThe cheaper cards:\n\n${list.map((c, i) => `${i + 1}. ${text(c)}`).join("\n\n")}\n\nIn "mainReason", say in a few words what the expensive card is mainly played for. In "keep", give the number and fit of each replacement, best first.`;

const catalog = await loadCatalog(db);
log(`${catalog.size} cards read`);
const totals = new Map<string, { usd: number; calls: number; kept: number; empty: number }>();
let failures = 0;
const jobs = names.flatMap((name, i) => ARMS.map((arm) => ({ name, i, arm })));

async function run({ name, i, arm }: (typeof jobs)[number]) {
  const found = catalog.shortlist(name);
  if (!found) throw new Told(`card ${i + 1} is not in staging's catalog`);
  const user = ask(found.original, found.list);
  const worst = worstCaseMicroUsd(arm.model, Math.ceil((SYSTEM.length + user.length) / 1.5), MAX_TOKENS) / 1e6;
  const now = spent(readLedger(args.ledger));
  if (now + worst > CAP_USD) throw new Told(`STOP before card ${i + 1} on ${arm.id}: worst case $${worst.toFixed(2)} would cross the $${CAP_USD} cap (spent or held $${now.toFixed(2)})`);
  const id = `stand-ins-${arm.id}-${i + 1}-${Date.now()}`;
  record(args.ledger, { at: new Date().toISOString(), runId: id, source: "pending", usd: worst, requests: 1, pending: id });
  const start = Date.now();
  const o = await callModel({
    model: arm.model, system: SYSTEM, user, maxTokens: MAX_TOKENS, effort: "medium", schema, stream: true,
    // The floor is the whole deadline, so a call is never sent twice: one worst case on the ledger covers it.
    deadlineMs: DEADLINE_MS, retryFloorMs: DEADLINE_MS,
  });
  const usd = o.usage ? costMicroUsd(arm.model, o.usage) / 1e6 : worst;
  record(args.ledger, { at: new Date().toISOString(), runId: id, source: "realtime:1", usd, requests: 1, settles: id });
  if (!o.ok) throw new Told(`card ${i + 1} on ${arm.id} failed (${o.errorClass})`);
  const seen = new Set<number>();
  const kept = o.value.keep.filter((k) => found.list[k.card - 1] !== undefined && !seen.has(k.card) && seen.add(k.card));
  const t = totals.get(arm.id) ?? { usd: 0, calls: 0, kept: 0, empty: 0 };
  totals.set(arm.id, { usd: t.usd + usd, calls: t.calls + 1, kept: t.kept + kept.length, empty: t.empty + Number(kept.length === 0) });
  log(`card ${i + 1} · ${arm.id}: ${found.list.length} read, ${kept.length} kept, ${o.usage.inputTokens} in, ${o.usage.outputTokens} out, $${usd.toFixed(4)}, ${Math.round((Date.now() - start) / 1000)}s`);
  log(sealed({
    card: name, arm: arm.id, cents: found.original.cents, usd, mainReason: o.value.mainReason, shortlist: found.list.map((c) => c.name),
    kept: kept.map((k) => { const c = found.list[k.card - 1]; return { oracleId: c.oracleId, name: c.name, fit: k.fit, cents: c.cents, colors: c.colorIdentity }; }),
  }, sealKey!));
}

let next = 0;
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  while (next < jobs.length) {
    const job = jobs[next++];
    try { await run(job); } catch (err) {
      failures += 1;
      log(err instanceof Told ? err.message : `card ${job.i + 1} on ${job.arm.id} FAILED: ${err instanceof Error ? err.name : "unknown"}`);
    }
  }
}));
for (const [arm, t] of totals) log(`${arm}: $${(t.usd / t.calls).toFixed(4)} a card over ${t.calls} cards, ${(t.kept / t.calls).toFixed(1)} kept on average, none kept on ${t.empty}`);
log(`ledger $${spent(readLedger(args.ledger)).toFixed(2)} of $${CAP_USD}`);
process.exit(failures > 0 ? 1 : 0);
