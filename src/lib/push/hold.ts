/**
 * The overnight hold (handoff G4, Hugh's ruling A): nothing is sent from 21:00 to 09:00 in the DEVICE's time zone.
 * What waited goes out in three morning slots (Hugh, 2026-12-19, so the morning is not one burst at 09:00): 09:00 for what a
 * friend is waiting on, 10:00 for the week's story, 12:00 for news (`SLOT_HOURS`; which item takes which slot is `slotOf` in
 * `plan.ts`). A kind's hold runs from 21:00 to ITS slot's hour, so news that arrives at 10:30 also waits for noon. One
 * message per kind per slot. Pure: every function takes the instant and the zone it is judged in.
 *
 * Time zones are IANA names the browser reported. An unknown name is judged as UTC rather than refused, so a bad row
 * still holds the night somewhere instead of waking a phone.
 */
import { SEAT_PUSH_KIND } from "../feed/kinds";
import { validTimeZone, wall, zonedToInstant } from "../time/zoned";

export const HOLD_FROM = 21;
/** The earliest slot: the device's quiet hours end here. */
export const RELEASE_AT = 9;

/** The morning slots, by hour in the device's zone (Hugh, 2026-12-19). */
export const SLOT_HOURS = { waiting: 9, story: 10, news: 12 } as const;
export type Slot = keyof typeof SLOT_HOURS;

export { validTimeZone };

/**
 * The kinds the hold does not apply to (Rule 0 revisions, item 6; Hugh approved 2026-10-31): a seat notice is for a game
 * night, so it goes at once, whatever the hour. Every other kind keeps the hold.
 */
export const HOLD_EXEMPT_KINDS: readonly string[] = [SEAT_PUSH_KIND];

/** Whether a kind's push waits out the held hours. */
export const heldKind = (kind: string): boolean => !HOLD_EXEMPT_KINDS.includes(kind);

/** The zone a row is judged in: its own when valid, else UTC. */
export const judgedZone = (timeZone: string): string => (validTimeZone(timeZone) ? timeZone : "UTC");

/** Whether `now` falls in the held hours for a slot: 21:00 up to, not including, the slot's hour (09:00 by default) in the zone. */
export function isHeld(now: Date, timeZone: string, slot: Slot = "waiting"): boolean {
  const h = wall(now, judgedZone(timeZone)).h;
  return h >= HOLD_FROM || h < SLOT_HOURS[slot];
}

/** When a push of a slot held at `now` goes out: the slot's next hour in the zone. Null when `now` is not in its held hours. */
export function releaseAt(now: Date, timeZone: string, slot: Slot = "waiting"): Date | null {
  const zone = judgedZone(timeZone);
  if (!isHeld(now, zone, slot)) return null;
  const w = wall(now, zone);
  // From 21:00 the release is tomorrow's slot hour; before it, today's.
  const day = w.h >= HOLD_FROM ? new Date(Date.UTC(w.y, w.mo - 1, w.d + 1)) : new Date(Date.UTC(w.y, w.mo - 1, w.d));
  return zonedToInstant({ y: day.getUTCFullYear(), mo: day.getUTCMonth() + 1, d: day.getUTCDate(), h: SLOT_HOURS[slot], mi: 0, s: 0 }, zone);
}
