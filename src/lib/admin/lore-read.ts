// Admin › Lore reads (addendum M2–M5, readiness clarifications 3–6). Only `src/app/admin/lore/**`, behind
// `requireAdmin()`, reads these.

import { and, asc, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { cards, lorePieces, magicStoryPosts, printings, sets, type LoreSource } from "../../db/schema";
import { LORE_ARCS, arcById, type ArcKind } from "../lore/arcs";
import { wordCount } from "../lore/piece-rule";
import { arcWeekOn, isOut, mondayOf, publishAt, upcomingMondays } from "../lore/schedule";
import { guessSet, type SetName } from "../lore/story-match";
import { fullDay, shortDay, type LoreCard } from "../lore/view";
import { publicSlug } from "../public/slug";

export const COMING_UP_WEEKS = 5;
export const OUT_SHOWN = 3;
const POSTS_SHOWN = 20;

export type LoreState = "draft" | "scheduled" | "out";

export type LoreSlot =
  | { kind: "piece"; id: string; monday: string; state: LoreState; title: string; arc: string; week: number; weeks: number; card: string | null; writer: string; words: number }
  | { kind: "empty"; monday: string; arcId: string; arc: string; week: number; weeks: number }
  | { kind: "off"; monday: string };
export type LoreOutRow = { id: string; date: string; title: string; arc: string; week: number; weeks: number; writer: string };
export type LoreArcRow = { id: string; name: string; kind: ArcKind; span: string; out: number; weeks: number };
export type StoryPostRow = { url: string; title: string; date: string; guess: string | null };
export type LoreListPage = {
  slots: LoreSlot[];
  out: LoreOutRow[];
  outTotal: number;
  /** Out lists every piece (Show all), and more went out than the short list shows. */
  allOut: boolean;
  outMore: boolean;
  /** Every post waiting for a set; `posts` lists the newest `POSTS_SHOWN`. */
  postsTotal: number;
  arcs: LoreArcRow[]; posts: StoryPostRow[]; sets: SetName[] };

/** A piece as its list rows need it: state, place and the card's name. */
async function readPieceRows() {
  return db
    .select({
      id: lorePieces.id, arcId: lorePieces.arcId, week: lorePieces.week, state: lorePieces.state, publishAt: lorePieces.publishAt,
      title: lorePieces.title, writer: lorePieces.writer, body: lorePieces.body, card: cards.name,
    })
    .from(lorePieces)
    .leftJoin(printings, eq(printings.scryfallId, lorePieces.scryfallId))
    .leftJoin(cards, eq(cards.oracleId, printings.oracleId));
}

/**
 * The sets a story post can be matched to: paper sets released in the last three years or still to come, newest
 * first. Older sets have no new story to link.
 */
export async function readMatchableSets(now: Date): Promise<SetName[]> {
  const since = new Date(now.getTime() - 3 * 365 * 86_400_000).toISOString().slice(0, 10);
  return db
    .select({ code: sets.code, name: sets.name })
    .from(sets)
    .where(and(eq(sets.digital, false), inArray(sets.setType, ["expansion", "core", "commander", "masters", "draft_innovation"]), sql`(${sets.releasedAt} is null or ${sets.releasedAt} >= ${since})`))
    .orderBy(sql`${sets.releasedAt} desc nulls first`, asc(sets.name));
}

const stateOf = (p: { state: string; publishAt: Date }, now: Date): LoreState => (isOut(p, now) ? "out" : p.state === "scheduled" ? "scheduled" : "draft");

/** `allOut` lists every piece that went out (Out's Show all); otherwise the last `OUT_SHOWN`. */
export async function loadLoreList(now: Date, allOut = false): Promise<LoreListPage> {
  const [pieces, posts, setNames, [pending]] = await Promise.all([
    readPieceRows(),
    db
      .select({ url: magicStoryPosts.url, title: magicStoryPosts.title, publishedAt: magicStoryPosts.publishedAt })
      .from(magicStoryPosts)
      .where(eq(magicStoryPosts.match, "pending"))
      .orderBy(desc(magicStoryPosts.publishedAt))
      .limit(POSTS_SHOWN),
    readMatchableSets(now),
    db.select({ n: sql<number>`count(*)::int` }).from(magicStoryPosts).where(eq(magicStoryPosts.match, "pending")),
  ]);
  const byPlace = new Map(pieces.map((p) => [`${p.arcId}:${p.week}`, p]));

  const slots: LoreSlot[] = upcomingMondays(now, COMING_UP_WEEKS).map((monday) => {
    const at = arcWeekOn(monday);
    if (!at) return { kind: "off", monday };
    const p = byPlace.get(`${at.arc.id}:${at.week}`);
    const weeks = at.arc.weeks.length;
    if (!p) return { kind: "empty", monday, arcId: at.arc.id, arc: at.arc.name, week: at.week, weeks };
    return {
      kind: "piece", id: p.id, monday, state: stateOf(p, now), title: p.title, arc: at.arc.name, week: at.week, weeks,
      card: p.card, writer: p.writer, words: wordCount(p.body),
    };
  });

  const outPieces = pieces.filter((p) => isOut(p, now)).sort((a, b) => b.publishAt.getTime() - a.publishAt.getTime());
  const out = (allOut ? outPieces : outPieces.slice(0, OUT_SHOWN)).map((p) => {
    const arc = arcById(p.arcId);
    return { id: p.id, date: arc ? shortDay(mondayOf(arc, p.week)) : "", title: p.title, arc: arc?.name ?? p.arcId, week: p.week, weeks: arc?.weeks.length ?? p.week, writer: p.writer };
  });

  const arcs = LORE_ARCS.map((a) => ({
    id: a.id, name: a.name, kind: a.kind, weeks: a.weeks.length, out: outPieces.filter((p) => p.arcId === a.id).length,
    span: `${shortDay(a.startsOn)}–${shortDay(mondayOf(a, a.weeks.length))}`,
  }));

  return {
    postsTotal: pending?.n ?? posts.length,
    slots, out, outTotal: outPieces.length, allOut, outMore: outPieces.length > OUT_SHOWN, arcs, sets: setNames,
    posts: posts.map((p) => ({ url: p.url, title: p.title, date: fullDay(p.publishedAt.toISOString().slice(0, 10)), guess: guessSet(p.title, setNames) })),
  };
}

/** The card lines a piece draws, from its printing. Null when the printing is not in the catalog. */
export async function readLoreCard(scryfallId: string): Promise<LoreCard | null> {
  const [row] = await db
    .select({
      oracleId: cards.oracleId, name: cards.name, setName: sets.name, collectorNumber: printings.collectorNumber,
      image: printings.imageUri, art: printings.artCropUri, artist: printings.artist, flavorText: printings.flavorText,
    })
    .from(printings)
    .innerJoin(cards, eq(cards.oracleId, printings.oracleId))
    .innerJoin(sets, eq(sets.code, printings.setCode))
    .where(eq(printings.scryfallId, scryfallId))
    .limit(1);
  if (!row) return null;
  const { oracleId, ...rest } = row;
  return { ...rest, slug: publicSlug(row.name, oracleId) };
}

/** The out weeks of an arc, for the strip: each week's card name and art crop. */
export async function readArcOut(arcId: string, now: Date): Promise<Map<number, { card: string; art: string | null }>> {
  const rows = await db
    .select({ week: lorePieces.week, publishAt: lorePieces.publishAt, state: lorePieces.state, card: cards.name, art: printings.artCropUri })
    .from(lorePieces)
    .innerJoin(printings, eq(printings.scryfallId, lorePieces.scryfallId))
    .innerJoin(cards, eq(cards.oracleId, printings.oracleId))
    .where(and(eq(lorePieces.arcId, arcId), eq(lorePieces.state, "scheduled")));
  return new Map(rows.filter((r) => isOut(r, now)).map((r) => [r.week, { card: r.card, art: r.art }]));
}

export type LoreEditorPiece = {
  id: string | null;
  state: LoreState;
  arcId: string;
  week: number;
  card: (LoreCard & { scryfallId: string }) | null;
  title: string;
  hook: string;
  writer: string;
  body: string;
  artNote: string;
  sources: LoreSource[];
};

export type LoreEditorPage = {
  piece: LoreEditorPiece;
  /** Every arc's out weeks, for Preview's strip whatever arc the draft is moved to. */
  out: Record<string, Record<number, { card: string; art: string | null }>>;
  /** Matched and recent story posts, for Add from story posts. */
  posts: { url: string; title: string; date: string }[];
};

async function readAllOut(now: Date): Promise<LoreEditorPage["out"]> {
  const rows = await db
    .select({ arcId: lorePieces.arcId, week: lorePieces.week, publishAt: lorePieces.publishAt, state: lorePieces.state, card: cards.name, art: printings.artCropUri })
    .from(lorePieces)
    .innerJoin(printings, eq(printings.scryfallId, lorePieces.scryfallId))
    .innerJoin(cards, eq(cards.oracleId, printings.oracleId))
    .where(eq(lorePieces.state, "scheduled"));
  const out: LoreEditorPage["out"] = {};
  for (const r of rows) if (isOut(r, now)) (out[r.arcId] ??= {})[r.week] = { card: r.card, art: r.art };
  return out;
}

async function readSourcePosts(now: Date) {
  const since = new Date(now.getTime() - 365 * 86_400_000);
  const rows = await db
    .select({ url: magicStoryPosts.url, title: magicStoryPosts.title, publishedAt: magicStoryPosts.publishedAt })
    .from(magicStoryPosts)
    .where(and(gte(magicStoryPosts.publishedAt, since), sql`${magicStoryPosts.match} <> 'none'`))
    .orderBy(desc(magicStoryPosts.publishedAt))
    .limit(30);
  return rows.map((r) => ({ url: r.url, title: r.title, date: fullDay(r.publishedAt.toISOString().slice(0, 10)) }));
}

/** The first arc week still ahead with no piece, for New piece; the last arc's first week when every week is taken. */
async function nextEmptyWeek(now: Date): Promise<{ arc: (typeof LORE_ARCS)[number]; week: number }> {
  const taken = await db.select({ arcId: lorePieces.arcId, week: lorePieces.week }).from(lorePieces);
  const used = new Set(taken.map((t) => `${t.arcId}:${t.week}`));
  for (const arc of LORE_ARCS)
    for (let week = 1; week <= arc.weeks.length; week++)
      if (!used.has(`${arc.id}:${week}`) && publishAt(arc, week) > now) return { arc, week };
  return { arc: LORE_ARCS[LORE_ARCS.length - 1], week: 1 };
}

/** A piece's editor; `id` null is a new piece, placed at `place` (Write it) or the next empty week. */
export async function loadLoreEditor(id: string | null, now: Date, place?: { arcId: string; week: number }): Promise<LoreEditorPage | null> {
  const [out, posts] = await Promise.all([readAllOut(now), readSourcePosts(now)]);
  if (id === null) {
    const asked = place && arcById(place.arcId);
    const { arc, week } =
      asked && place.week >= 1 && place.week <= asked.weeks.length ? { arc: asked, week: place.week } : await nextEmptyWeek(now);
    return { out, posts, piece: { id: null, state: "draft", arcId: arc.id, week, card: null, title: "", hook: "", writer: "", body: "", artNote: "", sources: [] } };
  }
  const [row] = await db.select().from(lorePieces).where(eq(lorePieces.id, id)).limit(1);
  if (!row) return null;
  const card = row.scryfallId ? await readLoreCard(row.scryfallId) : null;
  return {
    out, posts,
    piece: {
      id: row.id, state: stateOf(row, now), arcId: row.arcId, week: row.week,
      card: card && row.scryfallId ? { ...card, scryfallId: row.scryfallId } : null,
      title: row.title, hook: row.hook, writer: row.writer, body: row.body, artNote: row.artNote, sources: row.sources,
    },
  };
}

/** The head's detail mode on a piece's page: its title and place (M4). */
export async function loadLoreHeads(): Promise<{ id: string; title: string; arcId: string; week: number; state: string; publishAt: Date }[]> {
  return db
    .select({ id: lorePieces.id, title: lorePieces.title, arcId: lorePieces.arcId, week: lorePieces.week, state: lorePieces.state, publishAt: lorePieces.publishAt })
    .from(lorePieces);
}

export type LorePrinting = { scryfallId: string; setName: string; collectorNumber: string; image: string | null; year: string | null };

/** A card's paper printings, newest first, for the card picker's second step. */
export async function readLorePrintings(oracleId: string): Promise<LorePrinting[]> {
  const rows = await db
    .select({ scryfallId: printings.scryfallId, setName: sets.name, collectorNumber: printings.collectorNumber, image: printings.imageUriSmall, released: sets.releasedAt })
    .from(printings)
    .innerJoin(sets, eq(sets.code, printings.setCode))
    .where(and(eq(printings.oracleId, oracleId), eq(sets.digital, false), isNotNull(printings.imageUriSmall)))
    .orderBy(sql`${sets.releasedAt} desc nulls last`, asc(printings.collectorNumber))
    .limit(60);
  return rows.map((r) => ({ scryfallId: r.scryfallId, setName: r.setName, collectorNumber: r.collectorNumber, image: r.image, year: r.released ? String(r.released).slice(0, 4) : null }));
}
