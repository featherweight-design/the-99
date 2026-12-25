/**
 * `pnpm eval:tuning-compare [--spend] [--arm name] [--cases a,b] [--reps 1] [--ledger file] [--seal key]`: reruns
 * requests like past Suggested changes and Proposed cuts ones through the app's own evidence, prompt, engine and checks, on
 * whatever code is checked out. Run it once on main and once on a branch (`Tuning compare` workflow, `ref` = the arm), and read the two
 * reports side by side. Hugh, 2026-12-24: a change to either tool is compared on past requests before it goes live.
 *
 * READS staging only, through `connectStaging` (read-only, refused anywhere else). The Suggested changes decks are the
 * guided eval's clones (`guided/clone.mts`), with each request's focus, limits and bracket set in memory, and the overview
 * and description of the older "HD" copy of the same deck standing in for the ones the clone has none of. Nothing is
 * written to any database.
 *
 * THIS REPOSITORY IS PUBLIC, and so are its Actions logs: the requests below are reworded, never a player's own words, and
 * the log carries counts only. The report names cards an account owns, so it leaves the runner sealed: encrypted to the RSA
 * public key the dispatcher passes (`--seal`, base64 PEM), printed as one `sealed:` line a case: the wrapped key, IV, tag
 * and body, dot-separated (AES-256-GCM, the key wrapped with RSA-OAEP SHA-256, gzipped JSON inside). Without `--seal` nothing but counts is kept.
 *
 * WHAT THE REPORT HOLDS: every kept line with its reason, every drop with its rule, each cut that is a piece of a combo the deck
 * assembles (read here, whatever the arm was told), the charge, and the cost and time.
 *
 * SPEND: dry by default (`spend-flag.mts`). A hard cap on its own ledger, checked against each call's worst case before the
 * call is sent and settled to its meter after.
 */
import "../lib/env.mjs";

