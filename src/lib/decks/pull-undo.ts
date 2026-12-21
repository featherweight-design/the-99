/**
 * A pull taken back, under the source's row lock the caller holds. Moved out of Suggested changes v2's `apply-set.ts`
 * (held copies P2) so Pull these' Undo answers to the same checks: one rule for when a pull can be put back, whoever asks.
 *
 * SERVER-ONLY.
 */
import { and, eq } from "drizzle-orm";

import type { db } from "../../db";
import { deckCards, deckPrintings, decks } from "../../db/schema";
import { reviveDormantTags } from "./locks";
import type { PulledDraftRow } from "./pull";
import { readPullRelease, undoPullRelease } from "./pull-release";
import { touchDeck } from "./touch";
import { newestVersion } from "./versions";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * One pull taken back (Suggested changes v2's Undo all, Pull these' Undo): the source's draft row as the pull found it (with its printing pick), and the
 * release given up. Under the source's row lock, which the caller holds. Refused (naming the deck) whenever the source
 * has moved on so the pull cannot be put back as it was:
 *
 * - The source deck is gone: the copy went with it, so there is nothing to give back.
 * - The pull edited the source's draft, and the source's newest version is not the one the pull saw: it COMMITTED
 *   since, whatever its release or its row now say (a row can survive a commit: a pull that took 2 to 1 commits at 1),
 *   and putting the card back would edit a list the player committed. Refused.
 * - The release row is not the one this pull wrote (a later pull under the same key wrote it, after a commit or discard
 *   cleared ours): giving it back would undo that later pull. Refused.
 * - The release is gone with the version unchanged: a discard put the card back, so the pull is undone already, as long
 *   as the card is back in the draft.
 * - Otherwise the draft row must be as the pull left it (one copy fewer, or gone at one); an edit since refuses, as
 *   `restoreSwap` does. So does the card having become the deck's commander or partner since (no commit needed for
 *   that): put back in the list, it would be in the deck twice.
 *
 * A pull that only wrote a release (the draft had cut the card already) answers to the release alone: gone is nothing
 * to give back, a later pull's is refused, its own is given back.
 */
export async function undoPullInTx(tx: Tx, p: {
  userId: string; askingDeckId: string; oracleId: string; sourceDeckId: string; draft: PulledDraftRow; versionId?: string;
  release?: string | null; printing?: { setCode: string; collectorNumber: string } | null;
}): Promise<{ ok: true } | { ok: false; deckName: string }> {
  // The live commander columns too, read under the source's row lock the caller holds: a card the pull took out of the
  // list can since have become that deck's commander or partner without a commit.
  const [source] = await tx.select({ name: decks.name, commander: decks.commanderOracleId, partner: decks.partnerOracleId })
    .from(decks)
    .where(and(eq(decks.id, p.sourceDeckId), eq(decks.userId, p.userId)));
  if (!source) return { ok: true };
  const refused = { ok: false as const, deckName: source.name };
  if (p.draft !== null) {
    const version = await newestVersion(p.sourceDeckId, tx);
    if (p.versionId === undefined || version?.id !== p.versionId) return refused;
  }
  const key = { sourceDeckId: p.sourceDeckId, oracleId: p.oracleId, askingDeckId: p.askingDeckId };
  const release = await readPullRelease(tx, key);
  const rowOf = and(eq(deckCards.deckId, p.sourceDeckId), eq(deckCards.oracleId, p.oracleId));
  const [row] = await tx.select({ quantity: deckCards.quantity, auto: deckCards.auto }).from(deckCards).where(rowOf).for("update");
  if (!release) return p.draft === null || row ? { ok: true } : refused;
  const ours = p.release != null && release.createdAt.getTime() === new Date(p.release).getTime();
  if (!ours) return refused;
  if (p.draft === null) {
    await undoPullRelease(tx, key);
    return { ok: true };
  }
  const left = p.draft.quantity - 1;
  const asLeft = left === 0 ? !row : row?.quantity === left && row.auto === p.draft.auto;
  if (!asLeft) return refused;
  // Now the deck's commander or partner: back in the list too it would sit in the deck twice.
  if (source.commander === p.oracleId || source.partner === p.oracleId) return refused;
  // The card comes back to its source deck with its tags (per-deck card tags), woken before the insert.
  await reviveDormantTags(tx, p.sourceDeckId, [p.oracleId]);
  await tx.insert(deckCards)
    .values({ deckId: p.sourceDeckId, oracleId: p.oracleId, quantity: p.draft.quantity, auto: p.draft.auto })
    .onConflictDoUpdate({ target: [deckCards.deckId, deckCards.oracleId], set: { quantity: p.draft.quantity, auto: p.draft.auto } });
  // The printing pick the last copy's prune dropped, back with the card.
  if (p.printing) {
    await tx.insert(deckPrintings)
      .values({ deckId: p.sourceDeckId, oracleId: p.oracleId, setCode: p.printing.setCode, collectorNumber: p.printing.collectorNumber })
      .onConflictDoNothing();
  }
  await undoPullRelease(tx, key);
  // The source's list changed back, so it reads as edited.
  await touchDeck(tx, p.sourceDeckId, { whileBuilding: "allow" });
  return { ok: true };
}
