import { noteMoved } from "./words";

/**
 * `HOW_DECK_WINS_ENABLED`: whether a reader sees "How this deck wins" (`design/design_handoff_the99_how_this_deck_wins/`): the
 * question before Analyze, the full Overview's section, its note and the offers to re-analyze for it. It hides surfaces alone: a note already saved is read
 * by both Tuning tools and the Overview whatever the switch says. Exactly `'true'` turns it on; every caller passes the reader's resolved env
 * (`requestFlags`). Hugh has it on his account first.
 */
export function howDeckWinsEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.HOW_DECK_WINS_ENABLED === "true";
}

/** What a player's note waiting for an Overview is: words it has not read, a cleared note it still speaks from, or an Overview from before plans were written. */
export type NoteWaits = "said" | "cleared" | "unplanned" | null;

/**
 * When Overviews began to be written with a plan (PR 4221 live; no Overview was written between the two). One written since that has no plan is one
 * whose plan failed its check: another credit might not fix it, so nothing is offered over it.
 */
export const PLANS_SINCE = new Date("2026-12-25T12:00:00Z");

type Waiting = { fingerprint: string; winNote?: string | null; createdAt: Date; fromPrecon?: boolean; content: { wins?: unknown } | null };

/**
 * The offer to rewrite a list's CURRENT Overview for what it was written without, the note saved since it first and then the plan: what the page
 * offers and what a press writes for are this one answer. An Overview a precon came with is ours, and never asked for a plan.
 */
export function noteWaits(env: NodeJS.ProcessEnv, overview: Waiting | null, list: string | null, now: string | null | undefined): NoteWaits {
  if (!overview || overview.fingerprint !== list || !howDeckWinsEnabled(env)) return null;
  if (noteMoved(overview.winNote, now)) return now?.trim() ? "said" : "cleared";
  return !overview.content?.wins && !overview.fromPrecon && overview.createdAt < PLANS_SINCE ? "unplanned" : null;
}
