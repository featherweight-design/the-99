/**
 * The page tours' shared strings (walkthroughs plan `2026-11-29-walkthroughs.md`, decisions 22 and 23; handoff
 * `social_r3/addendum-tour/CATCH-UP.md`). Home's first-run tour keeps its own copy in `tourCopy`; these are what the
 * Collection, deck, Friends and friend's-page tours share.
 */

export const toursCopy = {
  /**
   * The lone card (K1 to K6): a catch-up stop playing on its own, or a tour of one stop. Its title and body are the
   * stop's own; its ✕ is `tourCopy.skip` and Finish is `tourCopy.finish`.
   */
  lone: {
    /** A catch-up: the section is new on the page. A one-stop tour's kicker is the place alone. */
    kicker: (place: string) => `New · ${place}`,
  },
} as const;
