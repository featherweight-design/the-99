import { eq } from "drizzle-orm";

import { db } from "../../../db";
import { deckCards } from "../../../db/schema";
import { strategiesCopy } from "../../copy/strategies";
import { resolveTaggedText } from "../../cards/tagged-text";
import { loadCatalogBasics } from "../../decks/catalog-basics";
import { deckBodySize } from "../../decks/deck-size";
import { revalidateClaims } from "../../decks/revalidate-claims";
import { READ_WORDS_MAX_CHARS, wordsLength } from "../../intake/limits";
import type { Billed } from "../../model/allowance";
import { callModel, type ModelOutcome } from "../../model/client";
import { readerStoreForPage } from "../../stores/preference";
import type { WordsChip } from "../../words/rules";
import { BUDGET_MAX_CENTS, BUDGET_MIN_CENTS, POOL_MODES, type PoolMode } from "../constants";
import type { DraftCard, StartRow } from "../draft";
import { commanderThemes, guidedStrategies, loadGuidedDeck, type BuildTheme } from "../inputs";
import { finishGuided, reapGuided, setGuidedStage, startGuided, type GuidedHandle } from "../store";
import type { GuidedStage, StageFacts } from "../stages";
import { GUIDED_V2_UNITS } from "../constants";
import { loadAssembledCombos } from "../../profile/load";
import { commanderReadSchema, PROTECT_TARGET, protects, readShortfalls, type CommanderRead, type CommanderReadReply } from "./commander-read";
import { buildCriticPrompt, criticNumbering, criticReplySchema, takeCritic, type CriticReply } from "./critic";
import { planManaBase, type Basic } from "./mana";
import { budgetCardCap, PROTECT_SHOWN_MAX_CENTS, type DraftPoolCard } from "./pool";
import { loadDraftPool, loadReachFlags, type ReachFlags } from "./pool-load";
import { buildDraftPrompt, draftReplySchema, type DraftReply } from "./prompt";
import { lands, playsAs, violatesHighPower, reachCounts, reaches, reachRoutes, type ReachFacts, type ReachHeldBy, type ReachRoute } from "./reach";
import { checkDraft, isWinCon, type DraftChecked } from "./validate";
import { draftFacts, RUN_THEMES_MAX, runThemes } from "./facts";
import { cachedCommanderRead, type ReadCacheDeps } from "./read-cache";
import { reportSurvived } from "../../sentry/survived";
import type { StrategyOut } from "../../commander-strategies/kept";
import { PLAN_KEY, strategyBlurb } from "../../commander-strategies/plan";
import type { RunStrategy } from "../../commander-strategies/types";

/**
 * Guided build v2's run (plan phase 2b): the model drafts the deck from a tagged pool, code checks it, a critic takes a second
 * look, code builds the mana base, and the run stores the whole body as a draft (`kind = 'draft'`) that `finishGuided` applies
 * over the free fill (phase 2a). SERVER-ONLY.
 *
 * The create and the retry call it through `beginGuided` when the reader's `GUIDED_V2_ENABLED` is on (wiring PR); the eval harness
 * calls it directly. The run writes each step as it starts (`setGuidedStage`), so the wait can say what is happening, and the
 * finished draft's facts and themes for Ready. It reserves `GUIDED_V2_UNITS`.
 * `chips` are TRUSTED here: the caller resolved them on the server (`readWords`), never took them from a client.
 */

export type DraftCall = (req: { system: string; user: string }) => Promise<ModelOutcome<DraftReply>>;
export type CriticCall = (req: { system: string; user: string }) => Promise<ModelOutcome<CriticReply>>;
export type ReadCall = (req: { system: string; user: string }) => Promise<ModelOutcome<CommanderReadReply>>;
/** The two-card combos a deck assembles (`loadAssembledCombos`), as their pieces' oracle ids. */
export type CombosOf = (deckIds: readonly string[], commanderIds: readonly string[]) => Promise<string[][]>;

/** The draft's effort, the reasons' word cap (unused with `keySentences`), the pool's nonland cap, and key sentences. Absent,
 *  the model's default effort, `DRAFT_REASON_WORDS`, `DRAFT_POOL_MAX` and a short reason on every card (the untrimmed arms). */
export type V2Trim = { draftEffort?: "low" | "medium" | "high"; reasonWords?: number; poolMax?: number; keySentences?: boolean };
export type V2Models = { draft: string; critic: string | null; trim?: V2Trim };
/** The cost trim (eval arms v2-trim and v2-trim250, 2026-12-21): the draft at low effort with short reasons, about $0.21 a
 *  build instead of $0.28 and 37 s instead of 67 s. The pool stays at `DRAFT_POOL_MAX`: a 180-card pool lost Baral's Wizards
 *  (Glen Elendra Archmage, Windrider Wizard) and other staples, and the full pool brought them back (Baral 9 of 9 checks).
 *  Key sentences (eval arm v2-keysent, Hugh 2026-12-21): a sentence of at most 25 words on key-role cards and win cons, none on the rest. */
export const V2_TRIM: V2Trim = { draftEffort: "low", reasonWords: 12, keySentences: true };
/** Arm B, the model arms' pick (Hugh, 2026-12-20): Opus drafts, Sonnet takes the second look, trimmed for cost. */
export const V2_DEFAULT_MODELS: V2Models = { draft: "claude-opus-5-5", critic: "claude-sonnet-5-5", trim: V2_TRIM };

export const DRAFT_MAX_TOKENS = 24_000;
export const CRITIC_MAX_TOKENS = 8_000;
/** The commander read: a small call on the commander's text alone, the same for every player. */
export const READ_MODEL = "claude-sonnet-5-5";
export const READ_MAX_TOKENS = 2_000;
export const READ_DEADLINE_MS = 20_000;
/** Rounds of combo breaking: a piece swapped in from the ranked spares can complete another combo. */
export const COMBO_ROUNDS = 3;
/** One deadline per call. The run is in `after()`, under the create's 300 s; the read, the draft and the critic must fit in it
 * (20 + 160 + 90 s) with room left for the combo reads, the mana base and the write. */
export const DRAFT_DEADLINE_MS = 160_000;
export const CRITIC_DEADLINE_MS = 90_000;

