import { and, desc, eq, inArray, isNotNull, max, sql } from "drizzle-orm";

import { db } from "../../db";
import { chainArt } from "../cards/chain-art";
import { readCollectionGeneration } from "../recs/store";
import {
  cards,
  collectionItems,
  csvUploads,
  deckGames,
  deckCards,
  deckSuggestionItems,
  deckSuggestionRuns,
  decks,
  deckVersions,
} from "../../db/schema";
import { readAllowance } from "../model/allowance";
import { withPayments } from "../payments/flag";
import { cacheForUser } from "../cache/user-lists";
import { captureServerError } from "../sentry/capture";
import type { WrittenPlan } from "../tuning/plan-line";
import { playerWords } from "../how-deck-wins/words";
import { listFingerprint, profileFingerprint } from "../profile/fingerprint";
import { loadDeckProfileFromHead, readProfileHead, type ProfileHead } from "../profile/load";
import { PROFILE_VERSION } from "../profile/version";
import { readerStoreForPage } from "../stores/preference";
import type { Bracket, DeckProfile } from "../profile/types";
import { bracketAfter } from "../tuning/bracket-shift";
import { tuningFingerprint } from "../tuning/fingerprint";
import { SUGGESTED_CHANGES_TOOL } from "../tuning/limits";
import { PROMPT_VERSION, PROMPT_VERSION_V2, STRONGEST_FIRST_FROM } from "../tuning/prompt-version";
import { loadUniversalStaples } from "../staples/universal";
import { readShownSynopsis } from "../synopsis/generate";
import { pastReapCutoff, reapIn } from "../tuning/reap-runs";
import type { TuningItem, TuningLive, TuningRun, TuningState, V2Ask } from "../tuning/state";
import { lineFacts } from "../tuning/v2/line-facts";
import { readMissWarning } from "../tuning/v2/misses";
import { pastRunMoved } from "../tuning/v2/read-list";
import { runUnits } from "../tuning/run-charge";
import type { ValidatedSuggestion, ValidationReport } from "../tuning/validate";
import { loadJobRows } from "./job-rows";
import { listDeckGames, type DeckGame } from "./games";
import { loadPrices } from "./price-query";
import type { Store } from "../stores/rows";
import type { Availability } from "./availability";
import { loadAvailability } from "./availability-query";
import { liveLockedIds } from "./locks";
import { parseFocus } from "../strategy/focus";
import type { Focus } from "../strategy/focus-pick";

/**
 * Deck tuning's reads. SERVER-ONLY: it imports the database.
 *
 * `tuningInputs` is the ONE place "what would a run read, and what is its fingerprint" is
 * answered. `runTuning` and `readTuningPanel` both call it, so the panel's "nothing has changed"
 * and the action's refusal cannot disagree.
 */

export type TuningInputs = {
  head: ProfileHead;
  games: DeckGame[];
  intent: string | null;
  /** Whether `intent` is the note on how the deck wins, not the tagline: a run reads a tagline only with no plan (`wordsWithPlan`). */
  intentIsNote: boolean;
  declared: Bracket | null;
  fingerprint: string;
  /** The deck's newest version number in the same snapshot as `head`, or null for none. A run
   *  records it, and a newer version later retires the set. */
  readVersion: number | null;
  /** The deck's live locks, read in the same snapshot as `head` (Locked, D5/D6). */
  locked: string[];
  /** The commander's name when every other card is locked, else null (the gate's `allLocked`). */
  allLocked: string | null;
  /** "Kept for this deck" (H35, PR 2). Null/empty/false until the player sets them — no seeding. */
  limits: { capCents: number | null; sets: readonly string[]; ownedOnly: boolean; otherDecks?: boolean };
  /** The deck's strategy focus, read only with the Analysis tab on; a retired key reads as none. */
  focus: Focus | null;
};

/**
 * Null when the deck is not the reader's. Ownership is in `loadProfileHead`'s `where`. It reads the reader's store (a
 * capped deck's answer reads prices there, so the store is in the fingerprint); it took the env for that store until
 * `STORE_PREFERENCE_ENABLED` was retired (2026-12-21).
 */