import { createCipheriv, createPublicKey, publicEncrypt, type KeyObject, randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";

import { LEDGER_LIMITS } from "../../src/lib/eval/ledger-limits";
import { deckCutsCopy } from "../../src/lib/copy/deck-cuts";
import { costMicroUsd, FEATURE_CALLS, worstCaseMicroUsd } from "../../src/lib/model/prices";
import type { ModelUsage } from "../../src/lib/model/client";
import type { LookFlag } from "../../src/lib/tuning/second-look";
import type { BracketAim } from "../../src/lib/tuning/v2/bracket-aim";
import type { V2CallModel } from "../../src/lib/tuning/v2/engine";
import { acquireRunLock, readLedger, record, spent } from "./lib/ledger.mjs";
import { isDryRun, SPEND_OPTIONS } from "./lib/spend-flag.mjs";

const CAP_USD = LEDGER_LIMITS["ledger-tuning-compare.jsonl"].hardCapUsd;

type SuggestCase = {
  tool: "suggest"; id: string; deckId: string; /** The older copy whose overview and description stand in. */ overviewDeckId: string;
  n: number; request: string; aim: BracketAim; focus: string | null; ownedOnly: boolean;
};
type CutsCase = { tool: "cuts"; id: string; deckId: string; /** A spelled-out plan in place of the deck's description. */ intent?: string };

/** Shaped like past production runs (count, bracket, focus, limits), by the deck's clone on staging. */
export const CASES: readonly (SuggestCase | CutsCase)[] = [
  {
    tool: "suggest", id: "kratos-owned", deckId: "7497dd95-4d25-4696-8234-b4f6970e32b3", overviewDeckId: "2bd462de-5f94-47e5-bd29-eabea5921c75",
    n: 3, aim: { choice: "keep", target: 5, low: 4 }, focus: "drain", ownedOnly: true,
    request: "Check what I own and my Maybeboard for anything that would help the drain or burn side of this deck.",
  },
  {
    tool: "suggest", id: "kratos-staples", deckId: "7497dd95-4d25-4696-8234-b4f6970e32b3", overviewDeckId: "2bd462de-5f94-47e5-bd29-eabea5921c75",
    n: 5, aim: { choice: "keep", target: 5, low: 4 }, focus: "drain", ownedOnly: false,
    request: "Which must-have cards for a burn and drain deck am I missing? Don't cut anything that gives opponents creatures, since that is part of the plan.",
  },
  {
    tool: "suggest", id: "gishath", deckId: "7ad8f2e9-0d94-4da0-98f9-4c26ea3b7d09", overviewDeckId: "904fdc61-e190-4ba5-8e34-2b18fa0584f2",
    n: 5, aim: { choice: "keep", target: 4 }, focus: "typal:Dinosaur", ownedOnly: false,
    request: "Am I missing any key Dinosaurs, or anything that gets my commander out sooner and keeps it safe?",
  },
  {
    tool: "suggest", id: "goblins", deckId: "49ac5f28-00cd-41cd-b1ec-8612b611b8b2", overviewDeckId: "7284ff0a-6e76-4dc0-8af5-fc630a403b2b",
    n: 8, aim: { choice: "up", target: 3 }, focus: "typal:Goblin", ownedOnly: false,
    request: "Make sure I have the Goblin staples that support Krenko, and some protection for the commander.",
  },
  { tool: "cuts", id: "cuts-kratos", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75" },
  // The same deck with its plan spelled out: what a description that cannot be misread is worth.
  {
    tool: "cuts", id: "cuts-kratos-plan", deckId: "2bd462de-5f94-47e5-bd29-eabea5921c75",
    intent: "Give opponents creatures, then leave them two bad choices: attack each other, or stay home and be damaged by the commander. Parts: giving them creatures; making them attack each other; keeping them from attacking; raising the damage.",
  },
  // A tagline that names no plan: the plan must come from the cards.
  { tool: "cuts", id: "cuts-zombies-tagline", deckId: "3119268e-f824-48ce-8e27-6b8cabe4cb61", intent: "This deck rocks!" },
  { tool: "cuts", id: "cuts-zombies", deckId: "3119268e-f824-48ce-8e27-6b8cabe4cb61" },
  { tool: "cuts", id: "cuts-thorin", deckId: "bc4f48f5-af6b-424a-9f1f-6cd9b44f9809" },
];

const { values: args } = parseArgs({
  options: {
    ...SPEND_OPTIONS, arm: { type: "string", default: "main" }, cases: { type: "string", default: "" }, reps: { type: "string", default: "1" },
    seal: { type: "string", default: "" }, ledger: { type: "string", default: "docs/superpowers/eval/ledger-tuning-compare.jsonl" },
  },
});
const named = args.cases.split(",").map((id) => id.trim()).filter((id) => id !== "");
const unknown = named.filter((id) => !CASES.some((c) => c.id === id));
if (unknown.length > 0) throw new Error(`eval:tuning-compare: --cases names no case ${unknown.join(", ")}`);
const wanted = named.length === 0 ? CASES : CASES.filter((c) => named.includes(c.id));
const reps = Number(args.reps);
if (!Number.isInteger(reps) || reps < 1 || reps > 3) throw new Error("eval:tuning-compare: --reps is not 1 to 3");
const log = (line: string) => console.log(line);

if (isDryRun(args)) {
  log(`${wanted.length} cases x ${reps}: ${wanted.map((c) => c.id).join(", ")}. Hard cap $${CAP_USD}, spent $${spent(readLedger(args.ledger)).toFixed(2)}. Dry run: nothing read or called; pay with --spend.`);
  process.exit(0);
}

// A key that cannot seal stops the run here, before anything is paid for.
const sealKey = args.seal === "" ? null : createPublicKey(Buffer.from(args.seal, "base64").toString("utf8"));

acquireRunLock(args.ledger);
// `connectStaging`'s read-only setting is the session's, and Neon's pooler shares a session between clients: the setting
// could miss a later statement, or stay behind for another client. So this connects to the direct host.
process.env.THE_99_NEON_STAGING_DIRECT = process.env.THE_99_NEON_STAGING_DIRECT?.replace("-pooler.", ".");
const { connectStaging } = await import("./lib/staging.mjs");
const db = await connectStaging();
const { sql } = await import("drizzle-orm");
const { callModel, streamModel } = await import("../../src/lib/model/client");
const { resolveFlagsStrict } = await import("../../src/lib/flags/snapshot");
const { profileOfHead, tuningInputs, readTuningContext, withBracketAfter } = await import("../../src/lib/decks/tuning-read");
const { readProposedCuts } = await import("../../src/lib/decks/cuts-read");
const { packNameResolver, readCutsPack } = await import("../../src/lib/decks/cuts-pack-read");
const { loadComboFacts } = await import("../../src/lib/synopsis/combo-facts");
const { parseStrategyKey } = await import("../../src/lib/strategy/focus");
const { deckTotal, readV2Evidence, V2_DECK_TOTAL } = await import("../../src/lib/tuning/v2/run");
const { runV2 } = await import("../../src/lib/tuning/v2/engine");
const { lineStream } = await import("../../src/lib/tuning/v2/stream-lines");
const { retryable } = await import("../../src/lib/tuning/retry");
const { readResolvedRows } = await import("../../src/lib/tuning/answer");
const { nameResolver } = await import("../../src/lib/tuning/resolve-names");
const { buildCutsPrompt } = await import("../../src/lib/tuning/cuts-prompt");
const { cutsResponseSchema } = await import("../../src/lib/tuning/cuts-schema");
const { cutsToLookAt, validateCuts, withSecondLook } = await import("../../src/lib/tuning/cuts-validate");
const { LOOK_EFFORT, LOOK_MODEL, LOOK_REPLY_TOKENS, LOOK_TIMEOUT_MS, lookSchema, lookVerdictOf, lookVerdicts, prepareLook } = await import("../../src/lib/tuning/second-look");
const { readLookCards } = await import("../../src/lib/tuning/second-look-read");
const { CUTS_MAX_TOKENS, CUTS_MODEL_TIMEOUT_MS, TUNING_EFFORT, TUNING_MODEL, TUNING_RETRY_FLOOR_MS, V2_RUN_BUDGET_MS } = await import("../../src/lib/tuning/limits");

// The app's own logs can carry a failed query with its parameters (card and account ids), so only a log's opening tag is kept.
console.error = console.warn = (first: unknown) => { process.stderr.write(`${/^\[[\w.-]+\] \w+/.exec(String(first))?.[0] ?? "a shared read logged an error"}\n`); };
/** A message of this script's own, safe for the public log; any other error is logged by its name alone. */
class Told extends Error {}

type Call = Pick<Parameters<typeof callModel>[0], "model" | "system" | "cachedUser" | "user" | "maxTokens">;
type Meter = { usd: number; calls: number; tokensIn: number; tokensOut: number };

/** A call's place under the cap: its worst case is on the ledger before it is sent, and `settle` replaces it with its meter. */
function reserve(label: string, call: Call, meter: Meter) {
  const chars = call.system.length + (call.cachedUser?.length ?? 0) + call.user.length;
  const worst = worstCaseMicroUsd(call.model, Math.ceil(chars / 3) + 1_500, call.maxTokens, { cacheWrite: call.cachedUser !== undefined }) / 1e6;
  const now = spent(readLedger(args.ledger));
  if (now + worst > CAP_USD) throw new Told(`STOP before ${label}: worst case $${worst.toFixed(2)} would cross the $${CAP_USD} cap (spent $${now.toFixed(2)})`);
  const id = `${args.arm}-${label}-${Date.now()}-${meter.calls}`;
  meter.calls += 1;
  record(args.ledger, { at: new Date().toISOString(), runId: id, source: "pending", usd: worst, requests: 1, pending: id });
  let failedAttempts = 0;
  return {
    log: (line: string) => { if (/^\[model\] (malformed|upstream)/.test(line)) failedAttempts += 1; console.error(line); },
    // A call with a failed attempt, or none metered, settles at its worst case: its meter may not cover every attempt.
    settle: (usage: ModelUsage | undefined) => {
      const usd = usage && failedAttempts === 0 ? costMicroUsd(call.model, usage) / 1e6 : worst;
      record(args.ledger, { at: new Date().toISOString(), runId: id, source: "realtime:1", usd, requests: 1, settles: id });
      meter.usd += usd;
      meter.tokensIn += (usage?.inputTokens ?? 0) + (usage?.cacheReadTokens ?? 0) + (usage?.cacheWriteTokens ?? 0);
      meter.tokensOut += usage?.outputTokens ?? 0;
    },
  };
}

const ownerOf = async (deckId: string): Promise<string> => {
  const [row] = (await db.execute(sql`select user_id from decks where id = ${deckId}`)).rows as { user_id: string }[];
  if (!row) throw new Told(`eval: staging holds no deck ${deckId}`);
  return row.user_id;
};

type Line = { card: string; reason: string; combo?: true };
/** What each second look flagged, kept or not, and how long it took. */
type Look = { flags: LookFlag[]; seconds: number };
type Result = { looks: Look[]; arm: string; id: string; rep: number; adds: Line[]; cuts: Line[]; drops: string[]; /** Proposed cuts' own plan, sealed only: why a wrong cut was named. */ plan?: string; outcome: string; seconds: number } & Meter;

/** The held pieces of the combos the deck assembles, read here so both arms are judged on the same facts. */
async function piecesOf(profile: Awaited<ReturnType<typeof profileOfHead>>): Promise<ReadonlySet<string>> {
  const facts = await loadComboFacts(profile);
  if (!facts) throw new Told("eval: the combo read failed");
  return new Set([...facts.pieces].flatMap(([id, state]) => (state === "assembled" ? [id] : [])));
}

/** One second look's flags, kept for the sealed report; the public log gets the count and the wait alone. */
function looked(id: string, into: Look[], flags: LookFlag[] | null, began: number): void {
  const seconds = Math.round((Date.now() - began) / 100) / 10;
  if (flags) into.push({ flags, seconds });
  log(`${id} second look: ${flags ? `${flags.filter((f) => f.weight === "misleads").length} of ${flags.length} flags mislead` : "failed"}, ${seconds}s`);
}

/** The flags in a streamed look's reply, or null when it is not one. */
function flagsIn(text: string): LookFlag[] | null {
  try {
    const read = lookSchema.safeParse(JSON.parse(text));
    return read.success ? read.data.flags : null;
  } catch {
    return null;
  }
}

async function suggest(c: SuggestCase, meter: Meter): Promise<Omit<Result, "arm" | "id" | "rep" | "seconds" | keyof Meter>> {
  const userId = await ownerOf(c.deckId);
  const env = await resolveFlagsStrict(userId);
  const [read, older] = await Promise.all([tuningInputs(c.deckId, userId), ownerOf(c.overviewDeckId).then((u) => tuningInputs(c.overviewDeckId, u))]);
  if (!read || !older) throw new Told(`eval: ${c.id} is not readable`);
  if (read.allLocked || deckTotal(read.head) !== V2_DECK_TOTAL) throw new Told(`eval: ${c.id} is a deck the app refuses`);
  const limits = { capCents: null, sets: [], ownedOnly: c.ownedOnly };
  const inputs = { ...read, intent: older.intent, focus: parseStrategyKey(c.focus), limits };
  const { overview } = await readTuningContext(older.head);
  const { profile, inDeckIds, store, pack } = await readV2Evidence({ inputs, bracket: c.aim, request: c.request, env, overview });
  const rows: Awaited<ReturnType<typeof readResolvedRows>> = [];
  // Each line's card is read before its last delta reaches the engine, once per name, as the app's own run does (`v2/run.ts`).
  const reads = new Map<string, Promise<void>>();
  const ensure = async (names: string[]) => {
    const fresh = [...new Set(names)].filter((n) => !reads.has(n));
    if (fresh.length > 0) {
      const read = readResolvedRows({ userId, deckId: c.deckId, limits, names: fresh, store }).then((found) => { rows.push(...found); });
      for (const n of fresh) reads.set(n, read);
    }
    await Promise.all(names.map((n) => reads.get(n)!));
  };
  // The cap's stop, or a failed read: the engine would score either as the model's failure, so it is held and fails the case.
  let held: unknown = null;
  const looks: Look[] = [];
  const callV2: V2CallModel = (req) => {
    if (held !== null) throw held;
    const call = {
      model: req.model ?? TUNING_MODEL, system: req.system, cachedUser: req.cachedUser, user: req.user, maxTokens: req.maxTokens, schema: req.schema,
      deadlineMs: req.deadlineMs, effort: req.effort ?? TUNING_EFFORT,
    };
    let place: ReturnType<typeof reserve>;
    try {
      place = reserve(`${c.id}-${req.stage}`, call, meter);
    } catch (err) {
      held = err;
      throw err;
    }
    const sent = streamModel(call, { log: place.log });
    const shadow = lineStream();
    const began = Date.now();
    let text = "";
    return {
      deltas: (async function* () {
        for await (const delta of sent.deltas) {
          const names = req.stage === "look" ? [] : shadow.push(delta).flatMap((l) => {
            const card = (l as { card?: unknown } | null)?.card;
            return typeof card === "string" ? [card] : [];
          });
          try {
            await ensure(names);
          } catch (err) {
            held ??= err;
            return;
          }
          text += delta;
          yield delta;
        }
        if (req.stage === "look") looked(c.id, looks, flagsIn(text), began);
      })(),
      outcome: sent.outcome.then((o) => {
        place.settle(o.usage);
        return o.ok ? { ok: true as const, usage: o.usage } : { ok: false as const, errorClass: o.errorClass, usage: o.usage };
      }),
    };
  };
  const after = async (line: Parameters<typeof withBracketAfter>[3][number]) => (await withBracketAfter(inputs.head, profile, inputs.declared, [line], env))[0].bracketAfter;
  const run = await runV2({
    callModel: callV2, pack, n: c.n, request: c.request, aim: c.aim, resolveName: (name) => nameResolver(rows, inDeckIds)(name), budgetMs: V2_RUN_BUDGET_MS, readCards: readLookCards,
    bracketAfter: (_side, line) => after(line),
    pairAfter: (cutOracleId, addOracleId) => after({ cutOracleId, addOracleId, rationale: "", rationaleShort: "", evidence: [], position: 0, bracketAfter: null }),
  });
  if (held !== null) throw held;
  const pieces = await piecesOf(profile);
  const adds: Line[] = run.additions.kept.map((l) => ({ card: l.card, reason: l.rationale }));
  const out: Line[] = run.cuts.kept.map((l) => ({ card: l.card, reason: l.rationale, ...(pieces.has(l.cutOracleId!) ? { combo: true as const } : {}) }));
  return {
    adds, cuts: out,
    looks,
    drops: [...run.additions.drops, ...run.cuts.drops].map((d) => `${d.side} ${d.name}: ${d.rule}`),
    outcome: run.charge.outcome === "spent" ? "charged" : `refunded (${run.charge.why})`,
  };
}

async function cuts(c: CutsCase, meter: Meter): Promise<Omit<Result, "arm" | "id" | "rep" | "seconds" | keyof Meter>> {
  const userId = await ownerOf(c.deckId);
  const env = await resolveFlagsStrict(userId);
  const read = await readProposedCuts(c.deckId, userId, env);
  const inputs = read && c.intent !== undefined ? { ...read, intent: c.intent } : read;
  if (!inputs || inputs.facts.over === 0) throw new Told(`eval: ${c.id} is not over 100 cards`);
  const { pack } = await readCutsPack(inputs, env);
  const { system, user } = buildCutsPrompt(pack);
  if (inputs.allLocked || pack.cards.every((k) => pack.keyCardIds.includes(k.oracleId))) throw new Told(`eval: ${c.id} is a deck the app refuses`);
  if (Math.ceil((system.length + user.length) / 3) > FEATURE_CALLS.proposed_cuts.inputCeilingTokens) throw new Told(`eval: ${c.id} is over the app's input ceiling`);
  // One more ask when no card survived, on the app's own terms (`runProposedCuts`).
  const billed: Parameters<typeof retryable>[0][number][] = [];
  const startedAt = Date.now();
  let plan = "";
  let checked: ReturnType<typeof validateCuts>;
  for (let attempt = 1; ; attempt++) {
    const call = {
      model: TUNING_MODEL, system, user, maxTokens: CUTS_MAX_TOKENS, schema: cutsResponseSchema(pack.named),
      deadlineMs: attempt === 1 ? CUTS_MODEL_TIMEOUT_MS : CUTS_MODEL_TIMEOUT_MS - (Date.now() - startedAt),
      effort: TUNING_EFFORT as typeof TUNING_EFFORT, retryFloorMs: attempt === 1 ? TUNING_RETRY_FLOOR_MS : CUTS_MODEL_TIMEOUT_MS,
    };
    const place = reserve(`${c.id}-${attempt}`, call, meter);
    const outcome = await callModel(call, { log: place.log });
    place.settle(outcome.usage);
    if (outcome.usage) billed.push({ model: TUNING_MODEL, usage: outcome.usage, step: attempt === 1 ? "cuts" : "cuts_retry", effort: TUNING_EFFORT });
    if (!outcome.ok) return { looks: [], adds: [], cuts: [], drops: [], outcome: `failed (${outcome.errorClass})` };
    plan = outcome.value.plan;
    checked = validateCuts({ reply: outcome.value, pack, resolveName: packNameResolver(pack) });
    if (checked.kept.length > 0 || attempt === 2) break;
    if (!retryable(billed, checked.dropped, Date.now() - startedAt, { feature: "proposed_cuts", lockedRule: "keyCard", deadlineMs: CUTS_MODEL_TIMEOUT_MS })) break;
  }
  const profile = await profileOfHead(inputs.head, env);
  // The second look, as the press makes it (`runProposedCuts`).
  const looks: Look[] = [];
  const look = await prepareLook({
    read: readLookCards, commanderIds: profile.commanderOracleIds, deck: pack.cards, request: null, intent: pack.intent?.raw ?? null,
    adds: [], cuts: cutsToLookAt(checked.kept), reasonMax: deckCutsCopy.reasonMaxLength,
  });
  if (look) {
    const call = {
      model: LOOK_MODEL, system: look.system, user: look.user, maxTokens: LOOK_REPLY_TOKENS, schema: lookSchema, deadlineMs: LOOK_TIMEOUT_MS,
      effort: LOOK_EFFORT, retryFloorMs: LOOK_TIMEOUT_MS,
    };
    const place = reserve(`${c.id}-look`, call, meter);
    const began = Date.now();
    const outcome = await callModel(call, { log: place.log });
    place.settle(outcome.usage);
    looked(c.id, looks, outcome.ok ? outcome.value.flags : null, began);
    if (outcome.ok) {
      const verdicts = lookVerdicts(outcome.value.flags, "out");
      checked = withSecondLook(checked, (cut) => lookVerdictOf(verdicts, look.facts.get(cut.oracleId)?.name ?? cut.name), pack);
    }
  }
  const { kept, dropped } = checked;
  const pieces = await piecesOf(profile);
  const out: Line[] = kept.map((k) => ({ card: k.name, reason: k.reason, ...(pieces.has(k.oracleId) ? { combo: true as const } : {}) }));
  return {
    adds: [], cuts: out,
    looks,
    drops: dropped.map((d) => `cut ${d.name}: ${d.rule}`),
    plan,
    outcome: `${kept.length} of ${pack.named} named`,
  };
}

/** One result sealed to the dispatcher's key, printed as each case ends so a run cut short keeps what it paid for. */
function seal(row: Result, to: KeyObject): void {
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(gzipSync(JSON.stringify(row))), cipher.final()]);
  const wrapped = publicEncrypt({ key: to, oaepHash: "sha256" }, key);
  log(`sealed: ${[wrapped, iv, cipher.getAuthTag(), body].map((part) => part.toString("base64")).join(".")}`);
}

