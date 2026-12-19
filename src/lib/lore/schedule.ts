import { LORE_ARCS, type LoreArc } from "./arcs";

/**
 * When a Card of the week piece goes out (addendum Q8, readiness clarification 1): its arc's start Monday plus a week per
 * week number, at 08:00 in `America/Chicago`, for every reader. A piece is OUT once it is scheduled and that moment has
 * passed: the rule is read at request time (`isOut`), so nothing has to run at the hour for it to appear.
 */

export const LORE_ZONE = "America/Chicago";
export const LORE_HOUR = 8;
const DAY_MS = 86_400_000;

/** `YYYY-MM-DD` plus whole days, in calendar terms (no zone). */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The zone's offset from UTC at an instant, in minutes (Chicago: −360 in winter, −300 in summer). */
function zoneOffsetMinutes(at: Date, zone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - at.getTime()) / 60_000);
}

/** The instant a wall-clock time on a day in the zone falls at. Correct across DST (08:00 is never in a gap). */
export function zonedInstant(day: string, hour: number, zone = LORE_ZONE): Date {
  const guess = new Date(Date.parse(`${day}T${String(hour).padStart(2, "0")}:00:00Z`));
  const offset = zoneOffsetMinutes(guess, zone);
  const first = new Date(guess.getTime() - offset * 60_000);
  // A second pass settles a guess that landed on the other side of a DST change.
  const settled = zoneOffsetMinutes(first, zone);
  return settled === offset ? first : new Date(guess.getTime() - settled * 60_000);
}

/** The Monday (`YYYY-MM-DD`) a week of an arc goes out. */
export function mondayOf(arc: LoreArc, week: number): string {
  return addDays(arc.startsOn, (week - 1) * 7);
}

export function publishAt(arc: LoreArc, week: number): Date {
  return zonedInstant(mondayOf(arc, week), LORE_HOUR);
}

export function isOut(piece: { state: string; publishAt: Date }, now: Date): boolean {
  return piece.state === "scheduled" && piece.publishAt.getTime() <= now.getTime();
}

/** Today's date in the zone, `YYYY-MM-DD`. */
export function zonedToday(now: Date, zone = LORE_ZONE): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/**
 * The next `count` Mondays a reader has not had yet: this Monday while its 08:00 is still ahead, else the next.
 */
export function upcomingMondays(now: Date, count: number): string[] {
  const today = zonedToday(now);
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 Sunday … 1 Monday
  let first = addDays(today, (8 - dow) % 7);
  if (first === today && zonedInstant(today, LORE_HOUR).getTime() <= now.getTime()) first = addDays(today, 7);
  return Array.from({ length: count }, (_, i) => addDays(first, i * 7));
}

/** The arc and week a Monday belongs to, or null for a week off (no arc covers it). */
export function arcWeekOn(monday: string, arcs: readonly LoreArc[] = LORE_ARCS): { arc: LoreArc; week: number } | null {
  for (const arc of arcs) {
    const diff = (Date.parse(`${monday}T00:00:00Z`) - Date.parse(`${arc.startsOn}T00:00:00Z`)) / DAY_MS;
    if (diff < 0 || diff % 7 !== 0) continue;
    const week = diff / 7 + 1;
    if (week <= arc.weeks.length) return { arc, week };
  }
  return null;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** This week's piece: out under a week (pieces go out Mondays, so the next one replaces it). `/lore` and the release page. */
export const isThisWeek = (publishAt: Date, now: Date) => now.getTime() - publishAt.getTime() < WEEK_MS;
