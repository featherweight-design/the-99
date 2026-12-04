/**
 * A moment bubble's dwell (walkthrough 12.10: moments vanished before they could be read; loading-states R1). It is on
 * screen at least this long: a press elsewhere closes it only past it, and one the page tears down is spent only past it.
 * Its own X, Esc and a press of its own control close it at any time. Here, not in the provider, so the bubble and the
 * provider both read it without importing each other.
 */
export const DWELL_MS = 6000;
