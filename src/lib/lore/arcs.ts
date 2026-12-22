/**
 * Card of the week arcs (Lore handoff, Year board R4; addendum readiness A1): the 2027 plan, kept here as reviewed data
 * rather than edited in Admin › Lore, which draws them read-only until an arc editor is drawn. A piece names its arc by
 * `id` and its week by number; the Monday it goes out follows from `startsOn` (`lib/lore/schedule.ts`).
 *
 * Arc names are working titles the writer may change; a week's `label` is what a future week shows before it is out
 * (a college, a theme, never the card: Q4). Dates after summer are a plan, not a promise (2027 set dates are from a fan
 * release calendar, not Wizards).
 */

import { loreArcCopy as c } from "../copy/lore-arcs";

export const ARC_KINDS = ["set", "artist", "character", "theme"] as const;
export type ArcKind = (typeof ARC_KINDS)[number];

export type LoreArcWeek = { label: string; colors: readonly string[] };

export type LoreArc = {
  /** Stable slug, stored on each piece. Never renamed once a piece names it. */
  id: string;
  name: string;
  kind: ArcKind;
  /** The arc's first Monday, `YYYY-MM-DD`. */
  startsOn: string;
  /** The one-line description readers see over the arc strip. */
  line: string;
  weeks: readonly LoreArcWeek[];
};

const w = (label: string, ...colors: string[]): LoreArcWeek => ({ label, colors });

export const LORE_ARCS: readonly LoreArc[] = [
  {
    id: "into-nauctis",
    name: c["into-nauctis"].name,
    kind: "set",
    startsOn: "2027-02-15",
    line: c["into-nauctis"].line,
    weeks: [w(c["into-nauctis"].weeks[0]), w(c.week(2)), w(c.week(3)), w(c.week(4)), w(c.week(5))],
  },
  {
    id: "back-to-strixhaven",
    name: c["back-to-strixhaven"].name,
    kind: "character",
    startsOn: "2027-03-29",
    line: c["back-to-strixhaven"].line,
    weeks: [w(c["back-to-strixhaven"].weeks[0], "U", "R"), w(c["back-to-strixhaven"].weeks[1], "W", "B"), w(c["back-to-strixhaven"].weeks[2], "B", "G"), w(c["back-to-strixhaven"].weeks[3], "G", "U"), w(c["back-to-strixhaven"].weeks[4], "R", "W")],
  },
  {
    id: "kamigawa-titanbreach",
    name: c["kamigawa-titanbreach"].name,
    kind: "set",
    startsOn: "2027-05-10",
    line: c["kamigawa-titanbreach"].line,
    weeks: [w(c["kamigawa-titanbreach"].weeks[0]), w(c.week(2)), w(c.week(3)), w(c.week(4)), w(c.week(5)), w(c.week(6))],
  },
  {
    id: "artist-you-play-most",
    name: c["artist-you-play-most"].name,
    kind: "artist",
    startsOn: "2027-06-28",
    line: c["artist-you-play-most"].line,
    weeks: [w(c.week(1)), w(c.week(2)), w(c.week(3)), w(c.week(4))],
  },
  {
    id: "teferi-and-zhalfir",
    name: c["teferi-and-zhalfir"].name,
    kind: "character",
    startsOn: "2027-08-02",
    line: c["teferi-and-zhalfir"].line,
    weeks: [w(c.week(1)), w(c.week(2)), w(c.week(3)), w(c.week(4)), w(c.week(5))],
  },
  {
    id: "zhalfir",
    name: c["zhalfir"].name,
    kind: "set",
    startsOn: "2027-09-06",
    line: c["zhalfir"].line,
    weeks: [w(c.week(1)), w(c.week(2)), w(c.week(3)), w(c.week(4)), w(c.week(5)), w(c.week(6))],
  },
  {
    id: "commanders-you-led",
    name: c["commanders-you-led"].name,
    kind: "theme",
    startsOn: "2027-10-25",
    line: c["commanders-you-led"].line,
    weeks: [w(c.week(1)), w(c.week(2)), w(c.week(3)), w(c.week(4))],
  },
  {
    id: "2027-in-four-legends",
    name: c["2027-in-four-legends"].name,
    kind: "character",
    startsOn: "2027-11-22",
    line: c["2027-in-four-legends"].line,
    weeks: [w(c.week(1)), w(c.week(2)), w(c.week(3)), w(c.week(4))],
  },
];

export function arcById(id: string): LoreArc | null {
  return LORE_ARCS.find((a) => a.id === id) ?? null;
}
