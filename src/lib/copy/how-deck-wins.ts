// How this deck wins: the question before Analyze, and the full Overview's section with its note (handoff `design_handoff_the99_how_this_deck_wins`). American English.
import { WIN_NOTE_MAX } from "../how-deck-wins/words";

export const howDeckWinsCopy = {
  question: {
    label: "How does this deck win?",
    help: "Optional. We work it out from your cards either way.",
    helpGuided: "From your Guided Build. Change it if you like.",
    placeholder: "e.g. I give opponents creatures so they fight each other.",
  },
  box: {
    title: "How this deck wins",
    builtAround: { lead: "You built this deck around ", comma: ", ", and: " and ", end: "." },
    usesPlan: "Suggested changes and Proposed cuts use this plan.",
    usesNote: "Suggested changes and Proposed cuts use it now.",
    ask: "Did we miss something?",
    help: "Saving is free, and Suggested changes and Proposed cuts use it right away. Re-analyze to update the text above.",
    yourNote: "Your note",
    change: "Change your note",
    save: "Save note",
    saving: "Saving…",
    cancel: "Cancel",
  },
  /** The banner over the Overview while a saved note waits for it, and the same offer in the full Overview. */
  reanalyze: {
    said: "Re-analyze to add your note to the Overview.",
    cleared: "Re-analyze to take your note out of the Overview.",
    unplanned: "Re-analyze to see how this deck wins.",
  },
  reanalyzeFailed: "We couldn’t re-analyze your deck just now.",
  announceSaved: "Saved.",
  tooLong: `Keep it to ${WIN_NOTE_MAX} characters.`,
  refused: "We couldn’t save that. The deck is unchanged.",
} as const;