export async function tuningInputs(deckId: string, userId: string): Promise<TuningInputs | null> {
  // The head and the version it belongs to, in ONE snapshot: read apart, a commit landing between
  // them would pair the list before the commit with the version after it.
  const snapshot = await db.transaction(async (tx) => {
    const head = await readProfileHead(tx, deckId, userId);
    if (!head) return null;
    const [v] = await tx.select({ n: max(deckVersions.number) }).from(deckVersions)
      .where(eq(deckVersions.deckId, deckId));
    const locked = [...(await liveLockedIds(tx, deckId))];
    return { head, readVersion: v?.n ?? null, locked };
  }, { isolationLevel: "repeatable read" });
  if (!snapshot) return null;
  const { head, readVersion, locked } = snapshot;
  const [games, [deck], [upload], generation, store] = await Promise.all([
    listDeckGames(deckId, userId),
    db.select({
      intent: decks.intent,
      winNote: decks.winNote,
      tuningCapCents: decks.tuningCapCents,
      tuningSets: decks.tuningSets,
      tuningOwnedOnly: decks.tuningOwnedOnly,
      tuningOtherDecks: decks.tuningOtherDecks,
      strategyFocus: decks.strategyFocus,
    })
      .from(decks)
      .where(and(eq(decks.id, deckId), eq(decks.userId, userId))),
    db.select({ confirmedAt: max(csvUploads.confirmedAt) })
      .from(csvUploads)
      .where(and(eq(csvUploads.userId, userId), isNotNull(csvUploads.confirmedAt))),
    // The collection's generation token: it moves on EVERY write of any kind (an add, an edit, a revert,
    // a bought mark, an upload), where `confirmedAt` above moves only on an upload, and an owned-only
    // run's shortlist moves with every write. Migration-safe: a preview database without the ledger
    // table gets the timestamp half alone.
    readCollectionGeneration(db, userId),
    readerStoreForPage(userId),
  ]);
  if (!deck) return null;
  const intent = playerWords(deck);
  const intentIsNote = Boolean(deck.winNote?.trim());
  const focus = parseFocus(deck.strategyFocus);
  const limits = {
    capCents: deck.tuningCapCents,
    sets: deck.tuningSets ?? [],
    ownedOnly: deck.tuningOwnedOnly ?? false,
    otherDecks: deck.tuningOtherDecks ?? false,
  };
  const fingerprint = tuningFingerprint({
    list: listFingerprint(head),
    games,
    intent,
    collection: upload?.confirmedAt ? new Date(upload.confirmedAt).toISOString() : null,
    collectionGeneration: generation,
    locks: locked,
    limits,
    focus,
    store,
  });
  // Every card but the commander locked: a body card is every `deck_cards` row, the commander is not
  // one (membership is `deck_cards`), and an empty body has nothing locked either.
  const lockedSet = new Set(locked);
  const body = head.cards.filter((c) => c.oracleId !== head.commanderOracleId && c.oracleId !== head.partnerOracleId);
  const allLocked = body.length > 0 && body.every((c) => lockedSet.has(c.oracleId))
    ? await commanderName(head)
    : null;
  return {
    head, games, intent, intentIsNote, declared: (head.declaredBracket as Bracket | null) ?? null, fingerprint, readVersion, locked, allLocked, limits, focus,
  };
}

/**
 * The profile of exactly this head — the one the fingerprint hashed and the bracket flag swaps.
 * `cachedDeckProfile` would read the head again, and an edit landing between the two reads would
 * pair a profile of one list with a fingerprint and a flag of another. The cache key is exactly the
 * one `cachedDeckProfile` files under: the deck and the list's fingerprint. The build reads no switch
 * (roles are always counted by label), so no switch rides in the key and an analysis already pressed
 * is reused by every tool that reads it.
 */
export function profileOfHead(head: ProfileHead, env: NodeJS.ProcessEnv): Promise<DeckProfile> {
  return cacheForUser(head.userId, ["deck-profile", head.deckId, profileFingerprint(head)], () =>
    loadDeckProfileFromHead(head, env),
  );
}

