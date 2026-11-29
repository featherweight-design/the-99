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

const COUNTS = ["One", "Two", "Three", "Four", "Five"] as const;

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
      body: 'Send a friend link, or show its QR code at the table. Nobody can find you by name.',
    },
    requests: {
      place: 'Friends',
      title: 'What’s waiting on you',
      body: 'When a friend asks for one of your spares or offers a trade, it lands here with its next step. An ask with no answer lapses after 14 days.',
      // Under the picture the stop carries while the box is empty (decision 25).
      picture: 'Waiting on you, once a friend asks',
      pictureAlt: 'Waiting on you, on a real account',
    },
    friends: {
      place: 'Friends',
      title: 'Your friends',
      body: 'Each friend opens to their decks, wishlist and spares. The chips count their spares you want and your spares they want.',
      picture: 'Your friends, once one joins',
      pictureAlt: 'Your friends, on a real account',
    },
    pods: {
      place: 'Friends',
      title: 'The people you play with',
      body: 'A pod is a group of friends you play with. Select one to share your spares with it, and open its Rule 0 check to compare everyone’s deck before a game.',
      picture: 'A pod, once you make one',
      pictureAlt: 'A pod, on a real account',
    },
  },
  /** What each stop lights, for the dialog's description (`tourCopy.litAria`). */
  lit: {
    head: 'how friends see you',
    add: 'Add a friend',
    requests: 'the requests box',
    friends: 'your friends',
    pods: 'Pods',
  },
  /** Stop 1's foot, counted from the stops this run has (decision 4): one full string per count. */
  foot: {
    One: 'One stop · ✕ skips the tour',
    Two: 'Two stops · ✕ skips the tour',
    Three: 'Three stops · ✕ skips the tour',
    Four: 'Four stops · ✕ skips the tour',
    Five: 'Five stops · ✕ skips the tour',
  },
  /** The last stop's foot, and the Pods catch-up's (`CATCH-UP.md`). */
  again: 'See this tour again from About › Friends.',
} as const;

/** Stop 1's foot for a run of `count` stops (1 to 5). */
export function friendsTourFoot(count: number): string {
  return friendsTourCopy.foot[COUNTS[Math.min(Math.max(count, 1), COUNTS.length) - 1]];
}
