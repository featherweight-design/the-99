/**
 * THROWAWAY (never merged). The paid staging tests of Strategies for this commander: presses the app's own starts
 * (`beginV2`, `startTuningV2`) on the cloned eval account, one at a time. The log carries ids, counts and cost; the decks and
 * the swaps are read on staging afterwards. DRY unless SPEND=yes.
 */
import { assertEvalUser, STAGING_BRANCH_ID } from "./app.mjs";

/** Hugh's hard stop for the whole test (2026-12-26). PRIOR_USD is what earlier dispatches spent. */
const CAP_USD = 5;
const PRIOR_USD = process.env.PRIOR_USD ? Number(process.env.PRIOR_USD) : NaN;
/** A run's ceiling: every call at its output limit over a 90k prompt, and a second attempt where the call may retry. */
const WORST_USD = { guided: 2.54, suggest: 1 };
const SPEND = process.env.SPEND === "yes";
if (!Number.isFinite(PRIOR_USD) || PRIOR_USD < 0) throw new Error("PRIOR_USD is not set");

type Guided = { tool: "guided"; id: string; commander: string; strategy: string | null; mode: "owned" | "cap" | "budget"; bracket: 2 | 3 | 4; budgetCents?: number; park?: string };
type Suggest = { tool: "suggest"; id: string; deckId: string; strategy: string; ownedOnly?: true; capCents?: number };
const CASES: (Guided | Suggest)[] = [
  { tool: "guided", id: "g-bello-unlimited", commander: "fb773114-6161-46a3-ab30-1853958fbcb0", strategy: "bello-bard-of-the-brambles-1", mode: "cap", bracket: 3 },
  { tool: "suggest", id: "s-brago", deckId: "e60b751a-2cad-43a0-b579-92593d76f855", strategy: "brago-king-eternal-1" },
  { tool: "guided", id: "g-meren", commander: "0310dfdb-0498-488d-9f1a-279f8239e024", strategy: "meren-of-clan-nel-toth-1", mode: "cap", bracket: 3 },
  { tool: "guided", id: "g-meren-plain", commander: "0310dfdb-0498-488d-9f1a-279f8239e024", strategy: null, mode: "cap", bracket: 3 },
  { tool: "guided", id: "g-isshin", commander: "65114758-9a75-43a7-96e8-0aa68faa6b24", strategy: "isshin-two-heavens-as-one-1", mode: "cap", bracket: 3 },
  { tool: "guided", id: "g-isshin-plain", commander: "65114758-9a75-43a7-96e8-0aa68faa6b24", strategy: null, mode: "cap", bracket: 3 },
  { tool: "guided", id: "g-isshin-owned", commander: "65114758-9a75-43a7-96e8-0aa68faa6b24", strategy: "isshin-two-heavens-as-one-1", mode: "owned", bracket: 3 },
  { tool: "guided", id: "g-zaxara-owned", commander: "a9946ea0-bf0e-4c9c-a3c6-21337a5029ab", strategy: "zaxara-the-exemplary-1", mode: "owned", bracket: 3 },
  { tool: "guided", id: "g-korvold-budget", commander: "9ae669dd-7e60-4649-b96e-35da28be641a", strategy: "korvold-fae-cursed-king-1", mode: "budget", budgetCents: 20_000, bracket: 3 },
  { tool: "guided", id: "g-krenko-add", commander: "68418069-f615-40ef-ae0d-764192acae00", strategy: "krenko-mob-boss-2", mode: "cap", bracket: 3, park: "49ac5f28-00cd-41cd-b1ec-8612b611b8b2" },
  { tool: "guided", id: "g-brago", commander: "fcb0c7db-bd07-4c25-b7f8-b6c207e4f6be", strategy: "brago-king-eternal-1", mode: "cap", bracket: 3, park: "e60b751a-2cad-43a0-b579-92593d76f855" },
  { tool: "suggest", id: "s-clavileno", deckId: "28d6c1c3-2e85-4d6b-8471-90cc740c00f4", strategy: "clavileno-first-of-the-blessed-1" },
  { tool: "suggest", id: "s-yuriko", deckId: "cbed04b9-4155-427d-81b5-5cc5c17646ce", strategy: "yuriko-the-tiger-s-shadow-1" },
  { tool: "suggest", id: "s-baral-cap", deckId: "d0d6801b-8b22-480c-a181-f4906a66d8f9", strategy: "baral-chief-of-compliance-1", capCents: 300 },
  { tool: "suggest", id: "s-teval", deckId: "59d20901-8c70-494e-9327-6edfabec201c", strategy: "teval-the-balanced-scale-1" },
  { tool: "suggest", id: "s-krenko-add", deckId: "49ac5f28-00cd-41cd-b1ec-8612b611b8b2", strategy: "krenko-mob-boss-2" },
  { tool: "suggest", id: "s-kratos-few", deckId: "7497dd95-4d25-4696-8234-b4f6970e32b3", strategy: "kratos-god-of-war-2" },
  { tool: "suggest", id: "s-zhulodok-owned", deckId: "7c1a418e-7449-4828-8664-27e612c4549d", strategy: "zhulodok-void-gorger-1", ownedOnly: true },
  { tool: "suggest", id: "s-aang-turns", deckId: "285c0a69-173b-40c4-beeb-4aba321cbdee", strategy: "avatar-aang-2" },
  { tool: "suggest", id: "s-elves-typical", deckId: "fdf6039f-4e32-4c2b-ad64-81181b863210", strategy: "typical" },
];
const only = (process.env.CASES ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const unknown = only.filter((id) => !CASES.some((c) => c.id === id));
if (unknown.length > 0) throw new Error(`no case ${unknown.join(", ")}`);
const wanted = CASES.filter((c) => only.length === 0 || only.includes(c.id));

const url = process.env.EVAL_DATABASE_URL!;
const userId = assertEvalUser(process.env.EVAL_GUIDED_USER_ID, "EVAL_GUIDED_USER_ID");
const parkUserId = assertEvalUser(process.env.EVAL_GUIDED_PARK_USER_ID, "EVAL_GUIDED_PARK_USER_ID");
{
  const { Pool, neonConfig } = await import("@neondatabase/serverless");
  neonConfig.webSocketConstructor = (await import("ws")).default;
  const probe = new Pool({ connectionString: url });
  const branch = ((await probe.query("select current_setting('neon.branch_id', true) as b")).rows[0] as { b: string | null }).b;
  await probe.end();
  if (branch !== STAGING_BRANCH_ID) throw new Error("not staging; refusing");
}
process.env.DATABASE_URL = url;
process.env.MODEL_OWNER_USER_ID = userId;
process.env.MODEL_OWNER_DAILY_ALLOWANCE = "1000";
process.env.MODEL_OWNER_MONTHLY_USD = "500";

const { db } = await import("../../../src/db/index");
const { and, eq, inArray, sql } = await import("drizzle-orm");
const { cards, decks, deckCards } = await import("../../../src/db/schema");
const { resolveFlagsStrict } = await import("../../../src/lib/flags/snapshot");
const { readerStore } = await import("../../../src/lib/stores/preference");
const { buildFillPlan } = await import("../../../src/lib/decks/fill-plan");
const { capToBody } = await import("../../../src/lib/decks/fill");
const { strategyCardsToPlace, strategiesForRun, bracketForRun } = await import("../../../src/lib/commander-strategies/build");
const { PLAN_KEY } = await import("../../../src/lib/commander-strategies/plan");
const { guidedStrategies } = await import("../../../src/lib/guided/inputs");
const { beginV2 } = await import("../../../src/lib/guided/run");
const { readDeckStrategies } = await import("../../../src/lib/commander-strategies/deck");
const { towardOf, splitToward } = await import("../../../src/lib/commander-strategies/toward");
const { tuningInputs, profileOfHead } = await import("../../../src/lib/decks/tuning-read");
const { slotDeck } = await import("../../../src/lib/bracket/slot");
const { bracketCard, pickIndex } = await import("../../../src/lib/tuning/v2/intake");
const { startTuningV2 } = await import("../../../src/lib/tuning/v2/run");
type Picks = Parameters<typeof beginV2>[2];

const env = await resolveFlagsStrict(userId);
const store = await readerStore(userId);
const spentSince = async (since: string) => {
  const { rows } = await db.execute<{ usd: number | null; n: number; open: number }>(sql`select sum(cost_micro_usd)::float8 / 1e6 as usd, count(*)::int as n, count(*) filter (where cost_micro_usd is null)::int as open from model_calls where user_id = ${userId} and created_at >= ${since}::timestamp`);
  return rows[0];
};
const clock = async () => (await db.execute<{ t: string }>(sql`select now()::timestamp::text as t`)).rows[0].t;

async function createFilled(c: Guided, picks: Picks): Promise<string> {
  const [head] = await db.select().from(cards).where(eq(cards.oracleId, c.commander));
  const ids = picks.strategies ? await strategyCardsToPlace(userId, [c.commander], picks, env) : [];
  const rows = ids.length === 0 ? [] : await db.select().from(cards).where(inArray(cards.oracleId, ids));
  const plan = await buildFillPlan(userId, [{ oracleId: head.oracleId, name: head.name, colorIdentity: head.colorIdentity, manaCost: head.manaCost }], new Set(ids), {
    selected: rows.map((r) => ({ oracleId: r.oracleId, typeLine: r.typeLine, oracleText: r.oracleText, keywords: r.keywords, layout: r.layout, manaCost: r.manaCost })),
    env, store, ...(c.mode === "owned" ? { pool: "sleeveable" as const, failClosed: true } : {}),
  });
  console.log(`  ${c.id}: ${ids.length} strategy cards placed at create`);
  return db.transaction(async (tx) => {
    const [deck] = await tx.insert(decks).values({ userId, name: `follow ${c.id}`, commanderOracleId: c.commander, partnerOracleId: null, filled: true }).returning({ id: decks.id });
    const all = capToBody([...ids.map((oracleId) => ({ oracleId, quantity: 1 })), ...plan.rows].map((r) => ({ deckId: deck.id, oracleId: r.oracleId, quantity: r.quantity, auto: true })), 99);
    await tx.insert(deckCards).values(all).onConflictDoNothing();
    return deck.id;
  });
}

async function guided(c: Guided): Promise<string> {
  const move = (id: string, to: string, from: string) => db.update(decks).set({ userId: to }).where(and(eq(decks.id, id), eq(decks.userId, from)));
  let deckId: string | null = null;
  try {
    if (c.park) { await move(c.park, parkUserId, userId); console.log(`  parked ${c.park}`); }
    const found = c.strategy ? await strategiesForRun(userId, [c.commander], [c.strategy], env) : [];
    if (!found) throw new Error("strategy not found");
    const offered = await guidedStrategies(userId, [c.commander], []);
    const picks: Picks = {
      strategyKey: found[0]?.kind === "build" ? PLAN_KEY : offered[0].key, bracket: (await bracketForRun(found)) ?? c.bracket, poolMode: c.mode,
      budgetCents: c.budgetCents ?? null, kept: [], ...(c.strategy ? { strategies: [c.strategy] } : {}),
    } as unknown as Picks;
    console.log(`  ${c.id}: leads with ${picks.strategyKey}, bracket ${picks.bracket}`);
    deckId = await createFilled(c, picks);
    if (!SPEND) return "dry";
    const begun = await beginV2(userId, deckId, picks, "", env, new Date());
    if (!begun.ok) return `refused ${begun.reason}`;
    await begun.run();
    return "ran";
  } finally {
    if (deckId) {
      if (SPEND) await move(deckId, parkUserId, userId);
      // A dry run's own deck, made a moment ago.
      else await db.delete(decks).where(and(eq(decks.id, deckId), eq(decks.userId, userId)));
    }
    if (c.park) await move(c.park, userId, parkUserId);
  }
}

async function suggest(c: Suggest): Promise<string> {
  const mine = and(eq(decks.id, c.deckId), eq(decks.userId, userId));
  const [was] = await db.select({ tuningCapCents: decks.tuningCapCents, tuningOwnedOnly: decks.tuningOwnedOnly }).from(decks).where(mine);
  if (!was) throw new Error("no such deck");
  try {
    if (c.capCents || c.ownedOnly) await db.update(decks).set({ tuningCapCents: c.capCents ?? null, tuningOwnedOnly: c.ownedOnly ?? null }).where(mine);
    const inputs = (await tuningInputs(c.deckId, userId))!;
    const read = (await readDeckStrategies(userId, c.deckId))!;
    const toward = towardOf(read, c.strategy);
    if (!toward) throw new Error("no such strategy");
    const split = splitToward(toward, new Set([...inputs.head.cards.map((k) => k.oracleId), inputs.head.commanderOracleId]), inputs.limits);
    const permits = slotDeck(await profileOfHead(inputs.head, env)).permits;
    const card = bracketCard(permits as never, toward.needs?.bracket ?? null);
    const aim = card?.options[pickIndex(card, null)];
    console.log(`  ${c.id}: has ${split.has.length}, missing ${split.missing.length}, left out ${split.out.length}, coming ${split.coming.length}, bracket ${permits.join("-")} ${aim?.choice} ${aim?.target}, needs ${toward.needs?.bracket ?? "none"}`);
    if (!SPEND) return "dry";
    const started = await startTuningV2({
      deckId: c.deckId, userId, env, request: "", zone: null,
      wire: { toward: c.strategy, request: undefined, confirmed: true, bracket: aim ? { choice: aim.choice, target: aim.target, ...(aim.low !== undefined ? { low: aim.low } : {}) } : null },
    });
    if (started.kind !== "started") return started.kind;
    await started.work(() => undefined);
    return `ran ${started.runId}`;
  } finally {
    await db.update(decks).set(was).where(mine);
  }
}

// The app's own logs can carry a failed query with its parameters: only a log's opening tag reaches this public log.
console.error = console.warn = (first: unknown) => { process.stderr.write(`${/^\[[\w.-]+\] \w+/.exec(String(first))?.[0] ?? "a shared read logged an error"}\n`); };

let spent = PRIOR_USD;
let failures = 0;
for (const c of wanted) {
  if (SPEND && spent + WORST_USD[c.tool] > CAP_USD) { console.log(`stopped before ${c.id}: $${spent.toFixed(3)} spent of $${CAP_USD}`); break; }
  const since = await clock();
  const began = Date.now();
  let said = "";
  try {
    said = c.tool === "guided" ? await guided(c) : await suggest(c);
  } catch (err) {
    failures += 1;
    said = `FAILED ${(err as Error).name}${SPEND ? "" : `: ${(err as Error).message.slice(0, 120)}`}`;
  }
  const cost = await spentSince(since);
  // A call left unmetered counts at the run's ceiling.
  const usd = cost.open > 0 || (said.startsWith("FAILED") && SPEND && cost.n === 0) ? WORST_USD[c.tool] : cost.usd ?? 0;
  spent += usd;
  console.log(`${c.id}: ${said}, ${Math.round((Date.now() - began) / 1000)}s, $${usd.toFixed(4)} (${cost.n} calls), total $${spent.toFixed(3)}`);
}
await (db.$client as unknown as { end(): Promise<void> }).end();
process.exit(failures > 0 ? 1 : 0);
