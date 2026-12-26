/**
 * `pnpm eval:ai-cost-look [--spend] [--n 60] [--ledger file] [--seal key]`: the second look (`src/lib/tuning/second-look.ts`) on
 * cheaper settings, against the one that ships, over past Suggested changes and Proposed cuts lists on staging. Those lists
 * were written before the look existed, so their mistakes are still in them.
 *
 * Two readings of each list:
 *  - AS WRITTEN. The shipped look runs twice; a line both runs flag is one a cheaper look should catch, and the difference
 *    between the two runs is how much the shipped look varies by itself.
 *  - PLANTED. One line of each list is given a sentence its card's cost or text contradicts, so a miss is a miss whatever
 *    any model thinks.
 *
 * The app's own prompt, schema and card facts. The calls go through the Batch API at half price, or direct (`--send`), which times them. READS staging only, through
 * `connectStaging`; writes to no database.
 *
 * THIS REPOSITORY IS PUBLIC, and so are its Actions logs: the log carries counts only, and the flags leave sealed (`lib/seal.mts`).
 *
 * SPEND: dry by default (`spend-flag.mts`), under the hard cap the `ai-cost` evals share. A worst case is on the ledger before
 * anything is sent, and the meters replace it after (`lib/direct.mts`).
 */
import "../lib/env.mjs";

import { parseArgs } from "node:util";

import { LEDGER_LIMITS } from "../../src/lib/eval/ledger-limits";
import { LOOK_EFFORT, LOOK_MODEL, LOOK_REPLY_TOKENS, lookSchema, lookVerdictOf, lookVerdicts, prepareLook, type LookCard, type LookFlag, type LookReply } from "../../src/lib/tuning/second-look";
import { sendPriced } from "./lib/direct.mjs";
import { acquireRunLock, readLedger, spent } from "./lib/ledger.mjs";
import { costUsd, rates } from "./lib/pricing.mjs";
import { buildParams, parseReply } from "./lib/request.mjs";
import { sealed, sealKeyOf } from "./lib/seal.mjs";
import { isDryRun, SPEND_OPTIONS } from "./lib/spend-flag.mjs";

const CAP_USD = LEDGER_LIMITS["ledger-ai-cost.jsonl"].hardCapUsd;
/** The longest reason either tool shows (`deck-cuts.ts`). */
const REASON_MAX = 200;

/** The first is what ships; `again` runs an arm twice over the lists as written. */
type Arm = { id: string; model: string; effort: "low" | "medium" | "high"; again: boolean; maxTokens: number };
const HAIKU = "claude-haiku-5-5";
/** `--arm main`: the look that ships, twice, and Haiku under the same reply ceiling. `--arm room`: Haiku alone under a larger one, since its thinking counts against it. */
const ARM_SETS: Record<string, readonly Arm[]> = {
  main: [
    { id: "ships", model: LOOK_MODEL, effort: LOOK_EFFORT, again: true, maxTokens: LOOK_REPLY_TOKENS },
    { id: "haiku-medium", model: HAIKU, effort: "medium", again: true, maxTokens: LOOK_REPLY_TOKENS },
    { id: "haiku-high", model: HAIKU, effort: "high", again: false, maxTokens: LOOK_REPLY_TOKENS },
  ],
  room: (["low", "medium", "high"] as const).map((effort) => ({ id: `haiku-${effort}-room`, model: HAIKU, effort, again: false, maxTokens: 8_000 })),
};

const { values: args } = parseArgs({
  options: {
    ...SPEND_OPTIONS, arm: { type: "string", default: "main" }, n: { type: "string", default: "60" }, send: { type: "string", default: "batch" }, seal: { type: "string", default: "" },
    ledger: { type: "string", default: "docs/superpowers/eval/ledger-ai-cost.jsonl" },
  },
});
const n = Number(args.n);
if (!Number.isInteger(n) || n < 1 || n > 80) throw new Error("eval:ai-cost-look: --n is not 1 to 80");
const ARMS = ARM_SETS[args.arm];
if (!ARMS) throw new Error("eval:ai-cost-look: --arm is not main or room");
const log = (line: string) => console.log(line);