export type V2Picks = {
  strategyKey: string;
  bracket: 1 | 2 | 3 | 4 | 5;
  poolMode: PoolMode;
  budgetCents: number | null;
  kept: readonly string[];
  /** The player's words, tags in the wire form; null when none. */
  direction: string | null;
  /** The themes the player kept on the Strategy step, lead first (untrusted: `runThemes` holds them to the read, the offers and the commander's own themes).
   *  Absent: the read's own themes stand. */
  themes?: unknown;
  /** The decks the player selected under Take cards from your decks? (Hugh, 2026-12-22): their held copies count free (`poolOwnership`). */
  pullDeckIds?: readonly string[];
  /** The commander strategies to follow, TRUSTED: the caller resolved them (`strategiesForRun`). A whole deck stands as the strategy, with
   *  the read's themes left out; an addition sits beside whatever leads. */
  strategies?: readonly RunStrategy[];
};

export type V2Begin =
  | { ok: true; handle: GuidedHandle; run: () => Promise<V2Report> }
  | { ok: false; reason: "notFound" | "notOffered" | "inFlight" | "current" | "allowance" | "ownerShare" | "paused" };

/** What the run did, for the eval: the checked draft, the critic's swaps, the usage, and the error class of a call that failed. */
export type V2Report = {
  checked: DraftChecked | null; applied: { out: string; in: string; reason: string }[]; billed: Billed[]; failed: string | null; poolSize: number;
  read?: CommanderRead | null; combosBroken?: number;
  /** Whether the deck reached the picked bracket, and the route code added when the draft left it short. */
  reach?: ReachFacts | null; reachAdded?: ReachRoute | null;
  /** Protection cards code added after the critic (`protectionAdds`). */
  protectionAdded?: number;
};

export function liveDraftCall(model: string, effort?: V2Trim["draftEffort"]): DraftCall {
  return (req) => callModel({
    model, system: req.system, user: req.user, maxTokens: DRAFT_MAX_TOKENS, schema: draftReplySchema, deadlineMs: DRAFT_DEADLINE_MS, stream: true,
    ...(effort ? { effort } : {}),
  });
}
export function liveReadCall(): ReadCall {
  return (req) => callModel({ model: READ_MODEL, system: req.system, user: req.user, maxTokens: READ_MAX_TOKENS, schema: commanderReadSchema, deadlineMs: READ_DEADLINE_MS });
}
const liveCombos: CombosOf = async (deckIds, commanderIds) => (await loadAssembledCombos(deckIds, commanderIds)).map((c) => c.cards.map((x) => x.oracleId));
export function liveCriticCall(model: string): CriticCall {
  return (req) => callModel({ model, system: req.system, user: req.user, maxTokens: CRITIC_MAX_TOKENS, schema: criticReplySchema, deadlineMs: CRITIC_DEADLINE_MS, stream: true });
}

/**
 * The checked deck as a ranked reply again, for a re-check: its nonland picks in order (the critic's swaps in place), then the
 * draft's own ranked cards it did not hold (nor the critic took out) as spares to fill a slot, then its utility lands. Win conditions and roles carry over.
 */
export function rankedReply(checked: DraftChecked, draft: DraftReply, pool: readonly DraftPoolCard[], opts: {
  /** Cards the critic took out: never spares, so a freed slot cannot undo its swap. */
  removed?: ReadonlySet<string>;
  /** False lists no spares at all: a freed slot stays empty, so nothing new can arrive. */
  spares?: boolean;
} = {}): DraftReply {
  const indexOf = new Map(pool.map((p, i) => [p.oracleId, i + 1]));
  const held = new Set(checked.picks.map((p) => p.oracleId));
  const spare = (id: string | undefined) => opts.spares !== false && id !== undefined && !held.has(id) && !opts.removed?.has(id);
  const line = (p: DraftChecked["picks"][number]) => ({ n: indexOf.get(p.oracleId)!, role: p.role, reason: p.reason });
  const protectedNs = checked.picks.filter((p) => isWinCon(p, pool[indexOf.get(p.oracleId)! - 1])).map((p) => indexOf.get(p.oracleId)!);
  return {
    cards: [
      ...checked.picks.filter((p) => !p.land).map(line),
      ...draft.cards.filter((c) => spare(pool[c.n - 1]?.oracleId) && !pool[c.n - 1].land),
      ...checked.picks.filter((p) => p.land).map(line),
    ],
    winCons: [...new Set([...draft.winCons.filter((n) => held.has(pool[n - 1]?.oracleId ?? "")), ...protectedNs])],
    plan: checked.plan,
  };
}

/** Buys code may add for protection at most: a cheap staple's price (Lightning Greaves, Swiftfoot Boots, Heroic Intervention). */
export const PROTECT_BUY_MAX_CENTS = PROTECT_SHOWN_MAX_CENTS;

/**
 * Protection the commander read asks for (`read.protect`) that the draft and the critic still left short (Hugh, 2026-12-22: Thranduil
 * drafted 3 of 6 while the player's spare Lightning Greaves sat free). The cards to add, best first: the player's free copies in pool
 * rank, then cheap buys by price (never in Only cards I own, never past `PROTECT_BUY_MAX_CENTS`). Code adds them at the head of the
 * ranked list, so the cut gives up the lowest-ranked unprotected picks for them.
 */
export function protectionAdds(read: CommanderRead | null, checked: DraftChecked, pool: readonly DraftPoolCard[], opts: { mode: PoolMode; banned: ReadonlySet<string> }): string[] {
  if (!read?.protect) return [];
  const byId = new Map(pool.map((p) => [p.oracleId, p]));
  const nonland = checked.picks.filter((p) => !p.land);
  const have = nonland.filter((p) => protects({ oracleText: byId.get(p.oracleId)?.oracleText ?? null, role: p.role })).length;
  const need = PROTECT_TARGET - have;
  if (need <= 0) return [];
  const held = new Set(checked.picks.map((p) => p.oracleId));
  const asProtection = (c: DraftPoolCard) => protects({ oracleText: c.oracleText, role: null });
  // Never a game changer or fast mana: a protection add must not take a bracket slot the draft spent on its plan.
  const open = pool.filter((c) => !c.land && !c.overCap && !c.gameChanger && !c.fastMana && !held.has(c.oracleId) && !opts.banned.has(c.oracleId) && asProtection(c));
  const free = open.filter((c) => c.cents === 0);
  const buys = opts.mode === "owned" ? [] : open.filter((c) => c.cents > 0 && c.cents <= PROTECT_BUY_MAX_CENTS).sort((a, b) => a.cents - b.cents);
  return [...free, ...buys].slice(0, need).map((c) => c.oracleId);
}

