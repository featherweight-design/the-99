"use server";

import { after } from "next/server";
import { requireUserId } from "../../lib/auth";
import { requestFlags } from "../../lib/flags/request";
import {
  loadEditSheetData, loadPrintingChoices as readPrintingChoices, printingRefKey, resolvePrintings,
  searchCollectionCatalog, type CardHolding, type CatalogCardResult, type PrintingChoice,
} from "../../lib/collection/catalog-read";
import { invalidateCollectionReaders } from "../../lib/collection/invalidate";
import { isFinish, type CollectionItemIdentity } from "../../lib/collection/key";
import { warmCollectionList } from "../../lib/collection/payload";
import type { PendingItem } from "../../lib/collection/pending";
import { saveLanded } from "../../lib/collection/save-landed";
import {
  applyCollectionChange, parseShortDecks, type ChangeResult, type EditRow, type ShortChoice, type ShortDeck,
} from "../../lib/collection/write";
import { noteScanLater } from "../../lib/rewards/later";
import type { AssignRefusal } from "../../lib/decks/assign";
import { readerStoreForPage } from "../../lib/stores/preference";
import { existingTokens, loadTokenEditSheetData, resolveTokenPrintings, searchCollectionTokens, type TokenHolding, type TokenPrintingChoice, type TokenSearchResult } from "../../lib/tokens/catalog-read";
import { MAX_TOKEN_COUNT, type TokenLine, type TokenStale } from "../../lib/tokens/edit";
import { warmCommanderScores } from "../../lib/recs/warm";
import { isUuid } from "../../lib/uuid";
import { placedOf, type AddedPlacement } from "../../lib/collection/add-placements";

/**
 * The Add cards sheet and its edit mode (collection screens plan, PR 1). Each action writes the
 * ledger, and every write is one ledger entry under the action id the client minted when the sheet
 * opened, reused on retry.
 */

async function signedInEditor(): Promise<string> {
  return (await signedInEditorEnv()).userId;
}

/** The editor's id with the switches resolved for them, for an action that reads another switch. */
async function signedInEditorEnv(): Promise<{ userId: string; env: NodeJS.ProcessEnv }> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  return { userId, env };
}

/**
 * Called when a sheet that saved is closed. The write invalidated the readers after its response
 * (`settled`), and a `router.refresh()` from the close could reach the server before that ran and
 * draw the old list from its cache. This invalidates inside the action instead, so the reply
 * carries the page as it now is and nothing races: by the time the sheet closes, the reader is
 * about to look at that page anyway.
 *
 * THE LIST IS REBUILT HERE, once per sheet, so the next visit to Collection opens it saved. Never per save (`settled`):
 * each of a session's ten to forty would build a list the next one retires. Closed over /collection itself, the reply
 * above has already drawn and saved the list, and the warm finds it.
 */
export async function settleCollectionWrite(): Promise<void> {
  const { userId, env } = await signedInEditorEnv();
  invalidateCollectionReaders(userId);
  after(async () => warmCollectionList(userId, await readerStoreForPage(userId), env));
}

/** Whether a save whose answer the sheet never heard was written, asked when its kept list comes back. */
export async function collectionSaveLanded(actionId: string): Promise<boolean> {
  const userId = await signedInEditor();
  if (!isUuid(actionId)) throw new Error("bad action id");
  return saveLanded(userId, actionId);
}

/** A sheet session is ten to forty cards; this is a bound on a request, not on a session. */
const MAX_LINES = 500;
/** A card's whole holdings list rides along as `seen`: every printing in every finish, so a wider bound. */
const MAX_SEEN = 5000;
/** What one add line may bring in. A typo bound, not a holding bound: holdings can grow past it. */
const MAX_ADDED = 9999;
/** `collection_items.quantity` is a Postgres integer. An edit names a holding of any size. */
const MAX_HELD = MAX_TOKEN_COUNT;
/** Conditions are short codes (`NM`, `LP`, `near_mint`); anything longer is not one. */
const MAX_CONDITION = 32;

const isCount = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

/**
 * The holding a line names, or null for anything that is not one. Set codes are stored lowercase.
 * An empty set code is a holding, not a malformed one: a bare `Name,Qty` import stores `""` for
 * both the set and the collector number, and that holding must still be editable and removable.
 */
