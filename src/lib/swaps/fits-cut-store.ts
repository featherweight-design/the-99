import { and, desc, eq, sql } from "drizzle-orm";

import { db } from "../../db";
import { fitsReads } from "../../db/schema";
import { AllowanceSpentError, reserveModelCall, settleModelCall, type Billed } from "../model/allowance";
import { recordLate, RunSupersededError } from "../tuning/run-store";
import { FITS_CUT_REST_MS, FITS_CUT_TRIES } from "./fits-read-limits";
import type { CutStep } from "./cut-steps";
import { cutAbandoned, type IncludedCut } from "./fits-read-state";

/**
 * The included cut's writes and reads, on its read's own row (`fits_reads.included_cut`). SERVER-ONLY.
 *
 * ONE CUT TO A READ. The claim locks the row, so of two presses one finds the cut and the other is shown it. The ledger row it holds
 * costs the player nothing (0 units): the read's credit paid for it. A failure leaves the cut unused, whatever the deck.
 */

export type FitsCutHandle = { readId: string; callId: string };
export type ClaimedCut =
  | ({ kind: "started" } & FitsCutHandle)
  /** The cut stands as it is: used, being found, or failed too often to ask the model again yet. */
  | { kind: "as_is"; cut: IncludedCut }
  /** Not the reader's read, not the card's newest, or not a deck it lists. */
  | { kind: "refused" }
  /** The model calls are off or the owner's share is used: nothing was asked, and the cut is still theirs. */
  | { kind: "closed" };

export async function claimFitsCut(userId: string, readId: string, deckId: string, model: string, now = new Date()): Promise<ClaimedCut> {
  try {
    return await db.transaction(async (tx): Promise<ClaimedCut> => {
      const [row] = await tx.select({ oracleId: fitsReads.oracleId, status: fitsReads.status, picks: fitsReads.picks, cut: fitsReads.includedCut })
        .from(fitsReads).where(and(eq(fitsReads.id, readId), eq(fitsReads.userId, userId))).for("update");
      if (row?.status !== "done" || !row.picks.some((p) => p.deckId === deckId)) return { kind: "refused" };
      const [newest] = await tx.select({ id: fitsReads.id }).from(fitsReads)
        .where(and(eq(fitsReads.userId, userId), eq(fitsReads.oracleId, row.oracleId), eq(fitsReads.status, "done")))
        .orderBy(desc(fitsReads.createdAt)).limit(1);
      if (newest?.id !== readId) return { kind: "refused" };
      const was = row.cut;
      const abandoned = was?.status === "pending" && cutAbandoned(was, now);
      if (was?.status === "done" || (was?.status === "pending" && !abandoned)) return { kind: "as_is", cut: was };
      if (was && abandoned) await settleModelCall(tx, was.callId, "refunded", undefined, now, "reaped");
      const rested = !was || now.getTime() - Date.parse(was.startedAt) > FITS_CUT_REST_MS;
      const tries = rested ? 0 : was.tries + (abandoned ? 1 : 0);
      if (was && tries >= FITS_CUT_TRIES) return { kind: "as_is", cut: { ...was, status: "failed" } };
      const unit = await reserveModelCall(tx, userId, "fits_read", model, now, "player", 0);
      if ("refused" in unit) throw new AllowanceSpentError(unit.refused);
      await tx.update(fitsReads)
        .set({ includedCut: { deckId, status: "pending", callId: unit.id, startedAt: now.toISOString(), tries } })
        .where(eq(fitsReads.id, readId));
      return { kind: "started", readId, callId: unit.id };
    });
  } catch (err) {
    if (err instanceof AllowanceSpentError) return { kind: "closed" };
    throw err;
  }
}

/** Marks where a pending try has got to, for the view that waits on it. Only the try's own row, and only while it is pending. */
export async function markCutStep(handle: FitsCutHandle, step: CutStep): Promise<void> {
  await db.update(fitsReads)
    .set({ includedCut: sql`${fitsReads.includedCut} || ${JSON.stringify({ step })}::jsonb` })
    .where(and(eq(fitsReads.id, handle.readId), sql`${fitsReads.includedCut}->>'callId' = ${handle.callId}`, sql`${fitsReads.includedCut}->>'status' = 'pending'`));
}

/** The outcome and its ledger row in one transaction. False when the try was no longer the pending one, and only its usage is recorded. */
export async function settleFitsCut(handle: FitsCutHandle, found: { oracleId: string; reason: string } | null, billed: readonly Billed[], now = new Date()): Promise<boolean> {
  const used = billed.length > 0 ? billed : undefined;
  const patch = found ? { status: "done", ...found } : { status: "failed" };
  try {
    await db.transaction(async (tx) => {
      const written = await tx.update(fitsReads)
        .set({ includedCut: sql`${fitsReads.includedCut} || ${JSON.stringify(patch)}::jsonb${found ? sql`` : sql` || jsonb_build_object('tries', (${fitsReads.includedCut}->>'tries')::int + 1)`}` })
        .where(and(eq(fitsReads.id, handle.readId), sql`${fitsReads.includedCut}->>'callId' = ${handle.callId}`, sql`${fitsReads.includedCut}->>'status' = 'pending'`))
        .returning({ id: fitsReads.id });
      if (written.length === 0) throw new RunSupersededError();
      if (found) await settleModelCall(tx, handle.callId, "spent", used, now);
      else await settleModelCall(tx, handle.callId, "refunded", used, now, null);
    });
  } catch (err) {
    if (!(err instanceof RunSupersededError)) throw err;
    await db.transaction((tx) => recordLate(tx, handle.callId, used));
    return false;
  }
  return true;
}

/** The card a read is for and its cut as stored, or null when the read is not the reader's. */
export async function readIncludedCut(userId: string, readId: string): Promise<{ oracleId: string; cut: IncludedCut | null } | null> {
  const [row] = await db.select({ oracleId: fitsReads.oracleId, cut: fitsReads.includedCut })
    .from(fitsReads).where(and(eq(fitsReads.id, readId), eq(fitsReads.userId, userId)));
  return row ?? null;
}