/** Routes code tries when the deck is short of its bracket: each is one re-check, and the first that reaches stands. */
export const REACH_ROUTES_TRIED = 4;

/**
 * The checked deck as a ranked reply with a route's cards at its head: ranked first, they make the cut and are paid for before
 * the rest, so the lowest-ranked unprotected cards make room; no spares, so a freed slot cannot bring back a card the critic took
 * out or an unchecked combo piece. Each takes its first role from the pool, and no sentence.
 */
export function withReach(checked: DraftChecked, draft: DraftReply, pool: readonly DraftPoolCard[], add: readonly string[], removed: ReadonlySet<string> = new Set()): DraftReply {
  const ranked = rankedReply(checked, draft, pool, { removed, spares: false });
  const indexOf = new Map(pool.map((p, i) => [p.oracleId, i + 1]));
  const head = add.flatMap((id) => {
    const n = indexOf.get(id);
    return n === undefined ? [] : [{ n, role: pool[n - 1].roles[0] ?? "utility", reason: "" }];
  });
  const inHead = new Set(head.map((h) => h.n));
  return { ...ranked, cards: [...head, ...ranked.cards.filter((c) => !inHead.has(c.n))] };
}

/**
 * The pieces to take out so no combo stays whole: greedily the eligible piece in the most unbroken combos, ties to the lowest
 * ranked (latest in `order`), until each combo has lost one. A combo with no eligible piece (both commanders, or Keep cards) stays.
 */
export function piecesToBan(combos: readonly (readonly string[])[], order: readonly string[], eligible: (id: string) => boolean): string[] {
  const out: string[] = [];
  let open = combos.filter((c) => c.some(eligible));
  while (open.length > 0) {
    const count = new Map<string, number>();
    for (const c of open) for (const id of new Set(c)) if (eligible(id)) count.set(id, (count.get(id) ?? 0) + 1);
    const best = [...count].sort((a, b) => b[1] - a[1] || order.indexOf(b[0]) - order.indexOf(a[0]))[0][0];
    out.push(best);
    open = open.filter((c) => !c.includes(best));
  }
  return out;
}

/** Code's own adds (rows not drafted) that complete a combo come out; a land's quantity moves to the deck's largest basic row. */
export function dropCodeAdded(draft: DraftCard[], combos: readonly (readonly string[])[], picked: ReadonlySet<string>, commanders: ReadonlySet<string>): DraftCard[] {
  // Code added a row when the critic's picks don't hold it and it is no commander: a mana-base land or a free top-up.
  const added = (id: string) => !picked.has(id) && !commanders.has(id);
  const out = piecesToBan(combos, draft.map((d) => d.oracleId), added);
  if (out.length === 0) return draft;
  const gone = new Set(out);
  const landsLost = draft.filter((d) => gone.has(d.oracleId) && d.land).reduce((n, d) => n + d.quantity, 0);
  const kept = draft.filter((d) => !gone.has(d.oracleId));
  const basicAt = kept.reduce((best, d, i) => (d.land && d.role === "land" && d.quantity > 1 && (best < 0 || d.quantity > kept[best].quantity) ? i : best), -1);
  return basicAt < 0 || landsLost === 0 ? kept : kept.map((d, i) => (i === basicAt ? { ...d, quantity: d.quantity + landsLost } : d));
}

/**
 * The read as the player left it on the Strategy step: its themes in their order, a removed one gone, and an offered strategy they
 * added asked for by name (no card word or count: the read never weighed it).
 */
export function steerRead(read: CommanderRead, themes: readonly { label: string; key: string | null }[]): CommanderRead {
  // The read has no key for a theme no strategy was offered for, so a keyed theme also finds a plain one by its name.
  const same = (t: { label: string; key: string | null }, x: { label: string; key: string | null }) => (t.key !== null && x.key !== null ? t.key === x.key : x.key === null && t.label.trim().toLowerCase() === x.label.trim().toLowerCase());
  const steered = themes.map((t) => read.themes.find((x) => same(t, x)) ?? { label: t.label, key: t.key, cardWord: null, target: 0, why: "The player asked for it." });
  return { ...read, themes: steered };
}

/** The keys of the themes the sheet sent (untrusted); a plain theme has none. */
function sentKeys(themes: unknown): unknown[] {
  return Array.isArray(themes) ? themes.slice(0, RUN_THEMES_MAX * 2).map((t: unknown) => (t as { key?: unknown } | null)?.key) : [];
}

/** The sheet's id for a theme with no strategy key (`label:<its label>`), found in the cached read; null when no read names it. No call. */
async function readTheme(id: string, commanders: Parameters<typeof cachedCommanderRead>[0], offered: Parameters<typeof cachedCommanderRead>[1], cache?: ReadCacheDeps): Promise<BuildTheme | null> {
  if (!id.startsWith("label:")) return null;
  const got = await cachedCommanderRead(commanders, offered, liveReadCall(), READ_MODEL, { ...cache, mayCall: async () => false });
  const theme = got?.read.themes.find((t) => t.key === null && `label:${t.label}` === id);
  return theme ? { key: id, label: theme.label, blurb: strategiesCopy.other(theme.label) } : null;
}

const BASIC_COLOR: Record<string, string> = { Plains: "W", Island: "U", Swamp: "B", Mountain: "R", Forest: "G", Wastes: "C" };

/**
 * A draft short of the body (the model drafted fewer than the slots, `checkDraft`'s `short`) leaves the apply to keep fill cards
 * in the gap (`draft.ts`), and a kept fill card can be a buy no budget counted. This tops it up with the pool's FREE spells the
 * draft did not take, best ranked first (the pool is ranked), so the gap costs nothing and stays honest. The gap is counted
 * after the deck rows the apply keeps as they are (`pinned`: the player's own and kept rows) at their full deck quantity, since
 * a pinned stack the draft lists once still fills its copies. What free cards cannot cover stays the fill's, as before.
 */
