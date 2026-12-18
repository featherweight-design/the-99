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
  partNow: (week: number) => `Week ${week} · This week`,
  partWhen: (week: number, date: string) => `Week ${week} · ${date}`,
  notOut: "Not out yet",
  foot: (writer: string) => `Written by ${writer} for The 99, retold from Wizards’ published story, which it links back to. New every Monday.`,
  everyWeek: "Every week so far ›",

  // `/lore`, every week so far (L1).
  indexTitle: "Lore",
  indexLead: "A card every Monday: its artist, and the story behind it, retold short from Wizards’ Magic Story with links to the rest.",
  thisWeek: (arc: string, week: number, weeks: number) => `This week · ${arc}, week ${week} of ${weeks}`,
  latest: (arc: string, week: number, weeks: number) => `Latest · ${arc}, week ${week} of ${weeks}`,
  indexByline: (writer: string, artist: string | null, date: string, minutes: number) =>
    [`By ${writer}`, artist ? `Art by ${artist}` : null, date, `${minutes} min read`].filter(Boolean).join(" · "),
  readStory: "Read the story",
  earlierHead: "Earlier arcs",
  howHead: "How we pick",
  howBody:
    "Weeks come in arcs of four to six, each with one thread: the legends of a new set in story order, one artist’s work across the years, or one character through their printings. Every story arc follows a story Wizards has published, and links to it. Each piece is written by a person, in our own words.",
  empty: "The first card of the week comes out on a Monday. Check back then.",
  pageTitle: (title: string) => `${title} · Card of the week`,

  // The signed-in reader's own lines (A3), from the page's island; signed out they draw nothing (A1).
  youOwn: (copies: number) => `You own ${copies}`,
  inDecks: (names: string) => ` · in ${names}`,
  inDecksOnly: (names: string) => `In ${names}`,
  artistCardsOne: "1 of their cards is in your collection.",
  artistCards: (n: number) => `${n} of their cards are in your collection.`,
} as const;
