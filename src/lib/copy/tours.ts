/**
 * The page tours' shared strings (walkthroughs plan `2026-11-29-walkthroughs.md`, decisions 22 and 23; handoff
 * `social_r3/addendum-tour/CATCH-UP.md`). Home's first-run tour keeps its own copy in `tourCopy`; these are what the
 * Collection, deck, Friends and friend's-page tours share.
 */

/** Stop 1's foot, one whole string per count so each reads as written (`{Count} stops · ✕ skips the tour`). */
const STOPS_FOOT = {
  1: 'One stop · ✕ skips the tour',
  2: 'Two stops · ✕ skips the tour',
  3: 'Three stops · ✕ skips the tour',
  4: 'Four stops · ✕ skips the tour',
  5: 'Five stops · ✕ skips the tour',
  6: 'Six stops · ✕ skips the tour',
} as const;

export type StopCount = keyof typeof STOPS_FOOT;

export const toursCopy = {
  stopsFoot: STOPS_FOOT,
  /**
   * The lone card (K1 to K6): a catch-up stop playing on its own, or a tour of one stop. Its title, body and foot are the
   * stop's own; Finish is `tourCopy.finish`.
   */
  lone: {
    /** A catch-up: the section is new on the page. A one-stop tour's kicker is the place alone. */
    kicker: (place: string) => `New · ${place}`,
    /** The ✕'s label: there is no tour to skip. */
    close: 'Close',
  },
} as const;
