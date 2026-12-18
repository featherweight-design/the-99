/**
 * Card of the week arcs (Lore handoff, Year board R4; addendum readiness A1): the 2027 plan, kept here as reviewed data
 * rather than edited in Admin › Lore, which draws them read-only until an arc editor is drawn. A piece names its arc by
 * `id` and its week by number; the Monday it goes out follows from `startsOn` (`lib/lore/schedule.ts`).
 *
 * Arc names are working titles the writer may change; a week's `label` is what a future week shows before it is out
 * (a college, a theme, never the card: Q4). Dates after summer are a plan, not a promise (2027 set dates are from a fan
 * release calendar, not Wizards).
 */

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
    name: "Into Nauctis",
    kind: "set",
    startsOn: "2027-02-15",
    line: "The new plane’s legends, in the order Wizards’ story meets them.",
    weeks: [w("The plane"), w("Week 2"), w("Week 3"), w("Week 4"), w("Week 5")],
  },
  {
    id: "back-to-strixhaven",
    name: "Back to Strixhaven",
    kind: "character",
    startsOn: "2027-03-29",
    line: "Five students from the first Strixhaven, back in Wizards’ Secrets of Strixhaven. One college a week.",
    weeks: [w("Prismari", "U", "R"), w("Silverquill", "W", "B"), w("Witherbloom", "B", "G"), w("Quandrix", "G", "U"), w("Lorehold", "R", "W")],
  },
  {
    id: "kamigawa-titanbreach",
    name: "Kamigawa: Titanbreach",
    kind: "set",
    startsOn: "2027-05-10",
    line: "A look back at Neon Dynasty, then the new set’s legends.",
    weeks: [w("Neon Dynasty"), w("Week 2"), w("Week 3"), w("Week 4"), w("Week 5"), w("Week 6")],
  },
  {
    id: "artist-you-play-most",
    name: "The artist you play most",
    kind: "artist",
    startsOn: "2027-06-28",
    line: "The artist with the most cards in play across The 99.",
    weeks: [w("Week 1"), w("Week 2"), w("Week 3"), w("Week 4")],
  },
  {
    id: "teferi-and-zhalfir",
    name: "Teferi and Zhalfir",
    kind: "character",
    startsOn: "2027-08-02",
    line: "Teferi through his printings, and the homeland he phased out of Dominaria.",
    weeks: [w("Week 1"), w("Week 2"), w("Week 3"), w("Week 4"), w("Week 5")],
  },
  {
    id: "zhalfir",
    name: "Zhalfir",
    kind: "set",
    startsOn: "2027-09-06",
    line: "The set’s legends in story order.",
    weeks: [w("Week 1"), w("Week 2"), w("Week 3"), w("Week 4"), w("Week 5"), w("Week 6")],
  },
  {
    id: "commanders-you-led",
    name: "The commanders you led",
    kind: "theme",
    startsOn: "2027-10-25",
    line: "The four legends most led on The 99 this year, one a week.",
    weeks: [w("Week 1"), w("Week 2"), w("Week 3"), w("Week 4")],
  },
  {
    id: "2027-in-four-legends",
    name: "2027 in four legends",
    kind: "character",
    startsOn: "2027-11-22",
    line: "One face from each 2027 story arc, and where they ended up.",
    weeks: [w("Week 1"), w("Week 2"), w("Week 3"), w("Week 4")],
  },
];

export function arcById(id: string): LoreArc | null {
  return LORE_ARCS.find((a) => a.id === id) ?? null;
}
