import { createHash } from "node:crypto";
import { and, eq, inArray, isNull, lt, lte, ne, sql } from "drizzle-orm";
import { db } from "../../db";
import {
  cardAssignments, cards, collectionHistory, collectionItems, commanderScores, csvUploads, decks,
  type HistoryRow, type HistoryRowState,
} from "../../db/schema";
import { loadAvailability, loadDeckBuyRows } from "../decks/availability-query";
import type { Availability } from "../decks/availability";
import { allocateClaims } from "../decks/allocate";
import { assignCopyIn, lockCardClaims, type AssignRefusal, type AssignReport } from "../decks/assign";
import { cartSourceDecks, regrant } from "../decks/mark-bought";
import { annotateWentTo, wentByOracle } from "./went-to";
import { proxiedMembership } from "../decks/proxies";
import { pruneExcessPicks, pruneOrphanAssignments } from "../decks/prune-assignments";
import { collectionItemKey, type CollectionItemIdentity } from "./key";
import { mergeHolding, toCollectionItemValues, type PendingItem } from "./pending";
import type { OwnedCounts } from "./arrivals";
import {
  planTokenWrite, readTokenState, recordUploadTokens, syncPreconTokens, tokenFinalEntries, tokenOwnershipTablesExist,
  type TokenChange, type TokenFinal, type TokenHolding, type TokenWriteMode,
} from "../tokens/ownership";
import { missingFromAnchor, nothingToSync, planSync, quantitiesOf, staleness, storedSyncSummary, type StoredSyncSummary, type SyncAnswers, type SyncCounts, type SyncPick, type SyncReviewRow, type Staleness } from "./sync";
import { readSyncBase } from "./sync-base";
import { applyTokenLines, revertTokenRows, type HandRow, type TokenLine, type TokenStale } from "../tokens/edit";

/**
 * THE COLLECTION WRITE PATH (collection foundation, plan `2026-10-09-collection-write-path.md`).
 *
 * `applyCollectionChange` is the write path every collection write takes (uploads, the edit and
 * revert actions, precon adds, purchases). Every write runs in one transaction under the per-user lock
 * `replaceCollection` takes, records its before and after in `collection_history`, and clears the
 * player's `commander_scores`. Every outcome but `applied` writes nothing.
 *
 * The rules that decide what a write does are pure functions below the transaction, each tested
 * on its own (`write.test.ts`); the transaction only reads, calls them and writes what they say.
 */

import { addedFor, dateOf, fileArrival, handArrival, restoredAdded, type Arrival } from "./added-at";
import { restoreCollectedIn, sweepCollectedIn, type CollectedLine } from "../wishlist/collected";
import { followTradeRevert } from "../social/trade-settle";
import { afterCommit } from "../feed/after-commit";
import { analyzeCollectionItems, refreshCollectionStats } from "./refresh-stats";
import { trackFunnel } from "../analytics/funnel";
import { comboDeltaIn, comboWatchIn, noticeCombos, type ComboDelta } from "../feed/combo-writer";
/** Entries older than this are hidden from history and pruned on the player's next write. */
import { HISTORY_RETENTION_DAYS } from "./retention";
export { HISTORY_RETENTION_DAYS };

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** A row as stored, keyed and carrying its two non-key columns. */
type Held = CollectionItemIdentity & HistoryRowState;

/** One holding as an editor drew it: its count and its condition, both of which an edit may rest on. */
export type SeenHolding = CollectionItemIdentity & { quantity: number; condition?: string | null };

/** A holding the player names by key; `quantity` is the new count, never a delta. */
export type EditRow = CollectionItemIdentity & {
  quantity: number;
  /** The count the player was looking at. A mismatch refuses the edit with `stale`. */
  expected?: number;
  /**
   * The non-key columns for a row this edit CREATES: a printing fixed by re-picking, or another
   * printing added beside the rest. Without them the new row stores a null `scryfall_id` and draws
   * the set's representative art. A row that already exists keeps its own columns.
   */
  scryfallId?: string | null;
  condition?: string | null;
  /**
   * An EXISTING row keeps its own condition on an edit, except when copies of another condition
   * were folded into it: then the rows disagree and the stored value is cleared, as every other
   * aggregation of rows does (`normalizeItems`).
   */
  clearCondition?: boolean;
};

export type CollectionChange =
  /**
   * The full new collection: an upload in Replace mode. With `uploadId`, that upload is stamped
   * confirmed in the same transaction, and a stamp already set returns `alreadyConfirmed`.
   */
  | { kind: "replace"; items: PendingItem[]; uploadId?: string; tokens?: TokenHolding[] }
  /**
   * Quantities added: an upload in Add mode (`uploadId`, stamped as above), the Add cards sheet, or a
   * precon added to the collection, whose `preconTokens` are marked owned by this entry
   * (`syncPreconTokens`) and taken back when it is reverted.
   */
  | { kind: "add"; items: PendingItem[]; uploadId?: string; tokens?: TokenHolding[]; preconTokens?: TokenHolding[]; tokenRows?: TokenLine[] }
  /**
   * An upload in Sync mode (plan `2026-10-15-collection-sync.md`): merged against the base, the last file
   * the collection was reconciled to (`readSyncBase`, read under the lock), by `planSync`. File-only changes
   * are taken, app-only changes kept, and a conflict is decided by `answers`. `expectedPlan` is the
   * `planDigest` the preview showed, REQUIRED on a confirm (a dry run may omit it): the write re-plans
   * under the lock and refuses with `stale` when it differs, or is missing.
   */
  | {
      kind: "sync";
      items: PendingItem[];
      uploadId: string;
      tokens?: TokenHolding[];
      pick: SyncPick;
      answers?: SyncAnswers;
      expectedPlan?: string;
    }
  /**
   * Per-row new counts: card details, a row removed. `seen` is every holding of the card the
   * editor showed: a holding of that card the player has now and the editor never saw (another tab
   * added a printing) refuses with `stale`, so a removal never leaves an unseen holding behind.
   */
  | { kind: "edit"; rows: EditRow[]; seen?: SeenHolding[]; tokenRows?: TokenLine[] }
  /**
   * Reverse entry `entryId` against today's collection. `expected` is the after-count per row
   * the confirmation showed, keyed by `collectionItemKey`; a difference refuses with `stale`.
   */
  | {
      kind: "revert";
      entryId: string;
      expected?: Record<string, number>;
      /**
       * I got it's undo, from the toast on the deck the copy was bought for: that deck is left out
       * of the deck check, because the player is looking at it and its returning row is the signal
       * (call B). Honoured only when the entry's own source is `shopping:<this id>`; any other
       * entry, or another deck, gets the whole check.
       */
      ignoreDeckId?: string;
      /**
       * The same for an undo from the all-decks cart: every deck the bought line listed. Honoured
       * only for a cart entry, and only for the decks that entry recorded (`cartSource`).
       */
      ignoreDeckIds?: string[];
      /**
       * Where an added copy goes (`undoPlacement`): the pick the purchase made, or that Change made
       * on its receipt, dropped in the same transaction, so Undo takes the copy back AND the
       * reservation it was given to. Honoured only for a card the entry itself wrote
       * (`placementToUndo`), and only the reservation on `deckId`: an undo names the pick it drops,
       * and never clears a card's other reservations. `restore` is the
       * other deck's reservation that pick MOVED (A to B): put back as it stood, so Undo leaves the
       * card's reservations as they were before the press. Honoured only when the entry itself
       * recorded that displacement (`restoreToUndo`).
       */
      undoPlacement?: UndoPlacement;
    };

/**
 * `createdAt` names the pick exactly (the receipt's Change heard it from `assignCopy`); a cart pick's
 * comes from the entry's own record instead. A pick made since, even on the same deck, is never it.
 */
export type UndoPlacement = { oracleId: string; deckId: string; createdAt?: string; restore?: { deckId: string; copies: number } };

/**
 * The pick an undo may drop: only one on a card the reverted entry wrote, only the named deck's, and
 * only the reservation row the press made, by its exact `created_at`: the entry's own record when the
 * entry made that pick, else the one the undo names. An undo naming any other card, no deck, or no
 * instant drops nothing, so a revert can never clear an unrelated reservation, nor a newer pick of
 * the same deck made since.
 */
export function placementToUndo(
  undo: UndoPlacement | undefined,
  entryRows: readonly Pick<HistoryRow, "oracleId" | "placed">[],
): { oracleId: string; deckId: string; createdAt: string } | null {
  if (!undo?.deckId) return null;
  // The row that recorded THIS pick when the entry has several rows for the card (two printings in one entry).
  const row = entryRows.find((r) => r.oracleId === undo.oracleId && r.placed?.deckId === undo.deckId)
    ?? entryRows.find((r) => r.oracleId === undo.oracleId);
  if (!row) return null;
  const own = row.placed?.deckId === undo.deckId ? row.placed.createdAt : undefined;
  const createdAt = own ?? undo.createdAt;
  if (!createdAt) return null;
  return { oracleId: undo.oracleId, deckId: undo.deckId, createdAt };
}

/**
 * The reservation an undo may put back: only the one the reverted entry's OWN press displaced, as
 * the entry recorded it (`HistoryRow.placed`), and only when the undo also drops the pick that
 * displaced it. A restore naming any other deck or count, or an entry that recorded no move, puts
 * back nothing, so a revert can never be used to write a reservation the press did not take away.
 */
export function restoreToUndo(
  undo: UndoPlacement | undefined,
  entryRows: readonly Pick<HistoryRow, "oracleId" | "placed">[],
): { deckId: string; copies: number; createdAt: string } | null {
  if (!undo?.restore || !undo.deckId) return null;
  const placed = entryRows.find((r) => r.oracleId === undo.oracleId && r.placed)?.placed;
  const was = placed?.displaced;
  if (!placed || placed.deckId !== undo.deckId || !was) return null;
  if (was.deckId !== undo.restore.deckId || was.copies !== undo.restore.copies) return null;
  return was;
}