/**
 * What v2 tells the model about the deck it already knows (Hugh's ruling, 2026-09-24): the deck's
 * own overview, its strategy steps, its Key cards and how it wins, and the universal staples by name.
 *
 * The overview is `readShownSynopsis`'s, which prefers the one written for this very list and
 * falls back to the newest shown; `buildEvidencePack` then keeps only the Key cards the deck still
 * holds. A refused section is null in the stored content, and reads as nothing rather than as an
 * empty strategy. The universal staples come from `staples/universal.ts`, the one definition,
 * named through the catalog.
 */
export async function readTuningContext(head: ProfileHead): Promise<{
  overview: { strategy: string[]; keyCards: string[]; wins?: WrittenPlan } | null;
  universal: { oracleId: string; name: string }[];
}> {
  const [shown, universalIds] = await Promise.all([
    readShownSynopsis(head.deckId, head.userId, listFingerprint(head)),
    loadUniversalStaples(),
  ]);
  const content = shown?.content;
  const strategy = content?.primer?.strategy ?? [];
  const keyCards = (content?.keyCards ?? []).map((k) => k.card);
  const wins = content?.wins && { ...content.wins, note: shown?.winNote ?? null };
  const overview = strategy.length > 0 || keyCards.length > 0 || wins ? { strategy, keyCards, ...(wins ? { wins } : {}) } : null;
  const universal = universalIds.size === 0 ? [] : await db
    .select({ oracleId: cards.oracleId, name: cards.name })
    .from(cards)
    .where(inArray(cards.oracleId, [...universalIds]));
  return { overview, universal };
}

/** Which of these cards the reader owns at all. One read, for the evidence pack. */
export async function readOwnedOracleIds(userId: string, oracleIds: readonly string[]): Promise<Set<string>> {
  if (oracleIds.length === 0) return new Set();
  const rows = await db.selectDistinct({ oracleId: collectionItems.oracleId })
    .from(collectionItems)
    .where(and(eq(collectionItems.userId, userId), inArray(collectionItems.oracleId, [...new Set(oracleIds)])));
  return new Set(rows.map((r) => r.oracleId));
}

/**
 * The bracket flag on each kept line (Task 9b). For each, the REAL profile of the changed
 * list — the cut's row one copy down, or the add's one copy up — built by the same loader as
 * `before`, and compared through `bracketAfter`. At most twice `MAX_SUGGESTIONS` builds per run: five a list.
 */
export async function withBracketAfter(
  head: ProfileHead,
  before: DeckProfile,
  declared: Bracket | null,
  kept: ValidatedSuggestion[],
  env: NodeJS.ProcessEnv,
): Promise<ValidatedSuggestion[]> {
  return Promise.all(kept.map(async (s) => {
    const after = await loadDeckProfileFromHead({ ...head, cards: swapped(head.cards, s) }, env);
    return { ...s, bracketAfter: bracketAfter({ before, after, declared }) };
  }));
}

/** The head's list with one copy of the cut out, one copy of the add in, or both: a line of the two
 *  lists changes one side, a pair from before them changes both. */
export function swapped(
  list: ProfileHead["cards"],
  s: Pick<ValidatedSuggestion, "addOracleId" | "cutOracleId">,
): ProfileHead["cards"] {
  const next = new Map(list.map((c) => [c.oracleId, c.quantity]));
  if (s.cutOracleId !== null) {
    const cut = next.get(s.cutOracleId) ?? 0;
    if (cut <= 1) next.delete(s.cutOracleId);
    else next.set(s.cutOracleId, cut - 1);
  }
  if (s.addOracleId !== null) next.set(s.addOracleId, (next.get(s.addOracleId) ?? 0) + 1);
  return [...next].map(([oracleId, quantity]) => ({ oracleId, quantity }));
}

