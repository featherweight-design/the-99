import { numberWord } from "./number-words";

/**
 * The moments' words (discovery R1, plan `2026-10-16-moments.md`; handoff `discovery · copy strings.ts`, through
 * `/copy-review`). Each line is drawn from its tool's own About entry or shipped strings, so it promises nothing the
 * tool does not do. `tool` renders in `--fg` semibold and `line` follows it in `--fg-body`, as one sentence.
 *
 * Copy-review, 2026-10-16 (close-out): M7, M11 and M12 cut to fit the bubble's three lines at desktop's 300px, where
 * each clipped mid-word. M7 leads with the marker's own word, which is `short` (audit resolution 1: the marker never
 * reads `none free`); M13 gains its missing `was`; M15 drops `is new:`, which would go stale on the first day.
 */
export type MomentCopy = { tool: string; line: string };

export const momentsCopy = {
  dismiss: "Dismiss",
  /** The bubble's accessible name. */
  noteName: (tool: string) => `${tool}, a tip`,

  topOff: (open: number): MomentCopy => ({
    tool: "Top off",
    line: `ranks cards for the last ${open} slots, prioritizing the ones you own. Nothing is added until you say so.`,
  }),
  suggestedChanges: {
    tool: "Suggested changes",
    line: "is in Tuning. It reads your games and their notes, then offers swaps to choose from.",
  },
  proposedCuts: (over: number): MomentCopy => ({
    tool: "Proposed cuts",
    line: `helps you decide what to remove. Use it to see which ${numberWord(over)} should be cut.`,
  }),
  sampleHand: {
    tool: "Sample hand",
    line: "deals 7 from this deck: mulligan, draw a few turns, and see how often it finds its lands.",
  },
  manaBalance: {
    tool: "Mana Balance",
    line: "counts every source of each color against the mana costs of your cards.",
  },
  standIns: (limit: string): MomentCopy => ({
    tool: "Cheaper stand-ins",
    line: `for a card over your ${limit} limit. Press ⇄ to see what cards can do a similar job for less.`,
  }),
  friendSpares: { tool: "A friend has a spare", line: "of this card. Press to see who before you buy." },
  cardAssignments: {
    tool: "Short",
    line: "means another deck holds a copy this one needs. You pick which keeps it when you commit.",
  },
  findADeck: {
    tool: "Find a deck",
    line: "reads your decks to see where this card would be the best fit.",
  },
  wishlist: { tool: "Wishlist", line: "keeps a running list of your chase cards. Once you add one to your collection, it leaves the list." },
  matchups: {
    tool: "Matchups",
    line: "splits your games by the commander, colors, or opponents.",
  },
  // M11: the bubble sits on the Friends slot in the bar itself, so it names no menu.
  friendsAfterGameBar: {
    tool: "Playing with friends?",
    line: "Add them here, then seat them when you log a game.",
  },
  /** On New deck, for a reader with a deck and no Guided build yet. */
  guidedBuild: {
    tool: "Guided build",
    line: "is in New deck. Pick a commander and your themes, and we draft all 99 from your cards. 3 credits.",
  },
  helpMeChoose: {
    tool: "Not sure where to start?",
    line: "Help me choose ranks commanders by what you want, owned or not.",
  },
  lineup: {
    tool: "Stats",
    line: "puts every deck side by side: when each was last played, its bracket and colors, and the cards they share.",
  },
  precons: { tool: "Own a precon?", line: "Start a deck with it. Every precon shows how many of its cards you already own." },
  collectionSync: {
    tool: "Sync",
    line: "merges this file with what you changed in The 99, card by card, and only calls out the differences.",
  },
} as const;
