import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { decks, guidedBuilds } from "../../db/schema";
import { countCharacters } from "../text/count-characters";
import { parseFocus } from "../strategy/focus";
import { playerWords, WIN_NOTE_MAX } from "./words";

/** Saves the player's note on the deck. A cleared one is kept as "" (null is never answered), and an over-cap one writes nothing. */
export async function saveWinNote(deckId: string, userId: string, raw: string): Promise<"saved" | "tooLong" | "refused"> {
  const note = raw.trim();
  if (countCharacters(note) > WIN_NOTE_MAX) return "tooLong";
  const updated = await db.update(decks)
    .set({ winNote: note, lastEditedAt: sql`clock_timestamp()` })
    .where(and(eq(decks.id, deckId), eq(decks.userId, userId)))
    .returning({ id: decks.id });
  return updated.length > 0 ? "saved" : "refused";
}

/** The Guided build that last finished on the deck: what the player typed (tags as `[[id|name]]`), which the question starts with, and
 *  the themes they picked, lead first, which the section repeats. Never an older or failed run's, which the player may have dropped. */
export type GuidedStart = { guided: string | null; themes: string[] };

export async function readGuidedStart(deckId: string, userId: string): Promise<GuidedStart> {
  const [row] = await db.select({ direction: guidedBuilds.direction, themes: guidedBuilds.themes, strategy: guidedBuilds.strategyLabel, refunded: guidedBuilds.refunded }).from(guidedBuilds)
    .where(and(eq(guidedBuilds.deckId, deckId), eq(guidedBuilds.userId, userId), eq(guidedBuilds.status, "done")))
    .orderBy(desc(guidedBuilds.createdAt)).limit(1);
  // A swaps run stores no themes: the strategy it was held to is what the player picked.
  // A refunded run placed little or nothing, so the deck was not built around its themes; what was typed for it still stands.
  if (row?.refunded) return { guided: row.direction, themes: [] };
  return row ? { guided: row.direction, themes: row.themes?.length ? row.themes.map((t) => t.label) : [row.strategy] } : { guided: null, themes: [] };
}

/** The words and the focus a Proposed cuts run reads, blank words as null, and whether the words are the note. The run's read and the verdict that moves its
 *  fingerprint both take them here, so the two cannot be made from different words. */
export async function readCutsWords(tx: Pick<typeof db, "select">, deckId: string, userId: string) {
  const [d] = await tx.select({ intent: decks.intent, winNote: decks.winNote, strategyFocus: decks.strategyFocus }).from(decks)
    .where(and(eq(decks.id, deckId), eq(decks.userId, userId)));
  const words = d ? playerWords(d) : null;
  return { intent: words?.trim() ? words : null, isNote: Boolean(d?.winNote?.trim()), focus: parseFocus(d?.strategyFocus) };
}

/** What the player said about the deck, as the Overview's plan reads it: the note and the tagline apart, since they weigh differently. */
export async function readWinWords(deckId: string, userId: string): Promise<{ note: string | null; tagline: string | null }> {
  const [d] = await db.select({ note: decks.winNote, tagline: decks.intent }).from(decks)
    .where(and(eq(decks.id, deckId), eq(decks.userId, userId)));
  return { note: d?.note ?? null, tagline: d?.tagline ?? null };
}
