"use server";

import type { PullDeck } from "../../lib/guided/pull-deck-ids";
import { loadPullDecks } from "../../lib/guided/v2/pull-decks";
import { after } from "next/server";

import { requireUserId } from "../../lib/auth";
import { requestFlags } from "../../lib/flags/request";
import { loadGuidedOffer, type GuidedOffer } from "../../lib/guided/offer";
import { beginGuided, type GuidedBegin, type GuidedPicks } from "../../lib/guided/run";
import { heldBuysOf, heldBuysOfDeck } from "../../lib/guided/held-buys";
import { readGuidedReady } from "../../lib/guided/ready";
import { markGuidedSeenWrite, readGuidedState, reapGuided, type GuidedState } from "../../lib/guided/store";
import { markGuidedIntroSeen, readGuidedIntroSeen } from "../../lib/guided/intro-seen";
import { revalidateClaims } from "../../lib/decks/revalidate-claims";
import { loadShoppingRollup, readBuyRowPrices, rollupBuyRows } from "../../lib/decks/shopping-rollup";
import { loadAvailability, loadDeckBuyRows } from "../../lib/decks/availability-query";
import { pulledCopies } from "../../lib/guided/v2/pull-ownership";
import { readerStoreForPage } from "../../lib/stores/preference";
import { preconUpgradeEnabled } from "../../lib/precons/upgrade/flag";
import { isUuid } from "../../lib/uuid";
import { plainText, tagCount } from "../../lib/decks/notes-body";
import { READ_TAGS_MAX, READ_WORDS_MAX_CHARS, READ_WORDS_URL_MAX, wordsLength } from "../../lib/intake/limits";
import { noteCallAllowed } from "../../lib/guided/note-model";
import { readWords } from "../../lib/words/read";
import type { WordsRead } from "../../lib/words/rules";
import { guidedV2Enabled } from "../../lib/guided/v2/flag";
import { readDraftReady } from "../../lib/guided/v2/ready-read";
import { cachedCommanderRead } from "../../lib/guided/v2/read-cache";
import { liveReadCall, READ_MODEL } from "../../lib/guided/v2/run";
import type { CommanderRead } from "../../lib/guided/v2/commander-read";
import { loadCommanderArt, loadCommanderHeads } from "../../lib/guided/inputs";
import { enforceHit } from "../../lib/rate/observe";
import { reportSurvived } from "../../lib/sentry/survived";
import { strategyIdeasEnabled } from "../../lib/commander-strategies/flag";
import { readOfferedIdeas, type OfferedIdeas } from "../../lib/commander-strategies/build";

/**
 * The guided build on an existing deck (a retry after a refused start, or a deck made before the switch came on): start a run
 * and read a deck's run state. PUBLIC ENDPOINTS, so every gate is re-applied here: the session, the reader's switch
 * (`PRECON_UPGRADE_ENABLED`, which guided rides) and the shape of the id. The deck is the reader's own in each read and write.
 * Starting reserves the credits and writes the pending row before returning; the model runs in `after()`, so the page that
 * hosts the press carries the run's `maxDuration`.
 */
export type StartGuidedResult = { ok: true } | { ok: false; reason: Exclude<GuidedBegin, { ok: true }>["reason"] | "closed" };

export async function startGuidedAction(deckId: string, picks: GuidedPicks): Promise<StartGuidedResult> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  if (!preconUpgradeEnabled(env) || !isUuid(deckId)) return { ok: false, reason: "closed" };
  const begun = await beginGuided(userId, deckId, picks, env);
  if (!begun.ok) return begun;
  after(begun.run);
  revalidateClaims(deckId, userId);
  return { ok: true };
}

/** The deck's newest run, after a reap so a dead run does not read as running. Null when there is none or the switch is off. */
export async function readGuidedStateAction(deckId: string): Promise<GuidedState | null> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  if (!preconUpgradeEnabled(env) || !isUuid(deckId)) return null;
  await reapGuided(userId, deckId);
  const run = await readGuidedState(userId, deckId);
  // Held copies L3: only a finished run is drawn as the Ready screen, so only it pays for the claim read.
  // Guided polish B5/B6: the Ready screen's built bar and game plan, likewise only for a finished run (the state is polled while one runs).
  if (run && (run.state === "done" || run.state === "short")) {
    // Guided build v2: a draft run's buys are the whole deck's, read live as Shopping reads them (D1), and its held copies likewise.
    if (run.kind === "draft") {
      const [heldBuys, ready, toBuy, v2] = await Promise.all([
        heldBuysOfDeck(userId, deckId), readGuidedReady(userId, deckId, run.id), readDeckToBuy(userId, deckId, run.facts?.pullDecks ?? []),
        run.themes ? readDraftReady(userId, deckId, run.id).catch((error) => {
          reportSurvived("guided.draft-ready", error);
          return { roles: null, commanderName: null, readyStrategies: null };
        }) : null,
      ]);
      return { ...run, heldBuys, built: ready.built, plan: ready.plan, toBuy, ...(v2 ? { roles: v2.roles, commanderName: v2.commanderName, readyStrategies: v2.readyStrategies } : {}) };
    }
    const [heldBuys, ready] = await Promise.all([heldBuysOf(userId, deckId, run.pairs), readGuidedReady(userId, deckId, run.id)]);
    return { ...run, heldBuys, built: ready.built, plan: ready.plan };
  }
  return run;
}

