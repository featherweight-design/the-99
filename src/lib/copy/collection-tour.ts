/**
 * Collection's tour (walkthroughs plan `2026-11-29-walkthroughs.md`, PR C; handoff
 * `collection/addendum-tour/README.md`, /copy-review 2026-11-28). Seven stops over the place strip: five tabs, Add cards, then Update collection (update home T1, /copy-review 2026-12-09). The
 * kicker, ✕, Back, Next and Finish are `tourCopy`'s; the lone card's are `toursCopy.lone`'s.
 */

import { TOUR_PARAM } from "./discovery";

/** About › Collection's head press: the tour again, on the Cards tab. */
export const COLLECTION_TOUR_HREF = `/collection?${TOUR_PARAM}=1`;

export type CollectionTourStop = "cards" | "sets" | "proxies" | "history" | "wishlist" | "add" | "update";

export const collectionTourCopy = {
  steps: {
    cards: {
      place: 'Cards',
      title: 'Everything you own',
      body: 'Sort, filter, and search over everything. Quick filters also show cards that aren’t in a deck, two-card combos, and other categories like game changers, tutors, and extra turns.',
    },
    sets: {
      place: 'Sets',
      title: 'Set completion',
      body: 'See your collection across sets and check your progress toward completion for each.',
    },
    proxies: {
      place: 'Proxies',
      title: 'What you’re printing',
      body: 'See all the proxies you’re using across decks. Proxies fill a slot in your deck without using a copy from your collection.',
    },
    history: {
      place: 'History',
      title: 'Your collection over time',
      body: 'See what your collection is worth over time, plus every upload, addition, and edit from the last 90 days with the ability to revert entries.',
    },
    wishlist: {
      place: 'Wishlist',
      title: 'Cards you’re after',
      body: 'Have specific chase cards? Add them to your wishlist. Friends will see them and you’ll be able to see if any of your friends has a spare. Plus, we can notify you when something on your wishlist drops in price.',
    },
    add: {
      place: 'Add cards',
      title: 'Growing your collection',
      body: 'Add any card to your collection by searching for it manually or using our handy-dandy card scanner.',
    },
    update: {
      place: 'Update collection',
      title: 'Bring in a newer file',
      body: 'Have a newer list from another app? Upload it to bring your collection up to date. Export is here too.',
    },
  },
  /** What each stop lights, bare, for the dialog's description: `TourCard` wraps it in `tourCopy.litAria`. */
  lit: {
    cards: 'the Cards tab',
    sets: 'the Sets tab',
    proxies: 'the Proxies tab',
    history: 'the History tab',
    wishlist: 'the Wishlist tab',
    add: 'Add cards',
    update: 'Update collection',
  },
} as const;