if (isDryRun(args)) {
  log(`up to ${n} lists x ${ARMS.length} arms. Hard cap $${CAP_USD}, spent $${spent(readLedger(args.ledger)).toFixed(2)}. Dry run: nothing read or called; pay with --spend.`);
  process.exit(0);
}

const sealKey = sealKeyOf(args.seal);
acquireRunLock(args.ledger);
// The direct host, not the pooler: `connectStaging`'s read-only setting is the session's (as `tuning-compare.mts`).
process.env.THE_99_NEON_STAGING_DIRECT = process.env.THE_99_NEON_STAGING_DIRECT?.replace("-pooler.", ".");
const { connectStaging } = await import("./lib/staging.mjs");
const db = await connectStaging();
const { sql } = await import("drizzle-orm");
const { readLookCards } = await import("../../src/lib/tuning/second-look-read");

// The app's own logs can carry a failed query with its parameters (card and account ids), so only a log's opening tag is kept.
console.error = console.warn = (first: unknown) => { process.stderr.write(`${/^\[[\w.-]+\] \w+/.exec(String(first))?.[0] ?? "a shared read logged an error"}\n`); };
// Node prints an uncaught error whole, a failed query's parameters with it.
process.on("uncaughtException", (err) => { console.log(`eval:ai-cost-look FAILED: ${err instanceof Error ? err.name : "unknown"}`); process.exit(1); });

type Line = { oracleId: string; reason: string };
type List = { id: string; side: "in" | "out"; commanderIds: string[]; deckId: string; request: string | null; intent: string | null; adds: Line[]; cuts: Line[] };

/** Past lists as the look would have met them: the additions alone, then the cuts read beside them. Runs older than prompt 8 paired an addition and a cut under one reason, which no list does now. */
const rows = (await db.execute(sql`
  select r.id, r.deck_id, r.request_text, d.intent, d.commander_oracle_id, d.partner_oracle_id,
    coalesce((select json_agg(json_build_object('add', i.add_oracle_id, 'cut', i.cut_oracle_id, 'reason', i.rationale) order by i.position) from deck_suggestion_items i where i.run_id = r.id), '[]') as items,
    coalesce((select json_agg(json_build_object('add', null, 'cut', c.cut_oracle_id, 'reason', c.reason) order by c.position) from deck_cut_items c where c.run_id = r.id), '[]') as cuts
  from deck_suggestion_runs r join decks d on d.id = r.deck_id
  where r.status = 'ok' and (r.tool = 'proposed_cuts' or r.prompt_version >= 8)
  order by r.created_at desc
`)).rows as {
  id: string; deck_id: string; request_text: string | null; intent: string | null; commander_oracle_id: string; partner_oracle_id: string | null;
  items: { add: string | null; cut: string | null; reason: string | null }[]; cuts: { add: null; cut: string; reason: string | null }[];
}[];
const lists: List[] = rows.flatMap((r): List[] => {
  const lines = [...r.items, ...r.cuts].filter((l) => l.reason !== null && (l.add === null) !== (l.cut === null));
  const adds = lines.flatMap((l) => (l.add ? [{ oracleId: l.add, reason: l.reason! }] : []));
  const cuts = lines.flatMap((l) => (l.cut ? [{ oracleId: l.cut, reason: l.reason! }] : []));
  const base = { deckId: r.deck_id, request: r.request_text, intent: r.intent, commanderIds: [r.commander_oracle_id, r.partner_oracle_id].filter((id): id is string => id !== null) };
  return [
    ...(adds.length > 0 ? [{ ...base, id: `${r.id}-in`, side: "in" as const, adds, cuts: [] }] : []),
    ...(cuts.length > 0 ? [{ ...base, id: `${r.id}-out`, side: "out" as const, adds, cuts }] : []),
  ];
}).slice(0, n);

/** A card's mana value from its cost, X as 0; null for a card with none. */
function manaValue(cost: string | null): number | null {
  const symbols = cost?.split(" // ")[0].match(/\{[^}]+\}/g);
  if (!symbols) return null;
  return symbols.reduce((sum, s) => sum + (/^\{\d+\}$/.test(s) ? Number(s.slice(1, -1)) : /^\{[XYZ]\}$/.test(s) ? 0 : 1), 0);
}