/**
 * The deck's whole bill at the reader's store, the roll-up Shopping and the deck tile draw, less the cards the build counted free
 * because a deck the player selected to take cards from holds them (`pullDecks`, Hugh 2026-12-22): To buy then agrees with the
 * budget the build kept. They stay on Shopping (spoken for, named by deck) and on Ready's held line, so the player still moves or
 * buys them. Null when the read failed.
 */
async function readDeckToBuy(userId: string, deckId: string, pullDecks: readonly string[]): Promise<GuidedState["toBuy"]> {
  try {
    const store = await readerStoreForPage(userId);
    const rollup = pullDecks.length === 0 ? await loadShoppingRollup(userId, [deckId], store) : await pulledRollup(userId, deckId, new Set(pullDecks), store);
    // A deck with nothing to buy is absent from the roll-up, not zero.
    return rollup.byDeck.get(deckId) ?? { copies: 0, cents: 0, pricedCopies: 0 };
  } catch (error) {
    reportSurvived("guided.to-buy", error);
    return null;
  }
}

/**
 * The deck's roll-up less the copies selected decks hold for it: a row loses only the copies those decks hold (`pulledCopies`), so a
 * card wanted twice with one copy in Elves still bills one.
 */
async function pulledRollup(userId: string, deckId: string, pullable: ReadonlySet<string>, store: Awaited<ReturnType<typeof readerStoreForPage>>) {
  const rows = await loadDeckBuyRows(userId, [deckId]);
  if (rows.length === 0) return { byDeck: new Map<string, NonNullable<GuidedState["toBuy"]>>() };
  const seen = await loadAvailability(userId, { oracleIds: rows.map((r) => r.oracleId), excludeDeckId: deckId });
  const kept = rows
    .map((r) => ({ ...r, quantity: r.quantity - Math.min(r.quantity, pulledCopies(seen.get(r.oracleId), pullable)) }))
    .filter((r) => r.quantity > 0);
  if (kept.length === 0) return { byDeck: new Map<string, NonNullable<GuidedState["toBuy"]>>() };
  return rollupBuyRows(kept, await readBuyRowPrices(userId, kept, store));
}

/**
 * What the Guided sheet needs before the deck exists: the commander's strategies (from the cards the reader can use) and their credit
 * standing. Null when the switch is off or an id is not a uuid. Read only, no charge. PUBLIC ENDPOINT: session, switch and shape are
 * re-applied; every read is the caller's own.
 */
export async function guidedOfferAction(commanderOracleId: string, partnerOracleId: string | null): Promise<GuidedOffer | null> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  if (!preconUpgradeEnabled(env) || !isUuid(commanderOracleId) || (partnerOracleId !== null && !isUuid(partnerOracleId))) return null;
  return loadGuidedOffer(userId, partnerOracleId === null ? [commanderOracleId] : [commanderOracleId, partnerOracleId], env);
}

/** What the words read back as (decision 9): the chips, or why there are none. The sheet holds `removed` itself. */
export type WordsReadAnswer = { at: "read"; read: WordsRead } | { at: "failed" } | { at: "skipped" } | { at: "idle" };

/**
 * The guided sheet's read of the player's words (decision 9), made when Next leaves the Strategy step with words that changed.
 * Free to the player: gated like the note call it replaces (`noteCallAllowed`) and capped per day (`words-read`); past either it
 * answers `skipped` and the words go to the build as soft text. Its usage is logged, never charged: a Haiku read of a few hundred
 * words costs a fraction of a cent. PUBLIC ENDPOINT: session, switch, the id's shape and the words' caps are re-applied here.
 */
export async function readWordsAction(commanderOracleId: string, words: string, partnerOracleId: string | null = null): Promise<WordsReadAnswer> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  if (!preconUpgradeEnabled(env) || !isUuid(commanderOracleId) || (partnerOracleId !== null && !isUuid(partnerOracleId)) || typeof words !== "string") return { at: "idle" };
  if (words.length > READ_WORDS_URL_MAX || wordsLength(plainText(words)) > READ_WORDS_MAX_CHARS || tagCount(words) > READ_TAGS_MAX) return { at: "failed" };
  const now = new Date();
  const out = await readWords(userId, words, partnerOracleId === null ? [commanderOracleId] : [commanderOracleId, partnerOracleId], { allowed: await noteCallAllowed(userId, env, now), now });
  if (out.billed) console.info(`[words-read] model=${out.billed.model} in=${out.billed.usage.inputTokens} out=${out.billed.usage.outputTokens}`);
  if (out.ok) return { at: "read", read: out.read };
  return out.reason === "empty" ? { at: "idle" } : out.reason === "failed" ? { at: "failed" } : { at: "skipped" };
}

