import type { LoreSource } from "../../db/schema";
import { arcById, type LoreArc } from "./arcs";
import { paragraphs, readMinutes } from "./piece-rule";
import { mondayOf } from "./schedule";

/**
 * What the reader's page draws for one Card of the week piece (Lore handoff A1–A4), built from a stored piece (or the
 * admin's unsaved draft, for Preview) and its card's catalog lines. Props only: the page and Admin › Lore's Preview both
 * draw `LorePieceView` from it.
 */

export type LoreCard = {
  name: string;
  setName: string;
  collectorNumber: string;
  /** The printing's card image and art crop. */
  image: string | null;
  art: string | null;
  artist: string | null;
  flavorText: string | null;
  /** The printing, for the signed-in reader's own lines. */
  scryfallId?: string;
  /** The public card page's slug, when the card has one. */
  slug: string | null;
};

/** A week of the arc on the strip: out weeks name their card; later weeks only their label and date (Q4). */
export type LoreArcPart = {
  week: number;
  label: string;
  colors: readonly string[];
  date: string;
  card: string | null;
  art: string | null;
  /** Whether the week is out (its card can be missing, when the printing left the catalog). */
  out: boolean;
  /** The week's page, when it is out and the read knows it (the reader's pages; Admin Preview passes none). */
  slug: string | null;
};

/** One arc as the strip draws it. */
export type LoreArcView = { id: string; name: string; line: string; weeks: number; parts: LoreArcPart[] };

/** An out week as the strip reads it. */
export type LoreOutWeek = { card: string | null; art: string | null; slug?: string | null };

export type LorePieceData = {
  title: string;
  hook: string;
  writer: string;
  /** `Monday, March 29`. */
  dateLabel: string;
  readMinutes: number;
  week: number;
  arc: LoreArcView;
  card: LoreCard | null;
  /** Whether this is this week's piece (under a week out). Absent in Admin Preview, which reads as this week. */
  thisWeek?: boolean;
  body: string[];
  artNote: string;
  sources: LoreSource[];
};

const fmt = (day: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
export const longMonday = (day: string) => fmt(day, { weekday: "long", month: "long", day: "numeric" });
export const shortDay = (day: string) => fmt(day, { month: "short", day: "numeric" });
/** `Apr 6, 2027`: a story post's date. */
export const fullDay = (day: string) => fmt(day, { month: "short", day: "numeric", year: "numeric" });

/** The arc strip: each week's label and date, with the card and art of the weeks that are out. */
export function arcParts(arc: LoreArc, out: ReadonlyMap<number, LoreOutWeek>): LoreArcPart[] {
  return arc.weeks.map((w, i) => {
    const week = i + 1;
    const o = out.get(week);
    return {
      week, label: w.label, colors: w.colors, date: shortDay(mondayOf(arc, week)),
      out: !!o, card: o?.card ?? null, art: o?.art ?? null, slug: o?.slug ?? null,
    };
  });
}

export function arcView(arc: LoreArc, out: ReadonlyMap<number, LoreOutWeek>): LoreArcView {
  return { id: arc.id, name: arc.name, line: arc.line, weeks: arc.weeks.length, parts: arcParts(arc, out) };
}

export function pieceData(
  piece: { arcId: string; week: number; title: string; hook: string; writer: string; body: string; artNote: string; sources: LoreSource[] },
  card: LoreCard | null,
  out: ReadonlyMap<number, LoreOutWeek>,
): LorePieceData | null {
  const arc = arcById(piece.arcId);
  if (!arc) return null;
  return {
    title: piece.title,
    hook: piece.hook,
    writer: piece.writer,
    dateLabel: longMonday(mondayOf(arc, piece.week)),
    readMinutes: readMinutes(piece.body),
    week: piece.week,
    arc: arcView(arc, out),
    card,
    body: paragraphs(piece.body),
    artNote: piece.artNote.trim(),
    sources: piece.sources,
  };
}