/**
 * The picks a reverted entry made on its own, from its own record (`HistoryRow.placed`, written when the entry's `opts.assign`
 * created a reservation): what an undo that names none (History's Revert, a removal's Put back) drops and puts back, so a
 * reservation a press made never outlives the copy it went with (#2983). Only rows that recorded an exact `createdAt` name a
 * pick that can be dropped; the older reservation the press displaced comes back as it stood.
 */
export function entryPlacements(entryRows: readonly Pick<HistoryRow, "oracleId" | "placed">[]): UndoPlacement[] {
  const seen = new Set<string>();
  const out: UndoPlacement[] = [];
  for (const r of entryRows) {
    if (!r.placed?.createdAt || seen.has(`${r.oracleId}|${r.placed.deckId}`)) continue;
    seen.add(`${r.oracleId}|${r.placed.deckId}`);
    out.push({
      oracleId: r.oracleId,
      deckId: r.placed.deckId,
      ...(r.placed.displaced ? { restore: { deckId: r.placed.displaced.deckId, copies: r.placed.displaced.copies } } : {}),
    });
  }
  // Card claim locks are taken in one order everywhere (by card), so a multi-card revert cannot deadlock another write.
  return out.sort((x, y) => (x.oracleId < y.oracleId ? -1 : x.oracleId > y.oracleId ? 1 : 0));
}

export type ChangeOptions = {
  /** The caller's idempotency id, minted once per action and reused on every retry. */
  id: string;
  /**
   * The deck warning the player saw and confirmed. The check still runs: the save goes through
   * only while that warning covers what the change would do now (`warningCovers`).
   */
  confirmShort?: ShortDeck[];
  /** Refuse when the player already owns anything (a first import's promise). */
  onlyIfEmpty?: boolean;
  /**
   * Run every step and roll it all back, answering `preview` with what the change would do: the
   * rows it moves and every committed deck it would leave short. The preview a confirmation is
   * drawn from, computed by the write itself so the two cannot disagree. The upload stamp rolls
   * back with everything else, so an upload previewed is still unconfirmed.
   */
  dryRun?: boolean;
  /**
   * Also return the whole collection's copies per oracle id either side of the write, read under
   * the lock, so they differ by exactly this write. What an upload's arrivals receipt compares;
   * read outside the lock, another write could land between either read and this one.
   */
  ownedCounts?: boolean;
  /**
   * Where the change came from, for history: `shopping:<deck id>`, or `cartSource(deck ids)` from
   * the all-decks cart. Uploads set their own.
   */
  source?: string;
  /**
   * A trade confirm (plan `2026-12-04-trade-confirm`): an `edit` whose entry is written with the ledger kind `trade`, its
   * `source` `trade:<trade id>`. Honoured for `edit` only.
   */
  trade?: true;
  /**
   * I got it's receipt: one card's availability after the write, and before it as the same claims
   * snapshot less this write's copies. `before` and `after` are unexcluded (who holds each copy, by
   * seniority, the source deck in the queue); `afterFromDecks` is each of `deckIds`' own vantage,
   * the one its Shopping list draws, at one claim-model read per deck. The cart names none and reads
   * every deck off `after`'s allocation instead (`cartReceiptFacts`).
   */
  receipt?: {
    oracleId: string;
    deckIds: string[];
    /** The cart's line decks: what the roll-up still bills each of them, read under this write's locks. */
    owesFor?: string[];
  };
  /**
   * Refuse with `notInDeck` unless every one of `deckIds` holds `oracleId` (body or commander),
   * checked INSIDE the transaction with the deck rows locked `for update`, the lock every deck edit
   * takes first. A check before the transaction could pass, then see the card removed before the
   * write commits, and a purchase would be recorded for a deck that no longer wants it.
   */
  requireMember?: { deckIds: string[]; oracleId: string };
  /**
   * The cart's chooser (S1b): after the rows are written, give the copy to `deckId` by the same
   * reservation a pick writes (`assignCopyIn`, `set`), in this transaction. A refusal there refuses
   * the whole change with `assignRefused`, so a purchase never lands with a pick the player did not
   * get. The card's claim lock is taken before any deck row, the order a pick takes them in.
   */
  assign?: { oracleId: string; deckId: string };
  /**
   * Where an added copy goes, for Add Cards: every card this write RAISED, read in ONE
   * `loadAvailability` after the rows, inside this transaction, with each card's reservations
   * oldest first (the claim model's order), so the caller can say where each copy went
   * (`arrivalPlacement`) and build the chooser Change opens with no second read.
   */
  placements?: boolean;
  /**
   * Work an `add` does inside its own transaction, after its rows (and a precon's tokens) are written
   * and BEFORE the placements read and the entry: a start with "I own this precon" writes, commits and
   * reserves its deck here (`startPreconOwned`), so the copies are read as going to that deck and a
   * failure anywhere rolls the whole start back. Takes the transaction; never called on a retry.
   */
  inside?: (tx: Tx) => Promise<void>;
};

/** One raised card as the write saw it: the claims after, the copies it added, and its reservations. */
export type RaisedCard = {
  after: Availability;
  brought: number;
  /** The reservations the card's "before" is granted with: as they stood before the write's own work. */
  reservations: { deckId: string; copies: number }[];
};

export type ReceiptSnapshots = {
  /** `after`'s claims with this write's copies taken off `owned`: one snapshot, so the two cannot
   *  disagree about any other deck. Only `owned` and `claims`, which is all seniority reads. */
  before: Pick<Availability, "owned" | "claims"> | null;
  after: Availability | null;
  /** Keyed by each of `receipt.deckIds`. */
  afterFromDecks: Record<string, Availability | null>;
  /**
   * With `receipt.owesFor`: the copies of the card each of those decks is still billed (absent when
   * none), from its live list, in this same transaction, so it describes the instant `after` does.
   */
  owes?: Record<string, number>;
};

/**
 * What the warning's rows say beside a short deck (removal chooser R2, #2983): how many copies the deck lists, when it committed
 * the card (the allocation's `since`), the committed decks that keep a copy ahead of it, and how many copies are left. Read from
 * the same claims the shortfall is, so the row and the answer cannot disagree. Optional: a client that echoes an older warning
 * back (`confirmShort`) sends none, and `warningCovers` never reads it.
 */
export type ShortFacts = { listed: number; since: number | null; keepers: string[]; left: number };

export type ShortDeck = {
  deckId: string;
  deckName: string;
  oracleId: string;
  cardName: string;
  /** How many more copies this deck is short of than before the change. */
  short: number;
  facts?: ShortFacts;
};

/** The facts beside one short deck on one card, from the claims after the change. Null for a deck the allocation does not list. */
export function shortFacts(a: Pick<Availability, "owned" | "claims">, deckId: string): ShortFacts | null {
  const claimants = allocateClaims(a).filter((c) => !c.brew);
  const me = claimants.find((c) => c.deckId === deckId);
  if (!me) return null;
  return {
    listed: me.quantity,
    since: me.since,
    keepers: claimants.filter((c) => c.deckId !== deckId && c.allocated > 0).map((c) => c.deckName),
    left: a.owned,
  };
}

/**
 * The removal chooser's data (#2983): a card the change leaves with EXACTLY ONE copy and two or more committed decks
 * asking for it, so one authored reservation can say which deck keeps it. Every committed claimant, in the
 * allocation's order (reservations first, then `since`), with what it asks for and what it would hold now.
 * A claimant whose copy is its commander is flagged: a commander claim cannot be reserved.
 */
export type ShortChoice = {
  oracleId: string;
  cardName: string;
  claimants: { deckId: string; deckName: string; quantity: number; since: number | null; allocated: number; commander: boolean }[];
};

export type AppliedEntry = {
  id: string;
  seq: number;
  kind: EntryKind;
  rows: HistoryRow[];
  raised: number;
  lowered: number;
};

export type ChangeResult =
  | {
      status: "applied";
      entry: AppliedEntry;
      owned?: { before: OwnedCounts; after: OwnedCounts };
      /**
       * The committed decks this change left shorter, by the same rule as the warning (`newlyShort`),
       * whether or not a warning was confirmed. Empty when nothing went down. The upload receipt
       * freezes it, so the player is told afterwards what they agreed to beforehand.
       */
      short: ShortDeck[];
      /** With `opts.receipt` alone. */
      receipt?: ReceiptSnapshots;
      /** With `opts.placements`: each raised card a deck claims, by oracle id. */
      raised?: Record<string, RaisedCard>;
      /** A sync's counts, what its receipt draws. */
      sync?: SyncCounts;
      /** With `preconTokens`: the token oracle ids this entry marked owned (one already held is not). */
      tokensMarked?: string[];
      /**
       * With `opts.assign`: whether this write created the reservation, or found it already made,
       * and the other deck's reservation a move displaced.
       */
      assigned?: AssignReport;
    }
  /** Nothing would change. No entry is written. */
  | { status: "unchanged" }
  /**
   * This action's id already committed: the earlier write stands, and `entry` is it, so a retry
   * follows the same success path as the first submit. `rows` is empty once the entry is pruned.
   */
  | { status: "alreadyApplied"; entry: AppliedEntry }
  /** Another request already confirmed this upload. */
  | { status: "alreadyConfirmed" }
  /** `onlyIfEmpty` found a collection of `owned` copies. */
  | { status: "notEmpty"; owned: number }
  /** The collection moved since the player looked. `current` is each named row now. */
  | { status: "stale"; current: (CollectionItemIdentity & { quantity: number })[]; tokens?: TokenStale[] }
  /** Committed decks the change would leave short. Resend with these as `confirmShort` to save anyway. */
  | { status: "wouldShort"; decks: ShortDeck[]; choices?: ShortChoice[] }
  /** Cards the catalog no longer holds, by the name stored when they were written. */
  | { status: "missingCard"; names: string[] }
  /** The revert target is not the player's, aged out, or pruned. */
  | { status: "notFound" }
  /** One of `opts.requireMember`'s decks does not hold the card (any more). Nothing was written. */
  | { status: "notInDeck" }
  /** `opts.assign` was refused, for `reason`. Nothing was written. */
  | { status: "assignRefused"; reason: AssignRefusal }
  /** The revert target was already reverted, by `by`. */
  | { status: "alreadyReverted"; by: string }
  /** A sync with a conflict no answer decides. Nothing was written. */
  | { status: "undecided"; undecided: number }
  /** A sync with no base to merge against (`readSyncBase`). Nothing was written. */
  | { status: "noBase"; reason: "neverUploaded" | "noRecord" }
  /** A sync that would change no card and no token. Nothing was written, the upload stamp included. */
  | { status: "nothingToSync" }
  /** A `dryRun`: nothing was written. A sync's carries what the review draws. */
  | { status: "preview"; raised: number; lowered: number; rows: HistoryRow[]; decks: ShortDeck[]; sync?: SyncPreview };

