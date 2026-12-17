"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";

import { requireUserId } from "../../lib/auth";
import { deckCardTagsCopy } from "../../lib/copy/deck-card-tags";
import { deleteDeckTagFor, renameDeckTagFor, restoreDeckTagFor, setCardTagFor, type TagWrite } from "../../lib/decks/card-tags";
import { deckSurfaces } from "../../lib/decks/revalidate";
import { isUuid } from "../../lib/uuid";

// Per-deck card tags' public doors (handoff `design_handoff_the99_card_tags`). Owner-only (the lib names the owner in
// every statement), wire input validated before a query, refusals returned in words: a thrown action reaches the
// client as an opaque digest. Every press here is Instant (`press-registry.md`), so the client has already drawn the
// result; a tag edits no list, so there is no `touchDeck`, no dirty analysis and no claims to refresh. Revalidation is
// deferred into `after()`, as `setCardLocked`'s is: the Tags step invites a run of ticks, and a revalidation during the
// action would re-render the page into every reply.

export type TagActionResult = { ok: true; tag: string } | { ok: false; message: string };
/** `oracleIds`: the cards in the deck the tag came off; `dormant`: those out of the deck in this draft. Undo's token. */
export type TagDeleteResult = { ok: true; tag: string; oracleIds: string[]; dormant: string[] } | { ok: false; message: string };

const c = deckCardTagsCopy;

function refresh(deckId: string) {
  after(() => {
    for (const path of deckSurfaces(deckId)) revalidatePath(path);
  });
}

function answer(deckId: string, result: TagWrite, refusal: string): TagActionResult {
  if (!result.ok) return { ok: false, message: refusal };
  refresh(deckId);
  return result;
}

const ids = (value: unknown): string[] | null =>
  Array.isArray(value) && value.length <= 200 && value.every(isUuid) ? (value as string[]) : null;

/** A tick in the Tags step (T3, X2), or New tag…'s Add (T4, `on` true). */
export async function setCardTag(deckId: string, oracleId: string, tag: string, on: boolean): Promise<TagActionResult> {
  const userId = await requireUserId();
  if (!isUuid(deckId) || !isUuid(oracleId) || typeof on !== "boolean") return { ok: false, message: c.refused };
  return answer(deckId, await setCardTagFor(userId, deckId, oracleId, tag, on), c.refused);
}

/** A tag group's ⋮ Rename tag: Save (T7). */
export async function renameDeckTag(deckId: string, from: string, to: string): Promise<TagActionResult> {
  const userId = await requireUserId();
  if (!isUuid(deckId)) return { ok: false, message: c.renameRefused };
  return answer(deckId, await renameDeckTagFor(userId, deckId, from, to), c.renameRefused);
}

/** A tag group's ⋮ Delete tag (T7). The cards it came off are Undo's whole token. */
export async function deleteDeckTag(deckId: string, tag: string): Promise<TagDeleteResult> {
  const userId = await requireUserId();
  if (!isUuid(deckId)) return { ok: false, message: c.deleteRefused(String(tag)) };
  const result = await deleteDeckTagFor(userId, deckId, tag);
  if (!result.ok) return { ok: false, message: c.deleteRefused(String(tag)) };
  refresh(deckId);
  return result;
}

/** Delete's Undo: the tag back on the cards it came off, live where the deck holds them, dormant where it still does not. */
export async function restoreDeckTag(deckId: string, tag: string, oracleIds: unknown, dormant: unknown = []): Promise<TagActionResult> {
  const userId = await requireUserId();
  const cards = ids(oracleIds);
  const out = ids(dormant);
  if (!isUuid(deckId) || !cards || !out) return { ok: false, message: c.undoRefused(String(tag)) };
  return answer(deckId, await restoreDeckTagFor(userId, deckId, tag, cards, out), c.undoRefused(String(tag)));
}
