"use server";

// The ⋯ menu's Share a link (public deck link L3, L5). The write lives in `lib/decks/public-link.ts`; nothing here names a table.

import { revalidatePath } from "next/cache";
import { requireUserId } from "../../lib/auth";
import { requestFlags } from "../../lib/flags/request";
import { publicDeckLinksEnabled } from "../../lib/decks/public-link-flag";
import { setDeckPublicToken } from "../../lib/decks/public-link";
import { isPublicToken } from "../../lib/decks/public-link-token";
import { isUuid } from "../../lib/uuid";

export type PublicLinkOutcome = { ok: true } | { ok: false; reason: "invalid" | "taken" | "off" };

/**
 * Selects (a token minted in the owner's browser) or deselects (null) the deck's public link. Instant: the menu has
 * already drawn the result, and a refusal rolls it back with the line under the row (W1).
 *
 * `invalid`: a deck id or token of the wrong shape, or a deck that is not theirs. `taken`: the token is another deck's
 * or was ever live on any deck (an ended link stays ended); the next press mints a new one. `off`: the
 * reader's switch is off, which refuses a select only: a deselect always lands.
 *
 * Revalidates the deck page, which draws the link mark (`/decks` draws it too, from the stamp this write moves). The public page reads live, so nothing else needs
 * telling: a deselected link's page 404s on its next request.
 */
export async function setDeckPublicLinkAction(deckId: unknown, token: unknown): Promise<PublicLinkOutcome> {
  const userId = await requireUserId();
  if (typeof deckId !== "string" || !isUuid(deckId) || (token !== null && !isPublicToken(token))) return { ok: false, reason: "invalid" };
  // Ending a link always works, switch or not: a link its owner ended must never come back when the switch does.
  if (token !== null && !publicDeckLinksEnabled(await requestFlags(userId))) return { ok: false, reason: "off" };
  const written = await setDeckPublicToken(userId, deckId, token);
  if (written === "missing") return { ok: false, reason: "invalid" };
  if (written === "taken") return { ok: false, reason: "taken" };
  revalidatePath(`/decks/${deckId}`);
  return { ok: true };
}
