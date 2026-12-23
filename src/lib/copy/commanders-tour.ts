/**
 * Commanders' tour (discovery r4, `design_handoff_the99_discovery_onboarding/r4/README.md` › Commanders page tour). Two
 * stops on the place strip: Discover, then Help me choose. The stop copy is Hugh's own (R3), verbatim. The kicker, ✕,
 * Back, Next and Finish are `tourCopy`'s. No foot line on any stop (r4: footnotes are gone from every tour).
 */

import { TOUR_PARAM } from "./discovery";

/** About › Commanders' head press: the tour again, on the Discover tab (its first stop). */
export const COMMANDERS_TOUR_HREF = `/commanders/discover?${TOUR_PARAM}=1`;

export type CommandersTourStop = "discover" | "choose";

export const commandersTourCopy = {
  steps: {
    discover: {
      place: 'Discover',
      title: 'Beyond what you own',
      body: 'Commanders outside of your collection, ranked by how much of their 99 your cards already cover.',
    },
    choose: {
      place: 'Help me choose',
      title: 'Not sure what to build?',
      body: 'Select colors, themes, budget, and bracket to rank commanders that fit for free. Have specifics about the deck you’re building? 1 credit gives you more tailored results. Start a deck from a result, and a Guided build uses your answers.',
    },
  },
  /** What each stop lights, for the dialog's description (`tourCopy.litAria`). */
  lit: {
    discover: 'the Discover tab',
    choose: 'the Help me choose tab',
  },
} as const;