function identityOf(v: unknown): CollectionItemIdentity | null {
  if (typeof v !== "object" || v === null) return null;
  const { oracleId, setCode, collectorNumber, finish } = v as Record<string, unknown>;
  if (!isUuid(oracleId)) return null;
  if (typeof setCode !== "string" || setCode.length > 12) return null;
  if (typeof collectorNumber !== "string" || collectorNumber.length > 16) return null;
  if (typeof finish !== "string" || !isFinish(finish)) return null;
  // Lowercased: Postgres hands uuids back lowercase, and every map this is looked up in is keyed
  // on what it returned.
  return { oracleId: (oracleId as string).toLowerCase(), setCode: setCode.toLowerCase(), collectorNumber, finish };
}

function linesOf(value: unknown, max = MAX_LINES): unknown[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > max) throw new Error("bad collection lines");
  return value;
}

/**
 * The token lines of a request, checked: each names a catalog token once, and each printing it carries is one of that
 * token's. `edit` lines MUST carry `expected`, the total the sheet showed, as card rows do. Throws on anything else: a
 * malformed line is a bug in the caller, not a state of the player's collection.
 */
async function tokenLinesOf(value: unknown, mode: "edit" | "add"): Promise<TokenLine[]> {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_LINES) throw new Error("bad token lines");
  const seen = new Set<string>();
  const lines = value.map((v): TokenLine => {
    const { tokenOracleId, quantity, expected, printings, foil } = (v ?? {}) as Record<string, unknown>;
    if (!isUuid(tokenOracleId)) throw new Error("bad token line");
    const id = (tokenOracleId as string).toLowerCase();
    if (seen.has(id)) throw new Error("bad token line");
    seen.add(id);
    if (!isCount(quantity, mode === "add" ? 1 : 0, mode === "add" ? MAX_ADDED : MAX_HELD)) throw new Error("bad token line");
    if (mode === "edit" && !isCount(expected, 0, MAX_HELD)) throw new Error("bad token line");
    if (printings !== undefined && (!Array.isArray(printings) || printings.length > MAX_LINES)) throw new Error("bad token line");
    // An add's foil copies are some of the copies it adds.
    if (foil !== undefined && !isCount(foil, 0, mode === "add" ? quantity : MAX_HELD)) throw new Error("bad token line");
    const named = ((printings ?? []) as unknown[]).map((p) => {
      const { tokenPrintingId, quantity: q, finish } = (p ?? {}) as Record<string, unknown>;
      if (!isUuid(tokenPrintingId) || !isCount(q, 0, MAX_HELD) || (finish !== undefined && finish !== "foil")) throw new Error("bad token line");
      return { tokenPrintingId: (tokenPrintingId as string).toLowerCase(), ...(finish === "foil" ? { finish: "foil" as const } : {}), quantity: q as number };
    });
    if (mode === "add") {
      // An add's named and foil copies are some of the copies it adds, and each printing and finish is named once.
      const keys = new Set(named.map((p) => `${p.tokenPrintingId}|${p.finish ?? ""}`));
      const claimed = named.reduce((n, p) => n + p.quantity, 0) + ((foil as number | undefined) ?? 0);
      if (keys.size !== named.length || named.some((p) => p.quantity < 1) || claimed > (quantity as number)) throw new Error("bad token line");
    }
    return { tokenOracleId: id, quantity: quantity as number, ...(mode === "edit" ? { expected: expected as number } : {}), ...(named.length > 0 ? { printings: named } : {}), ...(foil !== undefined ? { foil: foil as number } : {}) };
  });
  const [known, owner] = await Promise.all([
    existingTokens(lines.map((l) => l.tokenOracleId)),
    resolveTokenPrintings(lines.flatMap((l) => (l.printings ?? []).map((p) => p.tokenPrintingId))),
  ]);
  for (const l of lines) {
    if (!known.has(l.tokenOracleId)) throw new Error("not a catalog token");
    // A scan names its printing from the scan index, which can outlive a printing Scryfall re-filed under another token.
    // The copies are still the player's, so an add keeps them with no printing rather than failing every card on the list.
    if (mode === "add" && l.printings) {
      const lost = l.printings.filter((p) => owner.get(p.tokenPrintingId) !== l.tokenOracleId);
      if (lost.length > 0) {
        const foil = lost.reduce((n, p) => n + (p.finish === "foil" ? p.quantity : 0), l.foil ?? 0);
        l.printings = l.printings.filter((p) => !lost.includes(p));
        if (foil > 0) l.foil = foil;
      }
    }
    for (const p of l.printings ?? []) if (owner.get(p.tokenPrintingId) !== l.tokenOracleId) throw new Error("not a printing of that token");
  }
  return lines;
}

