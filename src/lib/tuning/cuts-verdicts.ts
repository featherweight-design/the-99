import { and, eq, sql } from "drizzle-orm";

import { db } from "../../db";
import { deckCards, deckCutItems, deckMaybeCards, deckProxies, deckSuggestionRuns, decks, type ApplySnapshot } from "../../db/schema";
import { MAYBE_LIMIT } from "../decks/maybe";
import { cutsFingerprint, readCutsKeep } from "../decks/cuts-read";
import { readCutsWords } from "../how-deck-wins/store";
import { isLiveLocked, liveLockedIds, pruneOrphanLocks, reviveDormantTags } from "../decks/locks";
import { pruneOrphanProxies } from "../decks/prune-proxies";
import { touchDeck } from "../decks/touch";
import { readProfileHead } from "../profile/load";
import { PROPOSED_CUTS_TOOL } from "./limits";

/**
 * A proposed cut's verdicts, as transactions. SERVER-ONLY, in the shape of `verdicts.ts` and with
 * the same discipline: the deck row is locked FIRST (the order every deck write takes), then the
 * item, and every verdict is guarded on the verdict it expects, so a second press changes nothing.
 *
 * CUT IS A LIST MUTATION and does everything Suggested changes' Apply does for its cut half: one
 * copy out (the row goes when it was the last), orphaned proxy marks and locks pruned, the deck
 * stamped. Its LOCK RE-CHECK is the point of this file's `cutLocked` refusal: a card locked while
 * the model ran can still be stored as a proposal, and this is the gate that stops it being cut
 * (plan, #1356 round 7). The commander is refused the same way, whatever a stale row says.
 */

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type CutRefusal = "cutGone" | "cutLocked" | "moved" | "stale" | "stacked" | "full";
export type CutOutcome = { ok: true; deckId: string; runId: string } | { ok: false; reason: CutRefusal | "gone" };

const rowOf = (deckId: string, oracleId: string) =>
  and(eq(deckCards.deckId, deckId), eq(deckCards.oracleId, oracleId));

async function lockDeck(tx: Tx, deckId: string): Promise<void> {
  await tx.execute(sql`select 1 from ${decks} where ${decks.id} = ${deckId} for update`);
}

/**
 * The deck's input fingerprint as THIS transaction sees it, which is the only view that is certain
 * to include the change it just made. A cut is a list edit, and the result it came from stays
 * current only if the run's stored fingerprint follows it: so the verdict moves it in the same
 * transaction, from what the deck was before the edit to what it is after, and only when the run
 * still carried the former. Read in a separate step after the commit, the new figure raced the
 * pooled connections' snapshots and the result retired itself after its own cut.
 */
async function deckFingerprint(
  tx: Tx, deckId: string, userId: string, keep: Awaited<ReturnType<typeof readCutsKeep>>,
): Promise<string | null> {
  const head = await readProfileHead(tx, deckId, userId);
  if (!head) return null;
  const locked = [...(await liveLockedIds(tx, deckId))];
  const { intent, isNote, focus } = await readCutsWords(tx, deckId, userId);
  return cutsFingerprint(head, locked, intent, keep.keyCards, focus, { wins: keep.wins, isNote });
}

/** The Key cards and the plan, read ONCE per verdict: both fingerprints of one transaction must be made from the
 *  same set, or an overview retry landing between them would be adopted into the run silently. */
const keepOf = async (tx: Tx, deckId: string, userId: string) => {
  const head = await readProfileHead(tx, deckId, userId);
  return head ? readCutsKeep(head) : { keyCards: [], wins: null };
};

async function chainRun(tx: Tx, runId: string, from: string | null, to: string | null): Promise<void> {
  if (from === null || to === null || from === to) return;
  await tx.update(deckSuggestionRuns)
    .set({ inputFingerprint: to })
    .where(and(eq(deckSuggestionRuns.id, runId), eq(deckSuggestionRuns.tool, PROPOSED_CUTS_TOOL), eq(deckSuggestionRuns.status, "ok"), eq(deckSuggestionRuns.inputFingerprint, from)));
}

/**
 * A plan written onto the deck's Overview with no press of the player's (`scripts/write-win-plans.mts`) is part of what a run reads, so the
 * result they paid for would retire itself. `wins` is the plan as the database gives it back and
 * `was` the one it replaces, read the same way: jsonb reorders keys, and the fingerprint is of the words in order. It follows the plan, as a run follows its own cut. In the write's transaction, deck row locked first.
 */
