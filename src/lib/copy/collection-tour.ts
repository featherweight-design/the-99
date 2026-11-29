/**
 * Collection's tour (walkthroughs plan `2026-11-29-walkthroughs.md`, PR C; handoff
 * `collection/addendum-tour/README.md`, /copy-review 2026-11-28). Six stops over the place strip, then Add cards. The
 * kicker, ✕, Back, Next and Finish are `tourCopy`'s; the lone card's are `toursCopy.lone`'s.
 */

import { TOUR_PARAM } from "./discovery";

/** About › Collection's head press: the tour again, on the Cards tab. */
export const COLLECTION_TOUR_HREF = `/collection?${TOUR_PARAM}=1`;

export type CollectionTourStop = "cards" | "sets" | "proxies" | "history" | "wishlist" | "add";

export const collectionTourCopy = {
  steps: {
    cards: {
      place: 'Cards',
      title: 'Everything you own',
      body: 'Search, filter and sort every card. The Quick filters find the ones in no deck, two-card combos and game changers.',
    },
    sets: {
      place: 'Sets',
      title: 'How close you are to a set',
      body: 'Every set you hold cards in, newest first, with how much of its checklist you have.',
    },
    proxies: {
      place: 'Proxies',
      title: 'What you’re printing',
      body: 'Every card your decks mark as a proxy. A proxy fills its slot and uses none of your copies.',
    },
    history: {
      place: 'History',
      title: 'Every change, and a way back',
      body: 'Every upload and edit from the last 90 days. A revert takes one back as of today.',
    },
    wishlist: {
      place: 'Wishlist',
      title: 'Cards you’re after',
      body: 'Friends see it, their spares list its cards first, and you can hear when one gets cheaper.',
    },
    add: {
      place: 'Add cards',
      title: 'New cards, as you get them',
      body: 'Search any card by name, or scan it with your camera, and set its printing, foil and how many. Nothing is saved until you press Save.',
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
  },
} as const;
