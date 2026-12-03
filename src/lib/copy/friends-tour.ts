/**
 * The Friends tour (walkthroughs plan `2026-11-29-walkthroughs.md`, PR E; handoff
 * `design_handoff_the99_social_r3/addendum-tour/README.md` and `CATCH-UP.md`, /copy-review 2026-11-28). Five stops:
 * how friends see you, Add a friend, the requests box, the friends list and Pods. Pods also plays alone, as a catch-up.
 * The kicker, ✕, Back, Next and Finish are `tourCopy`'s, and the catch-up's `New · Friends` kicker and `Close` are
 * `toursCopy.lone`'s.
 */

import { TOUR_PARAM } from "./discovery";

/** About › Friends' head press: the tour again. */
export const FRIENDS_TOUR_HREF = `/friends?${TOUR_PARAM}=1`;

export type FriendsTourStop = "head" | "add" | "requests" | "friends" | "pods";

export const friendsTourCopy = {
  steps: {
    head: {
      place: 'Friends',
      title: 'How friends see you',
      body: 'Your name and signature card go beside everything you share. Change either one here.',
    },
    add: {
      place: 'Friends',
      title: 'Friends join by link',
      body: 'Send a friend link or show this QR code at the table.',
    },
    requests: {
      place: 'Friends',
      title: 'What’s waiting on you',
      body: 'When a friend asks for one of your spares or offers a trade, it lands here. No reply after 14 days cancels the request.',
      // Under the picture the stop carries while the box is empty (decision 25).
      picture: 'Waiting on you, once a friend asks',
      pictureAlt: 'Waiting on you, on a real account',
    },
    friends: {
      place: 'Friends',
      title: 'Your friends',
      body: 'View each of your friends\' decks, wishlist, and spares. Markers will show you which of their spares you want and vice versa.',
      picture: 'Your friends, once one joins',
      pictureAlt: 'Your friends, on a real account',
    },
    pods: {
      place: 'Friends',
      title: 'Your pods',
      body: 'Pods are who you play and share your spares with. Start the Rule 0 check here and compare your decks before starting every game.',
      picture: 'A pod, once you make one',
      pictureAlt: 'A pod, on a real account',
    },
  },
  /** What each stop lights, bare, for the dialog's description: `TourCard` wraps it in `tourCopy.litAria`. */
  lit: {
    head: 'how friends see you',
    add: 'Add a friend',
    requests: 'the requests box',
    friends: 'your friends',
    pods: 'Pods',
  },
} as const;