/** What a sync's dry run reports beside the rows (plan, PR 1): every list whole; the action caps them. */
export type SyncPreview = {
  counts: SyncCounts;
  conflicts: SyncReviewRow[];
  kept: SyncReviewRow[];
  stale: Staleness;
  /** When the anchor (the file this one is compared with) was confirmed: every "since your <date> upload" names it. */
  anchorConfirmedAt: Date;
  /** Holdings the anchor's file holds that this file lacks or holds fewer of (`missingFromAnchor`). */
  missingFromAnchor: number;
  /** Conflicts, uncapped, whose file count is above the app's: the ones Only what it adds still asks. */
  raisingConflicts: number;
  /** The token rows the confirm would change; empty when the tokens stand as the file reads them. */
  tokenChanges: TokenChange[];
  /** No card and no token would change: the confirm answers `nothingToSync`. */
  nothing: boolean;
  /** What the confirm sends back as `expectedPlan`. */
  planDigest: string;
};

type EntryKind = (typeof collectionHistory.$inferSelect)["kind"];

// ---------------------------------------------------------------------------------------------
// The rules, pure.

const keyOf = (r: CollectionItemIdentity) => collectionItemKey(r);
const qty = (s: HistoryRowState | null) => s?.quantity ?? 0;
const stateOf = (h: Held): HistoryRowState => ({
  quantity: h.quantity, scryfallId: h.scryfallId, condition: h.condition,
  // The date rides on a before-side so a revert of a removal can put it back (`dateOf`).
  ...dateOf(h),
});
const identityOf = (r: CollectionItemIdentity): CollectionItemIdentity =>
  ({ oracleId: r.oracleId, setCode: r.setCode, collectorNumber: r.collectorNumber, finish: r.finish });

/** Two sides equal in every stored column, `null` (no row) included. */
export function sameState(a: HistoryRowState | null, b: HistoryRowState | null): boolean {
  if (a === null || b === null) return a === b;
  return a.quantity === b.quantity && a.scryfallId === b.scryfallId && a.condition === b.condition;
}

/**
 * A row's after-state with the clamp applied: a count at or below zero is NO ROW. Readers infer
 * ownership from a row existing, so a stored zero would still read as owned.
 */
export function settle(quantity: number, attrs: Omit<HistoryRowState, "quantity">): HistoryRowState | null {
  return quantity > 0 ? { quantity, ...attrs } : null;
}

/**
 * One planned row, or nothing when the two sides are identical. `moved` / `movedOut` tie the two rows of a
 * finish or set correction together (`HistoryRow.moved`); `inherits` is the date the arriving row takes from the
 * holding it replaces, so a correction keeps the card's added date.
 */
export type Planned = CollectionItemIdentity & {
  before: HistoryRowState | null;
  after: HistoryRowState | null;
  moved?: NonNullable<HistoryRow["moved"]>;
  movedOut?: true;
  inherits?: { addedAt?: string | null; addedExact?: boolean };
};

function planned(identity: CollectionItemIdentity, before: HistoryRowState | null, after: HistoryRowState | null): Planned[] {
  return sameState(before, after) ? [] : [{ ...identityOf(identity), before, after }];
}

/**
 * Ties the two rows of a finish or set correction together. Per card, exactly one holding going to zero and
 * exactly one new holding arriving is a correction: the copies stayed the player's own and only their printing
 * moved, so the two rows are marked and the arriving one inherits the old one's date (`inheritDate`, for an
 * edit). Any other shape (a merge into a held printing, a split, several rows) is left as the adds and removals
 * it is. `sameCondition` is the edit's check that the line kept its condition, which tells a re-picked line from
 * an added one; a revert has no such line.
 */
function pairCorrections<T extends Planned>(plan: T[], opts: { inheritDate: boolean; sameCondition: boolean }): T[] {
  const byCard = new Map<string, T[]>();
  for (const p of plan) byCard.set(p.oracleId, [...(byCard.get(p.oracleId) ?? []), p]);
  const out = new Map<T, T>();
  for (const group of byCard.values()) {
    if (group.length !== 2) continue;
    const gone = group.find((p) => p.before !== null && p.after === null);
    const arrived = group.find((p) => p.before === null && p.after !== null);
    if (!gone || !arrived) continue;
    if (opts.sameCondition && gone.before!.condition !== arrived.after!.condition) continue;
    out.set(gone, { ...gone, movedOut: true });
    out.set(arrived, {
      ...arrived,
      moved: { from: { setCode: gone.setCode, collectorNumber: gone.collectorNumber, finish: gone.finish }, quantity: gone.before!.quantity },
      ...(opts.inheritDate && gone.before!.addedAt !== undefined ? { inherits: dateOf(gone.before!) } : {}),
    });
  }
  return plan.map((p) => out.get(p) ?? p);
}

/** Normalizes upload items exactly as the insert would, and folds them to one per key. */
export function normalizeItems<T extends PendingItem>(items: T[]): (Held & { name?: string })[] {
  const byKey = new Map<string, Held & { name?: string }>();
  toCollectionItemValues("", items).forEach((v, i) => {
    if (!Number.isInteger(v.quantity) || v.quantity <= 0) {
      throw new Error(`collection item quantity must be a positive integer, got ${v.quantity}`);
    }
    const row: Held & { name?: string } = {
      oracleId: v.oracleId, setCode: v.setCode, collectorNumber: v.collectorNumber, finish: v.finish,
      quantity: v.quantity, scryfallId: v.scryfallId, condition: v.condition,
      name: items[i].name,
    };
    const existing = byKey.get(keyOf(row));
    if (existing) mergeHolding(existing, row);
    else byKey.set(keyOf(row), row);
  });
  return [...byKey.values()];
}

/** Replace: every held row not named goes, every named row is set to exactly what was named. */
export function planReplace(current: Map<string, Held>, items: Held[]): Planned[] {
  const next = new Map(items.map((i) => [keyOf(i), i]));
  const keys = new Set([...current.keys(), ...next.keys()]);
  return [...keys].flatMap((k) => {
    const c = current.get(k) ?? null;
    const n = next.get(k) ?? null;
    return planned((c ?? n)!, c && stateOf(c), n && stateOf(n));
  });
}

/**
 * Add: counts add, and a stored row is one more member of the group the upload's own
 * aggregation folds (`mergeHolding`), so a printing or condition that disagrees falls to null.
 */
export function planAdd(current: Map<string, Held>, items: Held[]): Planned[] {
  return items.flatMap((i) => {
    const c = current.get(keyOf(i)) ?? null;
    if (!c) return planned(i, null, stateOf(i));
    // The after side carries no date: it rides on the BEFORE side only (`HistoryRowState.addedAt`).
    const merged: HistoryRowState = { quantity: c.quantity, scryfallId: c.scryfallId, condition: c.condition };
    mergeHolding(merged, i);
    return planned(i, stateOf(c), merged);
  });
}

/**
 * Edit: each row is set to its new count. A row the player names that does not exist takes the
 * row's own `scryfallId` and `condition`, or starts bare without them.
 */
export function planEdit(current: Map<string, Held>, rows: EditRow[]): Planned[] {
  if (new Set(rows.map(keyOf)).size !== rows.length) {
    throw new Error("a collection edit names one row twice");
  }
  const plan = rows.flatMap((r) => {
    if (!Number.isInteger(r.quantity) || r.quantity < 0) {
      throw new Error(`collection edit quantity must be a non-negative integer, got ${r.quantity}`);
    }
    const c = current.get(keyOf(r)) ?? null;
    const before = c && stateOf(c);
    const attrs = c
      ? { scryfallId: c.scryfallId, condition: r.clearCondition ? null : c.condition }
      : { scryfallId: r.scryfallId ?? null, condition: r.condition ?? null };
    return planned(r, before, settle(r.quantity, attrs));
  });
  return pairCorrections(plan, { inheritDate: true, sameCondition: true });
}

/**
 * Holdings the editor's picture of the card no longer matches (`seen` is every holding it drew,
 * with its count): one it never showed (another tab added a printing) or one whose count moved,
 * touched by this edit or not. So a removal never leaves an unseen holding behind and a toast never
 * reports a total the card no longer has. No `seen` means no claim.
 */
export function unseenHoldings(current: Map<string, Held>, seen: SeenHolding[] | undefined): CollectionItemIdentity[] {
  if (!seen) return [];
  const known = new Map(seen.map((s) => [keyOf(s), s]));
  const moved: CollectionItemIdentity[] = [...current.values()].filter((h) => {
    const s = known.get(keyOf(h));
    return !s || s.quantity !== h.quantity || (s.condition ?? null) !== (h.condition ?? null);
  });
  // A holding the editor drew that is gone now has no row in `current`, and is stale all the same.
  const gone = seen.filter((s) => s.quantity > 0 && !current.has(keyOf(s)));
  return [...moved, ...gone];
}

