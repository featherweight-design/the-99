/**
 * The guided build as the app runs it, driven from the eval against STAGING, under the cloned eval account only.
 *
 * WHY THIS HARNESS WRITES. Every other eval lane reads staging read-only (`../lib/staging.mts`). A guided run cannot be
 * measured that way: it starts from a deck the create has written, reserves credits on a pending row, and its swaps land
 * on the deck. Hugh approved the exception on 2026-12-20 ("clone your user on staging"): the writes go to staging, and
 * only under `EVAL_GUIDED_USER_ID`, an account that exists for the eval (`clone.mts` fills it from his production
 * account). Two guards stand before any import of `src/db`:
 *  - the database must report the staging branch, by Neon branch id, not by URL;
 *  - the eval account's id must carry the `eval_guided_` prefix, so a stray real user id is refused rather than written to.
 *
 * Each run's deck is PARKED after it is scored (moved to `EVAL_GUIDED_PARK_USER_ID`), so it stops claiming the eval
 * account's cards (held copies) for the next case, and stays readable for the review page. Reference decks are parked
 * the same way for their own case, then handed back.
 *
 * Every `src/` import is DYNAMIC and comes after the DATABASE_URL is set, because `src/db` reads it at module scope.
 */
import type { GuidedCase } from "./cases.mjs";
import type { Ownership, RunFacts, ScoredRole } from "./score.mjs";
import { checkSets, runChecks, type CheckFact } from "./checks.mjs";
import type { PoolMode } from "../../../src/lib/guided/constants";

export const STAGING_BRANCH_ID = "br-polished-pond-a6e63y0b";
export const EVAL_USER_PREFIX = "eval_guided_";

export function assertEvalUser(id: string | undefined, name: string): string {
  if (!id || !id.startsWith(EVAL_USER_PREFIX)) throw new Error(`eval: ${name} must start with "${EVAL_USER_PREFIX}" (got ${id ? "another id" : "nothing"}); refusing`);
  return id;
}

/** One model call's meters, as the eval prices them. */
export type CallUsage = { model: string; stage: string; inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; usd: number };

export type RunOutcome = {
  deckId: string;
  strategy: { key: string; label: string } | null;
  offered: string[];
  begin: string;
  /** Set when `raiseBracket` lifted the case's bracket to the free fill's own (the app refuses a pick below it): the case's bracket. */
  bracketRaisedFrom?: number;
  facts: RunFacts | null;
  calls: CallUsage[];
  raw?: unknown;
  /** A v2 run's own report: the critic's swaps taken, the pool's size, the error class of a call that failed, the words' chips, the commander read, the combos broken. */
  v2?: { criticSwaps: number; poolSize: number; failed: string | null; chips: string[]; read: string[]; combosBroken: number; reach?: string };
};

/** The v2 arm's models (`src/lib/guided/v2/run.ts`): the draft's, and the critic's or null for none. */
export type V2Arm = { draft: string; critic: string | null; trim?: { draftEffort?: "low" | "medium" | "high"; reasonWords?: number; poolMax?: number; keySentences?: boolean } };

