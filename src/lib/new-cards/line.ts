import { availabilityState, type Availability } from "../cards/availability";
import type { NewArrival } from "./arrivals";
import { DEFAULT_RANGE, type Range } from "./range";

/**
 * The line above the Collection list (handoff C8): how many new cards are in no deck, and when the newest arrived, which a
 * dismissal is kept against. `range` is the page the line opens: 30 days, or 90 when nothing newer is free, which draws only
 * under In no deck (there the line is the page's one standing way in).
 */
export type NewCardsLine = { cards: number; newest: number; range: Range };

/** Free as the In no deck filter counts it: no deck claims a copy, sleeved or not. */
export const isFree = (availability: ReadonlyMap<string, Availability>, id: string): boolean => {
  const a = availability.get(id);
  return a !== undefined && availabilityState(a) === "free";
};

const DAY_MS = 86_400_000;

/** `arrivals` reach back 90 days. */
export function newCardsLine(arrivals: readonly NewArrival[], availability: ReadonlyMap<string, Availability>, now: number): NewCardsLine | null {
  const free = arrivals.filter((a) => isFree(availability, a.id));
  if (free.length === 0) return null;
  const recent = free.filter((a) => a.at >= now - Number(DEFAULT_RANGE) * DAY_MS);
  const counted = recent.length > 0 ? recent : free;
  return { cards: counted.length, newest: Math.max(...counted.map((a) => a.at)), range: recent.length > 0 ? DEFAULT_RANGE : "90" };
}
