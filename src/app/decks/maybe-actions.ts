"use server";

import { revalidatePath } from "next/cache";

import { requireUserId } from "../../lib/auth";
import { maybeCopy } from "../../lib/copy/maybe";
import { isUuid } from "../../lib/uuid";
import {
  isMaybeSource, parkFor, parkManyFor, parseMaybeUndo, promoteFor, sendOutFor, undoFor, unparkFor, unparkManyFor,
  type MaybeResult, type MaybeUndo,
} from "../../lib/decks/maybe";
import { deckSurfaces } from "../../lib/decks/revalidate";
import { revalidateClaims } from "../../lib/decks/revalidate-claims";

// The Maybeboard's public doors. Every one is owner-only (the lib functions resolve the deck against the signed-in
// reader), validates its wire input before a query, returns refusals in words (a thrown action reaches the client as
// an opaque digest), and revalidates only what it wrote: a box-only move refreshes the deck's surfaces, a move that
// changed the 99 refreshes its claims too.

/** What the client sees: the receipt's Undo, and whether anything moved. */
export type MaybeActionResult = { ok: true; changed: boolean; undo: MaybeUndo | null; sent?: string[] } | { ok: false; message: string };

const BAD_INPUT: MaybeActionResult = { ok: false, message: maybeCopy.error.fallback };

function settle(deckId: string, userId: string, result: MaybeResult): MaybeActionResult {
  if (!result.ok) return result;
  if (result.deckChanged) revalidateClaims(deckId, userId);
  else if (result.changed) for (const path of deckSurfaces(deckId)) revalidatePath(path);
  return { ok: true, changed: result.changed, undo: result.undo, ...(result.sent && { sent: result.sent }) };
}

/** Send a card to the Maybeboard from search, card details or a Suggested changes addition. */
export async function parkCard(deckId: string, oracleId: string, source: string): Promise<MaybeActionResult> {
  const userId = await requireUserId();
  if (!isUuid(deckId) || !isUuid(oracleId) || !isMaybeSource(source)) return BAD_INPUT;
  return settle(deckId, userId, await parkFor(userId, deckId, oracleId, source));
}

/** The most cards one press moves: a strategy names far fewer. */
const MANY = 40;
const isMany = (ids: unknown): ids is string[] => Array.isArray(ids) && ids.length > 0 && ids.length <= MANY && ids.every((id) => isUuid(id));

/** Send several cards to the Maybeboard at once: a strategy's missing cards, from Refine strategy. */
export async function parkCards(deckId: string, oracleIds: string[], source: string): Promise<MaybeActionResult> {
  const userId = await requireUserId();
  if (!isUuid(deckId) || !isMany(oracleIds) || !isMaybeSource(source)) return BAD_INPUT;
  return settle(deckId, userId, await parkManyFor(userId, deckId, oracleIds, source));
}

/** That press's Undo. */
export async function unparkCards(deckId: string, oracleIds: string[]): Promise<MaybeActionResult> {
  const userId = await requireUserId();
  if (!isUuid(deckId) || !isMany(oracleIds)) return BAD_INPUT;
  return settle(deckId, userId, await unparkManyFor(userId, deckId, oracleIds));
}

/** Remove a card from the Maybeboard (the row's ✕). */
export async function unparkCard(deckId: string, oracleId: string): Promise<MaybeActionResult> {
  const userId = await requireUserId();
  if (!isUuid(deckId) || !isUuid(oracleId)) return BAD_INPUT;
  return settle(deckId, userId, await unparkFor(userId, deckId, oracleId));
}

/** Add to deck: a Maybeboard card into the 99. */
export async function promoteMaybeCard(deckId: string, oracleId: string): Promise<MaybeActionResult> {
  const userId = await requireUserId();
  if (!isUuid(deckId) || !isUuid(oracleId)) return BAD_INPUT;
  return settle(deckId, userId, await promoteFor(userId, deckId, oracleId));
}

/** Send a card out of the 99 to the Maybeboard (a Proposed cut, a Suggested changes cut, a deck row's or tile's ⋮ Send). */
export async function sendCardOut(deckId: string, oracleId: string, source: string): Promise<MaybeActionResult> {
  const userId = await requireUserId();
  if (!isUuid(deckId) || !isUuid(oracleId) || !isMaybeSource(source)) return BAD_INPUT;
  return settle(deckId, userId, await sendOutFor(userId, deckId, oracleId, source));
}

/** Undo the whole move a receipt named, from the token that move returned. */
export async function undoMaybeMove(deckId: string, undo: unknown): Promise<MaybeActionResult> {
  const userId = await requireUserId();
  const token = parseMaybeUndo(undo);
  if (!isUuid(deckId) || !token) return BAD_INPUT;
  return settle(deckId, userId, await undoFor(userId, deckId, token));
}
