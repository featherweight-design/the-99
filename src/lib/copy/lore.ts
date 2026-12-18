// Card of the week, the reader's page (Lore handoff A1–A4, L1). Owed to /copy-review.

export const loreCopy = {
  crumb: "Lore",
  kicker: (week: number, weeks: number) => `Card of the week · Week ${week} of ${weeks}`,
  byline: (writer: string, date: string, minutes: number) => ({ by: "By", writer, rest: ` · ${date} · ${minutes} min read` }),
  artBy: (artist: string, card: string) => `Art by ${artist} · ${card}`,
  setLine: (set: string, number: string) => `${set} · #${number}`,
  openCard: "Open the card",
  flavorCite: (card: string) => `Flavor text, ${card}`,
  artHead: "The art",
  artistHead: "The artist",
  artistLine: "Painted this week’s card.",
  artistSearch: (artist: string) => `See every card by ${artist}`,
  sourcesHead: "The full story, from Wizards",
  sourcesLead: "This story belongs to Wizards of the Coast. We retell a little of it here; all of it is free on their site.",
  read: "Read on Wizards",
  listen: "Listen",
  weeks: (n: number) => `${n} weeks`,
  partWhen: (week: number, current: boolean, date: string) => `Week ${week} · ${current ? "This week" : date}`,
  notOut: "Not out yet",
  foot: (writer: string) => `Written by ${writer} for The 99, retold from Wizards’ published story, which it links back to. New every Monday.`,
  everyWeek: "Every week so far ›",
} as const;
