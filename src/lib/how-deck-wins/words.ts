// What the player said their deck is for, as both Tuning tools read it. The Overview reads the note and the tagline apart (`readWinWords`). Client-safe.

/** The note's cap, in code points: the column's own check (`decks_win_note_length_check`), and Guided build's own cap
 *  (`DIRECTION_MAX_CHARS`), so what was typed there always fits. It is also the most `playerWords` can hold. */
export const WIN_NOTE_MAX = 800;

/** Whether the note moved since an Overview was written from `written`. None and a cleared one are the same note. */
export function noteMoved(written: string | null | undefined, now: string | null | undefined): boolean {
  return (written ?? "").trim() !== (now ?? "").trim();
}

/**
 * The note about how the deck wins when there is one, else the deck's tagline. The note answers the question the tools ask;
 * the tagline is a line for fun that sometimes answers it too, so it counts only while nothing better was said.
 */
export function playerWords(deck: { winNote: string | null; intent: string | null }): string | null {
  return deck.winNote?.trim() ? deck.winNote : deck.intent;
}
