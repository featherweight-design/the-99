import { freeCount, heldCredits, runFunding } from "../model/allowance-rule";
import { startHold, type RunHold } from "../tuning/v2/hold";
import { GUIDED_UNITS, GUIDED_V2_UNITS } from "./constants";
import type { GuidedOffer } from "./offer";

/** The Guided row's standing on the new-deck screen (N-Choice, N-Credits): drawn ready, drawn off with its reason, or not drawn (null). */
export type GuidedChoice = {
  /** `none` (v1 only): no strategy has cards behind it. `short`: no credits can start one (`startHold`), for the reason in `hold`.
   *  `reading`: the picker's offer for the picked commander is still on its way (pending pattern K1); `guidedChoice` never returns it. */
  state: "ready" | "none" | "short" | "reading";
  /** The credits the reader holds, for the short line. */
  have: number;
  /** Why it is short. */
  hold?: RunHold;
  /** With a `split` hold: the most credits held of one kind, which is all one build could use. */
  most?: number;
  /** With weekly free credits, when all of them are back. */
  refillAt?: Date | null;
  /** The free credits are a week's, which can cover a build. */
  weekly?: boolean;
  /** Whether Get more credits can be offered. */
  payments: boolean;
  /** Addendum-guided-wait N1: what the welcome lot holds, while the run would be paid from it (`runFunding`); 0 otherwise. */
  welcomeLeft: number;
  /** Guided v2 for this reader: the drafted build, at `GUIDED_V2_UNITS`, and its words on the row. */
  v2: boolean;
};

/** The row while the offer for the picked commander, or pair, is on its way (C2). */
export const GUIDED_READING: GuidedChoice = { state: "reading", have: 0, payments: false, welcomeLeft: 0, v2: false };

/** How long a picked commander or pair must stand before its offer is read (N6): Server Actions run one at a time, so a read per
 *  pick would queue ahead of the create press. */
export const OFFER_SETTLE_MS = 250;

/** Pure. Any other refusal (the owner's share, a pause, a race) is the server's, drawn on the deck's page as the refused line. */
export function guidedChoice(offer: GuidedOffer): GuidedChoice {
  const a = offer.allowance;
  const have = freeCount(a) + heldCredits(a);
  const units = offer.v2 ? GUIDED_V2_UNITS : GUIDED_UNITS;
  // Guided v2 reads the commander and can buy, so owned cards never decide whether it is offered; v1 sharpens owned cards, so it still asks.
  const hold = startHold(a, units);
  const state = !offer.v2 && offer.strategies.length === 0 ? "none" : hold ? "short" : "ready";
  // Q1 (Hugh 2026-12-21): the welcome line shows whenever the welcome lot pays for the run. Said, never pre-picked.
  const welcomeLeft = state === "ready" && runFunding(a, units).source === "welcome" ? a.welcome ?? 0 : 0;
  return { state, have, payments: a.payments, welcomeLeft, v2: offer.v2 === true, ...(hold ? { hold } : {}), ...(hold === "split" ? { most: Math.max(freeCount(a), a.welcome ?? 0, a.plan ?? 0, a.earned ?? 0, a.gift ?? 0, a.pack ?? 0) } : {}), ...(a.weekly ? { weekly: true, refillAt: a.refillAt ?? null } : {}) };
}