/** Applied, or applied by an earlier request with this id: either way, the readers are stale. */
/** `env` is the editor's resolved switches, taken in the action: `after()` runs past the request, and the
 *  warm counts roles by its `LABEL_ROLE_COUNTS_ENABLED`. */
function settled(userId: string, env: NodeJS.ProcessEnv, result: ChangeResult): { applied: { id: string } } | null {
  if (result.status !== "applied" && result.status !== "alreadyApplied") return null;
  // A retry invalidates again: the request that wrote it may have died between its commit and
  // its own invalidation.
  // After the response, never inside the action: a Server Action that revalidates re-renders the
  // route it was called from into its own reply, and the empty /collection and first-run Home
  // would turn into their populated pages and unmount the sheet that is still showing its saved
  // state. The warm follows the invalidation, as it did when both ran in the action.
  after(async () => {
    invalidateCollectionReaders(userId);
    await warmCommanderScores(userId, env);
  });
  return { applied: { id: result.entry.id } };
}

export type { AddedPlacement };

export type AddOutcome =
  /**
   * `placed` always, in no order the sheet relies on: `whereItWent`
   * draws the rows in the sheet's own order.
   */
  | { applied: { id: string; placed?: AddedPlacement[] } }
  | { missingCard: string[] };


/**
 * Adds the sheet's lines to the collection as one `add` entry. Adding never lowers a count, so
 * there is no deck check (handoff B7). Every line must name a catalog printing in a finish it
 * exists in: the sheet only ever offers those, and the printing's `scryfall_id` is taken from the
 * catalog, never from the client. `scanned` is true when the camera added a line: it is remembered once (`noteScanLater`).
 */
export async function addToCollection(actionId: string, lines: unknown, tokens?: unknown, scanned?: unknown): Promise<AddOutcome> {
  const { userId, env } = await signedInEditorEnv();
  if (!isUuid(actionId)) throw new Error("bad action id");
  // Tokens ride the same entry (task 8.12): a sheet that adds only tokens sends no card lines.
  const tokenRows = tokens === undefined ? undefined : await tokenLinesOf(tokens, "add");
  const parsed = (tokenRows && Array.isArray(lines) && lines.length === 0 ? [] : linesOf(lines)).map((l) => {
    const identity = identityOf(l);
    const quantity = (l as { quantity?: unknown }).quantity;
    if (!identity || !isCount(quantity, 1, MAX_ADDED)) throw new Error("bad collection line");
    return { ...identity, quantity };
  });
  const catalog = await resolvePrintings(parsed);
  const items: PendingItem[] = parsed.map((l) => {
    const printing = catalog.get(printingRefKey(l));
    if (!printing || !printing.finishes.includes(l.finish)) throw new Error("not a catalog printing");
    return { ...l, scryfallId: printing.scryfallId, condition: null };
  });
  const result = await applyCollectionChange(userId, { kind: "add", items, ...(tokenRows ? { tokenRows } : {}) }, { id: actionId, placements: true });
  const done = settled(userId, env, result);
  if (done && scanned === true) noteScanLater(userId);
  // Where each copy went, read inside the write. A retry that found the save applied has no read of
  // its own (the first request's snapshot is gone), so it says nothing rather than guess.
  if (done && result.status === "applied" && result.raised) {
    const names = Object.fromEntries(result.entry.rows.map((r) => [r.oracleId, r.name]));
    return { applied: { ...done.applied, placed: placedOf(result.raised, names) } };
  }
  if (done) return done;
  if (result.status === "missingCard") return { missingCard: result.names };
  throw new Error(`collection add refused: ${result.status}`);
}