export function topUpFree(draft: DraftCard[], body: number, pool: readonly DraftPoolCard[], pinnedRows: readonly StartRow[], skip: ReadonlySet<string> = new Set(), first?: (c: DraftPoolCard) => boolean, firstMax = Infinity): DraftCard[] {
  const inDraft = new Map(draft.map((c) => [c.oracleId, c.quantity]));
  const pinnedExtra = pinnedRows.reduce((n, r) => n + Math.max(0, r.quantity - (inDraft.get(r.oracleId) ?? 0)), 0);
  let short = body - draft.reduce((n, c) => n + c.quantity, 0) - pinnedExtra;
  if (short <= 0) return draft;
  const pinnedIds = new Set(pinnedRows.map((r) => r.oracleId));
  const adds: DraftCard[] = [];
  // What the commander read still finds short (protection, a counted theme) fills first (Hugh, 2026-12-22): the rest in pool rank.
  // Only as many as the gap (`firstMax`): past it the rest fill in pool rank.
  const pinnedIdsFirst = new Set(pinnedRows.map((r) => r.oracleId));
  const firstIds = new Set(first ? pool.filter((p) => first(p) && p.cents === 0 && !p.land && !inDraft.has(p.oracleId) && !pinnedIdsFirst.has(p.oracleId) && !skip.has(p.oracleId)).slice(0, firstMax).map((p) => p.oracleId) : []);
  const order = [...pool.filter((p) => firstIds.has(p.oracleId)), ...pool.filter((p) => !firstIds.has(p.oracleId))];
  for (const p of order) {
    if (short <= 0) break;
    if (p.land || p.cents !== 0 || inDraft.has(p.oracleId) || pinnedIds.has(p.oracleId) || skip.has(p.oracleId)) continue;
    adds.push({ oracleId: p.oracleId, quantity: 1, land: false, role: p.roles[0] ?? null, reason: null, by: "topUp" });
    short--;
  }
  return adds.length === 0 ? draft : [...draft, ...adds];
}

