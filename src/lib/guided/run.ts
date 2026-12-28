import { revalidateClaims } from "../decks/revalidate-claims";
import { pullDeckIds } from "./pull-deck-ids";
import { callModel } from "../model/client";
import type { Billed } from "../model/allowance";
import { UPGRADE_INPUT_CEILING_TOKENS, UPGRADE_MODEL } from "../precons/upgrade/constants";
import { runUpgrade, type UpgradeCallModel } from "../precons/upgrade/engine";
import { holdBracket, isBracketTarget, shortfall, type BracketTarget } from "../precons/upgrade/hold";
import { buildUpgradePrompt, guidedReplySchema, type UpgradeInput } from "../precons/upgrade/prompt";
import {
  bracketOf, bracketsOf, lineBrackets, lineBracketsOrNone, partnersOrBare, type BracketList,
} from "../precons/upgrade/run";
import { readSwapPartners } from "../precons/upgrade/swap-partners";
import type { StoredPair } from "../precons/upgrade/validate";
import { BUDGET_MAX_CENTS, BUDGET_MIN_CENTS, POOL_MODES, type PoolMode } from "./constants";
import { commanderThemes, guidedStrategies, loadGuidedDeck, loadGuidedPool } from "./inputs";
import { noteCallAllowed, noteThemes, type NoteThemes } from "./note-model";
import { creatureTypesNamed, isOfTypes, NOTE_TYPES_MAX, THEME_HOLD_MAX } from "./note-themes";
import { CREATURE_TYPES } from "../strategy/creature-types.generated";
import { readWords, wordsKey } from "../words/read";
import { WORDS_CHIPS_MAX, type WordsChip, type WordsRead } from "../words/rules";
import { plainText, tagCount } from "../decks/notes-body";
import { resolveTaggedText } from "../cards/tagged-text";
import { READ_TAGS_MAX, READ_WORDS_MAX_CHARS, READ_WORDS_URL_MAX, wordsLength } from "../intake/limits";
import { readerStoreForPage } from "../stores/preference";
import { finishGuided, guidedStartBlocked, reapGuided, startGuided, type GuidedHandle } from "./store";
import type { ReadyTheme } from "./ready-v2";
import { guidedV2Enabled } from "./v2/flag";
import { markGuidedIntroSeen } from "./intro-seen";
import { bracketForRun, strategiesForRun } from "../commander-strategies/build";
import { PLAN_KEY } from "../commander-strategies/plan";
import type { RunStrategy } from "../commander-strategies/types";
import { reportSurvived } from "../sentry/survived";

/**
 * Guided build's run: Upgrade this precon's engine over the new deck's free fill (READINESS G2). SERVER-ONLY. The actions
 * (`actions.ts`, `createDeck`) re-apply the switch and the session, then call `beginGuided`. The credits are reserved with the
 * pending row before any model call (`startGuided`); the run itself is `handle.run()`, which the caller runs in `after()`, so the
 * response is not held for the model. The one player-typed field is the optional `direction` (the "In your own words" box): it is
 * length- and tag-checked here, resolved to catalog names, and reaches the prompt only through `playerText` (`prompt.ts`). Every
 * other field is a catalog name or a bounded number.
 */

/** The player's picks, as the client sends them: untrusted until `beginGuided` has checked each. */
export type GuidedPicks = {
  strategyKey: string;
  bracket: number;
  poolMode: string;
  /** Total budget in cents, for the `budget` mode only. */
  budgetCents: number | null;
  /** Oracle ids the player kept (G5). */
  kept: readonly string[];
  /** What the player typed about the deck they want, card tags in the `[[id|name]]` wire form. Absent or blank means none. */
  direction?: string | null;
  /**
   * Decision 9: the read-back of `direction` the sheet showed, and the chips the player removed. Untrusted: used only when its key
   * matches the words sent, and then only for the catalog creature types its theme chips name (`wordsThemeTypes`).
   */
  words?: { read: WordsRead; removed: readonly string[] } | null;
  /** Guided v2 (addendum-ready-trust S1): the themes the player kept from the commander read, lead first (the lead is `strategyKey`
   *  when it has a key). Absent: the shipped single pick. */
  themes?: readonly ReadyTheme[] | null;
  /** Guided v2: the decks selected under Take cards from your decks? (Hugh, 2026-12-22). Untrusted: kept to well-formed ids (`pullDeckIds`). */
  pullDeckIds?: readonly string[] | null;
  /** Guided v2: the commander strategies picked on the Strategy step, by id: a whole deck, an addition, or both. Untrusted: `strategiesForRun`
   *  finds each for this commander, and one that isn't found refuses the start. */
  strategies?: readonly string[] | null;
};