export type EditOutcome =
  | { applied: { id: string } }
  | { unchanged: true }
  | { stale: (CollectionItemIdentity & { quantity: number })[]; tokens?: TokenStale[] }
  | { wouldShort: ShortDeck[]; choices?: ShortChoice[] }
  | { missingCard: string[] }
  /** The keeper the player picked cannot hold the copy (`assignRefused`), by reason. Nothing was written. */
  | { assignRefused: AssignRefusal };

/**
 * Sets each named holding to a new count, as one `edit` entry: an edit-mode save, a printing
 * fixed by re-picking (the old holding to zero, the new one up), another printing added, or a
 * removal (every holding to zero). Each row MUST carry `expected`, the count the sheet showed (0 for
 * a holding it adds), and a collection that moved since answers `stale` with today's counts.
 *
 * A lowering that leaves a committed deck short answers `wouldShort`; the client resends the SAME
 * action id with those decks as `confirmShort`, which the server re-checks.
 *
 * A row this edit creates takes its printing's `scryfall_id` from the catalog, and its `condition`
 * from the client, carried across a printing fix. A row naming no catalog printing (a bare
 * `Name,Qty` import's) keeps a null id.
 */
export async function editCollection(
  actionId: string,
  rows: unknown,
  confirmShort?: unknown,
  seen?: unknown,
  keep?: unknown,
  tokens?: unknown,
): Promise<EditOutcome> {
  const { userId, env } = await signedInEditorEnv();
  if (!isUuid(actionId)) throw new Error("bad action id");
  // Token counts ride the same entry (task 8.12); a sheet that edits only a token sends no card rows.
  const tokenRows = tokens === undefined ? undefined : await tokenLinesOf(tokens, "edit");
  // An edit may name every holding of one card (a removal zeroes each), so its bound is the snapshot's.
  const parsed = (tokenRows && Array.isArray(rows) && rows.length === 0 ? [] : linesOf(rows, MAX_SEEN)).map((r) => {
    const identity = identityOf(r);
    const { quantity, expected, condition, clearCondition } = r as {
      quantity?: unknown; expected?: unknown; condition?: unknown; clearCondition?: unknown;
    };
    // `expected` is REQUIRED: without it `staleEdits` has nothing to compare, and a sheet drawn
    // before another tab's save would overwrite the newer count.
    if (!identity || !isCount(quantity, 0, MAX_HELD) || !isCount(expected, 0, MAX_HELD)) {
      throw new Error("bad collection row");
    }
    if (condition !== undefined && condition !== null
      && (typeof condition !== "string" || condition.length === 0 || condition.length > MAX_CONDITION)) {
      throw new Error("bad collection row");
    }
    if (clearCondition !== undefined && typeof clearCondition !== "boolean") throw new Error("bad collection row");
    return { ...identity, quantity, expected, condition: condition as string | null | undefined, ...(clearCondition === true ? { clearCondition: true } : {}) };
  });
  // Every holding of the card the sheet showed. Absent for a caller that never drew the card's list.
  // An empty list is a valid claim (a card the player did not own), so it is checked apart from `linesOf`.
  if (seen !== undefined && (!Array.isArray(seen) || seen.length > MAX_SEEN)) throw new Error("bad collection lines");
  const seenIdentities = seen === undefined ? undefined : (seen as unknown[]).map((s) => {
    const identity = identityOf(s);
    const q = (s as { quantity?: unknown } | null)?.quantity;
    if (!identity || !isCount(q, 0, MAX_HELD)) throw new Error("bad collection row");
    const cond = (s as { condition?: unknown }).condition;
    if (cond !== undefined && cond !== null && (typeof cond !== "string" || cond.length > MAX_CONDITION)) {
      throw new Error("bad collection row");
    }
    return { ...identity, quantity: q, condition: (cond as string | null | undefined) ?? null };
  });
  const catalog = await resolvePrintings(parsed);
  const editRows: EditRow[] = parsed.map((r) => {
    const printing = catalog.get(printingRefKey(r));
    // A row the sheet showed at zero and now raises is one this edit CREATES (a stale guess is
    // refused by `expected` before it is written). Like an add line, it must name a catalog
    // printing in a finish that printing has; a row that already exists keeps its own columns.
    if (r.expected === 0 && r.quantity > 0 && (!printing || !printing.finishes.includes(r.finish))) {
      throw new Error("not a catalog printing");
    }
    return { ...r, scryfallId: printing?.scryfallId ?? null, condition: r.condition ?? null };
  });
  // The removal chooser's pick (#2983): the one deck that keeps the card's last copy, written as its one authored
  // reservation inside this edit's transaction (`opts.assign`). A malformed pick is a bad request, never a quiet default.
  const pick = keep === undefined || keep === null ? undefined : keepOf(keep);
  // The pick must name a card THIS edit lowers: a pick for any other card would write a reservation the edit never
  // asked about.
  if (pick && !editRows.some((r) => r.quantity < (r.expected ?? r.quantity) && r.oracleId === pick.oracleId)) throw new Error("bad keeper");
  const result = await applyCollectionChange(
    userId, { kind: "edit", rows: editRows, seen: seenIdentities, ...(tokenRows ? { tokenRows } : {}) },
    { id: actionId, confirmShort: parseShortDecks(confirmShort), ...(pick ? { assign: pick } : {}) },
  );
  const done = settled(userId, env, result);
  if (done) return done;
  switch (result.status) {
    case "unchanged": return { unchanged: true };
    case "stale": return { stale: result.current, ...(result.tokens ? { tokens: result.tokens } : {}) };
    case "wouldShort": return { wouldShort: result.decks, ...(result.choices ? { choices: result.choices } : {}) };
    case "missingCard": return { missingCard: result.names };
    case "assignRefused": return { assignRefused: result.reason };
    default: throw new Error(`collection edit refused: ${result.status}`);
  }
}

