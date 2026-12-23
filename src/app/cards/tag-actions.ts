"use server";

import { requireUserId } from "../../lib/auth";
import type { NoteCardHit } from "../../lib/decks/notes-store";
import { searchNoteCards } from "../../lib/decks/notes-store";
import { reportSurvived } from "../../lib/sentry/survived";

/**
 * The boxes that can name a card. None is behind a switch any more (the reader still has to be signed in): `tuning` is
 * Suggested changes' boxes, on the Tuning tab, whose switch and Suggested changes' are retired (always on). `intake`
 * is Help me choose's box, its switch retired too. `description` is a deck's description box, and `gameNote` is the
 * log-a-game form's note. `guided` is the guided build's "anything else?" words box on its Strategy step.
 */
export type TagSurface = "intake" | "tuning" | "description" | "gameNote" | "guided";

const SURFACES: ReadonlySet<string> = new Set<TagSurface>(["intake", "tuning", "description", "gameNote", "guided"]);

/**
 * The `[[` picker's "any card" lookup for a box outside a deck's notes (the same lookup the notes
 * use). Signed in, for a known surface, and a refusal or a failure answers null, which the
 * picker draws as "Couldn't search just now".
 */
export async function searchTagCards(surface: TagSurface, query: string): Promise<NoteCardHit[] | null> {
  await requireUserId();
  if (!SURFACES.has(surface)) return null;
  if (typeof query !== "string") return null;
  try {
    // A tag here is a requirement (or, in Suggested changes, a card to act on), and a card banned in Commander can have no deck: only legal cards are offered.
    return await searchNoteCards(query, { commanderLegalOnly: true });
  } catch (err) {
    reportSurvived("cards.tag-search", err);
    console.error("searchTagCards failed", err);
    return null;
  }
}