/** A deck holds 99 cards: more kept ids than that is not a deck's list. */
const KEPT_MAX = 99;
export { BUDGET_MAX_CENTS, BUDGET_MIN_CENTS };
const isPoolMode = (v: unknown): v is PoolMode => POOL_MODES.some((m) => m === v);

export type GuidedBegin =
  | { ok: true; handle: GuidedHandle; run: () => Promise<void> }
  | { ok: false; reason: "notFound" | "notOffered" | "noPool" | "tooBig" | "current" | "inFlight" | "allowance" | "ownerShare" | "paused" };

/** `notes` reads the note's creature types: the model call with the lookup as its fallback (`note-model.ts`). */
export type GuidedDeps = { call: UpgradeCallModel; now: () => Date; env: NodeJS.ProcessEnv; notes: (userId: string, note: string, env: NodeJS.ProcessEnv, now: Date) => Promise<NoteThemes> };

const liveNotes: GuidedDeps["notes"] = async (userId, note, env, now) => noteThemes(note, { allowed: await noteCallAllowed(userId, env, now) });

const CREATURE_TYPE_SET = new Set<string>(CREATURE_TYPES);

/**
 * The creature types the sheet's read-back names for these words, when the read is theirs (its key matches) and well formed:
 * the theme chips the player left on (catalog types only), joined by the types the typed words name in the catalog lookup
 * (a theme chip carries one type, and the read caps its chips), less the types of theme chips the player removed, at most
 * `NOTE_TYPES_MAX`. Null when there is no usable read, or the read holds no theme chip at all: the run then reads the words
 * itself (the note call). The key binds a read to its words but does not prove the app made it: a forged one can only name
 * catalog types, as typing them would, and only skips the free-to-the-player note call.
 */
/** A read holds at most `WORDS_CHIPS_MAX` drawn chips, and as many pull chips after them (`resolveReading`). */
function overCap(chips: readonly unknown[]): boolean {
  const pulls = chips.filter((c) => (c as { rule?: { kind?: unknown } } | null)?.rule?.kind === "pull").length;
  return pulls > WORDS_CHIPS_MAX || chips.length - pulls > WORDS_CHIPS_MAX;
}

export function wordsThemeTypes(words: unknown, direction: string): string[] | null {
  if (typeof words !== "object" || words === null) return null;
  const { read, removed } = words as { read?: unknown; removed?: unknown };
  if (typeof read !== "object" || read === null || !Array.isArray(removed) || removed.length > WORDS_CHIPS_MAX || !removed.every((r) => typeof r === "string")) return null;
  const { wordsKey: key, chips } = read as { wordsKey?: unknown; chips?: unknown };
  if (typeof key !== "string" || key !== wordsKey(direction) || !Array.isArray(chips) || overCap(chips)) return null;
  const off = new Set<string>(removed);
  const themes = chips.flatMap((c: unknown) => {
    const chip = c as { id?: unknown; rule?: { kind?: unknown; type?: unknown } } | null;
    if (!chip || typeof chip.id !== "string" || chip.rule?.kind !== "theme") return [];
    const type = typeof chip.rule.type === "string" && CREATURE_TYPE_SET.has(chip.rule.type) ? chip.rule.type : null;
    return [{ type, on: !off.has(chip.id) }];
  });
  if (themes.length === 0) return null;
  const dropped = new Set(themes.flatMap((t) => (!t.on && t.type ? [t.type] : [])));
  const kept = themes.flatMap((t) => (t.on && t.type ? [t.type] : []));
  const typed = creatureTypesNamed(direction).filter((t) => !dropped.has(t));
  return [...new Set([...kept, ...typed])].slice(0, NOTE_TYPES_MAX);
}