/** A removal pick off the wire: a card and the deck that keeps its last copy, both ids. */
function keepOf(value: unknown): { oracleId: string; deckId: string } {
  const v = value as { oracleId?: unknown; deckId?: unknown } | null;
  if (typeof v !== "object" || v === null || !isUuid(v.oracleId) || !isUuid(v.deckId)) throw new Error("bad keeper");
  return { oracleId: v.oracleId as string, deckId: v.deckId as string };
}

/** The sheet's search: every game card whose name matches, with what the player owns of each. */
export async function searchCollectionCards(query: unknown): Promise<CatalogCardResult[]> {
  const userId = await signedInEditor();
  if (typeof query !== "string") return [];
  return searchCollectionCatalog(userId, query);
}

/** One card's catalog printings for the required printing step, with what the player holds and their store's prices. */
export async function loadPrintingChoices(oracleId: unknown): Promise<PrintingChoice[]> {
  const userId = await signedInEditor();
  if (!isUuid(oracleId)) return [];
  return readPrintingChoices(userId, oracleId as string, readerStoreForPage(userId));
}

/**
 * What the Edit copies sheet starts from for one card: every catalog printing (a printing fix and
 * `Add another printing` pick from these) and every holding the player has of it, the tiles' counts
 * derived from the same holdings read.
 */
export async function loadEditSheet(oracleId: unknown): Promise<{ choices: PrintingChoice[]; holdings: CardHolding[] } | null> {
  const userId = await signedInEditor();
  if (!isUuid(oracleId)) return null;
  return loadEditSheetData(userId, oracleId as string);
}

/** The sheet's token search: every token whose name matches, with the total the player holds of each. */
export async function searchCollectionTokenNames(query: unknown): Promise<TokenSearchResult[]> {
  const userId = await signedInEditor();
  if (typeof query !== "string") return [];
  return searchCollectionTokens(userId, query);
}

/** What the Edit copies sheet starts from for one token: its printings with the player's counts, and its total. */
export async function loadTokenEditSheet(tokenOracleId: unknown): Promise<{ choices: TokenPrintingChoice[]; holdings: TokenHolding[]; total: number } | null> {
  const userId = await signedInEditor();
  if (!isUuid(tokenOracleId)) return null;
  return loadTokenEditSheetData(userId, (tokenOracleId as string).toLowerCase());
}
