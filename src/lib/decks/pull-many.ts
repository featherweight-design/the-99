/**
 * Pull these (held copies P2): every card of one deck's list that one other deck holds, pulled for it in ONE transaction,
 * with one Undo. The Thranduil-from-Elves case: a new deck built from an older deck's cards takes them all with a press
 * rather than one `Pull it` at a time.
 *
 * Each card goes through the shipped pull (`pullInTx`), so which pulls exist and what one writes stay one rule whoever
 * presses it. A card the pull refuses (locked, the source's commander, a proxy, a copy that came free, a junior claim) is
 * passed by silently: the press is the player's say-so for the lot, and a refusal of one card says nothing against the
 * rest. A refusal writes nothing, so the transaction carries on past it. The press is refused only when nothing moved.
 *
 * The Undo puts every pull back or none (`undoPullInTx` per card, all in one transaction), the way Suggested changes
 * v2's Undo all does. Its tokens are the client's, held by the toast: safe, because only the card fields are read from a
 * token (the decks and the reader are the ids checked here), and `undoPullInTx` re-reads the source's version, the
 * release's exact `created_at` and the draft row's shape under the locks.
 *
 * SERVER-ONLY.
 */
import { and, eq, inArray } from "drizzle-orm";

import { db } from "../../db";
import { decks } from "../../db/schema";
import { deckRefusalCopy } from "../copy/deck-versioning";
import { hardDecks } from "./availability";
import { loadAvailability } from "./availability-query";
import { lockDecksInOrder, pullInTx, type PulledDraftRow } from "./pull";
import { undoPullInTx } from "./pull-undo";

/** The most cards one press may name: a whole 99 and then some. A larger ask is not a list a page drew. */
export const PULL_MANY_MAX = 120;

/** One pull as it landed: what `undoPullInTx` needs to put it back. */
export type PulledCard = {
  oracleId: string;
  draft: PulledDraftRow;
  versionId: string;
  release: string | null;
  printing: { setCode: string; collectorNumber: string } | null;
};

export type PullManyResult =
  | { ok: true; deckName: string; pulled: PulledCard[]; claimants: string[] }
  | { ok: false; message: string };

export type UndoPullManyResult =
  | { ok: true; deckName: string; claimants: string[] }
  | { ok: false; deckName: string | null };

/** The other decks holding these cards, read BEFORE the transaction only to choose its locks (`pullClaimants`, for many
 *  cards in one read). A read that throws names none, which is still safe: `pullInTx` refuses a claimant outside the set. */
async function claimantsOf(userId: string, oracleIds: readonly string[], askingDeckId: string): Promise<string[]> {
  try {
    const seen = await loadAvailability(userId, { oracleIds: [...oracleIds], excludeDeckId: askingDeckId });
    return [...seen.values()].flatMap((a) => hardDecks(a).map((d) => d.id));
  } catch {
    return [];
  }
}

/** Both decks the reader's, by one select scoped to them, before any lock: a foreign id must never take a `for update`. */
async function ownedName(userId: string, sourceDeckId: string, askingDeckId: string): Promise<string | null> {
  const rows = await db.select({ id: decks.id, name: decks.name }).from(decks)
    .where(and(inArray(decks.id, [sourceDeckId, askingDeckId]), eq(decks.userId, userId)));
  if (!rows.some((r) => r.id === askingDeckId)) return null;
  return rows.find((r) => r.id === sourceDeckId)?.name ?? null;
}

export async function pullManyFromDeck(args: {
  userId: string; sourceDeckId: string; askingDeckId: string; oracleIds: readonly string[];
}): Promise<PullManyResult> {
  const { userId, sourceDeckId, askingDeckId } = args;
  if (sourceDeckId === askingDeckId) return { ok: false, message: deckRefusalCopy.pullFromSelf };
  const oracleIds = [...new Set(args.oracleIds)];
  if (oracleIds.length === 0 || oracleIds.length > PULL_MANY_MAX) return { ok: false, message: deckRefusalCopy.cardNotFound };
  const deckName = await ownedName(userId, sourceDeckId, askingDeckId);
  if (deckName === null) return { ok: false, message: deckRefusalCopy.deckNotFound };
  const claimants = await claimantsOf(userId, oracleIds, askingDeckId);
  const lockIds = [...new Set([sourceDeckId, askingDeckId, ...claimants])].sort();
  return db.transaction(async (tx) => {
    await lockDecksInOrder(tx, lockIds);
    const pulled: PulledCard[] = [];
    let first: string | null = null;
    for (const oracleId of oracleIds) {
      const one = await pullInTx(tx, { userId, sourceDeckId, oracleId, askingDeckId, lockIds });
      if (one.ok) {
        pulled.push({ oracleId, draft: one.draft, versionId: one.versionId, release: one.release, printing: one.printing });
      } else {
        first ??= one.message;
      }
    }
    if (pulled.length === 0) return { ok: false as const, message: first ?? deckRefusalCopy.alreadyCovered };
    return { ok: true as const, deckName, pulled, claimants: lockIds };
  });
}

const isPulledCard = (p: unknown): p is PulledCard => {
  if (typeof p !== "object" || p === null) return false;
  const c = p as Record<string, unknown>;
  const draft = c.draft;
  const printing = c.printing;
  return typeof c.oracleId === "string"
    && typeof c.versionId === "string"
    && (c.release === null || typeof c.release === "string")
    && (draft === null || (typeof draft === "object" && draft !== null
      && Number.isInteger((draft as Record<string, unknown>).quantity)
      && ((draft as Record<string, unknown>).quantity as number) > 0
      && typeof (draft as Record<string, unknown>).auto === "boolean"))
    && (printing === null || (typeof printing === "object" && printing !== null
      && typeof (printing as Record<string, unknown>).setCode === "string"
      && typeof (printing as Record<string, unknown>).collectorNumber === "string"));
};

/** Pull these' Undo: every card back in the source as it was, or none. Refused (naming the source) when any one cannot be. */
export async function undoPullMany(args: {
  userId: string; sourceDeckId: string; askingDeckId: string; pulled: readonly unknown[];
}): Promise<UndoPullManyResult> {
  const { userId, sourceDeckId, askingDeckId } = args;
  if (args.pulled.length === 0 || args.pulled.length > PULL_MANY_MAX || !args.pulled.every(isPulledCard)) {
    return { ok: false, deckName: null };
  }
  const pulled = args.pulled as readonly PulledCard[];
  const deckName = await ownedName(userId, sourceDeckId, askingDeckId);
  if (deckName === null) return { ok: false, deckName: null };
  // The same party set the pull locked: putting a copy back moves every claimant's figure too.
  const claimants = await claimantsOf(userId, pulled.map((p) => p.oracleId), askingDeckId);
  const lockIds = [...new Set([sourceDeckId, askingDeckId, ...claimants])].sort();
  class Moved extends Error {}
  try {
    await db.transaction(async (tx) => {
      await lockDecksInOrder(tx, lockIds);
      for (const p of [...pulled].reverse()) {
        // Field by field: the token is the client's, and only the ids checked above may name a deck or a reader.
        const back = await undoPullInTx(tx, {
          userId, askingDeckId, sourceDeckId,
          oracleId: p.oracleId, draft: p.draft, versionId: p.versionId, release: p.release, printing: p.printing,
        });
        if (!back.ok) throw new Moved();
      }
    });
  } catch (error) {
    if (error instanceof Moved) return { ok: false, deckName };
    throw error;
  }
  return { ok: true, deckName, claimants: lockIds };
}
