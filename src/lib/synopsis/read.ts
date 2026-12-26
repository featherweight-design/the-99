import { and, desc, eq, inArray } from "drizzle-orm";

import { resolveCommanderPrintingsByDeck, resolveDeckOwnedPrintings } from "../decks/printings";
import { db } from "../../db";
import { cards, deckProfiles, deckSynopses, deckVersionSynopses, deckVersions, decks, modelCalls } from "../../db/schema";
import { readAllowance } from "../model/allowance";
import { withPayments } from "../payments/flag";
import { hasCredit, type Allowance } from "../model/allowance-rule";
import { listFingerprint } from "../profile/fingerprint";
import { readProfileHead } from "../profile/load";
import { readStoredReading, requestProfileDeps, type StoredProfileDeps } from "../profile/stored";
import { allEvidenceIds } from "./based-on";
import { noteWaits, type NoteWaits } from "../how-deck-wins/flag";
import { readShownSynopsis, type SynopsisRow } from "./generate";
import { methodNoticeOf, freeRunsFor, type MethodNotice } from "./method-notice";
import { reapSynopses } from "./reaper";
import { overviewDataMovedFor } from "../notices/overview";
import { liveOffendingIds } from "../notices/read";
import type { CheckedSynopsis, SynopsisOutcome } from "./types";

/**
 * What the Analysis tab and the modal read about a deck's synopsis. SERVER-ONLY. Never writes a
 * synopsis and never analyzes; the one write it makes is the reaper's, which fails an abandoned
 * run so the deck can be written again.
 */

export type SynopsisState = {
  synopsis: SynopsisRow | null;
  /**
   * The synopsis no longer describes the deck (plan, decision 3): an edit since it was written
   * (`dirty`), or a list it was not written for. A contract change never stales it (ruling B).
   * False when there is no synopsis.
   */
  stale: boolean;
  /**
   * A press would actually write one (plan, decision 9): a fresh reading to write from, no
   * synopsis for the current list, no run already in flight, and a unit left. What the credit note keys on, never `stale`
   * (credits audit, finding 4): after a revert the banner shows while the synopsis is current.
   */
  wouldSpend: boolean;
  /**
   * An Analyze or Re-analyze press would write an overview (the credits audit, item 2): the deck's
   * LIVE list has none, by fingerprint alone (ruling B), or its overview has not read the player's note or has no plan (`noteWaits`). A press reads the list as it is now, so
   * this compares against the deck rather than against the stored reading, which after an edit
   * describes the list before it. False when the list already has its overview (7d: the press
   * returns it and spends nothing). The allowance, beside it, picks which note draws.
   */
  pressWrites: boolean;
  /**
   * What this list's Overview was written without, so a press writes a new one: a note the player saved or cleared since, or a plan (an Overview from
   * before there were plans, `offeredWait`). Never `stale`: the Overview still describes the list. Null with `HOW_DECK_WINS_ENABLED` off, over a withheld Overview, and once the list has moved.
   */
  noteWaits: NoteWaits;
  allowance: Allowance;
  /**
   * The deck's newest run failed after the synopsis on screen was written, without an answer
   * (busy, timeout, malformed, interrupted). Ruling A's failure line reads from it; it is true
   * only right after this deck's own write failed, never otherwise.
   */
  lastFailed: boolean;
  /**
   * That failure was the upstream REFUSING the request (`upstream_rejected`: a bad key, a retired
   * model id), which no retry fixes, so the slot offers no Try again and does not say "just now".
   * True only alongside `lastFailed`.
   */
  lastRejected: boolean;
  /**
   * The deck's newest run was refused in EVERY section, after the overview on screen was written:
   * Round 0's refused state, with the count summed over its sections. Null otherwise.
   */
  lastRefused: { failed: number; total: number } | null;
  /**
   * The preview art for every card the shown overview names, by oracle id. The page's own art
   * covers the deck; Weaknesses may name a card the deck does not hold, resolved against the
   * catalog, and its name must preview like any other.
   */
  art: Record<string, string | null>;
  /**
   * The names of the cards the shown overview's claims cite, by oracle id, for the "Based on" lines.
   * Empty when the overview cites nothing, which is what keeps the lines dark.
   */
  evidenceNames: Record<string, string>;
  /** A run is in flight on this deck. */
  pending: boolean;
  /**
   * The deck holds a card a legality notice stands for (deck notices HANDOFF §6, plan D10). A new
   * overview is withheld: the write refuses before its reservation, so nothing would spend. A
   * saved overview stays shown under a warning line (H3).
   */
  illegal: boolean;
  /**
   * The method-changed notice (addendum_method_notice): the shown overview was written under an
   * older contract and no free rewrite has produced one. `attemptsLeft` 2 or 1 is the free press;
   * 0 is the paid fallback. Null otherwise, and whenever a legality notice holds the slot.
   *
   * It is NOT `stale` and never a reason added to it (ruling B: a contract change never stales an
   * overview). While `attemptsLeft > 0` the press spends no credit, so the client's refusal points
   * (the press note, the disabled press) read it and not the allowance. `wouldSpend` stays what
   * it was, because it means a credit would be spent.
   */
  methodNotice: MethodNotice | null;
  /** The deck's newest run was a free (`system`) one: the notice carries its failure, so the slot draws none of its own. */
  lastFree: boolean;
};

