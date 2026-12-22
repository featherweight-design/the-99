// The Commander rules page's record (`/about/rules`): every Wizards post that moved what The 99 checks a deck against,
// newest first, and what the app did about each. Hand-written, like `RULES_CHANGES`: a post is read against the code,
// and its entry lands in the same PR that makes the app follow it. Client-safe: no imports beyond the sources.

import { BRACKET_RULES_SOURCE, BRACKETS_INTRO_SOURCE, BRACKETS_OCT25_SOURCE } from "../bracket/sources";

export type RulesPost = { title: string; url: string };

export type RulesChange = {
  /** The post's own date, `YYYY-MM-DD`: the entry's anchor (`/about/rules#2026-12-14`). */
  date: string;
  /** What kind of rule moved: a value, titled by `rulesKindLabels`. */
  kind: "Brackets" | "Banned list" | "Game Changers";
  posts: RulesPost[];
  /** What Wizards changed, one plain sentence each. */
  wizards: string[];
  /** What The 99 does now because of it. Empty for a post from before the app read brackets. */
  app: string[];
  /** The day the app began following it, `YYYY-MM-DD`; null for a post from before the app read brackets. */
  since: string | null;
  /** What moved, drawn rather than told (R2). Every field optional: a post draws only what it moved. */
  moved?: {
    /** Bracket renames, by number. */
    renames?: { bracket: 1 | 2 | 3 | 4 | 5; from: string; to: string }[];
    /** A limit that moved: where, what, old value, new value. */
    limits?: { bracket: 1 | 2 | 3 | 4 | 5; what: string; from: string; to: string }[];
    /** Cards that moved, by the list they moved on. */
    cards?: { list: "joined" | "left" | "unbanned" | "stayBanned"; names: string[] }[];
  };
};

export const DEC14_BRACKETS: RulesPost = {
  title: "Commander Brackets beta update, December 14, 2026",
  url: "https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-december-14-2026",
};
export const DEC14_BANNED: RulesPost = {
  title: "Commander banned and restricted, December 14, 2026",
  url: "https://magic.wizards.com/en/news/announcements/commander-banned-and-restricted-december-14-2026",
};
const FEB26: RulesPost = {
  title: "Commander Brackets beta update, February 9, 2026",
  url: "https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-february-9-2026",
};

export const RULES_CHANGES_LOG: readonly RulesChange[] = [
  {
    date: "2026-12-14",
    kind: "Brackets",
    posts: [DEC14_BRACKETS],
    wizards: ["Unlimited takes in the old Optimized and cEDH decks, and cEDH sits inside it. High-Power is new: the top of the old Upgraded."],
    app: [
      "Decks are read again under the new rules. A deck whose bracket moved shows a notice.",
      "Fast mana is counted on its own, beside Game Changers.",
      "A two-card combo now puts a deck at High-Power, whether or not its tutors can find it.",
      "The new names are used everywhere, Rule 0 included.",
    ],
    since: "2026-12-17",
    moved: {
      renames: [
        { bracket: 2, from: "Core", to: "Battlecruiser" },
        { bracket: 3, from: "Upgraded", to: "Clash" },
        { bracket: 4, from: "Optimized", to: "High-Power" },
        { bracket: 5, from: "cEDH", to: "Unlimited" },
      ],
      limits: [
        { bracket: 4, what: "Game Changers", from: "no cap", to: "6" },
        { bracket: 4, what: "Fast mana", from: "no cap", to: "3" },
        { bracket: 4, what: "Mass land denial", from: "allowed", to: "none" },
        { bracket: 3, what: "Fast mana", from: "allowed", to: "none" },
        { bracket: 3, what: "Two-card combos", from: "late game only", to: "none" },
        { bracket: 1, what: "Extra-turn cards", from: "none", to: "1" },
        { bracket: 2, what: "Extra-turn cards", from: "no chaining", to: "1" },
        { bracket: 3, what: "Extra-turn cards", from: "no chaining", to: "1" },
      ],
      cards: [
        { list: "joined", names: ["Entomb", "Demonic Consultation", "Tainted Pact", "Displacer Kitten", "Mana Drain", "Mox Opal", "Mox Amber", "Gemstone Caverns", "Griselbrand", "Sylvan Primordial"] },
        { list: "left", names: ["Biorhythm", "Coalition Victory", "Consecrated Sphinx", "Panoptic Mirror"] },
      ],
    },
  },
  {
    date: "2026-12-14",
    kind: "Banned list",
    posts: [DEC14_BANNED],
    wizards: [],
    app: [
      "Both cards can go in a deck again, and count as Game Changers.",
      "A deck holding either one lost its Not legal notice.",
    ],
    since: "2026-12-15",
    moved: { cards: [{ list: "unbanned", names: ["Griselbrand", "Sylvan Primordial"] }, { list: "stayBanned", names: ["Iona, Shield of Emeria", "Sundering Titan", "Jeweled Lotus"] }] },
  },
  {
    date: "2026-02-09",
    kind: "Game Changers",
    posts: [FEB26],
    wizards: ["The brackets themselves did not change."],
    app: ["The rules The 99 first read its brackets from."],
    since: "2026-09-22",
    moved: { cards: [{ list: "joined", names: ["Farewell", "Biorhythm"] }] },
  },
  {
    date: "2025-10-21",
    kind: "Brackets",
    posts: [BRACKETS_OCT25_SOURCE],
    wizards: [
      "The limit on tutors in brackets 1 to 3 was removed.",
      "Each bracket gained a turn count. Ten cards left the Game Changers list.",
    ],
    app: [],
    since: null,
  },
  {
    date: "2025-02-11",
    kind: "Brackets",
    posts: [BRACKETS_INTRO_SOURCE],
    wizards: ["Wizards introduced Commander Brackets and the Game Changers list."],
    app: [],
    since: null,
  },
];