/** "Name" or "Name and Partner", as the lead names the deck's commanders. */
export async function commanderName(head: ProfileHead): Promise<string> {
  const ids = [head.commanderOracleId, ...(head.partnerOracleId ? [head.partnerOracleId] : [])];
  const rows = await db.select({ oracleId: cards.oracleId, name: cards.name }).from(cards)
    .where(inArray(cards.oracleId, ids));
  return ids.map((id) => rows.find((r) => r.oracleId === id)?.name ?? "").filter(Boolean).join(" and ");
}

/** A deck's Suggested changes runs. `deck_suggestion_runs` is the one run record for every Tuning
 *  tool, so every read of "this deck's runs" for the panel names its tool. */
export const suggestedRunsOfDeck = (deckId: string) => and(
  eq(deckSuggestionRuns.deckId, deckId),
  eq(deckSuggestionRuns.tool, SUGGESTED_CHANGES_TOOL),
);

/**
 * The panel's state. Reaps this deck's abandoned runs on the way past, refunding their units in
 * the same transaction, then reads. Scoped to the deck being read: one player opening a deck
 * never writes across other players' rows.
 */
export async function readTuningState(
  deckId: string,
  userId: string,
  fingerprint: string,
  now: Date = new Date(),
  opts: {
    allLocked?: string | null;
    runId?: string | null;
    /** The deck's list now (`tuningInputs`' head): a reopened run counts how far the list has moved since it read it. */
    head?: ProfileHead | null;
  } = {},
  env: NodeJS.ProcessEnv,
): Promise<TuningState> {
  // The reader's store, asked now and awaited where the items are read, so it overlaps the reads between.
  const storeRead = readerStoreForPage(userId);
  // A v2 run past its own, longer cutoff with lines saved settles `ok` and refunded (plan P4); every other one fails.
  await db.transaction((tx) => reapIn(tx, and(
    suggestedRunsOfDeck(deckId),
    eq(deckSuggestionRuns.status, "pending"),
    pastReapCutoff(now),
  )!, now));

  const runOf = suggestedRunsOfDeck(deckId);
  const mine = eq(deckSuggestionRuns.userId, userId);
  const okRun = (runId: string | null) => db.select({
    id: deckSuggestionRuns.id,
    fingerprint: deckSuggestionRuns.inputFingerprint,
    createdAt: deckSuggestionRuns.createdAt,
    promptVersion: deckSuggestionRuns.promptVersion,
    profileVersion: deckSuggestionRuns.profileVersion,
    validationReport: deckSuggestionRuns.validationReport,
    requestedCount: deckSuggestionRuns.requestedCount,
    readVersion: deckSuggestionRuns.readVersion,
    // The list the run read, one id per copy: only a reopened run's, which History C counts against the list now.
    readListCardIds: runId ? deckSuggestionRuns.readListCardIds : sql<string[] | null>`null`,
    ...askColumns,
  }).from(deckSuggestionRuns).where(okRunWhere(deckId, userId, runId))
    .orderBy(desc(deckSuggestionRuns.createdAt)).limit(1);
  const [[newest], [newestOk], [reviewed], [games], allowance, misses] = await Promise.all([
    db.select({
      id: deckSuggestionRuns.id,
      status: deckSuggestionRuns.status,
      errorClass: deckSuggestionRuns.errorClass,
      createdAt: deckSuggestionRuns.createdAt,
      droppedCount: deckSuggestionRuns.droppedCount,
      validationReport: deckSuggestionRuns.validationReport,
      requestedCount: deckSuggestionRuns.requestedCount,
      ...askColumns,
    }).from(deckSuggestionRuns).where(and(runOf, mine))
      .orderBy(desc(deckSuggestionRuns.createdAt)).limit(1),
    okRun(null),
    // A run the reader asked for by id: theirs, this tool's, on this deck, and ok, or nothing, in
    // which case the panel reads as it always does.
    opts.runId ? okRun(opts.runId) : Promise.resolve([]),
    db.select({ count: sql<number>`count(*)::int` }).from(deckGames)
      .where(and(eq(deckGames.deckId, deckId), eq(deckGames.userId, userId))),
    readAllowance(userId, now, "tuning").then((a) => withPayments(a, env)),
    // A line on the form, never the panel: unread, it says nothing.
    readMissWarning(userId, now).catch((err: unknown) => {
      captureServerError("tuning.misses", err);
      return null;
    }),
  ]);

  const run: TuningRun | null = newest ? {
    id: newest.id, status: newest.status as TuningRun["status"], errorClass: newest.errorClass, createdAt: newest.createdAt,
    droppedCount: newest.droppedCount, validationReport: newest.validationReport, requestedCount: newest.requestedCount,
  } : null;
  const lastOk = reviewed ?? newestOk;
  // The items are the newest OK run's, or in review the named run's (and then `stale`, `retired`
  // and `modelVersionMoved` describe that run). A failed or stopped re-run leaves the set it would have
  // replaced on screen, still open (STATES-tuning-panel.md :42): the failure is about the new
  // run, and nothing the player had was changed by it.
  // The reader's store: a New card's price is read there, the same store the panel's header names.
  const store = await storeRead;
  const { items, newestPriceAsOf } = lastOk
    ? await readItems(lastOk.id, deckId, userId, store, lastOk.requestedCount !== null)
    : { items: [], newestPriceAsOf: null };
  // A v2 run still being made (plan P3): the lines it has saved so far, drawn by the panel's poll beside the last set.
  const live = run?.status === "pending" && newest?.requestedCount != null
    ? liveOf(run.id, newest.validationReport, await readItems(run.id, deckId, userId, store, true), askOf(newest))
    : null;

  return {
    run,
    items,
    itemsValidationReport: lastOk?.validationReport ?? null,
    ...(lastOk && askedStrongestFirst(lastOk) ? { itemsStrongestFirst: true } : {}),
    lastOkFingerprint: lastOk?.fingerprint ?? null,
    lastOkAt: lastOk?.createdAt ?? null,
    stale: lastOk ? lastOk.fingerprint !== fingerprint : false,
    retired: lastOk ? await readRetired(deckId, lastOk.id) : null,
    modelVersionMoved: lastOk
      ? lastOk.promptVersion !== promptVersionFor(lastOk.requestedCount) || lastOk.profileVersion !== PROFILE_VERSION
      : false,
    allowance,
    gameCount: games?.count ?? 0,
    ...(misses !== null ? { misses } : {}),
    newestPriceAsOf,
    allLocked: opts.allLocked ?? null,
    review: reviewed
      ? { runId: reviewed.id, at: reviewed.createdAt, readVersion: reviewed.readVersion, moved: pastRunMoved(reviewed.readListCardIds, opts.head) }
      : null,
    live,
    itemsAsk: lastOk ? askOf(lastOk) ?? null : null,
  };
}