export async function beginGuidedV2(userId: string, deckId: string, picks: V2Picks, chips: readonly WordsChip[], env: NodeJS.ProcessEnv, deps: {
  models?: V2Models;
  draftCall?: DraftCall;
  criticCall?: CriticCall;
  readCall?: ReadCall;
  combosOf?: CombosOf;
  /** The bracket marks of cards outside the pool; `loadReachFlags` when absent. */
  reachFlags?: (ids: readonly string[]) => Promise<Map<string, ReachFlags>>;
  now?: () => Date;
  /** The read's cache; the eval passes none of its own and reads through the same table. */
  readCache?: ReadCacheDeps;
  /** The wait's step writes; the tests pass a spy. */
  stage?: (handle: GuidedHandle, stage: GuidedStage, found?: StageFacts) => Promise<void>;
} = {}): Promise<V2Begin> {
  const models = deps.models ?? V2_DEFAULT_MODELS;
  const now = deps.now?.() ?? new Date();
  if (!POOL_MODES.includes(picks.poolMode) || ![1, 2, 3, 4, 5].includes(picks.bracket)) return { ok: false, reason: "notOffered" };
  // A strategy that needs Unlimited is built like High-Power, plus its own cards that go beyond it (Hugh, 2026-12-26).
  const beyond = picks.bracket === 5 && (picks.strategies ?? []).length > 0;
  const within = beyond ? 4 : picks.bracket;
  const budgetCents = picks.poolMode === "budget" ? picks.budgetCents : null;
  if (picks.poolMode === "budget" && (!Number.isInteger(budgetCents) || budgetCents! < BUDGET_MIN_CENTS || budgetCents! > BUDGET_MAX_CENTS)) return { ok: false, reason: "notOffered" };
  await reapGuided(userId, deckId, now);
  const deck = await loadGuidedDeck(userId, deckId);
  if (!deck) return { ok: false, reason: "notFound" };
  const strategies = await guidedStrategies(userId, deck.commanderIds, deck.lines);
  const commanders = deck.lines.filter((l) => l.isCommander);
  // The read asks with the Strategy step's own offer (`loadGuidedOffer`: the commanders alone, by what the player owns), so the
  // read the sheet cached is the one found here.
  const readOffered = (await guidedStrategies(userId, deck.commanderIds, [])).map((x) => ({ key: x.key, label: x.label }));
  // What the player asked for beyond the offer: the commander's own themes, or a theme only the read names (no key of its own).
  // A whole-deck strategy leads in place of all of them: mixing the two pulled test decks back to the usual one.
  const planned = picks.strategies?.find((s) => s.kind === "build") ?? null;
  const beside = picks.strategies?.find((s) => s.kind === "add") ?? null;
  // The wait counts one strategy's cards: the whole deck's when there is one.
  const led = planned ?? beside;
  const ledIn = (held: readonly { oracleId: string }[]) => { const ids = new Set(held.map((c) => c.oracleId)); return led?.cards.filter((c) => ids.has(c.oracleId)).length ?? 0; };
  const askedKeys = planned ? [] : [picks.strategyKey, ...sentKeys(picks.themes)].filter((k) => !strategies.some((s) => s.key === k));
  const asked = await commanderThemes(deck.commanderIds, deck.lines, askedKeys);
  const pick: BuildTheme | null = planned ? { key: PLAN_KEY, label: planned.name, blurb: strategyBlurb(planned) } : [...strategies, ...asked].find((s) => s.key === picks.strategyKey)
    ?? await readTheme(picks.strategyKey, commanders, readOffered, deps.readCache);
  if (!pick) return { ok: false, reason: "notOffered" };

  const resolved = picks.direction?.trim() ? await resolveTaggedText(picks.direction, { commanderLegalOnly: true }) : null;
  if (resolved && wordsLength(resolved.text) > READ_WORDS_MAX_CHARS) return { ok: false, reason: "notOffered" };
  const rows = await db.select({ oracleId: deckCards.oracleId, quantity: deckCards.quantity, auto: deckCards.auto }).from(deckCards).where(eq(deckCards.deckId, deckId));
  const startDeck: StartRow[] = rows.filter((r) => !deck.commanderIds.includes(r.oracleId));
  const inDeck = new Set(startDeck.map((r) => r.oracleId));
  const kept = [...new Set(picks.kept)].filter((id) => inDeck.has(id));
  // The player's own cards and the ones they kept stay whatever the draft says (`draft.ts`): the draft holds them, so it is sized around them.
  const pinned = new Set([...kept, ...startDeck.filter((r) => !r.auto).map((r) => r.oracleId)]);
  const themeTypes = chips.flatMap((c) => (c.rule.kind === "theme" && c.rule.type ? [c.rule.type] : []));
  const store = await readerStoreForPage(userId);
  // The pool loads inside the run, once the row exists (Hugh, 2026-12-21): the press hands off to the wait at once and the player
  // watches the pool step, rather than the button holding while it loads and the wait opening with two steps already done.
  let pool: DraftPoolCard[] = [];
  let strategyOut: ReadonlyMap<string, StrategyOut> = new Map();

  const body = deckBodySize(deck.commanderIds.length > 1);
  const promptFor = (read: CommanderRead | null, combos: readonly (readonly string[])[] = []) => buildDraftPrompt({
    commanders, read, strategy: { label: pick.label, blurb: pick.blurb, cards: planned?.cards }, otherThemes: planned ? [] : strategies.filter((s) => s.key !== pick.key).map((s) => s.label),
    beside: beside && { label: beside.name, blurb: strategyBlurb(beside), cards: beside.cards },
    bracket: within, beyond, mode: picks.poolMode, budgetCents, chips, words: resolved?.text.trim() || null, pool, nonlandTarget: body - 34, reasonWords: models.trim?.reasonWords, keySentences: models.trim?.keySentences,
    combos,
  });

  const offered = [...strategies, ...asked].map((x) => ({ key: x.key, label: x.label }));
  // The run is named by the theme the player led with. The strategy pick is the first theme that HAS a key, so a lead the read
  // alone names would otherwise wait, and sit on the deck's tile, under the second theme's name.
  const sentLead = !planned && Array.isArray(picks.themes) ? (picks.themes[0] as { key?: unknown; label?: unknown } | null | undefined) : null;
  const lead = sentLead && sentLead.key == null && typeof sentLead.label === "string" ? await readTheme(`label:${sentLead.label}`, commanders, readOffered, deps.readCache) : null;
  const started = await startGuided(userId, deckId, {
    strategy: { key: pick.key, label: (lead ?? pick).label }, bracketTarget: picks.bracket, poolMode: picks.poolMode, poolCapCents: null, budgetCents, kept,
    direction: resolved?.body.trim() || null, draft: { startDeck }, units: GUIDED_V2_UNITS, strategies: picks.strategies,
  }, models.draft, now);
  if (started.kind === "in_flight") return { ok: false, reason: "inFlight" };
  if (started.kind !== "started") return { ok: false, reason: started.kind };
  const handle: GuidedHandle = { runId: started.runId, callId: started.callId };
  const stage = deps.stage ?? setGuidedStage;

  const run = async (): Promise<V2Report> => {
    const billed: Billed[] = [];
    const report: V2Report = { checked: null, applied: [], billed, failed: null, poolSize: 0 };
    const fail = async (errorClass: string) => {
      report.failed = errorClass;
      await finishGuided(handle, { status: "failed", errorClass: errorClass === "upstream_rejected" ? "upstream_busy" : errorClass }, billed, new Date()).catch((error) => {
        reportSurvived("guided.settle", error);
        return false;
      });
      return report;
    };
    try {
      pool = await loadDraftPool(userId, deckId, deck, { bracket: within, strategyBracket: picks.bracket, mode: picks.poolMode, chips, themeTypes, store, pinned, strategies: picks.strategies, onStrategyOut: (out) => { strategyOut = out; }, budgetCents, poolMax: models.trim?.poolMax, pullDecks: picks.pullDeckIds ?? [], ...(budgetCents !== null ? { cardCapCents: budgetCardCap(budgetCents) } : {}) });
      report.poolSize = pool.length;
      // Nothing to draft from: failed before any call, so nothing is billed and the run's credits come back (a failed run is
      // refunded, `finishGuided`), so a retry on the same picks costs nothing. The pool reads the EDHREC index and the player's
      // own cards in the commander's colours, so an empty one is a commander with neither.
      if (pool.length === 0) return await fail("no_pool");
      // The commander read is a help, never a gate: any way it fails, the draft goes on without it.
      await stage(handle, "reading", { candidates: pool.length, spare: pool.filter((p) => p.source === "spare").length, ...(led ? { strategyCards: ledIn(pool.filter((p) => p.keep)) } : {}) });
      let read: CommanderRead | null = null;
      try {
        // Cached per commander: the Strategy step usually read it already, so this is a row read, not a call.
        const got = await cachedCommanderRead(commanders, readOffered, deps.readCall ?? liveReadCall(), READ_MODEL, deps.readCache);
        if (got?.billed) billed.push(got.billed);
        read = got?.read ?? null;
      } catch (err) {
        reportSurvived("guided.commander-read-run", err);
        const failedBilled = (err as { billed?: Billed | null }).billed;
        if (failedBilled) billed.push(failedBilled);
        console.warn("guided v2 commander read failed; the draft goes on without it", err);
      }
      // The themes the player kept steer the draft: a read theme they removed is not asked for, an offer they added is.
      // A retry sends the pick alone: one the commander's own themes answered leads the read's.
      const sent = picks.themes ?? (asked.some((a) => a.key === pick.key) ? [pick, ...(read?.themes ?? [])] : undefined);
      const themes = planned ? [{ label: planned.name, key: null }] : runThemes(sent, read, offered, { key: pick.key, label: pick.label });
      // With no read the kept themes still reach the draft: they are the player's, not the read's.
      // A whole-deck strategy leaves the read's themes out of the draft and out of what the second look counts; its notes stay.
      if (planned) read = read && { ...read, themes: [] };
      else if (read || Array.isArray(sent)) read = steerRead(read ?? { themes: [], notes: [] }, themes);
      report.read = read;
      await stage(handle, "drafting", { themes: themes.map((t) => t.label) });
      const combosOf = deps.combosOf ?? liveCombos;
      // At High-Power a two-card combo is one way into the bracket: the draft sees the ones the pool can build, so it names one
      // code can check. A failed read leaves the other routes.
      let poolCombos: string[][] = [];
      if (within === 4) {
        try {
          poolCombos = (await combosOf(pool.filter((c) => !c.land).map((c) => c.oracleId), deck.commanderIds)).map((c) => [...c]);
        } catch (err) {
          reportSurvived("guided.pool-combos", err);
          console.warn("guided v2 pool combo read failed; the draft goes on without combos", err);
        }
      }
      // A combo with a ROUTE-ONLY piece (an over-cap game changer or extra-turn card) is code's route alone, so the draft is not shown
      // it. A combo piece past the cap that is neither is out of the pool, so no combo route reaches past the cap through it.
      const routeOnly = new Set(pool.filter((c) => c.overCap).map((c) => c.oracleId));
      const draftOut = await (deps.draftCall ?? liveDraftCall(models.draft, models.trim?.draftEffort))(promptFor(read, poolCombos.filter((c) => !c.some((id) => routeOnly.has(id)))));
      if (draftOut.usage) billed.push({ model: models.draft, usage: draftOut.usage, step: "draft", effort: models.trim?.draftEffort ?? null });
      if (!draftOut.ok) return await fail(draftOut.errorClass);
      const checkOpts = { body, bracket: within, mode: picks.poolMode, budgetCents, landReserveCents: 0, chips, uncast: read?.uncast === true, freeKinds: read?.freeKinds ?? [] };
      let checked = checkDraft(draftOut.value, pool, checkOpts);
      let calls: 1 | 2 = 1;
      await stage(handle, "checking", { cards: checked.picks.filter((p) => !p.land).length });
      const byPoolId = new Map(pool.map((p) => [p.oracleId, p]));

      const preCritic = new Set(checked.picks.map((p) => p.oracleId));
      if (models.critic) {
        // The critic is polish on a paid draft: any way it fails, the checked draft stands as it was.
        try {
          const short = readShortfalls(read, checked.picks.filter((p) => !p.land).map((p) => ({ ...byPoolId.get(p.oracleId)!, role: p.role })));
          const numbered = criticNumbering(checked, pool, short.length ? (c) => short.some((t) => t.test(c)) : undefined);
          const criticOut = await (deps.criticCall ?? liveCriticCall(models.critic))(buildCriticPrompt({ commanders, strategy: `${pick.label}. ${pick.blurb}${beside ? ` Beside it: ${beside.name}. ${strategyBlurb(beside)}` : ""}`, checked, numbered, short }));
          if (criticOut.usage) billed.push({ model: models.critic, usage: criticOut.usage, step: "critic", effort: null });
          calls = 2;
          if (criticOut.ok) {
            const taken = takeCritic(criticOut.value, checked, numbered, pool, (reply) => checkDraft(reply, pool, checkOpts));
            report.applied = taken.applied;
            checked = taken.checked;
          }
        } catch (err) {
          reportSurvived("guided.critic", err);
          console.warn("guided v2 critic failed; the draft stands", err);
        }
      }

      // Protection the read asks for and the critic left short: code adds it before the combo check (so a card it adds is checked
      // like any other) and the bracket route (which keeps the picks it finds).
      const guard = protectionAdds(read, checked, pool, { mode: picks.poolMode, banned: new Set() });
      if (guard.length > 0) {
        const removed = new Set([...preCritic].filter((id) => !checked.picks.some((p) => p.oracleId === id)));
        checked = checkDraft(withReach(checked, draftOut.value, pool, guard, removed), pool, checkOpts);
        report.protectionAdded = guard.length;
      }

      // Below bracket 4 a deck holds no two-card combo (Hugh, 2026-12-20, the bracket rules): for each one the deck assembles,
      // the lower-ranked piece that is not a commander (nor a Keep card) comes out and the ranked list fills its slot, a few rounds over.
      const banned = new Set<string>();
      // The combos the check broke up, for the wait (one piece taken out can break several).
      let combosBroken = 0;
      if (within < 4) {
        try {
          for (let round = 0; round < COMBO_ROUNDS; round++) {
            const combos = await combosOf(checked.picks.map((p) => p.oracleId), deck.commanderIds);
            // The bracket outranks a named win condition (D5); only a commander or a card the player kept by name stays.
            // A strategy's card comes out only from a combo nothing else can break.
            const order = checked.picks.map((p) => p.oracleId);
            const loose = (id: string) => !deck.commanderIds.includes(id) && !byPoolId.get(id)?.keep;
            const planned = (id: string) => !deck.commanderIds.includes(id) && byPoolId.get(id)?.strategy === true;
            const fresh = [...piecesToBan(combos, order, loose), ...piecesToBan(combos.filter((c) => !c.some(loose)), order, planned)]
              .filter((id) => !banned.has(id));
            if (fresh.length === 0) break;
            for (const id of fresh) banned.add(id);
            combosBroken += combos.filter((c) => c.some((id) => fresh.includes(id))).length;
            // The last round lists no spares, so its freed slots cannot bring in a piece of a combo no one checked.
            const removed = new Set([...preCritic].filter((id) => !checked.picks.some((p) => p.oracleId === id)));
            checked = checkDraft(rankedReply(checked, draftOut.value, pool, { removed, spares: round < COMBO_ROUNDS - 1 }), pool, { ...checkOpts, banned });
          }
          report.combosBroken = banned.size;
        } catch (err) {
          reportSurvived("guided.combo-check", err);
          console.warn("guided v2 combo check failed; the deck stands", err);
        }
      }
      // The bracket is a target as well as a ceiling (Hugh, 2026-12-22: "if I pick Bracket 4, I expect bracket 4"), read by the
      // analysis's arithmetic (`reach.ts`) over the commanders and the picks. Short of it, code takes the first route the pool and
      // the budget allow that stays inside the bracket (a Clash game changer completing a combo would overshoot); what still misses
      // is the player's own limit (only their cards, the budget, their words), stored for Ready, or code's miss, logged.
      let reach: ReachFacts | null = null;
      const reachFlags = (ids: readonly string[]) => (deps.reachFlags ?? loadReachFlags)(ids);
      let flagsOf = new Map<string, ReachFlags>();
      // The deck's last combo read, kept so the names Ready shows come from the same read as the count.
      let lastCombos: (readonly string[])[] = [];
      const countsOf = async (ids: readonly string[]) => {
        lastCombos = await combosOf(ids, deck.commanderIds);
        return reachCounts([...deck.commanderIds, ...ids].flatMap((id) => byPoolId.get(id) ?? flagsOf.get(id) ?? []), lastCombos.length);
      };
      if (within === 3 || within === 4) {
        const target = within;
        try {
          flagsOf = await reachFlags(deck.commanderIds);
          let counts = await countsOf(checked.picks.map((p) => p.oracleId));
          // Whether a route failed on something the player set (the budget left it out) rather than on code's own rules.
          let budgetRefused = false;
          let overshot = false;
          if (!reaches(target, counts)) {
            const held = new Set([...checked.picks.map((p) => p.oracleId), ...deck.commanderIds]);
            const spare = pool.filter((c) => !c.land && !held.has(c.oracleId) && !banned.has(c.oracleId));
            // As in the combo rounds: a slot the route frees stays empty (the free top-up fills it), never a card the critic took out.
            const removed = new Set([...preCritic].filter((id) => !checked.picks.some((p) => p.oracleId === id)));
            // A route the budget cannot pay for, even with the slots it frees, is not tried: it would only spend a try.
            const room = budgetCents === null ? Infinity : budgetCents - checked.spentCents;
            const freed = checked.picks.filter((p) => !p.land && !p.protected).map((p) => p.cents).reverse();
            const centsOf = new Map(pool.map((c) => [c.oracleId, c.cents]));
            const affordable = (r: ReachRoute) =>
              r.add.reduce((n, id) => n + (centsOf.get(id) ?? 0), 0) <= room + freed.slice(0, r.add.length).reduce((n, c) => n + c, 0);
            const routes = reachRoutes({ target, counts, spare, poolCombos, held });
            budgetRefused = routes.some((r) => !affordable(r));
            for (const route of routes.filter(affordable).slice(0, REACH_ROUTES_TRIED)) {
              const next = checkDraft(withReach(checked, draftOut.value, pool, route.add, removed), pool, { ...checkOpts, banned, overCapOk: new Set(route.add) });
              const nextCounts = await countsOf(next.picks.map((p) => p.oracleId));
              if (lands(target, nextCounts)) {
                checked = next;
                counts = nextCounts;
                report.reachAdded = route;
                break;
              }
              if (reaches(target, nextCounts)) overshot = true;
              else if (budgetCents !== null) budgetRefused = true;
            }
            // A critic swap whose card a route pushed out is no longer the deck's.
            const names = new Set(checked.picks.map((p) => p.name));
            report.applied = report.applied.filter((a) => names.has(a.in));
          }
          const reached = reaches(target, counts);
          // Their words explain a miss when "only these sets" narrowed the pool, or when the cards they ruled out would,
          // added to the deck, have reached the bracket. A failed read of those cards leaves the miss unexplained.
          const avoided = chips.flatMap((c) => (c.hard && c.rule.kind === "avoid" ? [c.rule.oracleId] : []));
          const ruledOut = async () => {
            if (avoided.length === 0) return false;
            try {
              const flags = [...(await reachFlags(avoided)).values()].filter((f) => target === 4 || !f.fastMana);
              return reaches(target, { ...counts,
                gameChangers: counts.gameChangers + flags.filter((f) => f.gameChanger).length,
                fastMana: counts.fastMana + flags.filter((f) => f.fastMana).length,
                extraTurns: counts.extraTurns + flags.filter((f) => f.extraTurn === true).length });
            } catch (err) {
              reportSurvived("guided.ruled-out-cards", err);
              console.warn("guided v2 could not read the cards their words ruled out", err);
              return false;
            }
          };
          const wordsRuled = !reached && (chips.some((c) => c.hard && c.rule.kind === "sets") || await ruledOut());
          // Only a limit the player set explains a miss; a route refused for overshooting is code's own (logged below).
          const heldBy: ReachHeldBy = reached || overshot ? null
            : picks.poolMode === "owned" ? "owned"
            : picks.poolMode === "cap" ? "cap"
            : budgetRefused ? "budget"
            : wordsRuled ? "words"
            : null;
          if (!reached && heldBy === null) console.warn("guided v2 missed its bracket with no limit of the player's", { target, counts });
          reach = { target, reached, heldBy };
        } catch (err) {
          reportSurvived("guided.bracket-reach", err);
          console.warn("guided v2 bracket reach failed; the deck stands", err);
        }
      }
      report.reach = reach;
      report.checked = checked;
      await stage(handle, "lands", { swaps: report.applied.length, ...(within < 4 ? { combosBroken } : {}), ...(led ? { strategyHeld: ledIn(checked.picks) } : {}) });

      // The mana base is code over a catalog read; if that read fails, the draft goes in without it and the fill's own lands
      // stay (a short draft leaves the fill's cards it does not replace, `draft.ts`), rather than losing the paid draft.
      let mana: { rows: { oracleId: string; quantity: number }[]; spentCents: number } = { rows: [], spentCents: 0 };
      let manaBuilt = false;
      const basicNames = new Set<string>();
      try {
        const taken = new Set(checked.picks.map((p) => p.oracleId));
        const basics: Basic[] = (await loadCatalogBasics()).flatMap((b) => (BASIC_COLOR[b.name] ? [{ oracleId: b.oracleId, name: b.name, color: BASIC_COLOR[b.name] }] : []));
        for (const b of basics) basicNames.add(b.oracleId);
        const byId = new Map(pool.map((p) => [p.oracleId, p]));
        mana = planManaBase({
          landsToAdd: checked.landsToAdd,
          draftedLands: checked.picks.filter((p) => p.land).length,
          lands: pool.filter((p) => p.land && !p.overCap && !taken.has(p.oracleId) && !banned.has(p.oracleId)),
          costs: [...commanders.map((c) => c.manaCost), ...checked.picks.map((p) => byId.get(p.oracleId)?.manaCost ?? null)],
          identity: [...new Set(commanders.flatMap((c) => c.colorIdentity))],
          basics,
          budgetLeftCents: budgetCents === null ? null : budgetCents - checked.spentCents,
        });
        manaBuilt = true;
      } catch (err) {
        reportSurvived("guided.mana-base", err);
        console.warn("guided v2 mana base failed; the fill's lands stay", err);
      }
      const sourceOf = new Map(pool.map((p) => [p.oracleId, p.source]));
      const isBuy = (id: string) => sourceOf.get(id) === "buy" || sourceOf.get(id) === "held";
      const drafted: DraftCard[] = [
        ...checked.picks.map((p): DraftCard => ({ oracleId: p.oracleId, quantity: 1, land: p.land, role: p.role, reason: p.reason || null, ...(isBuy(p.oracleId) ? { buy: true } : {}) })),
        ...mana.rows.map((r): DraftCard => ({ oracleId: r.oracleId, quantity: r.quantity, land: true, role: "land", reason: null })),
      ];
      // Without a mana base the gap is the fill's lands, which must stay: only a built deck is topped up with free spells.
      const stillShort = readShortfalls(read, checked.picks.filter((p) => !p.land).map((p) => ({ ...byPoolId.get(p.oracleId)!, role: p.role })));
      const fillsShort = (c: DraftPoolCard) => stillShort.some((t) => t.test({ ...c, role: null }));
      let draft = manaBuilt ? topUpFree(drafted, body, pool, startDeck.filter((r) => pinned.has(r.oracleId)), banned, stillShort.length ? fillsShort : undefined, stillShort.reduce((n, t) => n + Math.max(0, t.target - t.have), 0)) : drafted;
      // Code's own adds (the mana base's nonbasics, the free top-up) were never in the combo check: one more look, and a combo
      // they complete loses the piece code added, a land's slot going to a basic.
      if (within < 4 && manaBuilt) {
        try {
          const picked = new Set(checked.picks.map((p) => p.oracleId));
          const combos = await combosOf(draft.map((d) => d.oracleId), deck.commanderIds);
          draft = dropCodeAdded(draft, combos, picked, new Set(deck.commanderIds));
        } catch (err) {
          reportSurvived("guided.final-combos", err);
          console.warn("guided v2 final combo check failed; the deck stands", err);
        }
      }
      // Without a mana base the fill's lands stay and the body holds only the drafted ones: no land count is said, and no facts
      // are stored (Ready then draws without What we weighed), rather than a count the deck does not have.
      await stage(handle, "saving", manaBuilt ? { lands: draft.filter((d) => d.land).reduce((n, d) => n + d.quantity, 0) } : {});
      // At bracket 4 a combo may stay, and Ready says when the deck holds one: one more read, a help like the rest.
      let combos = false;
      if (within >= 4) {
        try {
          combos = (await combosOf(draft.map((d) => d.oracleId), deck.commanderIds)).length > 0;
        } catch (err) {
          reportSurvived("guided.combo-said", err);
        }
      }
      // The finished deck is read once more, the mana base's lands and the free top-up included, so the stored reach is the deck's.
      if (reach && manaBuilt) {
        try {
          const ids = draft.map((d) => d.oracleId);
          const outside = ids.filter((id) => !byPoolId.has(id) && !flagsOf.has(id));
          if (outside.length) flagsOf = new Map([...flagsOf, ...(await reachFlags(outside))]);
          // Inside the bracket as well as up to it: a land or a top-up card that takes the deck past the target is not a reach.
          const final = await countsOf(ids);
          const target = reach.target as 3 | 4;
          const reached = lands(target, final);
          const plays = playsAs(final);
          if (reaches(target, final) && !reached) console.warn("guided v2 code's own adds took the deck past its bracket", { target, final });
          // What Ready shows: the bracket the deck reads as, and its extra-turn cards, fast mana and combos by name.
          const nameOf = new Map([
            ...pool.map((c) => [c.oracleId, c.name] as const), ...commanders.map((c) => [c.oracleId, c.name] as const),
            ...[...flagsOf].map(([id, f]) => [id, f.name] as const),
          ]);
          const marked = (has: (f: { gameChanger: boolean; fastMana: boolean; extraTurn?: boolean }) => boolean) =>
            [...deck.commanderIds, ...ids].filter((id) => { const f = byPoolId.get(id) ?? flagsOf.get(id); return f ? has(f) : false; }).map((id) => nameOf.get(id) ?? "a card");
          reach = {
            // Past the bracket is code's own doing, never the player's limit.
            ...reach, reached, heldBy: reached || plays > target ? null : reach.heldBy, plays,
            gameChangers: marked((f) => f.gameChanger), extraTurns: marked((f) => f.extraTurn === true), fastMana: marked((f) => f.fastMana),
            comboCards: lastCombos.map((c) => c.map((id) => nameOf.get(id) ?? "a card")),
          };
          if (beyond) {
            // Past High-Power is where the strategy takes it: only its own cards can, so a deck without them says a limit left them out.
            const landDenial = ids.flatMap((id) => (byPoolId.get(id)?.landDenial ? [nameOf.get(id) ?? "a card"] : []));
            const past = landDenial.length > 0 || violatesHighPower(final);
            reach = { ...reach, target: 5, reached: past, heldBy: past ? null : picks.poolMode, plays: past ? 5 : plays, landDenial };
          }
          report.reach = reach;
        } catch (err) {
          reportSurvived("guided.final-bracket", err);
          console.warn("guided v2 final bracket read failed; the earlier read stands", err);
        }
      }
      const basicIds = new Set(mana.rows.filter((r) => basicNames.has(r.oracleId)).map((r) => r.oracleId));
      const inDeckNow = new Set([...deck.commanderIds, ...pinned, ...draft.map((d) => d.oracleId)]);
      const missing = Object.fromEntries((picks.strategies ?? []).flatMap((s) => s.cards.map((c) => c.oracleId)).filter((id) => !inDeckNow.has(id)).flatMap((id) => {
        const why = strategyOut.get(id) ?? (banned.has(id) ? "bracket" : null);
        return why ? [[id, why] as const] : [];
      }));
      const facts = !manaBuilt ? null : draftFacts({ checked, draft, pool, basicIds, read, bracket: within, chips, criticSwaps: report.applied.length, combos, reach, pullDecks: picks.pullDeckIds ?? [], strategyOut: missing });
      const written = await finishGuided(handle, {
        status: "done", pairs: [], drops: [], buyTotalCents: checked.spentCents + mana.spentCents, bracketBefore: null, bracketAfter: null,
        calls, refunded: false, plan: checked.plan, draft, facts, themes,
      }, billed, new Date());
      if (written) revalidateClaims(deckId, userId);
      return report;
    } catch (err) {
      reportSurvived("guided.run", err);
      console.warn("guided v2 run failed", err);
      return await fail("upstream_busy");
    }
  };
  return { ok: true, handle, run };
}