export async function cutsFollowPlan(tx: Tx, deckId: string, userId: string, wins: Awaited<ReturnType<typeof readCutsKeep>>["wins"], was: typeof wins = null): Promise<void> {
  const keep = await keepOf(tx, deckId, userId);
  const from = await deckFingerprint(tx, deckId, userId, { ...keep, wins: was });
  const to = await deckFingerprint(tx, deckId, userId, { ...keep, wins });
  if (from === null || to === null) return;
  await tx.update(deckSuggestionRuns)
    .set({ inputFingerprint: to })
    .where(and(eq(deckSuggestionRuns.deckId, deckId), eq(deckSuggestionRuns.userId, userId), eq(deckSuggestionRuns.tool, PROPOSED_CUTS_TOOL), eq(deckSuggestionRuns.status, "ok"), eq(deckSuggestionRuns.inputFingerprint, from)));
}

/** The item and its run, or null unless the reader owns a Proposed cuts run; deck locked, then item. */
async function lockedCut(tx: Tx, itemId: string, userId: string) {
  const [owner] = await tx
    .select({ deckId: deckSuggestionRuns.deckId, runId: deckSuggestionRuns.id })
    .from(deckCutItems)
    .innerJoin(deckSuggestionRuns, eq(deckSuggestionRuns.id, deckCutItems.runId))
    .where(and(
      eq(deckCutItems.id, itemId),
      eq(deckSuggestionRuns.userId, userId),
      eq(deckSuggestionRuns.tool, PROPOSED_CUTS_TOOL),
    ));
  if (!owner) return null;
  // The first read only finds the deck. The item AND its run's fingerprint and status are read AGAIN
  // under the deck lock: read before it, a cut waiting behind another cut would compare the figure
  // the first one had already moved and be refused as stale.
  await lockDeck(tx, owner.deckId);
  const [row] = await tx
    .select({
      oracleId: deckCutItems.cutOracleId, verdict: deckCutItems.verdict, undoSnapshot: deckCutItems.undoSnapshot,
      fingerprint: deckSuggestionRuns.inputFingerprint, runStatus: deckSuggestionRuns.status,
    })
    .from(deckCutItems)
    .innerJoin(deckSuggestionRuns, eq(deckSuggestionRuns.id, deckCutItems.runId))
    .where(eq(deckCutItems.id, itemId)).for("update", { of: deckCutItems });
  return row ? { ...row, ...owner } : null;
}

/**
 * How a verdict is pressed. `review` is History's re-review of a past run: the list has moved since
 * the run read it by definition, so the run's fingerprint is not compared. Every check on the card
 * itself still is (in the list, not a commander, not locked, still pending; for Undo, its row exactly
 * as the cut left it), which is the same bar Suggested changes' Apply and Undo hold.
 */
export type VerdictMode = {
  review?: boolean;
  /** Send to Maybeboard: the card leaves the list as a Cut does, and lands in the box in the same transaction. Its Undo
   *  is the cut's own (the card going back into the list drops its box row, `deck_cards_forget_maybe`). */
  park?: boolean;
};

/** Cut one copy of the card, and remember the row exactly as it was. */
export async function cutItem(itemId: string, userId: string, mode: VerdictMode = {}): Promise<CutOutcome> {
  return db.transaction(async (tx): Promise<CutOutcome> => {
    const item = await lockedCut(tx, itemId, userId);
    if (!item || item.verdict !== "pending") return { ok: false, reason: "gone" };
    const { deckId, oracleId } = item;
    const keep = await keepOf(tx, deckId, userId);
    const before = await deckFingerprint(tx, deckId, userId, keep);

    const [deck] = await tx.select({ commander: decks.commanderOracleId, partner: decks.partnerOracleId })
      .from(decks).where(eq(decks.id, deckId));
    if (!deck || oracleId === deck.commander || oracleId === deck.partner) return { ok: false, reason: "cutGone" };
    const [row] = await tx.select({ quantity: deckCards.quantity, auto: deckCards.auto })
      .from(deckCards).where(rowOf(deckId, oracleId)).for("update");
    if (!row) return { ok: false, reason: "cutGone" };
    if (await isLiveLocked(tx, deckId, oracleId)) return { ok: false, reason: "cutLocked" };
    // The box never holds a card the list holds, so a stacked basic (one copy out leaves it in) cannot be sent.
    if (mode.park && row.quantity > 1) return { ok: false, reason: "stacked" };
    // The box's own cap (`parkFor`) holds here too: a send is a park.
    if (mode.park) {
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(deckMaybeCards).where(eq(deckMaybeCards.deckId, deckId));
      if (n >= MAYBE_LIMIT) return { ok: false, reason: "full" };
    }
    // A result is actionable only for the list it was made against. Another tab may still show one
    // after the deck moved, and a cut from it would remove a card the model never saw in this list.
    if (item.runStatus !== "ok" || before === null || (!mode.review && item.fingerprint !== before)) return { ok: false, reason: "stale" };
    const [proxy] = await tx.select({ oracleId: deckProxies.oracleId }).from(deckProxies)
      .where(and(eq(deckProxies.deckId, deckId), eq(deckProxies.oracleId, oracleId)));
    const snapshot: ApplySnapshot = {
      cut: { quantity: row.quantity, auto: row.auto, proxied: proxy !== undefined },
      add: { quantity: 0, auto: false },
    };

    // The verdict and the snapshot first, before the deck changes, as Suggested changes' Apply does.
    await tx.update(deckCutItems)
      .set({ verdict: "accepted", verdictAt: new Date(), undoSnapshot: snapshot })
      .where(and(eq(deckCutItems.id, itemId), eq(deckCutItems.verdict, "pending")));
    if (row.quantity > 1) {
      await tx.update(deckCards).set({ quantity: row.quantity - 1 }).where(rowOf(deckId, oracleId));
    } else {
      await tx.delete(deckCards).where(rowOf(deckId, oracleId));
      await pruneOrphanProxies(tx, deckId);
      await pruneOrphanLocks(tx, deckId);
    }
    if (mode.park) await tx.insert(deckMaybeCards).values({ deckId, oracleId, source: "cuts" }).onConflictDoNothing();
    await touchDeck(tx, deckId);
    await chainRun(tx, item.runId, before, await deckFingerprint(tx, deckId, userId, keep));
    return { ok: true, deckId, runId: item.runId };
  });
}