/** A sentence this card's cost or text contradicts, arguing the way the line does. */
function falsehood(card: LookCard, side: "in" | "out", preferCost: boolean): string | null {
  const mv = manaValue(card.manaCost);
  const text = (card.text ?? "").toLowerCase();
  const cost = mv === null ? null : side === "in" ? (mv >= 4 ? "It costs only two mana, so it comes down early." : null) : mv <= 3 ? "At seven mana it is too slow for this deck." : null;
  const effect = side === "in"
    ? (/draw/.test(text) ? null : "It draws you a card each turn.")
    : (/artifact/.test(text) ? null : "It does nothing unless you control an artifact.");
  return (preferCost ? cost ?? effect : effect ?? cost);
}

type Ask = { list: List; planted: string | null; prompt: { system: string; user: string }; facts: ReadonlyMap<string, LookCard> };
const decks = new Map<string, { oracleId: string; name: string }[]>();
const asks: Ask[] = [];
for (const [i, list] of lists.entries()) {
  if (!decks.has(list.deckId)) {
    decks.set(list.deckId, (await db.execute(sql`
      select dc.oracle_id as "oracleId", c.name from deck_cards dc join cards c on c.oracle_id = dc.oracle_id where dc.deck_id = ${list.deckId} order by c.name
    `)).rows as { oracleId: string; name: string }[]);
  }
  const look = (over: Partial<Pick<List, "adds" | "cuts">>) => prepareLook({
    read: readLookCards, commanderIds: list.commanderIds, deck: decks.get(list.deckId)!, request: list.request, intent: list.intent,
    adds: list.adds, cuts: list.cuts, addsChecked: list.side === "out", reasonMax: REASON_MAX, ...over,
  });
  const written = await look({});
  if (!written) continue;
  asks.push({ list, planted: null, prompt: written, facts: written.facts });
  const key = list.side === "in" ? "adds" : "cuts";
  const at = i % list[key].length;
  const card = written.facts.get(list[key][at].oracleId);
  const lie = card ? falsehood(card, list.side, i % 2 === 0) : null;
  const planted = card && lie ? await look({ [key]: list[key].map((l, j) => (j === at ? { ...l, reason: lie } : l)) }) : null;
  if (planted) asks.push({ list, planted: card!.name, prompt: planted, facts: planted.facts });
}

/** Named by the list, not its place in the query, so a left-over batch's answers still meet their own lists. */
const idOf = (ask: (typeof asks)[number], arm: string, rep: number) => `${ask.list.id}-${ask.planted === null ? "w" : "p"}-${arm}-${rep}`;
const requests = asks.flatMap((ask) => ARMS.flatMap((arm) => (arm.again && ask.planted === null ? [1, 2] : [1]).map((rep) => ({
  customId: idOf(ask, arm.id, rep), ask, arm, rep,
  params: buildParams({ model: arm.model, system: ask.prompt.system, user: ask.prompt.user, maxTokens: arm.maxTokens, schema: lookSchema }, { effort: arm.effort }),
}))));

// Three characters a token overstates English and card text, and nothing is sent twice, so this is the most a look can bill.
const worstOf = (q: (typeof requests)[number]) => {
  const r = rates(q.arm.model);
  return ((Math.ceil((q.ask.prompt.system.length + q.ask.prompt.user.length) / 3) + 1_000) * r.input + q.arm.maxTokens * r.output) / 1e6;
};
log(`${lists.length} lists, ${asks.filter((a) => a.planted !== null).length} with a planted mistake, ${requests.length} looks`);
const { got: results, usd } = await sendPriced(requests.map((q) => ({
  customId: q.customId, params: q.params, worstUsd: worstOf(q), usdOf: (usage, batch) => costUsd(q.arm.model, usage, { batch }),
})), args.send, { ledger: args.ledger, capUsd: CAP_USD, task: "look", log });
const got = new Map(results.map((r) => [r.customId, r]));

