/** The owner's email once the month's free credits pass a mark (`src/lib/admin/free-credit-alert.ts`). Nobody else reads it. */
export const freeCreditAlertCopy = {
  subject: (markText: string, monthName: string) => `Free credits passed ${markText} in ${monthName}`,
  spent: (spentText: string, monthName: string) => `Free credits have cost ${spentText} so far in ${monthName}.`,
  who: (runCount: number, playerCount: number) =>
    `That is ${runCount} ${runCount === 1 ? "run" : "runs"} by ${playerCount} ${playerCount === 1 ? "player" : "players"}, not counting your own.`,
  unchanged: "Nothing has changed for players. The AI tools stop only if the Anthropic limit is reached.",
  next: (markText: string) => `You’ll get one more email this month if it passes ${markText}.`,
  last: "This is the last of these emails this month.",
  costs: (costsUrl: string) => `See the month so far: ${costsUrl}`,
} as const;
