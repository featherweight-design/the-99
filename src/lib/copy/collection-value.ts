// Collection value over time (design handoff `design_handoff_the99_collection_value`, R1). The Value box at the top
// of Collection > History, and the head's `worth` figure that links to it. Figures arrive in cents.

const n = (v: number) => v.toLocaleString("en-US");
/** Whole dollars, the Stats page's `dollars`: a collection's worth never shows cents. */
export const wholeDollars = (cents: number) => `$${n(Math.round(cents / 100))}`;
/** A signed whole-dollar change: `+$38`, `−$12`, `$0`. */
export const signedDollars = (cents: number) => {
  const d = Math.round(cents / 100);
  return d === 0 ? "$0" : `${d > 0 ? "+" : "−"}$${n(Math.abs(d))}`;
};
/** One card's price, with cents (`$14.20`). */
export const cardDollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
/** The sign a figure is written with: a plus, a true minus, or nothing at zero. */
const signOf = (x: number) => (x > 0 ? "+" : x < 0 ? "−" : "");
const signedCard = (cents: number) => `${signOf(cents)}${cardDollars(Math.abs(cents))}`;

export type ValueRange = "30" | "90" | "365" | "all";

export const collectionValueCopy = {
  /** The head's stats line, after the counts (desktop): a link to the box. */
  headWorth: (cents: number) => `worth ${wholeDollars(cents)}`,
  headWorthAria: (cents: number) => `Collection worth ${wholeDollars(cents)}, see its value over time`,

  band: "Value",
  /** The band's aside: whose prices. */
  store: (store: string) => `${store} prices`,
  figureAria: (cents: number) => `Your collection is worth ${wholeDollars(cents)}`,
  /** The change over the chosen range. `span` is `since Dec 17` or `in the last 30 days` (`over`). */
  change: (cents: number, pct: number, span: string) =>
    `${signedDollars(cents)} (${signOf(pct)}${Math.abs(pct).toFixed(1)}%) ${span}`,
  /** The change from a start of $0, which has no percentage. */
  changeFromZero: (cents: number, span: string) => `${signedDollars(cents)} ${span}`,
  since: (day: string) => `since ${day}`,
  /** What the change is made of: prices moving on cards you held, and cards you added or took away. */
  split: {
    prices: (cents: number) => `${signedDollars(cents)} from prices`,
    cards: (cents: number) => `${signedDollars(cents)} from cards added or removed`,
  },
  ranges: { "30": "30 days", "90": "90 days", "365": "1 year", all: "All" } as Record<ValueRange, string>,
  rangeAria: "How far back",
  /** The range's start, as the change line names it. */
  overYear: "in the last year",
  overDays: (days: string) => `in the last ${days} days`,

  chart: {
    aria: (from: string, fromCents: number, to: string, toCents: number) =>
      `Collection value from ${wholeDollars(fromCents)} on ${from} to ${wholeDollars(toCents)} on ${to}`,
    /** The readout under a pointer or a finger on the chart. */
    readout: (day: string, cents: number) => `${day} · ${wholeDollars(cents)}`,
    today: "Today",
    keyAdded: "cards added",
    keyRemoved: "cards removed",
  },

  /** Day one: one figure, no line yet. */
  firstDay: "Tracking started today. The line starts tomorrow, with the first day prices move.",
  /** Days two to six: a short line, and when it began. */
  tracking: (since: string, days: number) => `Tracking since ${since} · ${days} days so far`,

  movers: {
    head: "Moved most",
    /** One card's line: its copies' price then and now. */
    was: (fromCents: number, toCents: number) => `${cardDollars(fromCents)} → ${cardDollars(toCents)}`,
    copies: (count: number) => `×${n(count)}`,
    /** The finish beside the set, so a foil and a non-foil copy of one printing read apart. */
    foil: "foil",
    etched: "etched",
    delta: (cents: number) => signedCard(cents),
    upAria: (name: string, cents: number) => `${name} up ${cardDollars(Math.abs(cents))} across your copies`,
    downAria: (name: string, cents: number) => `${name} down ${cardDollars(Math.abs(cents))} across your copies`,
    none: "No card moved more than a dollar.",
  },

  /** A read that failed: the box keeps its band and says so (the rest of History stands). */
  failed: "Your collection’s value didn’t load. It will try again next time you open History.",
} as const;