const FAILED: readonly SynopsisOutcome[] = ["upstream_busy", "upstream_rejected", "timeout", "malformed", "interrupted"];

/**
 * Pure: whether the deck's newest run is a failure the slot reports, and whether that failure was
 * a rejection (no Try again). Only a run written for the list the reading describes, and newer
 * than the overview on screen, counts: once the list has moved and been analyzed again, that run
 * is history, and its failure is not this list's.
 */
export function lastWriteFailure(
  newest: { status: string; outcome: string | null; createdAt: Date; fingerprint: string } | undefined,
  list: string | undefined,
  synopsis: Pick<SynopsisRow, "createdAt"> | null,
): { lastFailed: boolean; lastRejected: boolean } {
  const forThisList = !!newest && list !== undefined && newest.fingerprint === list;
  const lastFailed = forThisList && newest!.status === "done"
    && FAILED.includes(newest!.outcome as SynopsisOutcome)
    && (!synopsis || newest!.createdAt > synopsis.createdAt);
  return { lastFailed, lastRejected: lastFailed && newest!.outcome === "upstream_rejected" };
}

/** Pure: the state from what the reads returned. */
export function synopsisStatus(input: {
  reading: { fresh: boolean; list: string } | null;
  synopsis: Pick<SynopsisRow, "fingerprint"> | null;
  /**
   * A change log entry touching this deck landed between the overview's reading and the current
   * one (deck notices plan D11, Hugh's H4): the list is the same and the data under it is not.
   * `overviewDataMovedFor` decides it; absent, nothing moved.
   */
  dataMoved?: boolean;
  /** The player's note moved since the Overview was written: not stale, and a press writes. */
  noteMoved?: boolean;
  allowance: Allowance;
  /** A run in flight: a press now is refused as `in_flight` and writes nothing. */
  pending: boolean;
  /** The deck holds a card a legality notice stands for: the write refuses, so nothing would spend. */
  illegal?: boolean;
}): { stale: boolean; wouldSpend: boolean } {
  const { reading, synopsis, allowance, pending } = input;
  // Keyed on the list, never on `PROFILE_VERSION`: an Overview is paid prose about how the deck plays,
  // so an internal change (a new role-target rule, a profile bump) does not lapse it and make the
  // player pay again (orchestrator ruling, 2026-11-11).
  const stale = !!synopsis && (!reading || !reading.fresh || synopsis.fingerprint !== reading.list || !!input.dataMoved);
  // An overview whose data moved is not this list's any more: its press writes (D11), or the stale
  // form's *Write a new overview* would hand back the overview it says is out of date.
  const forThisList = !!synopsis && !!reading && synopsis.fingerprint === reading.list && !input.dataMoved && !input.noteMoved;
  // The owner's share used, or model calls paused: the reservation refuses, so nothing would spend.
  const refused = !!allowance.ownerShare || !!allowance.paused;
  const wouldSpend = !!reading?.fresh && !forThisList && !pending && !refused && !input.illegal
    && hasCredit(allowance);
  return { stale, wouldSpend };
}

/** Pure: whether a press over the live list writes: that list has no overview, or its overview has not read the player's note or has no plan. */
export function pressWrites(live: string | null, synopsis: Pick<SynopsisRow, "fingerprint"> | null, moved = false): boolean {
  return live !== null && (synopsis?.fingerprint !== live || moved);
}

/**
 * Pure. The method notice's own rewrite, and the write offered over an Overview whose cards' data moved, each bring a plan: the offer for the plan
 * alone never stands beside either, nor hides that the Overview is out of date.
 */
