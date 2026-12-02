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
      body: 'This section highlights any gaps the deck has until it’s considered Complete and will update as you make changes.',
    },
    mix: {
      place: 'Recommended mix',
      title: 'What a deck like this runs',
      body: 'Ramp, draw, removal, wipes, and land against the EDHREC starting point with recommended cards to reach that baseline.',
    },
    deck: {
      place: 'Your deck',
      title: 'Shopping',
      body: 'Track what you still need to buy. Add cards manually using the search bar.',
    },
    analysis: {
      place: 'Analysis',
      title: 'Your deck, analyzed',
      body: 'Dive deep into your entire deck list to get an overview of its playstyle, strengths, and weaknesses. We also find any cards that would determine what bracket you fall into and explain why you landed there.',
    },
    tuning: {
      place: 'Tuning',
      title: 'Tools to tune it',
      body: 'A mix of free and credit-based tools to help you fine-tune your deck and bring it to the next level. We’ll walk you through as much as we can, but the stress of the final cut is on you.',
    },
    games: {
      place: 'Games',
      title: 'Track record',
      body: 'Games from the life tracker will automatically populate in this section. Or, you can log them manually. Results across your games will be used to inform the Tuning tools.',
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
