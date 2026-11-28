// Tuning intro: how to tune a deck, at the top of the Tuning landing (handoff
// `design_handoff_the99_tuning_hub/addendum-intro`, R5c, READINESS Yellow).
//
// Transcribed verbatim from the handoff's `tuning-intro · copy strings.ts`, then run through /copy-review on 2026-11-28
// with every string kept. Two changes of shape, no change of words: the folded line's `Step N of 4:` and the all-done
// line are split where the boards draw the tail in accent, and step 2's picture (a fixed example game row) is here
// because the handoff draws it without listing its strings. No cost line (Q4 B): the tool tiles carry the costs.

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
  /** Step 2's picture: an example game row, the same on every deck. */
  example: { result: "Won", meta: "· 4 players · Nov 24", worked: "Mana", missed: "Answers", note: "“nothing for their flyers”" },
  /** Step 4's picture: the cut card, then the card that replaces it. */
  pairArrow: "→",
  hide: "Hide",
  /** Folded: the one line, with this deck's next step. The step (or the all-done tail) is drawn in accent. */
  folded: "How to tune a deck",
  foldedStep: (n: number) => `Step ${n} of 4:`,
  foldedSteps: ["finalize your deck list", "play some games and take notes", "choose a strategy", "use the tools to refine it"],
  foldedNoGames: "no games logged yet",
  foldedAllDone: "All 4 steps done",
  foldedAllDoneTail: "log games and tune again",
  foldedAria: "How to tune a deck. Show the steps.",
} as const;