export async function openGuidedApp(opts: { url: string; userId: string; parkUserId: string }) {
  const userId = assertEvalUser(opts.userId, "EVAL_GUIDED_USER_ID");
  const parkUserId = assertEvalUser(opts.parkUserId, "EVAL_GUIDED_PARK_USER_ID");
  if (userId === parkUserId) throw new Error("eval: the park account must differ from the eval account");
  // The branch guard runs on its own one-off pool BEFORE `src/db` is imported, since that module opens the app's pool
  // on whatever DATABASE_URL holds when it loads.
  {
    const { Pool, neonConfig } = await import("@neondatabase/serverless");
    neonConfig.webSocketConstructor = (await import("ws")).default;
    const probe = new Pool({ connectionString: opts.url });
    try {
      const branch = ((await probe.query("select current_setting('neon.branch_id', true) as b")).rows[0] as { b: string | null }).b;
      if (branch !== STAGING_BRANCH_ID) throw new Error(`eval: connected to branch ${branch ?? "unknown"}, not staging (${STAGING_BRANCH_ID}); refusing`);
    } finally {
      await probe.end();
    }
  }
  process.env.DATABASE_URL = opts.url;
  // The eval account is the model owner, with a daily allowance and a monthly share sized to the eval: a guided run
  // reserves 2 units (3 for v2), and the owner's default (10 a day) would refuse the plan after a few runs. The monthly
  // share sits well above the ledger's hard cap, so the ledger, not the share, is what bounds the spend: at $60 the
  // share refused every run once a month's evals had passed it.
  process.env.MODEL_OWNER_USER_ID = userId;
  process.env.MODEL_OWNER_DAILY_ALLOWANCE = "1000";
  process.env.MODEL_OWNER_MONTHLY_USD = "500";
  const { db } = await import("../../../src/db/index");
  const { and, eq, inArray } = await import("drizzle-orm");

  const schema = await import("../../../src/db/schema");
  const { cards, decks, deckCards, guidedBuilds, printings } = schema;
  const { buildFillPlan } = await import("../../../src/lib/decks/fill-plan");
  const { capToBody } = await import("../../../src/lib/decks/fill");
  const { deckBodySize } = await import("../../../src/lib/decks/deck-size");
  const { resolveFlagsStrict } = await import("../../../src/lib/flags/snapshot");
  const { readerStore } = await import("../../../src/lib/stores/preference");
  const { beginGuided } = await import("../../../src/lib/guided/run");
  const { beginGuidedV2 } = await import("../../../src/lib/guided/v2/run");
  const { readWords } = await import("../../../src/lib/words/read");
  type WordsChip = import("../../../src/lib/words/rules").WordsChip;
  const { guidedStrategies, loadGuidedDeck } = await import("../../../src/lib/guided/inputs");
  const { noteThemes, noteCallAllowed } = await import("../../../src/lib/guided/note-model");
  const { callModel } = await import("../../../src/lib/model/client");
  const { costMicroUsd } = await import("../../../src/lib/model/prices");
  const { UPGRADE_MODEL } = await import("../../../src/lib/precons/upgrade/constants");
  const { upgradeReplySchema } = await import("../../../src/lib/precons/upgrade/prompt");
  const { readPool } = await import("../../../src/lib/precons/upgrade/load");
  const { loadDeckProfile } = await import("../../../src/lib/profile/load");
  const { bracketOf } = await import("../../../src/lib/precons/upgrade/run");
  const { loadAvailability } = await import("../../../src/lib/decks/availability-query");
  const { cheapestNow, loadPrices } = await import("../../../src/lib/decks/price-query");
  type UpgradeCallModel = import("../../../src/lib/precons/upgrade/engine").UpgradeCallModel;
  type ModelUsage = import("../../../src/lib/model/client").ModelUsage;

  const env = await resolveFlagsStrict(userId);
  const store = await readerStore(userId);
  const usd = (model: string, u: ModelUsage) => costMicroUsd(model, u) / 1_000_000;

  async function commanderRow(name: string) {
    const [row] = await db.select().from(cards).where(and(eq(cards.name, name), eq(cards.commanderLegal, true)));
    if (!row) throw new Error(`eval: no commander-legal card named "${name}" on staging`);
    return row;
  }

  /** The create's free fill, as `createDeck` writes it for a guided build (no Help me choose answers, no selection). */
  async function createFilled(c: GuidedCase, mode: PoolMode): Promise<string> {
    const heads = [await commanderRow(c.commander), ...(c.partner ? [await commanderRow(c.partner)] : [])];
    const plan = await buildFillPlan(userId, heads.map((h) => ({ oracleId: h.oracleId, name: h.name, colorIdentity: h.colorIdentity, manaCost: h.manaCost })), new Set(), {
      selected: [], env, store,
      ...(mode === "owned" ? { pool: "sleeveable" as const, failClosed: true } : {}),
    });
    return db.transaction(async (tx) => {
      const [deck] = await tx.insert(decks).values({
        userId, name: `eval ${c.id} ${mode}`, commanderOracleId: heads[0].oracleId, partnerOracleId: heads[1]?.oracleId ?? null, filled: true,
      }).returning({ id: decks.id });
      const rows = capToBody(plan.rows.map((r) => ({ deckId: deck.id, oracleId: r.oracleId, quantity: r.quantity, auto: true })), deckBodySize(heads.length > 1));
      if (rows.length > 0) await tx.insert(deckCards).values(rows).onConflictDoNothing();
      return deck.id;
    });
  }

  /** Moves a deck to the park account: it stops claiming the eval account's cards and stays readable. */
  async function park(deckId: string): Promise<void> {
    await db.update(decks).set({ userId: parkUserId }).where(and(eq(decks.id, deckId), eq(decks.userId, userId)));
  }

  /**
   * Every deck of that name parked for its case (names are not unique); returns their ids so `unpark` can hand them
   * back. The ids are also printed, so a run killed between the two can be restored by hand.
   */
  async function parkReference(name: string): Promise<string[]> {
    const rows = await db.update(decks).set({ userId: parkUserId }).where(and(eq(decks.userId, userId), eq(decks.name, name))).returning({ id: decks.id });
    if (rows.length > 0) console.log(`  parked reference "${name}": ${rows.map((r) => r.id).join(", ")}`);
    return rows.map((r) => r.id);
  }
  async function unpark(deckIds: readonly string[]): Promise<void> {
    if (deckIds.length > 0) await db.update(decks).set({ userId }).where(and(inArray(decks.id, [...deckIds]), eq(decks.userId, parkUserId)));
  }

  /** The finished deck's facts, scored from the deck's own vantage after the run. */
  async function factsOf(deckId: string, c: GuidedCase, mode: PoolMode, withWords: boolean, budgetCents: number | null, before: Set<string>, latencyMs: number, calls: CallUsage[]): Promise<RunFacts | null> {
    const deck = await loadGuidedDeck(userId, deckId);
    const profile = await loadDeckProfile(deckId, userId, env);
    if (!deck || !profile) return null;
    const [run] = await db.select().from(guidedBuilds).where(eq(guidedBuilds.deckId, deckId));
    const ids = deck.lines.map((l) => l.oracleId);
    const [seen, prices, support, rows] = await Promise.all([
      loadAvailability(userId, { oracleIds: ids, excludeDeckId: deckId }),
      loadPrices(ids, [], [], store),
      readPool(deck.commanderIds, [], false),
      db.select({ oracleId: cards.oracleId, gameChanger: cards.gameChanger }).from(cards).where(inArray(cards.oracleId, ids)),
    ]);
    const roleOf = new Map<string, ScoredRole[]>();
    for (const role of ["ramp", "draw", "removal", "wipes"] as const) for (const r of profile.roles.cards[role] ?? []) roleOf.set(r.oracleId, [...(roleOf.get(r.oracleId) ?? []), role]);
    const banned = new Set(profile.legality.banned.map((r) => r.oracleId));
    const off = new Set(profile.legality.identityViolations.map((r) => r.oracleId));
    const inSupport = new Set(support.map((r) => r.oracleId));
    const gc = new Map(rows.map((r) => [r.oracleId, r.gameChanger === true] as const));
    // From the deck's own vantage `free` is the surplus AFTER this deck's own ask, so a card the deck holds is covered
    // by the collection when `free >= 0`, and a shortfall (`free < 0`) is a copy to buy: a held copy when the player owns
    // one that another deck holds, a plain buy when they own none.
    const ownership = (id: string): Ownership => {
      const a = seen.get(id);
      if (!a || a.owned <= 0) return "buy";
      return a.free >= 0 ? "spare" : "held";
    };
    // The per-deck checks (`checks.mts`): the case's own, and the words-only ones on a with-words run. Printings are read
    // only for the sets a check names.
    const checks = [...(c.checks ?? []), ...(withWords ? c.wordsChecks ?? [] : [])];
    const sets = checkSets(checks);
    const setRows = sets.length === 0 ? [] : await db.select({ oracleId: printings.oracleId, setCode: printings.setCode }).from(printings)
      .where(and(inArray(printings.oracleId, ids), inArray(printings.setCode, sets)));
    const setsOf = new Map<string, string[]>();
    for (const r of setRows) setsOf.set(r.oracleId, [...(setsOf.get(r.oracleId) ?? []), r.setCode]);
    const factCards: CheckFact[] = deck.lines.map((l) => ({
      oracleId: l.oracleId, name: l.name, quantity: l.quantity, isCommander: l.isCommander,
      isLand: /\bLand\b/.test(l.typeLine.split("//")[0]), roles: roleOf.get(l.oracleId) ?? [],
      gameChanger: gc.get(l.oracleId) ?? false, banned: banned.has(l.oracleId), offIdentity: off.has(l.oracleId),
      inSupport: inSupport.has(l.oracleId), cents: cheapestNow(prices, l.oracleId),
      // A basic is never bought: the collection's basics are not tracked, and every player has them.
      ownership: /\bBasic\b/.test(l.typeLine) ? "spare" : ownership(l.oracleId),
      fromRun: !before.has(l.oracleId),
      typeLine: l.typeLine, text: l.oracleText ?? "", setCodes: setsOf.get(l.oracleId) ?? [],
    }));
    // A v2 run stores no bracket (it drafts the whole body): read it off the finished deck, as the app's profile would.
    const bracketAfter = run?.bracketAfter ?? (run?.status === "done"
      ? await bracketOf({ commanderIds: deck.commanderIds, cards: deck.lines.map((l) => ({ oracleId: l.oracleId, quantity: l.quantity, isCommander: l.isCommander })) }, [])
      : null);
    return {
      mode, budgetCents, bracketTarget: c.bracket, bracketAfter,
      roleTargets: profile.skeleton.roleTargets.targets, shownBuyCents: run?.buyTotalCents ?? null, cards: factCards,
      status: run?.status ?? "not_started", swaps: run?.pairs.length ?? 0, latencyMs, costUsd: calls.reduce((n, x) => n + x.usd, 0),
      checks: runChecks(factCards, checks),
    };
  }

  /** One run, end to end: the fill, the strategy pick, the guided run (awaited, as `after()` would run it), the facts. */
  async function runOne(c: GuidedCase, mode: PoolMode, withWords: boolean, budgetCents: number, calls: CallUsage[], raiseBracket = false, v2: V2Arm | null = null): Promise<RunOutcome> {
    const deckId = await createFilled(c, mode);
    // Parked whatever happens below: a deck left on the eval account would claim its cards for every later case.
    try {
      return await runOnDeck(deckId, c, mode, withWords, budgetCents, calls, raiseBracket, v2);
    } finally {
      await park(deckId);
    }
  }

  /**
   * The words' chips, read on every with-words run as the sheet reads them for every create, so each run carries the read's
   * time and cost as v1 carries its note call. The eval skips the player's daily read cap: the ledger bounds the spend. A
   * read that fails runs on with no chips, as the sheet would.
   */
  async function chipsFor(c: GuidedCase, commanderIds: readonly string[], calls: CallUsage[]): Promise<WordsChip[]> {
    const out = await readWords(userId, c.words ?? "", commanderIds, { allowed: true, limit: async () => null });
    if (out.billed) calls.push({ model: out.billed.model, stage: "words_read", ...out.billed.usage, usd: usd(out.billed.model, out.billed.usage) });
    if (!out.ok) console.log(`  words read for ${c.id}: ${out.reason}`);
    return out.ok ? out.read.chips : [];
  }

  async function runOnDeck(deckId: string, asked: GuidedCase, mode: PoolMode, withWords: boolean, budgetCents: number, calls: CallUsage[], raiseBracket: boolean, v2: V2Arm | null): Promise<RunOutcome> {
    const deck = await loadGuidedDeck(userId, deckId);
    if (!deck) return { deckId, strategy: null, offered: [], begin: "notFound", facts: null, calls };
    // The app refuses a bracket below the free fill's own (`beginGuided`'s notOffered), and the guided create does not hand
    // its bracket to the fill. `raiseBracket` lifts the case to the fill's bracket, so a case the app would refuse still
    // yields a deck to read; the outcome says so.
    const fillBracket = raiseBracket
      ? await bracketOf({ commanderIds: deck.commanderIds, cards: deck.lines.map((l) => ({ oracleId: l.oracleId, quantity: l.quantity, isCommander: l.isCommander })) }, [])
      : null;
    const raised = fillBracket !== null && fillBracket > asked.bracket && fillBracket <= 4;
    const c: GuidedCase = raised ? { ...asked, bracket: fillBracket as GuidedCase["bracket"] } : asked;
    const lift = raised ? { bracketRaisedFrom: asked.bracket } : {};
    const before = new Set(deck.lines.map((l) => l.oracleId));
    const strategies = await guidedStrategies(userId, deck.commanderIds, deck.lines);
    const hint = c.strategyHint.toLowerCase();
    const pick = (hint === "" ? undefined : strategies.find((s) => s.key.toLowerCase().includes(hint) || s.label.toLowerCase().includes(hint))) ?? strategies[0];
    const offered = strategies.map((s) => s.label);
    if (!pick) return { deckId, strategy: null, offered, begin: "noStrategy", facts: null, calls };
    const call: UpgradeCallModel = async (req) => {
      const out = await callModel({ model: UPGRADE_MODEL, system: req.system, user: req.user, maxTokens: req.maxTokens, schema: upgradeReplySchema, deadlineMs: req.deadlineMs });
      if (out.usage) calls.push({ model: UPGRADE_MODEL, stage: req.stage, ...out.usage, usd: usd(UPGRADE_MODEL, out.usage) });
      return out;
    };
    const budget = mode === "budget" ? budgetCents : null;
    if (v2) {
      const words = withWords ? c.words ?? null : null;
      const started = Date.now();
      const keepNames = (c as GuidedCase & { keep?: string[] }).keep ?? [];
      const { ilike, or } = await import("drizzle-orm");
      const keepRows = keepNames.length === 0 ? [] : await db.select({ oracleId: cards.oracleId, name: cards.name }).from(cards)
        .where(and(eq(cards.commanderLegal, true), or(inArray(cards.name, keepNames), ...keepNames.map((n) => ilike(cards.name, n + " // %")))));
      // The idea stands as the reading: its cards as Keep chips, its text as the words. No words call.
      const chips: WordsChip[] = keepRows.map((r) => ({ id: "keep:" + r.oracleId, hard: true, label: "Keep " + r.name, rule: { kind: "keep", oracleId: r.oracleId, name: r.name } }));
      const begun = await beginGuidedV2(userId, deckId, { strategyKey: pick.key, bracket: c.bracket, poolMode: mode, budgetCents: budget, kept: [], direction: words }, chips, env, { models: v2, ...(process.env.ARM === "lead" && words ? { idea: { label: words.slice(0, words.indexOf(": ")), blurb: words.slice(words.indexOf(": ") + 2) } } : {}) });
      const base = { deckId, strategy: { key: pick.key, label: pick.label }, offered, ...lift, calls };
      if (!begun.ok) return { ...base, begin: begun.reason, facts: await factsOf(deckId, c, mode, withWords, budget, before, 0, calls) };
      const report = await begun.run();
      const latencyMs = Date.now() - started;
      for (const b of report.billed) calls.push({ model: b.model, stage: b.step ?? "v2", ...b.usage, usd: usd(b.model, b.usage) });
      return {
        ...base, begin: "started", facts: await factsOf(deckId, c, mode, withWords, budget, before, latencyMs, calls),
        raw: { checked: report.checked, applied: report.applied, read: report.read, kept: keepRows.map((r) => r.name) },
        v2: { criticSwaps: report.applied.length, poolSize: report.poolSize, failed: report.failed, chips: chips.map((x) => x.label),
          read: [...(report.read?.themes.map((t) => `${t.label}${t.cardWord ? ` (${t.cardWord} ${t.target})` : ""}`) ?? []), ...(report.read?.notes ?? []), ...(report.read?.wins ?? []).map((w) => `wins: ${w}`), ...(report.read?.uncast ? ["uncast"] : []), ...(report.read?.protect ? ["protect"] : [])], combosBroken: report.combosBroken ?? 0,
          ...(report.reach ? { reach: `${report.reach.reached ? "reached" : `missed (${report.reach.heldBy ?? "code"})`} B${report.reach.target}${report.reachAdded ? ` +${report.reachAdded.kind} ${report.reachAdded.add.length}` : ""}` } : {}) },
      };
    }
    const started = Date.now();
    const begun = await beginGuided(userId, deckId, {
      strategyKey: pick.key, bracket: c.bracket, poolMode: mode, budgetCents: budget, kept: [],
      direction: withWords ? c.words ?? null : null,
    }, env, {
      call,
      notes: async (uid, note, e, now) => {
        const out = await noteThemes(note, { allowed: await noteCallAllowed(uid, e, now) });
        if (out.billed) calls.push({ model: out.billed.model, stage: "note_themes", ...out.billed.usage, usd: usd(out.billed.model, out.billed.usage) });
        return out;
      },
    });
    if (!begun.ok) return { deckId, strategy: { key: pick.key, label: pick.label }, offered, begin: begun.reason, ...lift, facts: await factsOf(deckId, c, mode, withWords, budget, before, 0, calls), calls };
    await begun.run();
    const latencyMs = Date.now() - started;
    return { deckId, strategy: { key: pick.key, label: pick.label }, offered, begin: "started", ...lift, facts: await factsOf(deckId, c, mode, withWords, budget, before, latencyMs, calls), calls };
  }

  return { userId, runOne, parkReference, unpark, close: async () => { await (db.$client as unknown as { end(): Promise<void> }).end(); } };
}
