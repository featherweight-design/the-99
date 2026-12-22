/**
 * User-facing outcome of a deck mutation.
 *
 * Rejections that the user can act on (off-color, not commander-legal, already
 * the commander) are returned rather than thrown: a thrown server action is redacted to an opaque
 * digest in production, so the client could never tell the reasons apart.
 */

import { deckRefusalCopy } from "../copy/labels";
import type { DeckAddRejection } from "./add-validation";

export type DeckMutationResult = { ok: true } | { ok: false; message: string };

export const DECK_ADD_FALLBACK_MESSAGE = deckRefusalCopy.addFailed;

export const DECK_REMOVE_FALLBACK_MESSAGE = deckRefusalCopy.removeFailed;

const REJECTION_MESSAGES: Record<DeckAddRejection, string> = {
  "not-commander-legal": deckRefusalCopy.notLegal,
  "off-color-identity": deckRefusalCopy.offColor,
  "is-commander": deckRefusalCopy.isCommander,
};

export function deckAddRejectionMessage(rejection: DeckAddRejection): string {
  return REJECTION_MESSAGES[rejection];
}