/** Put the card back as the cut found it, and only over the deck the cut left. */
export async function undoCutItem(itemId: string, userId: string, mode: VerdictMode = {}): Promise<CutOutcome> {
  return db.transaction(async (tx): Promise<CutOutcome> => {
    const item = await lockedCut(tx, itemId, userId);
    const snap = item?.undoSnapshot?.cut;
    if (!item || item.verdict !== "accepted" || !snap) return { ok: false, reason: "gone" };
    const { deckId, oracleId } = item;
    const keep = await keepOf(tx, deckId, userId);
    const before = await deckFingerprint(tx, deckId, userId, keep);
    // Only over the deck the cut left: the card's own row is checked below, and the rest of the
    // inputs (the list, the locks, the intent, the bracket) by the run's fingerprint.
    // In review only the card's own row is held to that (below): the list moved before the press.
    if (item.runStatus !== "ok" || before === null || (!mode.review && item.fingerprint !== before)) return { ok: false, reason: "moved" };

    // A card that has since become a commander is never put back in the list: its row is absent
    // either way, so the snapshot check below cannot tell. Review skips the fingerprint above, which
    // is otherwise what would refuse it.
    const [deck] = await tx.select({ commander: decks.commanderOracleId, partner: decks.partnerOracleId })
      .from(decks).where(eq(decks.id, deckId));
    if (!deck || oracleId === deck.commander || oracleId === deck.partner) return { ok: false, reason: "moved" };
    const [row] = await tx.select({ quantity: deckCards.quantity, auto: deckCards.auto })
      .from(deckCards).where(rowOf(deckId, oracleId)).for("update");
    const left = snap.quantity - 1;
    // The deck must be as the cut left it: an edit of this card since is the player's, and the
    // snapshot would overwrite it.
    const asCut = left === 0 ? row === undefined : row?.quantity === left && row.auto === snap.auto;
    if (!asCut) return { ok: false, reason: "moved" };

    // The card comes back with its tags (per-deck card tags): woken before the insert, whose trigger forgets dormant ones.
    await reviveDormantTags(tx, deckId, [oracleId]);
    await tx.insert(deckCards)
      .values({ deckId, oracleId, quantity: snap.quantity, auto: snap.auto })
      .onConflictDoUpdate({ target: [deckCards.deckId, deckCards.oracleId], set: { quantity: snap.quantity, auto: snap.auto } });
    if (snap.proxied) {
      await tx.insert(deckProxies).values({ deckId, oracleId }).onConflictDoNothing();
    } else {
      await tx.delete(deckProxies).where(and(eq(deckProxies.deckId, deckId), eq(deckProxies.oracleId, oracleId)));
    }
    await tx.update(deckCutItems)
      .set({ verdict: "pending", verdictAt: null, undoSnapshot: null })
      .where(and(eq(deckCutItems.id, itemId), eq(deckCutItems.verdict, "accepted")));
    await touchDeck(tx, deckId);
    await chainRun(tx, item.runId, before, await deckFingerprint(tx, deckId, userId, keep));
    return { ok: true, deckId, runId: item.runId };
  });
}

/** Keep (dismiss) or show again (restore): the verdict alone, the deck untouched. */
export async function setCutKept(itemId: string, userId: string, kept: boolean): Promise<CutOutcome> {
  return db.transaction(async (tx): Promise<CutOutcome> => {
    const item = await lockedCut(tx, itemId, userId);
    const from = kept ? "pending" : "dismissed";
    if (!item || item.verdict !== from) return { ok: false, reason: "gone" };
    await tx.update(deckCutItems)
      .set({ verdict: kept ? "dismissed" : "pending", verdictAt: kept ? new Date() : null })
      .where(and(eq(deckCutItems.id, itemId), eq(deckCutItems.verdict, from)));
    return { ok: true, deckId: item.deckId, runId: item.runId };
  });
}
