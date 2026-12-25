import { noteMoved } from "./words";

/**
 * `HOW_DECK_WINS_ENABLED`: whether a reader sees "How this deck wins" (`design/design_handoff_the99_how_this_deck_wins/`): the
 * question before Analyze, the box under the Overview, its note and the offer to re-analyze for it. It hides surfaces alone: a note already saved is read
 * by both Tuning tools and the Overview whatever the switch says. Exactly `'true'` turns it on; every caller passes the reader's resolved env
 * (`requestFlags`). Hugh has it on his account first.
 */
export function howDeckWinsEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.HOW_DECK_WINS_ENABLED === "true";
}

/** What a player's note waiting for an Overview is: words it has not read, a cleared note it still speaks from, or an Overview from before plans were written. */
export type NoteWaits = "said" | "cleared" | "unplanned" | null;

/** The offer to rewrite a list's CURRENT Overview for the note saved since it: what the page offers and what a press writes for are this one answer. */
export function noteWaits(env: NodeJS.ProcessEnv, overview: { fingerprint: string; winNote?: string | null } | null, list: string | null, now: string | null | undefined): NoteWaits {
  if (!overview || overview.fingerprint !== list || !howDeckWinsEnabled(env) || !noteMoved(overview.winNote, now)) return null;
  return now?.trim() ? "said" : "cleared";
}
