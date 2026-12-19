// The release page's story block (Lore boost B1–B6, handoff `design/design_handoff_the99_lore/`, READINESS_boost.md):
// the release's Card of the week arc, led by the arc itself before its first Monday (B2) and by the arc's newest piece
// out from then (B3). Pure: the page's loader reads, this decides. Lore off, or a release with no arc, leaves `arc` and
// `lead` null and the page keeps the shipped Wizards row at its foot (B6).

import { arcById, type LoreArc } from "../lore/arcs";
import { publishAt, mondayOf } from "../lore/schedule";
import { arcView, pieceData, type LoreArcView, type LoreOutWeek } from "../lore/view";
import { loreCopy } from "../copy/lore";
import type { PublicLorePiece } from "../public/lore";

export type ReleaseStoryLead =
  | { kind: "soon"; startsOn: string; art: string | null }
  | { kind: "piece"; slug: string; week: number; title: string; hook: string; byline: string; art: string | null; thisWeek: boolean };

export type ReleaseStoryView = {
  /** The set's Magic Story landing on Wizards (R7). */
  url: string;
  /** The plane as the story names it ("Nauctis"). */
  plane: string;
  arc: LoreArcView | null;
  lead: ReleaseStoryLead | null;
  /** The next Monday a piece comes out ("Monday, Feb 22"), while one is still to come. */
  next: string | null;
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const fmt = (day: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
/** `Monday, Feb 15`: the lead's and the push line's Monday. */
export const storyMonday = (day: string) => fmt(day, { weekday: "long", month: "short", day: "numeric" });
/** `Mon, Feb 15`: the Home teaser's. */
export const teaserMonday = (day: string) => fmt(day, { weekday: "short", month: "short", day: "numeric" });

/** The arc's first Monday still to come at `asOf`, by week number, or null once every week has gone out. */
export function nextWeek(arc: LoreArc, asOf: Date): number | null {
  const i = arc.weeks.findIndex((_, w) => publishAt(arc, w + 1) > asOf);
  return i < 0 ? null : i + 1;
}

/** Whether the arc's first piece is still ahead: the Home teaser's window (H6) and the page's arc lead (B2). */
export const arcAhead = (arc: LoreArc, asOf: Date): boolean => asOf < publishAt(arc, 1);

export function releaseStory(
  record: { storyUrl: string; decksName: string; loreArc: string | null },
  out: ReadonlyMap<number, LoreOutWeek> | null,
  latest: PublicLorePiece | null,
  storyArt: string | null,
  asOf: Date,
): ReleaseStoryView {
  const base = { url: record.storyUrl, plane: record.decksName };
  const arc = record.loreArc ? arcById(record.loreArc) : null;
  if (!arc || !out) return { ...base, arc: null, lead: null, next: null };
  const upcoming = nextWeek(arc, asOf);
  const next = upcoming ? storyMonday(mondayOf(arc, upcoming)) : null;
  const view = arcView(arc, out);
  const data = latest && latest.arcId === arc.id ? pieceData(latest, latest.card, out) : null;
  if (data && latest) {
    const thisWeek = asOf.getTime() - latest.publishAt.getTime() < WEEK_MS;
    return {
      ...base, arc: view, next,
      lead: {
        kind: "piece", slug: latest.slug, week: data.week, title: data.title, hook: data.hook, art: data.card?.art ?? null, thisWeek,
        byline: loreCopy.indexByline(data.writer, data.card?.artist ?? null, data.dateLabel, data.readMinutes),
      },
    };
  }
  // Before the first Monday, or a Monday passed with nothing out yet: the arc leads, from the next Monday to come.
  return upcoming ? { ...base, arc: view, next, lead: { kind: "soon", startsOn: storyMonday(mondayOf(arc, upcoming)), art: storyArt } } : { ...base, arc: null, lead: null, next: null };
}
