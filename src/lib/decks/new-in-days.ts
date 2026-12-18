// The New in {set} shelf's window (new cards for your decks C1, Q2), apart from its read so the client can count it.

/** How long a set's cards keep their own shelf after its release (Q2). */
export const NEW_IN_WINDOW_DAYS = 30;

/** Days the shelf is still drawn, today included (both UTC `YYYY-MM-DD`): 1 on its last day, 0 past it or unknown. */
export function newInDaysLeft(lastDay: string, today: string): number {
  const ms = Date.parse(`${lastDay}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`);
  if (Number.isNaN(ms)) return 0;
  return Math.max(0, Math.round(ms / 86_400_000) + 1);
}
