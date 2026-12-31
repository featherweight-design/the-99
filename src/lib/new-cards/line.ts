import { availabilityState, type Availability } from "../cards/availability";
import type { NewArrival } from "./arrivals";

/** The line above the Collection list (handoff C8): how many new cards are in no deck, and when the newest arrived, which a dismissal is kept against. */
export type NewCardsLine = { cards: number; newest: number };

/** Free as the In no deck filter counts it: no deck claims a copy, sleeved or not. */
export const isFree = (availability: ReadonlyMap<string, Availability>, id: string): boolean => {
  const a = availability.get(id);
  return a !== undefined && availabilityState(a) === "free";
};

export function newCardsLine(arrivals: readonly NewArrival[], availability: ReadonlyMap<string, Availability>): NewCardsLine | null {
  const free = arrivals.filter((a) => isFree(availability, a.id));
  return free.length === 0 ? null : { cards: free.length, newest: Math.max(...free.map((a) => a.at)) };
}
