/**
 * The deck page's tour (walkthroughs plan `2026-11-29-walkthroughs.md`, PR D; handoff
 * `deck_details_refresh/addendum-tour/README.md`, /copy-review 2026-11-28). Six stops: the next-step box, Recommended
 * mix, then the tabs Your deck, Analysis, Tuning and Games. The kicker, ✕, Back, Next and Finish are `tourCopy`'s.
 */

import { TOUR_PARAM } from "./discovery";

/** About › Decks' head press: the tour again, on the reader's latest deck. */
export const deckTourHref = (deckId: string) => `/decks/${deckId}?${TOUR_PARAM}=1`;

export type DeckTourStop = "next" | "mix" | "deck" | "analysis" | "tuning" | "games";

const COUNTS = ["One", "Two", "Three", "Four", "Five", "Six"] as const;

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
  /** What each stop lights, for the dialog's description (`tourCopy.litAria`). */
  lit: {
    next: 'the next step',
    mix: 'Recommended mix',
    deck: 'the Your deck tab',
    analysis: 'the Analysis tab',
    tuning: 'the Tuning tab',
    games: 'the Games tab',
  },
  /** Stop 1's foot, counted from the stops this run has (decision 4): one full string per count. */
  foot: {
    One: 'One stop · about a minute · ✕ skips the tour',
    Two: 'Two stops · about a minute · ✕ skips the tour',
    Three: 'Three stops · about a minute · ✕ skips the tour',
    Four: 'Four stops · about a minute · ✕ skips the tour',
    Five: 'Five stops · about a minute · ✕ skips the tour',
    Six: 'Six stops · about a minute · ✕ skips the tour',
  },
  /** The last stop's foot (decision 8: the shipped area name). */
  again: 'See this tour again from About › Decks.',
} as const;

/** Stop 1's foot for a run of `count` stops (1 to 6). */
export function deckTourFoot(count: number): string {
  return deckTourCopy.foot[COUNTS[Math.min(Math.max(count, 1), COUNTS.length) - 1]];
}