/** The listed cards a look would act on, matched as the app matches them (`lookVerdictOf`), or null for a look with no usable answer. */
const actedOn = (ask: Ask, reply: LookReply) => {
  const verdicts = lookVerdicts(reply, ask.list.side);
  const names = ask.list[ask.list.side === "in" ? "adds" : "cuts"].flatMap((l) => ask.facts.get(l.oracleId)?.name ?? []);
  return new Set(names.filter((name) => lookVerdictOf(verdicts, name)));
};
const answers = new Map<string, { flags: LookFlag[]; out: LookReply["out"]; acted: Set<string> } | null>();
const meters = new Map<string, { looks: number; billed: number; failed: number; usd: number; out: number; ms: number[] }>();
for (const q of requests) {
  const r = got.get(q.customId);
  const read = r?.ok ? parseReply(lookSchema, r.message) : null;
  const flags = read?.ok ? read.value.flags : null;
  answers.set(q.customId, read?.ok ? { flags: read.value.flags, out: read.value.out, acted: actedOn(q.ask, read.value) } : null);
  const m = meters.get(q.arm.id) ?? { looks: 0, billed: 0, failed: 0, usd: 0, out: 0, ms: [] };
  m.looks += 1;
  if (!flags) m.failed += 1;
  // At the price a player's look pays, not the batch's.
  if (r?.ok) { m.billed += 1; m.usd += costUsd(q.arm.model, r.message.usage, { batch: false }); m.out += r.message.usage.output_tokens; if (r.elapsedMs) m.ms.push(r.elapsedMs); }
  meters.set(q.arm.id, m);
}

const actedOf = (ask: Ask, arm: string, rep: number) => answers.get(idOf(ask, arm, rep))?.acted ?? new Set<string>();
const withShipped = ARMS.some((arm) => arm.id === "ships");
const secondsAt = (ms: readonly number[], q: number) => ([...ms].sort((a, b) => a - b)[Math.floor(q * (ms.length - 1))] / 1000).toFixed(1);
for (const arm of ARMS) {
  const m = meters.get(arm.id)!;
  let planted = 0; let caught = 0; let agreed = 0; let kept = 0; let flagged = 0; let alone = 0;
  for (const ask of asks) {
    if (ask.planted !== null) {
      planted += 1;
      if (actedOf(ask, arm.id, 1).has(ask.planted)) caught += 1;
      continue;
    }
    const [one, two] = [actedOf(ask, "ships", 1), actedOf(ask, "ships", 2)];
    const mine = actedOf(ask, arm.id, 1);
    flagged += mine.size;
    for (const card of one) if (two.has(card)) { agreed += 1; if (mine.has(card)) kept += 1; }
    // Read against the shipped look's other run, so its own row shows how far it differs from itself.
    for (const card of mine) if (!two.has(card) && (arm.id === "ships" || !one.has(card))) alone += 1;
  }
  log(`${arm.id}: caught ${caught} of ${planted} planted; as written flagged ${flagged} lines${withShipped ? `, ${kept} of the ${agreed} the shipped look flags twice, ${alone} it does not` : ""}; $${(m.usd / Math.max(1, m.billed)).toFixed(5)} and ${Math.round(m.out / Math.max(1, m.billed))} output tokens a look, ${m.failed} of ${m.looks} failed${m.ms.length > 0 ? `; ${secondsAt(m.ms, 0.5)}s, one in ten over ${secondsAt(m.ms, 0.9)}s` : ""}`);
}
if (sealKey) {
  for (const ask of asks) {
    log(sealed({
      id: ask.list.id, side: ask.list.side, planted: ask.planted, user: ask.prompt.user,
      flags: Object.fromEntries(requests.filter((q) => q.ask === ask).map((q) => [`${q.arm.id}-${q.rep}`, answers.get(q.customId)?.flags ?? null])),
      out: Object.fromEntries(requests.filter((q) => q.ask === ask).map((q) => [`${q.arm.id}-${q.rep}`, answers.get(q.customId)?.out ?? null])),
    }, sealKey));
  }
}
log(`spent $${usd.toFixed(2)}; ledger $${spent(readLedger(args.ledger)).toFixed(2)} of $${CAP_USD}`);
process.exit(0);