/** Whether a run was asked for each list strongest first: v2's only, from the prompt that asks. */
export function askedStrongestFirst(run: { requestedCount: number | null; promptVersion: number }): boolean {
  return run.requestedCount !== null && run.promptVersion >= STRONGEST_FIRST_FROM;
}

/** The prompt version a run is measured against: its own path's (plan P1). A run with a count is v2's. */
export function promptVersionFor(requestedCount: number | null): number {
  return requestedCount !== null ? PROMPT_VERSION_V2 : PROMPT_VERSION;
}

/** A run's own ask columns (spec §8), read beside each run row so You asked needs no second read. */
const askColumns = {
  // What the run's own unit holds or charged (`run-charge.ts`): the receipts say it.
  units: runUnits,
  requestText: deckSuggestionRuns.requestText,
  bracketChoice: deckSuggestionRuns.bracketChoice,
  bracketTarget: deckSuggestionRuns.bracketTarget,
  bracketLow: deckSuggestionRuns.bracketLow,
};

/** A v2 run's ask as the results' You asked draws it; undefined for a v10 run (no count). */
export function askOf(row: {
  id: string; requestedCount: number | null; requestText: string | null; bracketChoice: string | null;
  bracketTarget: number | null; bracketLow?: number | null; validationReport: ValidationReport | null; units: number;
}): V2Ask | undefined {
  if (row.requestedCount === null) return undefined;
  const choice = row.bracketChoice;
  const restrictions = row.validationReport?.v2?.restrictions ?? null;
  const charge = row.validationReport?.v2?.charge;
  return {
    runId: row.id,
    requestedCount: row.requestedCount,
    units: row.units,
    ...(charge?.outcome === "spent" && charge.units !== undefined ? { few: true as const } : {}),
    ...(charge?.outcome === "spent" && charge.why !== undefined ? { miss: true as const } : {}),
    request: row.requestText && row.requestText.trim() !== "" ? row.requestText : null,
    ...(row.validationReport?.v2?.toward ? { toward: row.validationReport.v2.toward.name } : {}),
    bracket: (choice === "keep" || choice === "down" || choice === "up") && row.bracketTarget !== null
      ? { choice, target: row.bracketTarget, ...(row.bracketLow != null ? { low: row.bracketLow } : {}) } : null,
    restrictions: restrictions
      ? { capCents: restrictions.capCents, sets: [...restrictions.sets], ownedOnly: restrictions.ownedOnly, ...(restrictions.otherDecks ? { otherDecks: true } : {}) }
      : null,
  };
}