const liveCall: UpgradeCallModel = (req) =>
  callModel({ model: UPGRADE_MODEL, system: req.system, user: req.user, maxTokens: req.maxTokens, schema: guidedReplySchema, deadlineMs: req.deadlineMs });

export async function beginGuided(userId: string, deckId: string, picks: GuidedPicks, env: NodeJS.ProcessEnv, deps?: Partial<GuidedDeps> & { v2?: GuidedV2Start }): Promise<GuidedBegin> {
  // A wire argument whatever its type says: a crafted shape is refused, never thrown on, and the kept list is bounded.
  if (typeof picks !== "object" || picks === null || typeof picks.strategyKey !== "string" || !Array.isArray(picks.kept) || picks.kept.length > KEPT_MAX || !picks.kept.every((k) => typeof k === "string")) return { ok: false, reason: "notOffered" };
  // The words, when sent: a string within Help me choose's caps, else refused. The cheap shape and length checks run before any read; the length is checked again after tag resolution, which needs the catalog.
  const rawWords = picks.direction ?? "";
  if (typeof rawWords !== "string" || rawWords.length > READ_WORDS_URL_MAX || wordsLength(plainText(rawWords)) > READ_WORDS_MAX_CHARS || tagCount(rawWords) > READ_TAGS_MAX) return { ok: false, reason: "notOffered" };
  // Guided build v2 (the reader's switch): the run drafts the deck. The picks were checked above for shape; the v2 run checks the rest.
  if (guidedV2Enabled(env)) return (deps?.v2 ?? beginV2)(userId, deckId, picks, rawWords, env, deps?.now?.() ?? new Date());
  const call = deps?.call ?? liveCall;
  const now = deps?.now?.() ?? new Date();
  await reapGuided(userId, deckId, now);
  const deck = await loadGuidedDeck(userId, deckId);
  if (!deck) return { ok: false, reason: "notFound" };
  const strategies = await guidedStrategies(userId, deck.commanderIds, deck.lines);
  const pick = strategies.find((s) => s.key === picks.strategyKey);
  if (!pick || !isBracketTarget(picks.bracket) || !isPoolMode(picks.poolMode)) return { ok: false, reason: "notOffered" };
  const bracket: BracketTarget = picks.bracket;
  const budgetCents = picks.poolMode === "budget" ? picks.budgetCents : null;
  if (picks.poolMode === "budget" && (!Number.isInteger(budgetCents) || budgetCents! < BUDGET_MIN_CENTS || budgetCents! > BUDGET_MAX_CENTS)) return { ok: false, reason: "notOffered" };
  // Kept cards are cards of this deck: anything else is dropped, never trusted. A commander is never cut, so it needs no keeping.
  const inDeck = new Set(deck.lines.filter((l) => !l.isCommander).map((l) => l.oracleId));
  const kept = [...new Set(picks.kept)].filter((id) => inDeck.has(id));
  const list: BracketList = { commanderIds: deck.commanderIds, cards: deck.lines.map((l) => ({ oracleId: l.oracleId, quantity: l.quantity, isCommander: l.isCommander })) };
  // "Before" is the free fill as placed; a pick below it is not offered, as Upgrade's.
  const bracketBefore = await bracketOf(list, []);
  if (bracketBefore !== null && bracket < bracketBefore) return { ok: false, reason: "notOffered" };
  // A tag the catalog no longer resolves (or a banned card) degrades to plain words; a blank box is no direction at all.
  const resolved = rawWords.trim() === "" ? null : await resolveTaggedText(rawWords, { commanderLegalOnly: true });
  if (resolved && wordsLength(resolved.text) > READ_WORDS_MAX_CHARS) return { ok: false, reason: "notOffered" };
  // One value per side, trimmed alike: the prompt gets the names, the row keeps the tags for a retry to re-show.
  const direction = resolved && resolved.text.trim() !== "" ? { text: resolved.text.trim(), body: resolved.body.trim() } : null;

  // A run already pending or current on the deck refuses the start below; ask first so that press makes no paid note call.
  const blocked = direction ? await guidedStartBlocked(userId, deckId) : null;
  if (blocked) return { ok: false, reason: blocked === "in_flight" ? "inFlight" : "current" };

  // The creature types the note asks for: a small model reads them, the catalog lookup stands in when it cannot. Those cards are never cut and the pool carries cards of the type.
  // The sheet's read of these same words named their themes (decision 9): no second call. With no usable read, or no theme chip in it, the run reads them itself.
  const fromRead = direction ? wordsThemeTypes(picks.words, rawWords) : null;
  const named = direction && fromRead === null ? await (deps?.notes ?? liveNotes)(userId, rawWords, env, now) : null;
  const themeTypes = fromRead ?? named?.types ?? [];
  const { deck: made, pool } = await loadGuidedPool(userId, deckId, deck, bracket, picks.poolMode, await readerStoreForPage(userId), themeTypes);
  // A pool-less run would pay for calls that can only come back empty.
  if (pool.entries.length === 0) return { ok: false, reason: "noPool" };

  // The theme's deck cards are held like kept ones (never cut) for this run; the stored `kept` stays the player's own picks.
  const themed = direction ? deck.lines.filter((l) => !l.isCommander && isOfTypes(l, themeTypes)).map((l) => l.oracleId).slice(0, THEME_HOLD_MAX) : [];
  const held = new Set([...kept, ...themed]);
  const keptNames = deck.lines.filter((l) => held.has(l.oracleId)).map((l) => l.name);
  const input: UpgradeInput = {
    deckName: deck.deckName, deck: made.prompt, pool: pool.prompt,
    strategy: { label: pick.label, blurb: pick.blurb, backingNames: pick.backing.map((b) => b.name) },
    otherThemes: strategies.filter((s) => s.key !== pick.key).map((s) => s.label),
    bracketBefore, bracketTarget: bracket, keptNames, budgetCents,
    direction: direction?.text ?? null, themeTypes, plan: true,
  };
  const prompt = buildUpgradePrompt(input);
  if (Math.ceil((prompt.system.length + prompt.user.length) / 3) > UPGRADE_INPUT_CEILING_TOKENS) return { ok: false, reason: "tooBig" };

  const started = await startGuided(userId, deckId, {
    strategy: { key: pick.key, label: pick.label }, bracketTarget: bracket, poolMode: picks.poolMode,
    poolCapCents: picks.poolMode === "cap" ? pool.entries.reduce((m, e) => Math.max(m, e.cents ?? 0), 0) : null, budgetCents, kept, direction: direction?.body ?? null,
  }, UPGRADE_MODEL, now);
  if (started.kind === "in_flight") return { ok: false, reason: "inFlight" };
  if (started.kind !== "started") return { ok: false, reason: started.kind };
  const handle: GuidedHandle = { runId: started.runId, callId: started.callId };

  const run = async (): Promise<void> => {
    // The note call's usage rides under the run's reservation (`guided_build`'s third step): no credit of its own.
    const billed: Billed[] = named?.billed ? [named.billed] : [];
    const bill = () => (billed.length > 0 ? billed : undefined);
    const callBilled: UpgradeCallModel = async (req) => {
      const out = await call(req);
      if (out.usage) billed.push({ model: UPGRADE_MODEL, usage: out.usage, step: req.stage, effort: null });
      return out;
    };
    try {
      const report = await runUpgrade({
        input, deck: made.entries, pool: pool.entries, callModel: callBilled,
        hold: (pairs) => holdBracket(pairs, bracket, (applied) => bracketsOf(list, applied)),
        reach: async (pairs) => shortfall(bracket, await bracketsOf(list, pairs)),
        kept: held, budgetCents,
      });
      if (report.failed !== null && report.pairs.length === 0) {
        await finishGuided(handle, { status: "failed", errorClass: report.failed === "upstream_rejected" ? "upstream_busy" : report.failed }, bill(), new Date());
        return;
      }
      const [bracketAfter, partnered, lines] = await Promise.all([
        bracketOf(list, report.pairs), partnersOrBare(readSwapPartners, list, report.pairs), lineBracketsOrNone(lineBrackets, list, report.pairs),
      ]);
      const pairs = partnered.map((p): StoredPair => ({ ...p, ...lines.get(p.addId) }));
      const refunded = report.charge.outcome === "refunded";
      const written = await finishGuided(handle, {
        status: "done", pairs, drops: report.drops, buyTotalCents: report.buyTotalCents, bracketBefore, bracketAfter,
        calls: report.calls, refunded, errorClass: report.failed ?? undefined, plan: report.plan,
      }, bill(), new Date());
      // No Overview is written (Hugh, 2026-11-21): the player writes it with the Overview button once the list is the one they want.
      // The swaps landed after the start's revalidation: the deck and its lists are stale until this one.
      if (written) revalidateClaims(deckId, userId);
    } catch (err) {
      reportSurvived("guided.v1-run", err);
      await finishGuided(handle, { status: "failed", errorClass: "upstream_busy" }, bill(), new Date()).catch((error) => {
        reportSurvived("guided.v1-settle", error);
        return false;
      });
      console.warn("guided run failed", err);
    }
  };
  return { ok: true, handle, run };
}

