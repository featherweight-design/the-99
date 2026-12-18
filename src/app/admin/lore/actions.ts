"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "../../../lib/admin/access";
import { readLoreCard, readLorePrintings, type LorePrinting } from "../../../lib/admin/lore-read";
import { deletePiece, matchStoryPost, savePiece, schedulePiece, unschedulePiece, type LoreWriteResult } from "../../../lib/admin/lore-writes";
import { searchAllCards } from "../../../lib/card-search/search";
import type { PieceInput } from "../../../lib/lore/piece-rule";
import type { LoreCard } from "../../../lib/lore/view";

// Admin › Lore's writes and the card picker's reads (addendum M3–M8). Every export calls `requireAdmin()` on its first
// line (`src/app/admin/actions.test.ts` reads this module). Inputs are re-checked by the lib, never trusted from the page.
// A write that lands revalidates every admin page (the head names the piece) and the public Lore pages.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (v: unknown) => (typeof v === "string" && UUID.test(v) ? v : "00000000-0000-0000-0000-000000000000");

function landed(result: LoreWriteResult): LoreWriteResult {
  if (result.ok) {
    revalidatePath("/admin", "layout");
    revalidatePath("/lore", "layout");
  }
  return result;
}

/** Create (`pieceId` null) or save a piece (M5, M7). */
export async function saveLorePiece(pieceId: string | null, input: PieceInput): Promise<LoreWriteResult> {
  const { userId } = await requireAdmin();
  return landed(await savePiece(userId, pieceId === null ? null : id(pieceId), input));
}

/** Schedule a ready, saved draft for its Monday (M6, M8). */
export async function scheduleLorePiece(pieceId: string): Promise<LoreWriteResult> {
  const { userId } = await requireAdmin();
  return landed(await schedulePiece(userId, id(pieceId)));
}

/** Back to draft, before it goes out (M8). */
export async function unscheduleLorePiece(pieceId: string): Promise<LoreWriteResult> {
  const { userId } = await requireAdmin();
  return landed(await unschedulePiece(userId, id(pieceId)));
}

/**
 * Delete a draft (M8). A delete that lands redirects to the list with the title for its toast (readiness clarification
 * 9, as `deleteGroup` does), so the response carries the list rather than a re-render of the deleted piece's page (a
 * 404). `title` only names the toast; `redirect` throws, so it runs after the write. A refusal returns for the confirm.
 */
export async function deleteLorePiece(pieceId: string, title: string): Promise<LoreWriteResult> {
  const { userId } = await requireAdmin();
  const result = landed(await deletePiece(userId, id(pieceId)));
  if (!result.ok) return result;
  const name = typeof title === "string" ? title.trim().slice(0, 80) : "";
  redirect(name ? `/admin/lore?deleted=${encodeURIComponent(name)}` : "/admin/lore");
}

/** Match a Magic Story post to a set, or (`setCode` null) mark it not a set's story (M3). */
export async function matchLoreStoryPost(url: string, setCode: string | null): Promise<LoreWriteResult> {
  const { userId } = await requireAdmin();
  return landed(await matchStoryPost(userId, typeof url === "string" ? url : "", typeof setCode === "string" ? setCode : null));
}

/** The card picker's first step: cards whose name matches. */
export async function findLoreCards(query: string): Promise<{ oracleId: string; name: string }[] | null> {
  await requireAdmin();
  try {
    const hits = await searchAllCards(typeof query === "string" ? query.slice(0, 100) : "");
    return hits.map((h) => ({ oracleId: h.oracleId, name: h.name }));
  } catch {
    return null;
  }
}

/** The card picker's second step: the card's paper printings. */
export async function findLorePrintings(oracleId: string): Promise<LorePrinting[] | null> {
  await requireAdmin();
  try {
    return await readLorePrintings(id(oracleId));
  } catch {
    return null;
  }
}

/** The picked printing's lines, for the card row and Preview. */
export async function readLorePick(scryfallId: string): Promise<(LoreCard & { scryfallId: string }) | null> {
  await requireAdmin();
  const card = await readLoreCard(id(scryfallId)).catch(() => null);
  return card ? { ...card, scryfallId: id(scryfallId) } : null;
}