export function offeredWait(waits: NoteWaits, over: { methodNotice: MethodNotice | null; dataMoved: boolean }): NoteWaits {
  return waits === "unplanned" && (over.methodNotice || over.dataMoved) ? null : waits;
}

export async function readSynopsisState(
  deckId: string,
  userId: string,
  /** Absent, the request's readers under `env` (`requestProfileDeps`). */
  deps: StoredProfileDeps | undefined,
  now: Date = new Date(),
  /** The reader's resolved switches (`requestFlags`); a probe, outside a request, passes `process.env`. */
  env: NodeJS.ProcessEnv,
): Promise<SynopsisState | null> {
  const [owned] = await db.select({ id: decks.id, winNote: decks.winNote }).from(decks).where(and(eq(decks.id, deckId), eq(decks.userId, userId)));
  if (!owned) return null;
  await db.transaction((tx) => reapSynopses(tx, deckId, now));

  // THE LIVE LIST AND ITS OVERVIEW, from ONE repeatable-read snapshot. The list is two
  // reads (the deck row and its cards), and the overview shown is the one written for that list:
  // read apart, an edit landing between them pairs list A with A's overview while the deck is
  // already B, and the press note would describe a list that is no longer live. Whether that list
  // holds an illegal card is read in the same snapshot, so the warning never describes another list.
  const { live, synopsis, illegal } = await db.transaction(async (tx) => {
    const head = await readProfileHead(tx, deckId, userId);
    const list = head ? listFingerprint(head) : null;
    const illegal = !!head
      && (await liveOffendingIds(tx, deckId, [head.commanderOracleId, ...(head.partnerOracleId ? [head.partnerOracleId] : [])])).length > 0;
    return { live: list, synopsis: await readShownSynopsis(deckId, userId, list ?? undefined, tx), illegal };
  }, { isolationLevel: "repeatable read" });
  const [reading, row, newest, allowance] = await Promise.all([
    readStoredReading(deckId, userId, deps ?? requestProfileDeps(env)),
    db.select({ list: deckProfiles.fingerprint }).from(deckProfiles)
      .where(and(eq(deckProfiles.deckId, deckId), eq(deckProfiles.userId, userId))).then((r) => r[0]),
    db.select({ status: deckSynopses.status, outcome: deckSynopses.outcome, createdAt: deckSynopses.createdAt, content: deckSynopses.content, fingerprint: deckSynopses.fingerprint, origin: modelCalls.origin })
      .from(deckSynopses).innerJoin(modelCalls, eq(modelCalls.id, deckSynopses.modelCallId)).where(and(eq(deckSynopses.deckId, deckId), eq(deckSynopses.userId, userId)))
      .orderBy(desc(deckSynopses.createdAt)).limit(1).then((r) => r[0]),
    readAllowance(userId, now, "synopsis").then((a) => withPayments(a, env)),
  ]);

  const methodNotice = illegal ? null : methodNoticeOf({ shown: synopsis && { contractVersion: synopsis.contractVersion, overviewOk: !!synopsis.content?.overview }, runs: await freeRunsFor(db, deckId) });
  const dataMoved = synopsis ? await overviewDataMovedFor(deckId, userId, synopsis.seenSeq ?? 0) : false;
  const waits = illegal ? null : offeredWait(noteWaits(env, synopsis, live, owned.winNote), { methodNotice, dataMoved });
  const status = synopsisStatus({
    noteMoved: waits !== null,
    reading: reading && row ? { fresh: reading.fresh, list: row.list } : null,
    dataMoved,
    synopsis,
    allowance,
    pending: newest?.status === "pending",
    illegal,
  });
  // WHAT BECAME OF THE LAST WRITE describes the list it was written for. Once the list has moved
  // and been analyzed again, that run is history: its failure or refusal is not this list's.
  const forThisList = !!newest && !!row && newest.fingerprint === row.list;
  const { lastFailed, lastRejected } = lastWriteFailure(newest, row?.list, synopsis);
  const newer = forThisList && (!synopsis || newest!.createdAt > synopsis.createdAt);
  const lastRefused = newer && newest!.status === "done" && newest!.outcome === "refused" && newest!.content
    && !newest!.content.verdicts.some((v) => v.status === "ok")
    ? newest!.content.verdicts.reduce((sum, v) => ({ failed: sum.failed + v.failed, total: sum.total + v.total }), { failed: 0, total: 0 })
    : null;
  // An overview written before contract 8 cites nothing, so its evidence reads come back empty.
  const [art, evidenceNames] = synopsis
    ? await Promise.all([namedArt(synopsis.content, userId, deckId), evidenceNamesOf(synopsis.content)])
    : [{}, {}];
  return {
    methodNotice, lastFree: newest?.origin === "system",
    synopsis, ...status, pressWrites: pressWrites(live, synopsis, waits !== null), noteWaits: waits, allowance, lastFailed, lastRejected, lastRefused, art, evidenceNames,
    pending: newest?.status === "pending",
    illegal,
  };
}

