/**
 * A friend's page tour (walkthroughs plan `2026-11-29-walkthroughs.md`, PR F; handoff
 * `design_handoff_the99_social_r3/addendum-tour/README.md` and `CATCH-UP.md`, /copy-review 2026-11-28). Three stops on
 * the friend strip: Decks, Spares, Wishlist. Decks and Spares also play alone, as catch-ups. Each title and body names
 * the friend, a `ThirdPartyName`, so they are `personText` parts drawn by `PersonText` and never strings (decision 9).
 * The kicker, ✕, Back, Next and Finish are `tourCopy`'s, and a catch-up's `New · Decks` kicker and `Close` are
 * `toursCopy.lone`'s.
 */

import { personText, type ThirdPartyName } from "../person-name/brand";
import { TOUR_PARAM } from "./discovery";

/** About › Friends' second head press: a friend's page tour again, on the first friend in the list (the Decks tab). */
export const friendPageTourHref = (publicId: string) => `/friends/${encodeURIComponent(publicId)}?${TOUR_PARAM}=1`;

export type FriendPageTourStop = "decks" | "wishlist" | "spares";

export const friendPageTourCopy = {
  steps: {
    decks: {
      place: 'Decks',
      title: (name: ThirdPartyName) => personText`${name}’s decks`,
      body: (name: ThirdPartyName) => personText`The decks ${name} shares, newest first. Open one to see its whole list.`,
    },
    wishlist: {
      place: 'Wishlist',
      title: (name: ThirdPartyName) => personText`What ${name} is after`,
      body: (name: ThirdPartyName) => personText`The cards ${name} wants. A mark shows the ones you can spare, so you can offer one or trade it.`,
      // Under the picture the stop carries while the wishlist is empty (decision 25).
      picture: 'A wishlist, with the cards you can spare',
      pictureAlt: 'A wishlist, on a real account',
    },
    spares: {
      place: 'Spares',
      title: (name: ThirdPartyName) => personText`What ${name} can spare`,
      body: (name: ThirdPartyName) => personText`Cards none of ${name}’s decks need. Ask for one, or offer a trade for it. Cards on your wishlist come first.`,
    },
  },
  /** What each stop lights, bare, for the dialog's description: `TourCard` wraps it in `tourCopy.litAria`. */
  lit: {
    decks: 'the Decks tab',
    wishlist: 'the Wishlist tab',
    spares: 'the Spares tab',
  },
  /** About › Friends' second head press, drawn as `tourAgainCopy.aboutPress` is. */
  aboutPress: 'Tour a friend’s page →',
} as const;

