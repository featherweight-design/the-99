/**
 * The deck page's tour (walkthroughs plan `2026-11-29-walkthroughs.md`, PR D; handoff
 * `deck_details_refresh/addendum-tour/README.md`, /copy-review 2026-11-28). Six stops: the next-step box, Recommended
 * mix, then the tabs Your deck, Analysis, Tuning and Games. The kicker, ✕, Back, Next and Finish are `tourCopy`'s.
 */

import { TOUR_PARAM } from "./discovery";

/** About › Decks' head press: the tour again, on the reader's latest deck. */
export const deckTourHref = (deckId: string) => `/decks/${deckId}?${TOUR_PARAM}=1`;

export type DeckTourStop = "next" | "mix" | "deck" | "analysis" | "tuning" | "games";

export const deckTourCopy = {
  steps: {
    next: {
      place: 'Next step',
      title: 'What it needs next',
      body: 'The next thing this deck needs, with a press that does it. It changes as the list fills in.',
    },
    mix: {
      place: 'Recommended mix',
      title: 'What a deck like this runs',
      body: 'Ramp, draw, removal, wipes and land against a common starting point, with cards to fill a short one.',
    },
    deck: {
      place: 'Your deck',
      title: 'The list',
      body: 'Every card, by type or by role. Shopping holds what you still need to buy, and the bar at the bottom adds a card by name.',
    },
    analysis: {
      place: 'Analysis',
      title: 'What’s in it, and its bracket',
      body: 'Counts the game changers, mass land denial, extra turns, two-card combos and tutors, each opening to its cards, and the bracket they put the deck in.',
    },
    tuning: {
      place: 'Tuning',
      title: 'Tools to tune it',
      body: 'Consider and Mana Balance are free, and Suggested changes costs credits. The tab takes you through each one.',
    },
    games: {
      place: 'Games',
      title: 'How it plays',
      body: 'Log a game in seconds: who sat down, who won, what worked. Suggested changes reads them.',
    },
  },
  /** What each stop lights, bare, for the dialog's description: `TourCard` wraps it in `tourCopy.litAria`. */
  lit: {
    next: 'the next step',
    mix: 'Recommended mix',
    deck: 'the Your deck tab',
    analysis: 'the Analysis tab',
    tuning: 'the Tuning tab',
    games: 'the Games tab',
  },
} as const;
