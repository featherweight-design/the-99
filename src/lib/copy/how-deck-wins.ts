// How this deck wins: the question before Analyze (handoff `design_handoff_the99_how_this_deck_wins`, README 1). American English.
import { WIN_NOTE_MAX } from "../how-deck-wins/words";

export const howDeckWinsCopy = {
  question: {
    label: "How does this deck win?",
    help: "Optional. We work it out from your cards either way.",
    helpGuided: "From your Guided Build. Change it if you like.",
    placeholder: "e.g. I give opponents creatures so they fight each other.",
  },
  announceSaved: "Saved.",
  tooLong: `Keep it to ${WIN_NOTE_MAX} characters.`,
  refused: "We couldn’t save that. The deck is unchanged.",
} as const;
