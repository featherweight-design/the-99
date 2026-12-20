import { and, eq, inArray, notInArray, or, sql, TransactionRollbackError } from "drizzle-orm";

import type { db } from "../../db";
import { deckCards, decks, type GuidedCut } from "../../db/schema";
import { deckBodySize } from "../decks/deck-size";
import { recordFillPass } from "../decks/fill-passes";
import { liveLockedIds, notLiveLocked, pruneOrphanLocks } from "../decks/locks";
import { pruneOrphanProxies } from "../decks/prune-proxies";
import { planDraftApply, type DraftApplied, type DraftCard, type StartRow } from "./draft";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Writes a guided run's swaps to its deck, inside the outcome's own transaction (`finishGuided`), so the pairs a run keeps and the
 * list they change commit together. The adds land as auto rows and are recorded as one 'guided' fill pass for the run (guided
 * polish B2), so the ledger names them, Show these finds them, and Undo these (or Clear all auto) can take them back. Not Upgrade's `applyUpgradeOnDeck`: that one is gated on the deck still being a precon box and
 * snapshots it for Undo, and a guided deck has no box. Like that Apply it commits NO version: the swaps land as ordinary changes
 * the player commits in Review. The deck row is locked first, as every deck writer does, so the list is read as the last writer
 * left it. A pair is skipped, never forced, when the deck has moved under the run: its cut is gone or locked ("never cut this"),
 * or its add is already in. Returns the pairs applied.
 */
export async function applyGuidedPairsIn(tx: Tx, userId: string, deckId: string, pairs: readonly { cutId: string; addId: string }[], strategyLabel: string | null = null): Promise<number> {
  if (pairs.length === 0) return 0;
  const [deck] = await tx.select({ id: decks.id }).from(decks).where(and(eq(decks.id, deckId), eq(decks.userId, userId))).for("update");
  if (!deck) return 0;
  const rows = await tx.select({ oracleId: deckCards.oracleId, quantity: deckCards.quantity, auto: deckCards.auto }).from(deckCards).where(eq(deckCards.deckId, deckId));
  const live = new Map(rows.map((r) => [r.oracleId, r]));
  const locked = await liveLockedIds(tx, deckId);
  const cuts: string[] = [];
  const adds: string[] = [];
  for (const p of pairs) {
    if (!live.has(p.cutId) || locked.has(p.cutId) || live.has(p.addId) || adds.includes(p.addId) || cuts.includes(p.cutId)) continue;
    cuts.push(p.cutId);
    adds.push(p.addId);
  }
  if (cuts.length === 0) return 0;
  await tx.delete(deckCards).where(and(eq(deckCards.deckId, deckId), inArray(deckCards.oracleId, cuts)));
  await tx.insert(deckCards).values(adds.map((oracleId) => ({ deckId, oracleId, quantity: 1, auto: true })));
  // A swap trades one card for one (a stacked cut row goes whole), so the pass was offered no open slot. The pass keeps
  // each applied swap with its cut's row as it stood, so its undo puts back exactly what went, and only the pairs that applied.
  const applied = cuts.map((cutId, i) => ({ addId: adds[i], cutId, quantity: live.get(cutId)?.quantity ?? 1, auto: live.get(cutId)?.auto ?? false }));
  await recordFillPass(tx, { deckId, kind: "guided", origin: null, strategyLabel, cuts: applied, openSlots: 0, rows: adds.map((oracleId) => ({ oracleId, quantity: 1 })) });
  // A cut card keeps no proxy mark, printing pick or lock: the prune every `deck_cards` delete takes.
  await pruneOrphanProxies(tx, deckId);
  await pruneOrphanLocks(tx, deckId);
  return cuts.length;
}

/**
 * Guided build v2 (phase 2a): writes a run's DRAFT to its deck, inside the outcome's own transaction (`finishGuided`). What
 * lands is `planDraftApply`'s answer for the deck as it stands under the deck row lock, against the deck as the run saw it at its
 * start (`start`): only the app's untouched cards are replaced, the player's edits during the wait stand. The adds land as auto
 * rows and are recorded as one 'guided' pass whose cuts are the replaced rows, so Undo these on the ledger line takes the deck
 * back to the fill. Clear all auto clears both alike: every cut is an app card, which the sweep never puts back. Commits no
 * version, as the swaps' apply. The commanders live on the deck row, so a draft that names one leaves it out. Null when the
 * deck is not the reader's.
 *
 * Not every deck writer takes the deck row lock (a keep, a remove, a quick add), so the writes re-check what the plan read:
 * a cut is deleted only while it is still an unlocked app card at the copies the plan saw, and an add the player put in
 * meanwhile is passed by. Both run under a savepoint: a draft that lost a cut, or every add, to that race writes nothing.
 */