/** The Strategy step's commander read (guided v2, S1/S4): the themes and how the commander plays, or why there are none. */
export type CommanderReadAnswer = { at: "read"; read: CommanderRead; intro: GuidedIntroFacts; pullDecks?: PullDeck[]; offered?: OfferedIdeas } | { at: "failed"; intro?: GuidedIntroFacts; pullDecks?: PullDeck[]; offered?: OfferedIdeas };
/** What How it works (addendum-guided-wait H4, A1) needs, read with the commander read: whether the account is done with it, and the
 *  lead commander's art crop. */
export type GuidedIntroFacts = { seen: boolean; art: string | null };

/**
 * Guided v2's commander read for the Strategy step: cached per commander (`commander_reads`), so most opens are a row read. Free to
 * the player; a read not yet cached is gated like the words read (`noteCallAllowed`) and counted per day (`commander-read`), and
 * past either it answers `failed`, and the sheet falls back (`CommanderReadState`). Null when the reader's v2 switch is off: the sheet is v1.
 * PUBLIC ENDPOINT: session, switch and the ids' shape are re-applied; the commanders are catalog rows, nothing of the reader's.
 */
export async function readCommanderReadAction(commanderOracleId: string, partnerOracleId: string | null, strategyId: string | null = null): Promise<CommanderReadAnswer | null> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  if (!guidedV2Enabled(env) || !isUuid(commanderOracleId) || (partnerOracleId !== null && !isUuid(partnerOracleId))) return null;
  const ids = partnerOracleId === null ? [commanderOracleId] : [commanderOracleId, partnerOracleId];
  // The Cards step's Take cards from your decks? rides the answer whatever becomes of the read (Hugh, 2026-12-22): a failed list
  // only leaves the box out.
  const pulling = loadPullDecks(userId, ids).catch((error) => {
    reportSurvived("guided.pull-decks", error);
    return [];
  });
  // The commander's strategies ride it too, behind their own switch: a failed list leaves the step as it is without them.
  const ideas = strategyIdeasEnabled(env)
    ? readOfferedIdeas(userId, ids, typeof strategyId === "string" ? strategyId : null).catch((error) => {
      reportSurvived("guided.strategies", error);
      return undefined;
    })
    : undefined;
  const riders = async () => { const [pullDecks, offered] = await Promise.all([pulling, ideas]); return { pullDecks, ...(offered ? { offered } : {}) }; };
  try {
    const [heads, offer] = await Promise.all([loadCommanderHeads(ids), loadGuidedOffer(userId, ids, env)]);
    if (heads.length !== ids.length) return { at: "failed", ...await riders() };
    const now = new Date();
    const got = await cachedCommanderRead(heads, offer.strategies.map((s) => ({ key: s.key, label: s.label })), liveReadCall(), READ_MODEL, {
      mayCall: async () => (await noteCallAllowed(userId, env, now)) && (await enforceHit(userId, "commander-read", now)) === null,
    });
    if (got?.billed) console.info(`[commander-read] model=${got.billed.model} in=${got.billed.usage.inputTokens} out=${got.billed.usage.outputTokens}`);
    // How it works rides the read (H4, A1), and a read that could not be made still carries it: the sheet is v2 either way.
    const [intro, rode] = await Promise.all([introFacts(userId, commanderOracleId), riders()]);
    if (!got || got.read.themes.length === 0) return { at: "failed", intro, ...rode };
    return { at: "read", read: got.read, intro, ...rode };
  } catch (err) {
    reportSurvived("guided.commander-read", err);
    console.warn("commander read failed", err);
    return { at: "failed", ...await riders() };
  }
}

/** A failed side read draws How it works open, without art, rather than failing the commander read. */
async function introFacts(userId: string, commanderOracleId: string): Promise<GuidedIntroFacts> {
  const [seen, art] = await Promise.all([
    readGuidedIntroSeen(userId).then((at) => at !== null).catch((error) => {
      reportSurvived("guided.intro-seen", error);
      return false;
    }),
    loadCommanderArt(userId, commanderOracleId).catch((error) => {
      reportSurvived("guided.commander-art", error);
      return null;
    }),
  ]);
  return { seen, art };
}

/**
 * Guided v2 (addendum-guided-wait G3): the player opened the run's result on the deck's page, so the next visit opens on the deck.
 * Writes only the reader's own finished draft run, once. A failed write only means the result shows once more.
 */
export async function markGuidedSeenAction(runId: string): Promise<void> {
  const userId = await requireUserId();
  if (!isUuid(runId)) return;
  await markGuidedSeenWrite(userId, runId).catch((err: unknown) => {
    reportSurvived("guided.seen-mark", err);
    console.warn("guided seen mark failed", err);
  });
}

/** Guided v2 How it works' Hide (H4): folds it from the next open on. The panel folds on the press either way; `ok` is false only when the write throws (a mark already there is ok). */
export async function hideGuidedIntroAction(): Promise<{ ok: boolean }> {
  const userId = await requireUserId();
  return { ok: await markGuidedIntroSeen(userId).then(() => true).catch((error) => {
    reportSurvived("guided.intro-mark", error);
    return false;
  }) };
}