/**
 * The preview art for every card an overview names, by oracle id: the printing the reader owns, the
 * one the card's details will draw, over the oracle-level printing (Hugh, 2026-10-05: the preview
 * and the card it opened drew different frames). The deck's own printing picks come first, since the
 * details it opens draw them too. Fail-soft through `resolveDeckOwnedPrintings`.
 */
export async function namedArt(content: CheckedSynopsis, userId: string, deckId: string, extraIds: readonly string[] = []): Promise<Record<string, string | null>> {
  const named = [...new Set([...Object.values(content.cards).map((c) => c.oracleId), ...allEvidenceIds(content), ...extraIds])];
  if (named.length === 0) return {};
  const [rows, owned] = await Promise.all([
    db.select({ oracleId: cards.oracleId, imageUri: cards.imageUri }).from(cards).where(inArray(cards.oracleId, named)),
    resolveDeckOwnedPrintings(userId, deckId, named),
  ]);
  return Object.fromEntries(rows.map((r) => [r.oracleId, owned.get(r.oracleId)?.imageUri ?? r.imageUri]));
}

/** The names of the cards an overview's claims cite, by oracle id, for its "Based on" lines. */
async function evidenceNamesOf(content: CheckedSynopsis): Promise<Record<string, string>> {
  const ids = allEvidenceIds(content);
  if (ids.length === 0) return {};
  const rows = await db.select({ oracleId: cards.oracleId, name: cards.name }).from(cards).where(inArray(cards.oracleId, ids));
  return Object.fromEntries(rows.map((r) => [r.oracleId, r.name]));
}

/** A version's synopsis, as copied at its commit, or null. Never stale (`SYNOPSIS-modal.md` §4.4). */
export async function readVersionSynopsis(
  versionId: string,
  userId: string,
): Promise<{ versionNumber: number; committedAt: Date; content: CheckedSynopsis; contractVersion: number; commanderOracleId: string; commanderArtCropUri: string | null; art: Record<string, string | null>; evidenceNames: Record<string, string> } | null> {
  const [row] = await db
    .select({ versionNumber: deckVersions.number, committedAt: deckVersions.committedAt, deckId: deckVersions.deckId, content: deckSynopses.content, contractVersion: deckSynopses.contractVersion, commanderOracleId: deckVersions.commanderOracleId })
    .from(deckVersionSynopses)
    .innerJoin(deckSynopses, eq(deckSynopses.id, deckVersionSynopses.synopsisId))
    .innerJoin(deckVersions, eq(deckVersions.id, deckVersionSynopses.versionId))
    .where(and(eq(deckVersionSynopses.versionId, versionId), eq(deckSynopses.userId, userId)));
  if (!row?.content) return null;
  // The art for every card it names, as the draft read carries: a version can name cards the deck
  // no longer holds, and the page's own art covers only the deck as it is now.
  // The head's band: the version's own commander, in the crop the deck header and the Overview modal draw
  // (the owned printing, else the catalog's), fail-soft to the catalog crop.
  const [art, evidenceNames, ownCommander, [catalogCommander]] = await Promise.all([
    namedArt(row.content, userId, row.deckId, [row.commanderOracleId]),
    evidenceNamesOf(row.content),
    resolveCommanderPrintingsByDeck(userId, [{ deckId: row.deckId, commanderOracleId: row.commanderOracleId }]),
    db.select({ artCropUri: cards.artCropUri }).from(cards).where(eq(cards.oracleId, row.commanderOracleId)).limit(1),
  ]);
  const commanderArtCropUri = ownCommander.get(row.deckId)?.artCropUri ?? catalogCommander?.artCropUri ?? null;
  return { versionNumber: row.versionNumber, committedAt: row.committedAt, content: row.content, contractVersion: row.contractVersion, commanderOracleId: row.commanderOracleId, commanderArtCropUri, art, evidenceNames };
}