export async function applyGuidedDraftIn(
  tx: Tx,
  userId: string,
  deckId: string,
  run: { start: readonly StartRow[]; draft: readonly DraftCard[]; kept: readonly string[] },
  strategyLabel: string | null = null,
): Promise<DraftApplied | null> {
  const [deck] = await tx.select({ id: decks.id, commander: decks.commanderOracleId, partner: decks.partnerOracleId })
    .from(decks).where(and(eq(decks.id, deckId), eq(decks.userId, userId))).for("update");
  if (!deck) return null;
  const commanders = new Set([deck.commander, deck.partner].filter((id): id is string => id !== null));
  const current = await tx.select({ oracleId: deckCards.oracleId, quantity: deckCards.quantity, auto: deckCards.auto }).from(deckCards).where(eq(deckCards.deckId, deckId));
  const locked = await liveLockedIds(tx, deckId);
  const bodySize = deckBodySize(deck.partner !== null);
  const plan = planDraftApply({
    start: run.start, current, locked, kept: new Set(run.kept), bodySize,
    draft: run.draft.filter((c) => !commanders.has(c.oracleId)),
  });
  const none: DraftApplied = { added: 0, cut: 0, trimmed: plan.trimmed, heldBack: plan.heldBack };
  if (plan.adds.length === 0) return none;

  const landed = await tx.transaction(async (sp) => {
    // Grouped by the copies each cut held, so one predicate carries its quantity (undoFillPass's shape). No cuts, no delete: an
    // empty `or()` is no condition at all, and the delete would take every unlocked app card in the deck.
    const byQuantity = new Map<number, string[]>();
    for (const c of plan.cuts) byQuantity.set(c.quantity, [...(byQuantity.get(c.quantity) ?? []), c.cutId]);
    const gone = plan.cuts.length === 0 ? [] : await sp.delete(deckCards).where(and(
      eq(deckCards.deckId, deckId), eq(deckCards.auto, true), notLiveLocked(),
      or(...[...byQuantity].map(([quantity, ids]) => and(eq(deckCards.quantity, quantity), inArray(deckCards.oracleId, ids)))),
    )).returning({ oracleId: deckCards.oracleId });
    const cutIds = new Set(gone.map((r) => r.oracleId));
    // A cut the player changed in the meantime frees no room, so the adds planned for it would carry the deck past its body.
    // Rare enough to drop the draft whole (the run is refunded) rather than re-plan under the race.
    if (cutIds.size < plan.cuts.length) sp.rollback();
    const inserted = await sp.insert(deckCards).values(plan.adds.map((a) => ({ deckId, oracleId: a.oracleId, quantity: a.quantity, auto: true })))
      .onConflictDoNothing().returning({ oracleId: deckCards.oracleId });
    const insertedIds = new Set(inserted.map((r) => r.oracleId));
    const adds = plan.adds.filter((a) => insertedIds.has(a.oracleId));
    if (adds.length === 0) sp.rollback();
    // A hand-add that took no deck row lock (a quick add) and landed after the plan's read is counted here: past the body, the
    // draft writes nothing rather than leave the deck over size.
    const [{ copies }] = await sp.select({ copies: sql<number>`coalesce(sum(${deckCards.quantity}), 0)::int` }).from(deckCards)
      .where(and(eq(deckCards.deckId, deckId), notInArray(deckCards.oracleId, [...commanders])));
    if (copies > bodySize) sp.rollback();
    // A cut whose add lost the race is paired again with one that landed, so Undo these still puts it back.
    const cuts = plan.cuts
      .map((c, i): GuidedCut => (insertedIds.has(c.addId) ? c : { ...c, addId: adds[i % adds.length].oracleId }));
    // Inside the savepoint, after the adds: the reconcile reads the deck as this draft leaves it.
    if (cuts.length > 0) {
      await pruneOrphanProxies(sp, deckId);
      await pruneOrphanLocks(sp, deckId);
    }
    return { adds, cuts };
  }).catch((err: unknown) => {
    if (err instanceof TransactionRollbackError) return null;
    throw err;
  });
  if (!landed) return none;

  await recordFillPass(tx, { deckId, kind: "guided", origin: null, strategyLabel, cuts: landed.cuts, openSlots: 0, rows: landed.adds });
  return { ...none, added: landed.adds.reduce((n, a) => n + a.quantity, 0), cut: landed.cuts.reduce((n, c) => n + c.quantity, 0) };
}
