// The words around the feature pages at `/new`: the list, the headings every page shares, Home's card and About's row. Each
// feature's own words are `news-posts.ts`.

export const newsCopy = {
  name: "New in The 99",
  lead: "The big additions: what each one does, what went into it, and where to find it.",
  latest: "Latest",
  earlier: "Earlier",
  why: "Why I built this",
  does: "How it works",
  went: "What went into it",
  where: "Where to find it",
  yours: "Your commanders",
  strategies: (n: number) => (n === 1 ? "1 strategy" : `${n} strategies`),
  /** The button on the strategies page, for a reader with a deck whose commander has some. */
  seeYours: (commander: string) => `See ${commander}’s strategies`,
  ai: "How we use AI",
  every: "Everything we’ve announced",
  read: "Read more",
  home: { press: "See what’s new" },
  about: { line: (title: string) => `Latest: ${title}.`, press: "See all" },
};
