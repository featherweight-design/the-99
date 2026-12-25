import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { decks, guidedBuilds } from "../../db/schema";
import { countCharacters } from "../text/count-characters";
import { WIN_NOTE_MAX } from "./words";

/** Saves the player's note on the deck, or clears it when it is empty. An over-cap note writes nothing. */
export async function saveWinNote(deckId: string, userId: string, raw: string): Promise<"saved" | "tooLong" | "refused"> {
  const note = raw.trim();
  if (countCharacters(note) > WIN_NOTE_MAX) return "tooLong";
  const updated = await db.update(decks)
    .set({ winNote: note.length > 0 ? note : null, lastEditedAt: sql`clock_timestamp()` })
    .where(and(eq(decks.id, deckId), eq(decks.userId, userId)))
    .returning({ id: decks.id });
  return updated.length > 0 ? "saved" : "refused";
}

/** What the player typed in the deck's newest Guided build that had words, tags as `[[id|name]]`: the question starts with it. */
export async function readGuidedWords(deckId: string, userId: string): Promise<string | null> {
  const [row] = await db.select({ direction: guidedBuilds.direction }).from(guidedBuilds)
    .where(and(eq(guidedBuilds.deckId, deckId), eq(guidedBuilds.userId, userId), isNotNull(guidedBuilds.direction)))
    .orderBy(desc(guidedBuilds.createdAt)).limit(1);
  return row?.direction ?? null;
}