let failures = 0;
for (let rep = 1; rep <= reps; rep++) {
  for (const c of wanted) {
    const meter: Meter = { usd: 0, calls: 0, tokensIn: 0, tokensOut: 0 };
    const start = Date.now();
    try {
      const got = c.tool === "suggest" ? await suggest(c, meter) : await cuts(c, meter);
      const row: Result = { arm: args.arm, id: c.id, rep, ...got, ...meter, seconds: Math.round((Date.now() - start) / 1000) };
      log(`${args.arm} · ${c.id} · rep ${rep}: ${row.outcome}, ${row.calls} calls, ${row.seconds}s, $${row.usd.toFixed(3)}, ${row.tokensIn} in, ${row.tokensOut} out, ${row.adds.length} adds, ${row.cuts.length} cuts, ${row.cuts.filter((l) => l.combo).length} of them combo pieces, ${row.drops.length} dropped`);
      if (sealKey) seal(row, sealKey);
    } catch (err) {
      // One case failing leaves the rest to run; the cap's own stop repeats for each, sending nothing.
      failures += 1;
      log(`${c.id} rep ${rep} FAILED: ${err instanceof Told ? err.message : err instanceof Error ? err.name : "unknown"}`);
    }
  }
}
log(`\nledger $${spent(readLedger(args.ledger)).toFixed(2)} of $${CAP_USD}`);
process.exit(failures > 0 ? 1 : 0);