/** Rows an edit named with an `expected` that today's count does not match. */
export function staleEdits(current: Map<string, Held>, rows: EditRow[]): CollectionItemIdentity[] {
  return rows.filter((r) => r.expected !== undefined && (current.get(keyOf(r))?.quantity ?? 0) !== r.expected);
}

/**
 * Revert: the INVERSE of the entry's own change, applied to today's collection (brief §F). A
 * row the entry raised by n loses n now, clamped at zero, so a revert can do less than the
 * entry did. The two non-key columns go back only where nobody has changed them since: a row
 * the revert recreates takes the entry's before, and a row still holding exactly the entry's
 * after-columns takes its before-columns.
 */
export function planRevert(current: Map<string, Held>, rows: HistoryRow[]): (Planned & { name: string })[] {
  const plan = rows.flatMap((r) => {
    const c = current.get(keyOf(r as CollectionItemIdentity)) ?? null;
    const delta = qty(r.after) - qty(r.before);
    const quantity = Math.max(0, (c?.quantity ?? 0) - delta);
    const source = r.before ?? r.after;
    const untouched = c !== null && r.after !== null
      && c.scryfallId === r.after.scryfallId && c.condition === r.after.condition;
    const attrs = c === null || untouched
      ? { scryfallId: source?.scryfallId ?? null, condition: source?.condition ?? null }
      : { scryfallId: c.scryfallId, condition: c.condition };
    // A row the revert BRINGS BACK takes the date its entry recorded (`restoredAdded` in `writeRows`).
    if (c === null && typeof source?.addedAt === "string") Object.assign(attrs, { addedAt: source.addedAt, addedExact: source.addedExact === true });
    return planned(r as CollectionItemIdentity, c && stateOf(c), settle(quantity, attrs))
      .map((p) => ({ ...p, name: r.name }));
  });
  // Undoing a correction is a correction the other way, so its own entry reads as one line too.
  const corrected = rows.some((r) => r.moved || r.movedOut);
  return corrected ? pairCorrections(plan, { inheritDate: false, sameCondition: false }) : plan;
}

/** Rows a revert would set to a count other than the one its confirmation showed. */
export function staleRevert(plan: Planned[], expected: Record<string, number>): boolean {
  const planKeys = new Set(plan.map(keyOf));
  if (Object.keys(expected).some((k) => !planKeys.has(k))) return true;
  return plan.some((p) => expected[keyOf(p)] !== qty(p.after));
}

/** How many rows went up and how many went down, for the history list. */
export function countMoves(rows: { before: HistoryRowState | null; after: HistoryRowState | null; moved?: HistoryRow["moved"]; movedOut?: true }[]) {
  let raised = 0;
  let lowered = 0;
  for (const r of rows) {
    // A correction's two rows are one move of the same copies: the row they left counts nothing, and the row
    // they landed on counts against the count the old holding held.
    if (r.movedOut) continue;
    const from = r.moved ? r.moved.quantity : qty(r.before);
    if (qty(r.after) > from) raised += 1;
    else if (qty(r.after) < from) lowered += 1;
  }
  return { raised, lowered };
}

/**
 * Per committed deck, how many copies of one card it is short, read off the claim model's own
 * allocation (`allocateClaims`: reservations first, then seniority) rather than a second copy of
 * it. COMMITTED claims only (plan Decision 5), never the draft-shaped buy rows; a brew was never
 * covered, so it is never named.
 */
export function committedShortfalls(a: Pick<Availability, "owned" | "claims">): Map<string, { name: string; short: number }> {
  // `allocateClaims` lists brews too, last; a shortfall names committed decks only.
  return new Map(allocateClaims(a)
    .filter((c) => !c.brew)
    .map((c) => [c.deckId, { name: c.deckName, short: Math.max(c.quantity - c.allocated, 0) }]));
}

/**
 * Whether the warning the player confirmed still covers what the change would do now: every deck
 * named now was named then, on the same card, short by no more. Anything else comes back as a
 * redrawn warning (brief §E: "a confirm re-checks against the collection as it is at that moment").
 */
export function warningCovers(acknowledged: ShortDeck[], now: ShortDeck[]): boolean {
  return now.every((d) => acknowledged.some((a) =>
    a.deckId === d.deckId && a.oracleId === d.oracleId && a.short >= d.short));
}

/**
 * A deck warning as a client sends it back with `confirmShort`. A Server Action's argument types
 * are a compile-time claim, so each entry is checked; a malformed one confirms nothing, and the
 * save then answers with the warning again.
 */
export function parseShortDecks(value: unknown): ShortDeck[] {
  if (!Array.isArray(value)) return [];
  return value.filter((d): d is ShortDeck =>
    typeof d === "object" && d !== null
    && typeof d.deckId === "string" && typeof d.oracleId === "string"
    && typeof d.deckName === "string" && typeof d.cardName === "string"
    && Number.isInteger(d.short));
}

const factsOf = (a: Pick<Availability, "owned" | "claims">, deckId: string): { facts?: ShortFacts } => {
  const facts = shortFacts(a, deckId);
  return facts ? { facts } : {};
};

/** The decks a change leaves shorter on a card than they were, and by how many. */
export function newlyShort(
  before: Map<string, Pick<Availability, "owned" | "claims">>,
  after: Map<string, Pick<Availability, "owned" | "claims">>,
  oracleIds: string[],
  names: Map<string, string>,
): ShortDeck[] {
  const out: ShortDeck[] = [];
  for (const oracleId of oracleIds) {
    const was = before.get(oracleId);
    const now = after.get(oracleId);
    if (!now) {
      // No row after the change: the card is no longer owned, and every committed claim on it
      // goes wholly short. A deck that was covered before reads that as its whole ask.
      if (!was) continue;
      for (const [deckId, b] of committedShortfalls(was)) {
        const claim = was.claims.find((c) => c.id === deckId)!;
        const whole = Math.max(claim.quantity, 0);
        if (whole > b.short) out.push({ deckId, deckName: b.name, oracleId, cardName: names.get(oracleId) ?? "", short: whole - b.short, ...factsOf({ owned: 0, claims: was.claims }, deckId) });
      }
      continue;
    }
    const prior = was ? committedShortfalls(was) : new Map<string, { short: number }>();
    for (const [deckId, n] of committedShortfalls(now)) {
      const grew = n.short - (prior.get(deckId)?.short ?? 0);
      if (grew > 0) out.push({ deckId, deckName: n.name, oracleId, cardName: names.get(oracleId) ?? "", short: grew, ...factsOf(now, deckId) });
    }
  }
  return out;
}

/**
 * The cards among `short` that leave exactly one copy and two or more committed claimants, with the claimants the
 * chooser draws (see `ShortChoice`). Brews are never named. Empty for a change that leaves no such card: the chooser
 * is offered only when the server says so, and the client never re-derives it (Hugh, 2026-11-20).
 */