/** A pending v2 run as the panel draws it, from its report's progress flags. */
export function liveOf(
  runId: string, report: ValidationReport | null, read: { items: TuningItem[]; newestPriceAsOf: Date | null }, ask?: V2Ask,
): TuningLive {
  const v2 = report?.v2;
  const added = v2?.in.add ?? false;
  return {
    runId,
    phase: added ? "cuts" : "additions",
    in: { add: added, cut: v2?.in.cut ?? false },
    refilling: { add: v2?.refilling.add ?? false, cut: v2?.refilling.cut ?? false },
    items: read.items,
    // The live lines' own price snapshot: the last set's `newestPriceAsOf` is another read, and null on a first run.
    newestPriceAsOf: read.newestPriceAsOf,
    ...(ask ? { ask } : {}),
    ...(v2?.cutAsk !== undefined ? { cutAsk: v2.cutAsk } : {}),
    ...(v2?.maybeIds ? { maybeIds: v2.maybeIds } : {}),
  };
}

/** The ok-run predicate: the newest ok run, or the one ok run the reader named. Exported so its
 *  emitted SQL is pinned: a named run is still the reader's own, on this deck, of this tool. */
export function okRunWhere(deckId: string, userId: string, runId: string | null) {
  return and(
    suggestedRunsOfDeck(deckId),
    eq(deckSuggestionRuns.userId, userId),
    eq(deckSuggestionRuns.status, "ok"),
    runId ? eq(deckSuggestionRuns.id, runId) : undefined,
  );
}

/**
 * A version newer than the one the run read means the set was read against an older deck.
 * NUMBERS, not clocks: the run stores the version it read, taken in the same snapshot as its
 * list, and a commit's `committed_at` (its transaction's start) could never say whether the run
 * saw it. `from` is null for a deck that had no version when the run read it.
 */
async function readRetired(deckId: string, runId: string): Promise<TuningState["retired"]> {
  const rows = await db.execute<{ newest: number | null; read_version: number | null }>(sql`
    select (select max(v.number) from ${deckVersions} v where v.deck_id = ${deckId}) as newest,
           r.read_version
    from ${deckSuggestionRuns} r where r.id = ${runId}`);
  const [r] = rows.rows;
  if (!r || r.newest === null || r.newest <= (r.read_version ?? 0)) return null;
  return { from: r.read_version, to: r.newest };
}

