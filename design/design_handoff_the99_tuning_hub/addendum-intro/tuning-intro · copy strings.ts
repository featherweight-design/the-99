// Tuning: how to tune a deck, at the top of the Tuning landing (Tuning intro R5c, approved 2026-11-28). Four steps
// from a list to a tuned deck, where this deck is on each, and a press for each. No cost line (Q4 B): the tool tiles
// below carry the costs. Never the words AI, model or LLM; no em dashes.

export const tuningIntroCopy = {
  kicker: "How to tune a deck",
  title: "Build it, play it, then tune it.",
  lead: "Tuning works best on a finished list with a few games behind it. Take the steps in order: each one says where this deck is.",
  progress: (done: number) => `${done} of 4 done`,
  stepLabel: (n: number) => `Step ${n}`,
  state: { done: "Done", next: "Next", optional: "Optional", then: "Then" },
  steps: [
    { title: "Finalize your deck list", line: "Get the 99 the way you mean to play it. Tuning reads the list as it is.", press: "Your deck ›", pressOver: "Proposed cuts ›" },
    { title: "Play some games and take notes", line: "Optional, and it helps most. Log games from the Games tab, mark what worked and what didn’t, and add a note.", press: "Log a game ›" },
    { title: "Choose a strategy", line: "Pick the theme to lean into in The deck’s strategy, below. The tools build toward it.", press: "Choose ↓", pressDone: "Change ↓" },
    { title: "Use the tools to refine it", line: "Suggested changes and Proposed cuts name swaps from your games, notes and strategy.", press: "Tools ↓", pressDone: "History ›" },
  ],
  hide: "Hide",
  /** Folded: the one line, with this deck's next step. `next` is drawn in accent. */
  folded: "How to tune a deck",
  foldedNext: (n: number, step: string) => `Step ${n} of 4: ${step}`,
  foldedSteps: ["finalize your deck list", "play some games and take notes", "choose a strategy", "use the tools to refine it"],
  foldedNoGames: "no games logged yet",
  foldedAllDone: "All 4 steps done · log games and tune again",
  foldedAria: "How to tune a deck. Show the steps.",
} as const;