export function shortChoices(
  after: Map<string, Pick<Availability, "owned" | "claims">>,
  short: readonly ShortDeck[],
  names: Map<string, string>,
  ignored: ReadonlySet<string> = new Set(),
): ShortChoice[] {
  const out: ShortChoice[] = [];
  for (const oracleId of new Set(short.map((d) => d.oracleId))) {
    const now = after.get(oracleId);
    if (!now || now.owned !== 1) continue;
    // A deck the change itself leaves out of the warning (`ignoredDecks`) is not offered as a keeper either.
    const claimants = allocateClaims(now).filter((c) => !c.brew && !ignored.has(c.deckId));
    if (claimants.length < 2) continue;
    out.push({
      oracleId,
      cardName: names.get(oracleId) ?? short.find((d) => d.oracleId === oracleId)?.cardName ?? "",
      claimants: claimants.map((c) => ({
        deckId: c.deckId, deckName: c.deckName, quantity: c.quantity, since: c.since,
        allocated: c.allocated, commander: c.commanderCopies > 0,
      })),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// The transaction.

/** Thrown inside the transaction to roll it back and report `result` instead. */
class Refused extends Error {
  constructor(readonly result: ChangeResult) {
    super(result.status);
  }
}

const entryKind = (change: CollectionChange, opts?: Pick<ChangeOptions, "trade">): EntryKind => {
  if (opts?.trade && change.kind === "edit") return "trade";
  switch (change.kind) {
    case "replace": return "upload_replace";
    case "add": return change.uploadId ? "upload_add" : "add";
    case "sync": return "upload_sync";
    case "edit": return "edit";
    case "revert": return "revert";
  }
};

const uploadOf = (change: CollectionChange) =>
  change.kind === "replace" || change.kind === "add" || change.kind === "sync" ? change.uploadId : undefined;

/** How a sync records the file's tokens (ruling 2): Replace's rule, except under Only what it adds. */
const syncTokenMode = (pick: SyncPick): TokenWriteMode => (pick === "additions" ? "additive" : "replace");

/**
 * The digest of what a sync would write: every planned row's key, before and after, sorted by key, the
 * token rows it would change, and the FINAL token state it would leave (`planTokenWrite`, precon
 * re-derivation included), so a change in the standing precon adds between preview and confirm moves it. The preview returns it and the confirm sends it back, so a confirm
 * whose re-plan under the lock differs from what the player reviewed refuses rather than writing it.
 */
export function planDigest(
  rows: readonly (CollectionItemIdentity & { before: HistoryRowState | null; after: HistoryRowState | null })[],
  tokens: readonly TokenChange[],
  tokenFinal: TokenFinal | null = null,
): string {
  const state = (s: HistoryRowState | null) => (s ? [s.quantity, s.scryfallId, s.condition] : null);
  const cards = rows.map((r) => [keyOf(r), state(r.before), state(r.after)] as const)
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const final = tokenFinal ? tokenFinalEntries(tokenFinal) : null;
  return createHash("sha256").update(JSON.stringify({ cards, tokens, final })).digest("hex");
}

/**
 * Applies one change to `userId`'s collection, in one transaction, in this order:
 *
 *  1. the per-user lock every collection write takes, uploads included;
 *  2. the ledger entry, keyed on `opts.id`, so a retry of this exact action finds it;
 *  3. the change's upload stamped confirmed, and the first-import check when asked for;
 *  4. today's rows, read under the lock, and the `expected` checks against them;
 *  5. the deck check when anything goes down, passed only by a confirmed warning that still holds;
 *  6. the rows, the finished entry, the player's scores cleared, and old entries pruned.
 *
 * Callers invalidate (`invalidateCollectionReaders`) after an `applied`, outside this function,
 * because a script or probe has no request to revalidate in.
 */
export async function applyCollectionChange(
  userId: string,
  change: CollectionChange,
  opts: ChangeOptions,
): Promise<ChangeResult> {
  // Normalized before the transaction: a malformed item is the caller's bug, and it throws
  // without having taken the lock.
  const items = change.kind === "replace" || change.kind === "add" || change.kind === "sync" ? normalizeItems(change.items) : [];
  const uploadId = uploadOf(change);
  // The combo writer's view of the write (menu and Home G1): what was held before and what the write added, told
  // after the commit. Null while the reader's combo kind is off, and for a preview.
  let combos: ComboDelta | null = null;
  // Set inside the transaction, under the per-user lock: this write is the account's first history entry (the funnel's `first_collection_action`).
  let firstWrite = false;
  try {
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);
      const comboWatch = opts.dryRun ? null : await comboWatchIn(tx, userId);
      // A precon add keeps the tokens it read on its entry, where revert chains derive ownership from;
      // a database without 0117 has neither that column nor the ownership it feeds.
      const preconTokens = change.kind === "add" && change.preconTokens && await tokenOwnershipTablesExist(tx)
        ? change.preconTokens
        : undefined;

      // ---- 2. The entry, first. Its id is the action's, so a committed twin conflicts here.
      const [claimed] = await tx.insert(collectionHistory)
        .values({
          id: opts.id,
          userId,
          kind: entryKind(change, opts),
          source: uploadId ? `csv_uploads:${uploadId}` : opts.source ?? null,
          raised: 0,
          lowered: 0,
          ...(preconTokens ? { preconTokens } : {}),
          // The clock at the insert, AFTER the per-user lock, so entries' times order as their
          // writes did. `now()`, the column default, is frozen before the lock wait, and an entry
          // queued behind a switch-off upload would read as older than it (`editsSinceUpload`).
          createdAt: sql`clock_timestamp()`,
        })
        .onConflictDoNothing({ target: collectionHistory.id })
        .returning({ seq: collectionHistory.seq });
      if (!claimed) {
        const [twin] = await tx.select().from(collectionHistory).where(eq(collectionHistory.id, opts.id));
        // A retry only if the committed entry IS this action: same player, same kind, and for a
        // revert the same target. Any other match is an id reused for a different action (a
        // client bug, or a revert sent with its target's own id), and reporting the earlier
        // entry as this one's success would claim a write that never happened.
        const sameAction = twin?.userId === userId && twin.kind === entryKind(change, opts)
          && (change.kind !== "revert" || twin.revertsId === change.entryId);
        if (sameAction) {
          throw new Refused({
            status: "alreadyApplied",
            entry: {
              id: twin.id, seq: Number(twin.seq), kind: twin.kind, rows: twin.rows ?? [],
              raised: twin.raised, lowered: twin.lowered,
            },
          });
        }
        // Never reported back as anything more specific: another player's id would confirm it exists.
        throw new Error("collection change id is already in use");
      }

      // The deck's membership, under the deck row's lock: the lock every deck edit takes first, so
      // no edit can remove the card between this check and the commit.
      if (opts.assign) await lockCardClaims(tx, userId, opts.assign.oracleId);
      if (opts.requireMember) {
        const ids = [...new Set(opts.requireMember.deckIds)].sort();
        const { oracleId } = opts.requireMember;
        // A statement per deck, in sorted order, so two writes naming overlapping decks lock them in
        // one order: Postgres does not promise `for update` takes its locks in `order by` order, so
        // the order has to be the statement sequence (as `pullCardFromDeck` does). Scoped to this
        // player: a deck id that is not theirs holds nothing of theirs.
        for (const id of ids) {
          const { rows: [own] } = await tx.execute(
            sql`select 1 from ${decks} where ${decks.id} = ${id} and ${decks.userId} = ${userId} for update`,
          );
          if (!own) throw new Refused({ status: "notInDeck" });
        }
        // And every one still holds the card, in one read.
        const { rows: [member] } = await tx.execute<{ held: boolean[] }>(sql`
          select array[${sql.join(ids.map((id) => proxiedMembership(id, oracleId)), sql`, `)}]::boolean[] as held
        `);
        if (!member || !member.held.every(Boolean)) throw new Refused({ status: "notInDeck" });
      }

      // ---- 3. The upload stamp is the upload's own lock, as in `replaceCollection`. The change's
      // own `uploadId` is the one id both the stamp and the entry's source read, so a write can
      // never confirm one upload while recording another.
      if (uploadId) {
        const stamped = await tx.update(csvUploads)
          // The clock at the stamp, AFTER the per-user lock, so uploads' stamps order as their
          // writes did. `now()` is frozen at the transaction's start, before the lock: two
          // concurrent confirms would commit in one order and stamp in the other, and every
          // reader of the newest upload (`editsSinceUpload`) would pick the wrong one.
          .set({ confirmedAt: sql`clock_timestamp()` })
          .where(and(
            eq(csvUploads.id, uploadId),
            eq(csvUploads.userId, userId),
            isNull(csvUploads.confirmedAt),
          ))
          .returning({ id: csvUploads.id });
        if (stamped.length === 0) throw new Refused({ status: "alreadyConfirmed" });
      }
      if (opts.onlyIfEmpty) {
        const [{ owned }] = await tx
          .select({ owned: sql<number>`coalesce(sum(${collectionItems.quantity}), 0)::int` })
          .from(collectionItems)
          .where(eq(collectionItems.userId, userId));
        if (owned > 0) throw new Refused({ status: "notEmpty", owned });
      }

      // ---- 4. Today's rows, and the plan against them.
      let target: { rows: HistoryRow[] | null; collected: CollectedLine[] | null } | undefined;
      // The hand-layer rows this entry changed (an edit or add's token lines, or a revert's inverse), kept on the entry.
      let tokenRows: HandRow[] = [];
      const ignoredDecks = new Set<string>();
      let startRelease: PreconRelease | null = null;
      if (change.kind === "revert") {
        const [row] = await tx.select({
          rows: collectionHistory.rows,
          tokenRows: collectionHistory.tokenRows,
          collected: collectionHistory.collected,
          revertedBy: collectionHistory.revertedBy,
          source: collectionHistory.source,
        })
          .from(collectionHistory)
          .where(and(
            eq(collectionHistory.id, change.entryId),
            eq(collectionHistory.userId, userId),
            sql`${collectionHistory.createdAt} >= now() - make_interval(days => ${HISTORY_RETENTION_DAYS})`,
          ));
        if (!row || row.rows === null) throw new Refused({ status: "notFound" });
        // ONE REVERT PER ENTRY, by a conditional stamp: no row back means another revert won.
        const won = await tx.update(collectionHistory)
          .set({ revertedBy: opts.id })
          .where(and(eq(collectionHistory.id, change.entryId), isNull(collectionHistory.revertedBy)))
          .returning({ id: collectionHistory.id });
        if (won.length === 0) throw new Refused({ status: "alreadyReverted", by: row.revertedBy ?? "" });
        // Set only now that the target is known to exist and be this player's; the column's
        // unique constraint then backs the stamp above.
        await tx.update(collectionHistory)
          .set({ revertsId: change.entryId })
          .where(eq(collectionHistory.id, opts.id));
        target = row;
        // A trade whose copies this takes out, or puts back, reads as the collection now stands.
        await followTradeRevert(tx, userId, { id: opts.id, entryId: change.entryId });
        // A precon's tokens go with its cards, and come back with them when a revert is reverted.
        await syncPreconTokens(tx, userId);
        // The token counts the entry set by hand go back as they were; the revert's own entry records what it actually applied (a row a later edit changed is skipped), so reverting the revert restores them.
        if (row.tokenRows && row.tokenRows.length > 0) {
          tokenRows = await revertTokenRows(tx, userId, row.tokenRows);
        }
        // And the copies a start with "I own this precon" reserved to its deck: they are leaving. Locked here, in
        // the order every reservation write takes them, and DROPPED only after the deck check reads its "before":
        // read without them, the box's copies would go by seniority to older decks that are short of them, and the
        // revert would warn that it leaves those decks short when they were short already.
        startRelease = await lockPreconReservations(tx, userId, change.entryId);
        if (change.ignoreDeckId !== undefined && row.source === `shopping:${change.ignoreDeckId}`) {
          ignoredDecks.add(change.ignoreDeckId);
        }
        // Only decks the entry itself recorded: an undo naming any other deck exempts nothing.
        const listed = cartSourceDecks(row.source);
        if (change.ignoreDeckIds !== undefined && listed) {
          for (const id of change.ignoreDeckIds) if (listed.includes(id)) ignoredDecks.add(id);
        }
        // THE PICK GOES WITH THE COPY, before the deck check reads its "before": it drops the pick
        // this press made (a cart pick it created, or a Change on the receipt), so a reservation
        // left standing cannot hand the next copy to the deck this press chose. A cart pick that
        // MOVED an older reservation (A to B) puts A back as it stood, from the entry's own record;
        // a Change on the receipt records nothing, so its move drops B and A stays gone. Under the
        // card's claim lock, which every reservation write takes.
        // The press names its pick (I got it, the cart), or else the entry's own record does: a revert from History and a
        // removal's Put back name none, and the keeper's reservation still goes with the copy.
        // When an undo puts a reservation back it locks that deck's row, and the prune after the plan then locks
        // the revert's lowered cards. So, only then, every card the entry names is locked first, in sorted order
        // (the lowered cards are among them, and the prune's lock is then a no-op): no card lock is ever first taken
        // behind a deck lock a pick write would wait on. A revert that restores nothing locks no deck here, and a
        // large import's revert pays for no locks it does not need.
        const undos = change.undoPlacement ? [change.undoPlacement] : entryPlacements(row.rows);
        if (undos.some((u) => u.restore)) {
          for (const id of [...new Set((row.rows ?? []).map((r) => r.oracleId))].sort()) await lockCardClaims(tx, userId, id);
        }
        for (const undo of undos) {
          const drop = placementToUndo(undo, row.rows);
          if (drop) {
            await lockCardClaims(tx, userId, drop.oracleId);
            const dropped = await tx.delete(cardAssignments).where(and(
              eq(cardAssignments.userId, userId),
              eq(cardAssignments.oracleId, drop.oracleId),
              eq(cardAssignments.deckId, drop.deckId),
              sql`${cardAssignments.createdAt} = ${drop.createdAt}::timestamp`,
            )).returning({ deckId: cardAssignments.deckId });
            const restore = dropped.length > 0 ? restoreToUndo(undo, row.rows) : null;
            // Only once the press's own pick went, never over a row the restored deck already holds,
            // and only for a deck the player still has. Another deck's reservation does not block it:
            // a card carries a reservation per pick (several picks), and the press moved only the oldest. Under that deck's row lock (after the card's, the order every reservation
            // write takes), and swept by the deck's own prune: a deck that has since stopped claiming
            // the card (a commit without it, a proxy) gets no reservation back.
            if (restore) {
              await tx.execute(sql`select id from decks where id = ${restore.deckId} and user_id = ${userId} for update`);
              await tx.execute(sql`
                insert into card_assignments (user_id, oracle_id, deck_id, copies, created_at)
                select ${userId}, ${drop.oracleId}, d.id, ${restore.copies}, ${restore.createdAt}::timestamp
                from decks d
                where d.id = ${restore.deckId} and d.user_id = ${userId}
                  and not exists (
                    select 1 from card_assignments a
                    where a.user_id = ${userId} and a.oracle_id = ${drop.oracleId} and a.deck_id = ${restore.deckId}
                  )
              `);
              await pruneOrphanAssignments(tx, restore.deckId);
            }
          }
        }
      }

      const named: CollectionItemIdentity[] =
        change.kind === "edit" ? change.rows
        : change.kind === "revert" ? (target!.rows as CollectionItemIdentity[])
        : items;
      const current = await readHeld(tx, userId, change.kind === "replace" || change.kind === "sync" ? null : named);
      let syncPreview: SyncPreview | undefined;

      let plan: (Planned & { name?: string })[];
      switch (change.kind) {
        case "replace": plan = planReplace(current, items); break;
        case "add": plan = planAdd(current, items); break;
        case "edit": {
          const stale = [...staleEdits(current, change.rows), ...unseenHoldings(current, change.seen)];
          if (stale.length > 0) throw new Refused({ status: "stale", current: currentOf(current, stale) });
          plan = planEdit(current, change.rows);
          break;
        }
        case "revert": {
          plan = planRevert(current, target!.rows!);
          if (change.expected && staleRevert(plan, change.expected)) {
            throw new Refused({ status: "stale", current: currentOf(current, target!.rows as CollectionItemIdentity[]) });
          }
          break;
        }
        case "sync": {
          // The base under this write's own lock, so no upload confirmed in between can move it.
          // The base EXCLUDES this upload: it was stamped confirmed above, in this transaction.
          const base = await readSyncBase(userId, tx, { excludeUploadId: change.uploadId });
          if ("unavailable" in base) throw new Refused({ status: "noBase", reason: base.unavailable });
          const merged = planSync({ base: base.anchor.items, app: current, file: items, pick: change.pick, answers: change.answers });
          plan = merged.rows;
          const tokenState = change.tokens ? await readTokenState(tx, userId) : null;
          const mode = syncTokenMode(change.pick);
          // The hand layer is its own tables, which a Sync never writes: the file's tokens go in whole.
          const tokenPlan = tokenState && change.tokens ? planTokenWrite(mode, tokenState, change.tokens) : null;
          const tokenChanges = tokenPlan?.changes ?? [];
          const digest = planDigest(plan, tokenChanges, tokenPlan?.final ?? null);
          // The file folded per holding key as the anchor's items are, so a key on two rows counts once, summed.
          const fileItems = quantitiesOf(items);
          syncPreview = {
            counts: merged.counts,
            conflicts: merged.conflicts,
            kept: merged.kept,
            stale: staleness(fileItems, base.anchor.items, base.earlier.map((e) => e.items)),
            anchorConfirmedAt: base.anchor.confirmedAt,
            missingFromAnchor: missingFromAnchor(base.anchor.items, fileItems),
            raisingConflicts: merged.conflicts.filter((r) => r.file > r.app).length,
            tokenChanges,
            nothing: nothingToSync(merged, tokenChanges.length),
            planDigest: digest,
          };
          if (!opts.dryRun) {
            if (merged.counts.undecided > 0) throw new Refused({ status: "undecided", undecided: merged.counts.undecided });
            // Required: a confirm that names no plan, or another one, writes nothing.
            if (change.expectedPlan !== digest) throw new Refused({ status: "stale", current: currentOf(current, plan) });
            // Thrown, so the upload stamp and the entry roll back with everything else.
            if (syncPreview.nothing) throw new Refused({ status: "nothingToSync" });
          }
          break;
        }
      }
      // A replace keeps its entry when nothing moved: it is still the record of that upload. So
      // does a revert, because the entry it reverts has to be marked reverted either way.
      // Token counts are part of the change: an edit that moves only a token still writes its entry.
      if ((change.kind === "edit" || change.kind === "add") && change.tokenRows && change.tokenRows.length > 0) {
        const applied = await applyTokenLines(tx, userId, change.kind, change.tokenRows);
        if (applied.stale.length > 0) throw new Refused({ status: "stale", current: [], tokens: applied.stale });
        tokenRows = applied.rows;
      }
      if (plan.length === 0 && tokenRows.length === 0 && !uploadId && change.kind !== "revert") throw new Refused({ status: "unchanged" });

      // ---- Names, and the catalog check a revert or an add can fail.
      const ids = [...new Set(plan.map((p) => p.oracleId))];
      const catalog = new Map<string, string>(ids.length === 0 ? [] : (await tx
        .select({ oracleId: cards.oracleId, name: cards.name })
        .from(cards)
        .where(inArray(cards.oracleId, ids))).map((c) => [c.oracleId, c.name]));
      const given = new Map(items.filter((i) => i.name).map((i) => [i.oracleId, i.name!]));
      const nameOf = (p: Planned & { name?: string }) =>
        catalog.get(p.oracleId) ?? p.name ?? given.get(p.oracleId) ?? "";
      const missing = plan.filter((p) => p.after !== null && !catalog.has(p.oracleId));
      if (missing.length > 0) {
        throw new Refused({ status: "missingCard", names: [...new Set(missing.map(nameOf))] });
      }
      const rows: HistoryRow[] = plan.map((p) => ({
        oracleId: p.oracleId, setCode: p.setCode, collectorNumber: p.collectorNumber, finish: p.finish,
        name: nameOf(p), before: p.before, after: p.after,
        ...(p.moved ? { moved: p.moved } : {}),
        ...(p.movedOut ? { movedOut: true as const } : {}),
      }));

      // ---- 5. The deck check brackets the write: claims before, the rows, claims after.
      const lowered = [...new Set(plan.filter((p) => qty(p.after) < qty(p.before)).map((p) => p.oracleId))];
      const ownedBefore = opts.ownedCounts && !opts.dryRun ? await readOwnedCounts(tx, userId) : null;
      const claimsBefore = lowered.length > 0 ? await loadAvailability(userId, { oracleIds: lowered }, tx) : null;
      if (startRelease) await dropPreconReservations(tx, userId, startRelease);
      // ONE claims snapshot for the receipt's before and after. Claim writers (a commit, a deck
      // edit) take no collection lock, so two reads either side of the write could straddle another
      // deck's commit and credit this purchase with it. `before` is that same snapshot less the
      // copies this write added, which is exactly what the write changed.
      //
      // With a pick, `opts.assign` also moved a reservation, which that snapshot carries and
      // `owned` cannot take back: `before` would credit the pick as already made. So the
      // reservations as they stood before the pick (read under the card's claim lock, which every
      // reservation write takes) are granted again over the same snapshot (`regrant`).
      const receiptSnapshots = async (oracleId: string): Promise<ReceiptSnapshots> => {
        const after = await receiptOf();
        const added = plan
          .filter((p) => p.oracleId === oracleId)
          .reduce((n, p) => n + qty(p.after) - qty(p.before), 0);
        return {
          before: after
            ? priorReservations
              ? regrant({ ...after, owned: after.owned - added }, priorReservations)
              : { ...after, owned: after.owned - added }
            : null,
          after,
          afterFromDecks: Object.fromEntries(await Promise.all(
            opts.receipt!.deckIds.map(async (id) => [id, await receiptOf(id)] as const),
          )),
          ...(opts.receipt!.owesFor
            ? {
                owes: Object.fromEntries((await loadDeckBuyRows(userId, opts.receipt!.owesFor, tx))
                  .filter((r) => r.oracleId === oracleId)
                  .map((r) => [r.deckId, r.quantity])),
              }
            : {}),
        };
      };
      const receiptOf = async (excludeDeckId?: string) => opts.receipt
        ? (await loadAvailability(userId, { oracleIds: [opts.receipt.oracleId], excludeDeckId }, tx))
          .get(opts.receipt.oracleId) ?? null
        : null;

      const priorReservations = opts.assign && opts.receipt && !opts.dryRun
        ? await tx.select({ deckId: cardAssignments.deckId, copies: cardAssignments.copies })
          .from(cardAssignments)
          .where(and(eq(cardAssignments.userId, userId), eq(cardAssignments.oracleId, opts.assign.oracleId)))
          .orderBy(cardAssignments.createdAt, cardAssignments.deckId)
        : null;

      // ---- 6. The rows.
      // When a NEW holding arrived: a file's holdings arrive exactly only into a collection that had content
      // (`hadHoldings`, read under the lock), a hand change's always. A holding the collection already has keeps
      // its date through any of it.
      const filed = change.kind === "replace" || change.kind === "sync" || (change.kind === "add" && uploadId !== undefined);
      const arrival: Arrival = filed
        ? fileArrival(new Date(), (await tx.select({ one: sql<number>`1` }).from(collectionItems)
          .where(eq(collectionItems.userId, userId)).limit(1)).length > 0)
        : handArrival(new Date());
      if (change.kind === "replace") {
        await tx.delete(collectionItems).where(eq(collectionItems.userId, userId));
        const values = items.map((i) => {
          const held = current.get(keyOf(i));
          const added = addedFor(held && { addedAt: held.addedAt ? new Date(held.addedAt) : null, addedExact: held.addedExact === true }, arrival);
          return { userId, ...identityOf(i), ...stateOf(i), ...added };
        });
        for (let i = 0; i < values.length; i += INSERT_BATCH) {
          await tx.insert(collectionItems).values(values.slice(i, i + INSERT_BATCH));
        }
      } else {
        await writeRows(tx, userId, plan, arrival, change.kind === "add" && !filed);
      }
      const assigned: AssignReport = { created: false };
      if (opts.assign && !opts.dryRun) {
        const refused = await assignCopyIn(tx, userId, opts.assign.oracleId, opts.assign.deckId, "set", assigned);
        if (refused) throw new Refused({ status: "assignRefused", reason: refused });
        // On the entry itself, so a retry answers as this request does and the undo knows what the
        // press moved (`restoreToUndo`). Only a reservation this press wrote.
        const card = assigned.created ? rows.find((r) => r.oracleId === opts.assign!.oracleId) : undefined;
        if (card) {
          card.placed = {
            deckId: opts.assign.deckId,
            ...(assigned.createdAt ? { createdAt: assigned.createdAt } : {}),
            ...(assigned.displaced ? { displaced: assigned.displaced } : {}),
          };
        }
      }
      // The tokens this UPLOAD read, and the marker that they were read, in the same transaction as the
      // rows: a failure rolls the whole confirm back. Only an upload (it carries an id) records tokens;
      // the Add cards sheet does not. An upload that read no token still writes the marker.
      if (change.kind === "replace" || change.kind === "add") {
        await recordUploadTokens(tx, userId, uploadId, change.kind, change.tokens);
      } else if (change.kind === "sync") {
        await recordUploadTokens(tx, userId, uploadId, syncTokenMode(change.pick), change.tokens);
      }
      const tokensMarked = preconTokens
        ? await syncPreconTokens(tx, userId, opts.id)
        : undefined;
      // The reservations the arriving copies are placed against, read BEFORE the inside work: a start reserves
      // the box's copies to its new deck in there, and "Went to" granted with those would hand the new deck an
      // older copy in its "before" and credit the arriving one to the next deck in the queue.
      const insideBefore = opts.placements && opts.inside && change.kind === "add"
        ? await readRaisedReservations(tx, userId, raisedIds(plan))
        : undefined;
      if (opts.inside && change.kind === "add") await opts.inside(tx);

      // A removal can leave a card more picks than copies (several picks, G4): the newest go, the chooser's own pick
      // aside. BEFORE the deck check reads its "after", so the warning names the decks the write really leaves short
      // (the chooser's pick is the newest, and read with every pick standing it would look short instead); a refusal
      // or a preview throws and rolls the prune back with everything else.
      if (lowered.length > 0) await pruneExcessPicks(tx, userId, lowered, opts.assign);
      const moves = countMoves(rows);
      let short: ShortDeck[] = [];
      if (claimsBefore) {
        const claimsAfter = await loadAvailability(userId, { oracleIds: lowered }, tx);
        const names = new Map(rows.map((r) => [r.oracleId, r.name]));
        const decks = newlyShort(claimsBefore, claimsAfter, lowered, names)
          .filter((d) => !ignoredDecks.has(d.deckId));
        if (opts.dryRun) throw new Refused({ status: "preview", ...moves, rows, decks, ...(syncPreview ? { sync: syncPreview } : {}) });
        if (decks.length > 0 && !warningCovers(opts.confirmShort ?? [], decks)) {
          const choices = shortChoices(claimsAfter, decks, names, ignoredDecks);
          throw new Refused({ status: "wouldShort", decks, ...(choices.length > 0 ? { choices } : {}) });
        }
        short = decks;
      }
      if (opts.dryRun) throw new Refused({ status: "preview", ...moves, rows, decks: [], ...(syncPreview ? { sync: syncPreview } : {}) });

      // A sync's summary on its own upload (G9; no column): the pick is what `readSyncBase` reads to decide
      // whether this upload anchors the next sync, and the rest is what its receipt and History draw.
      if (change.kind === "sync" && syncPreview) {
        // The tokens it changed are the review's own figure (`changedTokenCount`), and the cards it changed
        // are the entry's rows, so the receipt, History and Revert say what the review said.
        const summary: StoredSyncSummary = storedSyncSummary(change.pick, syncPreview.counts, syncPreview.tokenChanges, rows.length);
        await tx.update(csvUploads)
          .set({ previewPayload: sql`${csvUploads.previewPayload} || jsonb_build_object('syncSummary', ${JSON.stringify(summary)}::jsonb)` })
          .where(and(eq(csvUploads.id, change.uploadId), eq(csvUploads.userId, userId)));
      }

      // Where the arriving copies went, read before the entry is written so the entry keeps it (wentTo).
      const raised = opts.placements ? await raisedCards(tx, userId, plan, insideBefore) : undefined;
      if (raised) annotateWentTo(rows, wentByOracle(raised));
      await tx.update(collectionHistory)
        .set({ rows, ...moves, ...(tokenRows.length > 0 ? { tokenRows } : {}) })
        .where(eq(collectionHistory.id, opts.id));
      // Every score component derives from the collection (plan Decision 4).
      await tx.delete(commanderScores).where(eq(commanderScores.userId, userId));
      // The wishlist lines the reverted entry collected come back with its copies' leaving.
      if (target?.collected) await restoreCollectedIn(tx, userId, target.collected);
      // A wishlist line the collection now reaches leaves as collected, with this write (Social R2 G5), and stays on the entry for its revert.
      const collected = await sweepCollectedIn(tx, userId);
      if (collected.length > 0) await tx.update(collectionHistory).set({ collected }).where(eq(collectionHistory.id, opts.id));
      combos = await comboDeltaIn(tx, userId, comboWatch);
      // The funnel's `first_collection_action`: no OTHER history entry of this account exists. Read here, under the same per-user lock that
      // serializes writes, so of two simultaneous first writes exactly one sees none. Retention PRUNES an entry's rows but keeps the entry itself
      // (below), so an old account never reads as new. An edit or a revert needs holdings, so a first entry is an import or an add.
      if (!opts.dryRun && (change.kind === "replace" || change.kind === "add" || change.kind === "sync")) {
        const [other] = await tx.select({ id: collectionHistory.id }).from(collectionHistory)
          .where(and(eq(collectionHistory.userId, userId), ne(collectionHistory.id, opts.id))).limit(1);
        firstWrite = !other;
      }
      // Retention PRUNES rather than deletes: the entry's id is the only record that an action
      // applied, so deleting it would let a very late retry apply again.
      await tx.update(collectionHistory)
        .set({ rows: null, collected: null, prunedAt: sql`now()` })
        .where(and(
          eq(collectionHistory.userId, userId),
          isNull(collectionHistory.prunedAt),
          lt(collectionHistory.createdAt, sql`now() - make_interval(days => ${HISTORY_RETENTION_DAYS})`),
        ));

      return {
        status: "applied" as const,
        entry: { id: opts.id, seq: Number(claimed.seq), kind: entryKind(change, opts), rows, ...moves },
        short,
        ...(ownedBefore ? { owned: { before: ownedBefore, after: await readOwnedCounts(tx, userId) } } : {}),
        ...(opts.receipt ? { receipt: await receiptSnapshots(opts.receipt.oracleId) } : {}),
        ...(raised ? { raised } : {}),
        ...(opts.assign ? { assigned } : {}),
        ...(tokensMarked ? { tokensMarked } : {}),
        ...(syncPreview ? { sync: syncPreview.counts } : {}),
      };
    });
    // A bulk write leaves the planner's statistics behind the rows (R1): refresh before any reader rebuilds.
    // A replace rewrites the whole collection, whatever its size; the other kinds write the entry's rows.
    if (result.status === "applied" && !opts.dryRun) {
      if (change.kind === "replace") await analyzeCollectionItems();
      else await refreshCollectionStats(result.entry.rows.length);
    }
    // Assigned inside the transaction's callback, which narrowing cannot see.
    const delta = combos as ComboDelta | null;
    if (delta) await afterCommit("combo notice", () => noticeCombos(db, userId, delta));
    // Sent after the commit, inside the request: the send needs the request's headers and registers its own `after()`. A failure never fails the write.
    if (firstWrite && result.status === "applied") {
      try {
        await trackFunnel("first_collection_action", { account: userId }, { source: change.kind === "add" ? "add" : "import" });
      } catch {
        // Analytics never reaches the reader.
      }
    }
    return result;
  } catch (error) {
    if (error instanceof Refused) return error.result;
    throw error;
  }
}

/** The start's reservations a revert releases: each started deck and the cards locked for it. */
type PreconRelease = { deckId: string; oracleIds: string[] }[];

/**
 * Takes the claim locks for the reservations the start made for add `entryId` (`startPreconOwned`), each
 * card's lock sorted, as every reservation write takes it, and names what `dropPreconReservations` will
 * drop. Two steps so a revert can read the deck check's "before" with the reservations still standing, under
 * locks it took where it always took them. Null when the entry started no deck.
 */
async function lockPreconReservations(tx: Tx, userId: string, entryId: string): Promise<PreconRelease | null> {
  const started = await tx.select({ id: decks.id }).from(decks)
    .where(and(eq(decks.userId, userId), eq(decks.preconAddEntryId, entryId)));
  const release: PreconRelease = [];
  for (const deck of started) {
    // The cards to lock, read before the locks only to name them: the delete re-applies the timestamp
    // bound under them, so a reservation the chooser replaced in between is never taken.
    const ids = [...new Set((await tx.select({ oracleId: cardAssignments.oracleId }).from(cardAssignments)
      .where(and(eq(cardAssignments.userId, userId), eq(cardAssignments.deckId, deck.id)))).map((r) => r.oracleId))].sort();
    if (ids.length === 0) continue;
    for (const id of ids) await lockCardClaims(tx, userId, id);
    release.push({ deckId: deck.id, oracleIds: ids });
  }
  return release.length > 0 ? release : null;
}

/**
 * Drops the reservations `lockPreconReservations` locked. Only the START's own: written in the deck's own
 * transaction, so stamped no later than the deck, while a copy the player gives that deck later through
 * the chooser is stamped after it and stays. Reverting that revert brings the copies back but not the
 * reservations: they then go where the claim model's order sends them.
 */
async function dropPreconReservations(tx: Tx, userId: string, release: PreconRelease): Promise<void> {
  for (const { deckId, oracleIds: ids } of release) {
    const deck = { id: deckId };
    await tx.delete(cardAssignments).where(and(
      eq(cardAssignments.userId, userId), eq(cardAssignments.deckId, deck.id), inArray(cardAssignments.oracleId, ids),
      // In SQL, never through a JS Date: a Date keeps milliseconds, and a reservation stamped in the deck's own
      // transaction carries the same microseconds as the deck, which a truncated bound would read as later.
      lte(cardAssignments.createdAt, sql`(select d.created_at from decks d where d.id = ${deck.id})`),
    ));
  }
}

/** How many copies `plan` raised, by card. */
function broughtBy(plan: Planned[]): Map<string, number> {
  const brought = new Map<string, number>();
  for (const p of plan) {
    const d = qty(p.after) - qty(p.before);
    if (d > 0) brought.set(p.oracleId, (brought.get(p.oracleId) ?? 0) + d);
  }
  return brought;
}

/** The cards `plan` raised, sorted: the order every reservation write takes their claim locks in. */
const raisedIds = (plan: Planned[]): string[] => [...broughtBy(plan).keys()].sort();

type Reservations = Map<string, { deckId: string; copies: number }[]>;

/**
 * The reservations on `ids`, in the model's order, UNDER EACH CARD'S CLAIM LOCK, which every reservation
 * write takes first, so a pick in another tab cannot land between this read and the allocation read
 * beside it and pair one with the other's order. Sorted, so two writes locking overlapping cards take
 * them in one order; a lock this transaction already holds is taken again for nothing.
 */
async function readRaisedReservations(tx: Tx, userId: string, ids: string[]): Promise<Reservations> {
  for (const id of ids) await lockCardClaims(tx, userId, id);
  const reservations: Reservations = new Map();
  if (ids.length === 0) return reservations;
  for (const r of await tx.select({ oracleId: cardAssignments.oracleId, deckId: cardAssignments.deckId, copies: cardAssignments.copies })
    .from(cardAssignments)
    .where(and(eq(cardAssignments.userId, userId), inArray(cardAssignments.oracleId, ids)))
    .orderBy(cardAssignments.createdAt, cardAssignments.deckId)) {
    reservations.set(r.oracleId, [...(reservations.get(r.oracleId) ?? []), { deckId: r.deckId, copies: r.copies }]);
  }
  return reservations;
}

/**
 * Every card `plan` raised, read after the write in one claim-model read. A card no deck claims is left
 * out: it went nowhere. Each carries the reservations its "before" is granted with (`arrivalPlacement`):
 * `prior` when the caller read them before work of its own reserved copies (a precon start), else the ones
 * standing now.
 */
async function raisedCards(
  tx: Tx,
  userId: string,
  plan: Planned[],
  prior?: Reservations,
): Promise<Record<string, RaisedCard>> {
  const brought = broughtBy(plan);
  if (brought.size === 0) return {};
  const ids = [...brought.keys()].sort();
  // `prior` was read under these same cards' claim locks, which this transaction still holds.
  const reservations = prior ?? await readRaisedReservations(tx, userId, ids);
  const availability = await loadAvailability(userId, { oracleIds: ids }, tx);
  const out: Record<string, RaisedCard> = {};
  for (const [oracleId, after] of availability) {
    if (after.claims.length === 0) continue;
    out[oracleId] = { after, brought: brought.get(oracleId) ?? 0, reservations: reservations.get(oracleId) ?? [] };
  }
  return out;
}

/** Rows written in one statement each way: deletes for a zero, one upsert for the rest. */
const INSERT_BATCH = 500;

/**
 * The rows `writeRows` upserts. `stagger` (a hand add) stamps the plan's i-th NEW holding `i` ms after the
 * arrival, so holdings saved together keep the order they were added in: the Date added sort reads the stamp, and
 * one shared stamp tied them to name order.
 */
export function keptRows(userId: string, plan: Planned[], arrival: Arrival, stagger: boolean) {
  let arrived = 0;
  return plan.filter((p) => p.after !== null).map((p) => ({
    userId, ...identityOf(p),
    quantity: p.after!.quantity, scryfallId: p.after!.scryfallId, condition: p.after!.condition,
    // Only a NEW row takes these: the upsert below leaves a standing holding's date alone. A revert of a
    // removal brings the row back with the date its entry recorded.
    // A corrected holding keeps the old row's date even when that row was never dated: null stays null.
    ...(p.inherits && p.inherits.addedAt === null
      ? { addedAt: null, addedExact: false }
      : restoredAdded(p.inherits ?? p.after, stagger ? { ...arrival, now: new Date(arrival.now.getTime() + (p.before === null ? arrived++ : arrived)) } : arrival)),
  }));
}

async function writeRows(tx: Tx, userId: string, plan: Planned[], arrival: Arrival, stagger = false): Promise<void> {
  const gone = plan.filter((p) => p.after === null);
  if (gone.length > 0) {
    // sql.param keeps each array ONE parameter; a bare array expands to a parameter list.
    await tx.execute(sql`
      delete from collection_items ci
      using unnest(
        ${sql.param(gone.map((g) => g.oracleId))}::uuid[],
        ${sql.param(gone.map((g) => g.setCode))}::text[],
        ${sql.param(gone.map((g) => g.collectorNumber))}::text[],
        ${sql.param(gone.map((g) => g.finish))}::text[]
      ) as k(oracle_id, set_code, collector_number, finish)
      where ci.user_id = ${userId}
        and ci.oracle_id = k.oracle_id and ci.set_code = k.set_code
        and ci.collector_number = k.collector_number and ci.finish = k.finish
    `);
  }
  const kept = keptRows(userId, plan, arrival, stagger);
  for (let i = 0; i < kept.length; i += INSERT_BATCH) {
    // The after-states are absolute and were computed under the lock, so the upsert writes
    // them as they are rather than adding to whatever it finds.
    await tx.insert(collectionItems).values(kept.slice(i, i + INSERT_BATCH))
      .onConflictDoUpdate({
        target: [collectionItems.userId, collectionItems.oracleId, collectionItems.setCode,
          collectionItems.collectorNumber, collectionItems.finish],
        set: {
          quantity: sql`excluded.quantity`,
          scryfallId: sql`excluded.scryfall_id`,
          condition: sql`excluded.condition`,
        },
      });
  }
}

/**
 * Today's rows for `userId`, keyed by `collectionItemKey`: every row when `named` is null (a
 * replace), else the rows sharing an oracle id with one named.
 */
async function readHeld(tx: Tx, userId: string, named: CollectionItemIdentity[] | null): Promise<Map<string, Held>> {
  if (named && named.length === 0) return new Map();
  const oracleIds = named ? [...new Set(named.map((n) => n.oracleId))] : null;
  const rows = await tx.select({
    oracleId: collectionItems.oracleId,
    setCode: collectionItems.setCode,
    collectorNumber: collectionItems.collectorNumber,
    finish: collectionItems.finish,
    quantity: collectionItems.quantity,
    scryfallId: collectionItems.scryfallId,
    condition: collectionItems.condition,
    addedAt: collectionItems.addedAt,
    addedExact: collectionItems.addedExact,
  })
    .from(collectionItems)
    .where(oracleIds
      ? and(eq(collectionItems.userId, userId), inArray(collectionItems.oracleId, oracleIds))
      : eq(collectionItems.userId, userId));
  return new Map(rows.map((r) => [keyOf(r), { ...r, addedAt: r.addedAt ? r.addedAt.toISOString() : null }]));
}

async function readOwnedCounts(tx: Tx, userId: string): Promise<OwnedCounts> {
  const rows = await tx
    .select({ oracleId: collectionItems.oracleId, quantity: sql<number>`sum(${collectionItems.quantity})::int` })
    .from(collectionItems)
    .where(eq(collectionItems.userId, userId))
    .groupBy(collectionItems.oracleId);
  return Object.fromEntries(rows.map((r) => [r.oracleId, r.quantity]));
}

function currentOf(current: Map<string, Held>, named: CollectionItemIdentity[]) {
  return named.map((n) => ({ ...identityOf(n), quantity: current.get(keyOf(n))?.quantity ?? 0 }));
}