async function readItems(
  runId: string,
  deckId: string,
  userId: string,
  store: Store,
  /** A v2 run's lines: each also carries its type group and shelf role (H5). */
  v2 = false,
): Promise<{ items: TuningItem[]; newestPriceAsOf: Date | null }> {
  // Qualified by hand: a bare `oracle_id` inside would resolve against `deck_locks` itself.
  const cutLocked = sql`exists (
        select 1 from deck_locks lk
        join ${deckCards} dk on dk.deck_id = lk.deck_id and dk.oracle_id = lk.oracle_id
        where lk.deck_id = ${deckId} and lk.oracle_id = i.cut_oracle_id and lk.removed_at is null)`;
  const rows = await db.execute<{
    id: string; add_oracle_id: string | null; add_name: string | null; add_type_line: string | null;
    cut_oracle_id: string | null; cut_name: string | null; rationale: string; rationale_short: string;
    evidence: TuningItem["evidence"]; position: number; verdict: TuningItem["verdict"];
    bracket_after: number[] | null; owned_quantity: number; applies: boolean;
    add_image_uri: string | null; cut_image_uri: string | null; cut_in_deck: boolean;
    add_in_deck: boolean; cut_locked: boolean; picked: boolean; apply_set: string | null; verdict_at: string | null;
    card_type_line: string | null; card_oracle_text: string | null; card_keywords: string[] | null; card_game_changer: boolean | null;
  }>(sql`
    select i.id, i.add_oracle_id, a.name as add_name, a.type_line as add_type_line,
           -- The line's own card, for a v2 line's type and role (H5).
           coalesce(a.type_line, c.type_line) as card_type_line, coalesce(a.oracle_text, c.oracle_text) as card_oracle_text,
           coalesce(a.keywords, c.keywords) as card_keywords,
           coalesce(a.game_changer, c.game_changer) as card_game_changer,
           a.image_uri as add_image_uri, c.image_uri as cut_image_uri,
           i.cut_oracle_id, c.name as cut_name, i.rationale, i.rationale_short, i.evidence,
           i.position, i.verdict, i.bracket_after, i.picked, i.apply_set,
           -- When the line was answered, as UTC ISO (the column is stored without a zone, written in UTC).
           to_char(i.verdict_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as verdict_at,
           coalesce((
             select sum(ci.quantity) from ${collectionItems} ci
             where ci.user_id = ${userId} and ci.oracle_id = i.add_oracle_id
           ), 0)::int as owned_quantity,
           exists (select 1 from ${deckCards} dc where dc.deck_id = ${deckId} and dc.oracle_id = i.cut_oracle_id)
             as cut_in_deck,
           exists (select 1 from ${deckCards} dc where dc.deck_id = ${deckId} and dc.oracle_id = i.add_oracle_id)
             as add_in_deck,
           -- The player has LOCKED the cut (Locked, F4): the apply refuses it (planSwap), so the
           -- row reads as no longer applying. A live lock on a card still in this deck.
           ${cutLocked} as cut_locked,
           -- The change can still be made. A side that is absent asks nothing: a CUT line (no add)
           -- needs its cut still in the deck and not locked; an ADD line (no cut) needs its add not
           -- in the deck (a basic may be held already; the apply adds a copy); a pair from before
           -- the two lists needs both. The apply checks the same rules.
           ((i.cut_oracle_id is null or (
               exists (select 1 from ${deckCards} dc where dc.deck_id = ${deckId} and dc.oracle_id = i.cut_oracle_id)
               and not ${cutLocked}))
             and (i.add_oracle_id is null or a.type_line like '%Basic%' or not exists (
               select 1 from ${deckCards} dc where dc.deck_id = ${deckId} and dc.oracle_id = i.add_oracle_id)))
             as applies
    from ${deckSuggestionItems} i
    left join ${cards} a on a.oracle_id = i.add_oracle_id
    left join ${cards} c on c.oracle_id = i.cut_oracle_id
    where i.run_id = ${runId}
      and exists (select 1 from ${deckSuggestionRuns} r where r.id = i.run_id and r.deck_id = ${deckId})
    order by i.position
  `);
  const addIds = rows.rows.flatMap((r) => (r.add_oracle_id === null ? [] : [r.add_oracle_id]));
  // The add's claims are read from THIS deck's vantage, as the decklist reads its own cards: the
  // change would put the card in this deck, so this deck's own claim is not a rival for it.
  // Both are decoration on a card that stands without them, so each fails soft, as the deck page's
  // own price and claim rollups do: a card with no price draws no figure, and one with no claim
  // picture draws no mark, rather than the whole set failing to draw.
  const [{ prices, newestAsOf }, claims] = await Promise.all([
    addIds.length === 0 ? { prices: new Map(), newestAsOf: null } : loadPrices(addIds, [], [], store).catch((e): Awaited<ReturnType<typeof loadPrices>> => {
      console.error("tuning items: price read failed", e);
      return { prices: new Map(), newestAsOf: null };
    }),
    addIds.length > 0
      ? loadAvailability(userId, { oracleIds: addIds, excludeDeckId: deckId }).catch((e) => {
          console.error("tuning items: claim read failed", e);
          return new Map<string, Availability>();
        })
      : new Map<string, Availability>(),
  ]);
  // The hover preview draws these, and card details opens the deck's pick or the owned printing: the same
  // chain, not the catalog's arbitrary one (`chainArt`).
  const [art, jobRows] = await Promise.all([
    chainArt(userId, deckId, rows.rows.flatMap((r) => [r.add_oracle_id, r.cut_oracle_id]), store),
    // The labels the strip counts by (LABEL_ROLE_COUNTS retired, Hugh 2026-10-31); a failed read falls back
    // to the classifier, as the strip's does (null).
    v2 && rows.rows.length > 0
      ? loadJobRows(rows.rows.map((r) => ({ oracleId: (r.add_oracle_id ?? r.cut_oracle_id)!, typeLine: r.card_type_line ?? "" })))
        .catch(() => null)
      : null,
  ]);
  const items = rows.rows.map((r): TuningItem => {
    const addArt = art.get(r.add_oracle_id ?? "") ?? r.add_image_uri;
    const cutArt = art.get(r.cut_oracle_id ?? "") ?? r.cut_image_uri;
    const shared = {
      id: r.id,
      rationale: r.rationale,
      rationaleShort: r.rationale_short,
      evidence: r.evidence,
      position: r.position,
      verdict: r.verdict,
      bracketAfter: r.bracket_after,
      applies: r.applies,
    };
    // A pair from before the two lists: both sides, the swap card's shape.
    if (r.add_oracle_id !== null && r.cut_oracle_id !== null) {
      return {
        ...shared,
        addOracleId: r.add_oracle_id,
        addName: r.add_name ?? "",
        addTypeLine: r.add_type_line ?? "",
        cutOracleId: r.cut_oracle_id,
        cutName: r.cut_name ?? "",
        addImageUri: addArt,
        cutImageUri: cutArt,
        owned: r.owned_quantity > 0,
        ownedQuantity: r.owned_quantity,
        availability: r.owned_quantity > 0 ? claims.get(r.add_oracle_id) ?? null : null,
        price: prices.get(r.add_oracle_id) ?? null,
        cutInDeck: r.cut_in_deck,
        addInDeck: r.add_in_deck,
        cutLocked: r.cut_locked,
      };
    }
    // One side of the two lists. The CHECK constraint guarantees one of the two ids is set.
    const add = r.add_oracle_id !== null;
    const id = (add ? r.add_oracle_id : r.cut_oracle_id)!;
    return {
      ...shared,
      side: add ? "add" : "cut",
      cardOracleId: id,
      cardName: (add ? r.add_name : r.cut_name) ?? "",
      cardTypeLine: add ? r.add_type_line ?? "" : "",
      cardImageUri: add ? addArt : cutArt,
      owned: add && r.owned_quantity > 0,
      ownedQuantity: add ? r.owned_quantity : 0,
      availability: add && r.owned_quantity > 0 ? claims.get(id) ?? null : null,
      price: add ? prices.get(id) ?? null : null,
      inDeck: add ? r.add_in_deck : r.cut_in_deck,
      locked: !add && r.cut_locked,
      ...(v2 ? { picked: r.picked, applySet: r.apply_set, verdictAt: r.verdict_at } : {}),
      ...(v2 && r.card_game_changer ? { gameChanger: true } : {}),
      ...(v2 ? lineFacts({
        oracleId: id, name: (add ? r.add_name : r.cut_name) ?? "", typeLine: r.card_type_line ?? "",
        oracleText: r.card_oracle_text, keywords: r.card_keywords ?? [],
      }, jobRows) : {}),
    };
  });
  return { items, newestPriceAsOf: newestAsOf };
}

