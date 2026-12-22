// Card of the week's arcs as readers see them (`lib/lore/arcs.ts` holds each one's dates, kind and colors): the arc's name,
// the line over its strip, and what a week that is not out yet shows. `week` names a week with nothing to say before it is out.
export const loreArcCopy = {
  week: (n: number) => `Week ${n}`,
  "into-nauctis": {
    name: "Into Nauctis",
    line: "The new plane’s legends, in the order Wizards’ story meets them.",
    weeks: ["The plane"],
  },
  "back-to-strixhaven": {
    name: "Back to Strixhaven",
    line: "Five students from the first Strixhaven, back in Wizards’ Secrets of Strixhaven. One college a week.",
    weeks: ["Prismari", "Silverquill", "Witherbloom", "Quandrix", "Lorehold"],
  },
  "kamigawa-titanbreach": {
    name: "Kamigawa: Titanbreach",
    line: "A look back at Neon Dynasty, then the new set’s legends.",
    weeks: ["Neon Dynasty"],
  },
  "artist-you-play-most": {
    name: "The artist you play most",
    line: "The artist with the most cards in play across The 99.",
    weeks: [],
  },
  "teferi-and-zhalfir": {
    name: "Teferi and Zhalfir",
    line: "Teferi through his printings, and the homeland he phased out of Dominaria.",
    weeks: [],
  },
  "zhalfir": {
    name: "Zhalfir",
    line: "The set’s legends in story order.",
    weeks: [],
  },
  "commanders-you-led": {
    name: "The commanders you led",
    line: "The four legends most led on The 99 this year, one a week.",
    weeks: [],
  },
  "2027-in-four-legends": {
    name: "2027 in four legends",
    line: "One face from each 2027 story arc, and where they ended up.",
    weeks: [],
  },
} as const;