/** The scale as The 99 reads it today, the page's first picture: one column per bracket, its limits in short lines. */
export const SCALE_NOW: readonly { bracket: 1 | 2 | 3 | 4 | 5; name: string; lines: string[] }[] = [
  { bracket: 1, name: "Exhibition", lines: ["No Game Changers", "1 extra-turn card", "No combos", "No mass land denial"] },
  { bracket: 2, name: "Battlecruiser", lines: ["No Game Changers", "1 extra-turn card", "No combos", "No mass land denial"] },
  { bracket: 3, name: "Clash", lines: ["Up to 3 Game Changers", "No fast mana", "1 extra-turn card", "No combos", "No mass land denial"] },
  { bracket: 4, name: "High-Power", lines: ["Up to 6 Game Changers", "Up to 3 fast mana", "No mass land denial"] },
  { bracket: 5, name: "Unlimited", lines: ["No limits", "Banned list only"] },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** `2026-12-17` as `Dec 17`: the day someone last read the post against the code (`BRACKET_RULES_SOURCE.lastChecked`). */
function shortDate(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

/** What a deck is checked against today, the page's first box. */
export const RULES_IN_USE: readonly { what: string; source: string; url: string | null; when: string }[] = [
  { what: "Brackets", source: "Wizards, Dec 14, 2026 update", url: DEC14_BRACKETS.url, when: `checked ${shortDate(BRACKET_RULES_SOURCE.lastChecked)}` },
  { what: "Game Changers", source: "Wizards’ list, through Scryfall", url: null, when: "refreshed daily" },
  { what: "Banned list", source: "Scryfall", url: null, when: "refreshed daily" },
  { what: "Combos", source: "Commander Spellbook", url: "https://commanderspellbook.com", when: "refreshed daily" },
];

export const rulesPageCopy = {
  kicker: "About The 99",
  title: "Commander rules",
  line: "What The 99 checks your decks against, and every time that changed.",
  inUse: "In use now",
  changes: "Changes",
  wizards: "Wizards changed",
  app: "The 99 now",
  since: (d: string) => `In The 99 since ${d}`,
  before: "Before The 99 read brackets",
  readPost: "Read the post",
  scale: "The brackets today",
  /** The scale's aside: the post it is read from. */
  scaleDate: "Dec 14, 2026",
  sources: "Read from",
  renames: "Renamed",
  limits: "Limits that moved",
  lists: { joined: "Joined Game Changers", left: "Left Game Changers", unbanned: "Unbanned", stayBanned: "Still banned" },
  yourDecks: (n: number) => (n === 1 ? "1 of your decks moved" : `${n} of your decks moved`),
  yourDecksNone: "None of your decks moved.",
  allDecks: "Decks unchanged since their last analysis were read again.",
  /** About index's row, in the creator note row's shape. */
  row: { title: "Commander rules", line: "Updated Dec 14: new bracket names and limits, and two cards unbanned.", press: "See them" },
  /** Home's banner line: a launch with the diamond mark. */
  banner: {
    lead: "Commander rules changed:",
    text: "Wizards updated the brackets and the banned list on Dec 14. The 99 now reads every deck by them.",
  },
  /** The deck notices' Bracket rules group: the foot link. */
  noticeLink: "What changed",
} as const;

/** What kind of rule moved, as its band is titled. `RulesChange.kind` is the value the app stores and compares. */
export const rulesKindLabels = { brackets: "Brackets", bannedList: "Banned list", gameChangers: "Game Changers" } as const;

/** The notice that rules moved: what the change is called, and what the app reads a deck against now. */
export const rulesNoticeCopy = {
  dec14: {
    rule: "Brackets, Dec 14, 2026",
    reads: "The brackets are now Exhibition, Battlecruiser, Clash, High-Power and Unlimited. High-Power allows up to 6 Game Changers, 3 fast mana cards and no mass land denial. Clash allows no fast mana and no two-card combos. Brackets 1 to 3 allow one extra-turn card.",
  },
} as const;