/** How the create and the retry start a v2 run; the tests pass their own. */
export type GuidedV2Start = (userId: string, deckId: string, picks: GuidedPicks, words: string, env: NodeJS.ProcessEnv, now: Date) => Promise<GuidedBegin>;

/**
 * A v2 run from the sheet's picks. The words' chips are read again HERE, never taken from the client (`beginGuidedV2` trusts its
 * chips): the same read the sheet made, the player's removals then applied by chip id. A press with picks the run would refuse
 * (a bracket, pool or budget out of range, a strategy not offered) or one after a run already started is turned away before that
 * read, so it makes no call; one whose plain theme (`label:`) the cached commander read does not name, one short of credits, or two presses racing past that unlocked check, are refused only at the start,
 * after it (the read is free to the player and counted per day).
 * Past the read's own gate or daily count the words still go to the draft as text.
 */
export const beginV2: GuidedV2Start = async (userId, deckId, picks, words, env, now) => {
  // Unlimited is only ever a picked strategy's, checked once they are found below.
  if (!(isBracketTarget(picks.bracket) || (picks.bracket === 5 && picks.strategies)) || !isPoolMode(picks.poolMode)) return { ok: false, reason: "notOffered" };
  if (picks.poolMode === "budget" && (!Number.isInteger(picks.budgetCents) || picks.budgetCents! < BUDGET_MIN_CENTS || picks.budgetCents! > BUDGET_MAX_CENTS)) return { ok: false, reason: "notOffered" };
  // A dead pending run is reaped first, or it reads as in flight (`guidedStartBlocked`).
  await reapGuided(userId, deckId, now);
  const blocked = await guidedStartBlocked(userId, deckId);
  if (blocked) return { ok: false, reason: blocked === "in_flight" ? "inFlight" : "current" };
  let chips: WordsChip[] = [];
  let strategies: RunStrategy[] = [];
  const deck = words.trim() !== "" || picks.strategies ? await loadGuidedDeck(userId, deckId) : null;
  if (deck && picks.strategies) {
    const found = await strategiesForRun(userId, deck.commanderIds, picks.strategies, env, deckId);
    if (found === null) return { ok: false, reason: "notOffered" };
    strategies = found;
  }
  // A strategy that needs a bracket sets it (Hugh, 2026-12-26), whatever was sent.
  const set = await bracketForRun(strategies);
  const bracket = set ?? picks.bracket;
  if (set === null && !isBracketTarget(bracket)) return { ok: false, reason: "notOffered" };
  if (words.trim() !== "") {
    if (!deck) return { ok: false, reason: "notFound" };
    // A plain theme of the commander read (`label:`) is checked against the cached read at the start (`beginGuidedV2`).
    // A whole-deck strategy, checked above, is the pick itself.
    const known = (picks.strategyKey === PLAN_KEY && strategies.some((s) => s.kind === "build")) || picks.strategyKey.startsWith("label:")
      || (await guidedStrategies(userId, deck.commanderIds, deck.lines)).some((s) => s.key === picks.strategyKey)
      || (await commanderThemes(deck.commanderIds, deck.lines, [picks.strategyKey])).length > 0;
    if (!known) return { ok: false, reason: "notOffered" };
    // The deck's commander and its partner, as the sheet's read (`readWordsAction`), so the two reads see the same thing.
    const out = await readWords(userId, words, deck.commanderIds, { allowed: await noteCallAllowed(userId, env, now), now });
    if (out.billed) console.info(`[words-read] model=${out.billed.model} in=${out.billed.usage.inputTokens} out=${out.billed.usage.outputTokens}`);
    // A pull chip only preselects its deck on the sheet: the box (`pullDeckIds`) alone prices the pool, so Ready never names it.
    if (out.ok) chips = withoutRemoved(out.read.chips, picks.words).filter((c) => c.rule.kind !== "pull");
  }
  // Loaded on use: the v2 run carries its own model calls and catalog reads, which a v1 run never needs.
  const { beginGuidedV2 } = await import("./v2/run");
  const begun = await beginGuidedV2(userId, deckId, {
    strategyKey: picks.strategyKey, bracket: bracket as 2 | 3 | 4 | 5, poolMode: picks.poolMode,
    budgetCents: picks.poolMode === "budget" ? picks.budgetCents : null, kept: picks.kept, direction: words.trim() === "" ? null : words, themes: picks.themes,
    pullDeckIds: pullDeckIds(picks.pullDeckIds), strategies,
  }, chips, env, { now: () => now });
  if (!begun.ok) return begun;
  // H4: the first drafted build folds How it works for good. The pool loads inside the run, so the mark waits for it: a run that
  // found nothing to draft from leaves the intro open. A failed write only leaves it open one visit more.
  return {
    ok: true, handle: begun.handle,
    run: async () => {
      const report = await begun.run();
      if (report.poolSize > 0) await markGuidedIntroSeen(userId).catch((error) => {
        reportSurvived("guided.intro-mark", error);
        return false;
      });
    },
  };
};

/**
 * The server's chips less the ones the player removed on the sheet. A removal names a chip of the sheet's read by id; this read is
 * a fresh one, so a chip it phrased a little differently is matched by its label too. Only removals are taken from the client:
 * nothing it sends can add a chip.
 */
export function withoutRemoved(chips: readonly WordsChip[], words: unknown): WordsChip[] {
  if (typeof words !== "object" || words === null) return [...chips];
  const { read, removed } = words as { read?: { chips?: unknown }; removed?: unknown };
  const ids = new Set(Array.isArray(removed) ? removed.filter((r): r is string => typeof r === "string").slice(0, WORDS_CHIPS_MAX) : []);
  const sentChips = Array.isArray(read?.chips) ? read.chips.slice(0, WORDS_CHIPS_MAX) : [];
  const labels = new Set(sentChips.flatMap((c: unknown) => {
    const chip = c as { id?: unknown; label?: unknown } | null;
    return chip && typeof chip.id === "string" && ids.has(chip.id) && typeof chip.label === "string" ? [chip.label.trim().toLowerCase()] : [];
  }));
  return chips.filter((c) => !ids.has(c.id) && !labels.has(c.label.trim().toLowerCase()));
}
