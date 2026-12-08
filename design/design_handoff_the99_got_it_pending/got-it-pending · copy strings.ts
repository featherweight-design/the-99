// got-it-pending · copy strings.ts. Addendum to pending presses, 2026-12-08, for /copy-review. Target: src/lib/copy/i-got-it.ts.

export const gotItPendingCopy = {
  /** G2: spoken on the buy tag while the write is out. Nothing is drawn in its place. Was the drawn "adding…". */
  pending: "Adding to your collection.",
  /**
   * G4: a refusal that came after the confirm closed, as a line under the row (error placement W3). The confirm's own
   * words, without the card's name, since the row names it.
   */
  refused: (answer: "stale" | "failed") =>
    answer === "stale"
      ? "This changed while it was open. Nothing was added."
      : "We couldn’t confirm that was added. Check your collection before you try again.",
} as const;

// No longer drawn: gotItCopy.away.detail (the away toast's line). Retire if nothing else reads it.
