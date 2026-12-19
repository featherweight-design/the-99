/**
 * Set release records (design handoff `design/design_handoff_the99_set_release/`, R18; readiness C1): one entry per
 * release, kept here as reviewed data and changed by PR, like Lore's arcs. No admin editor this round: the preview route
 * (`/release/{code}/preview`, R17) is how an entry is checked before its street date.
 *
 * A release is a main set with Commander decks (decision card 4): its main code and its Commander code read as one.
 * Dates are the tabletop street date (`YYYY-MM-DD`, Wizards' Collecting article) and the day EDHREC's new-cards lists
 * take over from the colour rule (about two weeks later, `RELEASE_DELAY_DAYS` and the index rebuild).
 */

import type { ReleaseThemeId } from "./themes";

/** One printing, by its set code and collector number (lower-case code, as Scryfall writes it). */
export type ReleasePrinting = { set: string; number: string };

export type ReleaseRecord = {
  /** The main set's code: the route key (`/release/nau`) and the feed key (`release:nau`). Never renamed once out. */
  code: string;
  /** Every set code the release reads as one: the main set first, then its Commander set. */
  codes: readonly string[];
  /** The main set's name, as Scryfall writes it. */
  name: string;
  /** What a store search and copy call the decks: `Buy the {decksName} decks`; also the plane the story block names (`The story of {decksName}, every Monday`). Not the name before a colon. */
  decksName: string;
  /** Street date, `YYYY-MM-DD`. The release is out from this day, in the reader's own date. */
  streetDate: string;
  /** When EDHREC's picks take over the release page's fits (R4), `YYYY-MM-DD`. */
  edhrecOn: string;
  /**
   * The hero's three cards (R2): the centre is Wizards' headliner (Scryfall `is:headliner`, which can lag before the
   * street date, so it is named here); the sides are two precon face commanders. Printings, so the art is the one Wizards
   * shows. Changing them is a PR.
   */
  hero: { headliner: ReleasePrinting; sides: readonly [ReleasePrinting, ReleasePrinting] };
  /** The set's Magic Story landing on Wizards (R7). Free on their site; never reposted. */
  storyUrl: string;
  /** The Card of the week arc that tells this set's story, by `LORE_ARCS` id, or null. */
  loreArc: string | null;
  /**
   * The printing whose art leads the story before the arc's first piece (Lore boost Q3): the plane, not the headliner the
   * hero already shows. Null, or missing from the catalog, draws the lead and Home's teaser without art.
   */
  storyArt: ReleasePrinting | null;
  /** The release's look (R12, C25): its ambient layer, border light and takeover moment. `plain` is the border light alone (G6). */
  theme: ReleaseThemeId;
};

export const RELEASES: readonly ReleaseRecord[] = [
  {
    code: "nau",
    codes: ["nau", "nac"],
    name: "Nauctis: The Sunken Realm",
    decksName: "Nauctis",
    streetDate: "2027-02-05",
    edhrecOn: "2027-02-19",
    hero: {
      headliner: { set: "nau", number: "234" },
      sides: [{ set: "nau", number: "70" }, { set: "nau", number: "121" }],
    },
    storyUrl: "https://magic.wizards.com/en/story",
    loreArc: "into-nauctis",
    // Shimmering Citadel, the sunken city.
    storyArt: { set: "nau", number: "260" },
    theme: "nauctis",
  },
];

export function releaseByCode(code: string): ReleaseRecord | null {
  const c = code.toLowerCase();
  return RELEASES.find((r) => r.code === c) ?? null;
}

/** How long a release stays in What's new: Release day plus Settling in (about four weeks). */
export const RELEASE_FEED_DAYS = 28;
/** How long a release leads Home whatever the reader has seen (R9). */
export const RELEASE_LEAD_DAYS = 7;
/** The release's feed moment: its street date at 07:00 UTC, so the push lands in the morning across the Americas and Europe (C2). */
export const RELEASE_MOMENT_UTC_HOUR = 7;

export function releaseMoment(r: ReleaseRecord): Date {
  return new Date(`${r.streetDate}T${String(RELEASE_MOMENT_UTC_HOUR).padStart(2, "0")}:00:00Z`);
}

/** `YYYY-MM-DD`, as a browser sends its own local date (the takeover's T1 is the reader's release day, not UTC's). */
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The release whose street date is this local date, or null: the takeover's cheap check before any read (R13 T1). */
export function releaseOnDay(localDate: string): ReleaseRecord | null {
  if (!LOCAL_DATE.test(localDate)) return null;
  return RELEASES.find((r) => r.streetDate === localDate) ?? null;
}

/** A browser's own date as `YYYY-MM-DD`. */
export function localDateOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
