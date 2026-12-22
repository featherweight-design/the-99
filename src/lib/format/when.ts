// Relative dates, in the register the refresh frames draw: `today`,
// `2 days ago`, `last week`, `3 weeks ago`, `2 months ago`, and `never` for a
// date that does not exist.
//
// `now` is a parameter and never `new Date()`. A function that reads the clock
// renders one string on the server and a different one on the client the moment
// a boundary is crossed at midnight, and cannot be tested without faking time.

import { wall } from "../time/zoned";
import { whenLabels } from "../copy/labels";

const DAY_MS = 86_400_000;

// An average month, not 30: at 30 the last day before the year boundary reads
// "12 months ago", which the next branch already calls "last year".
const MONTH_DAYS = 365 / 12;

/**
 * Whole CALENDAR days apart, never negative — see the clock-skew test.
 *
 * Counted between midnights of the reader's zone rather than by flooring elapsed milliseconds:
 * 23:59 to 00:01 is two minutes but one day, and "today" is the wrong word for it. `zone` is the
 * reader's (`resolveZone`, `useZone`); null is UTC, the first visit's answer, so the server and the
 * browser agree on one boundary either way.
 */
function daysBetween(then: Date, now: Date, zone: string | null): number {
  const midnight = (d: Date) => {
    const w = wall(d, zone ?? "UTC");
    return Date.UTC(w.y, w.mo - 1, w.d);
  };
  return Math.max(0, Math.round((midnight(now) - midnight(then)) / DAY_MS));
}

export function formatWhen(then: Date | null, now: Date, zone: string | null = null): string {
  // The absent date belongs to this vocabulary and not to a caller's. A page
  // that answered it locally would invent a string, and two pages answering it
  // locally would invent two.
  if (then === null) return whenLabels.never;
  const days = daysBetween(then, now, zone);
  if (days === 0) return whenLabels.today;
  if (days === 1) return whenLabels.yesterday;
  if (days < 7) return whenLabels.days(days);
  if (days < 14) return whenLabels.lastWeek;
  if (days < 60) return whenLabels.weeks(Math.floor(days / 7));
  if (days < 365) return whenLabels.months(Math.floor(days / MONTH_DAYS));
  if (days < 730) return whenLabels.lastYear;
  return whenLabels.years(Math.floor(days / 365));
}
