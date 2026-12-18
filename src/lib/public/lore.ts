import { and, desc, eq, isNotNull, lte } from "drizzle-orm";
import { db } from "../../db";
import { cards, lorePieces, printings, sets, type LoreSource } from "../../db/schema";
import { LORE_ARCS, arcById } from "../lore/arcs";
import { arcView, pieceData, type LoreArcView, type LoreCard, type LorePieceData } from "../lore/view";
import { publicSlug } from "./slug";

/**
 * Card of the week's public reads (Lore handoff A1–A4, L1): the pieces that are OUT and their cards. Nothing about a
 * person and no request API (`check:public-reads`); the same address gives every visitor the same page. Out is decided
 * here at read time (`state = 'scheduled' and publish_at <= now`, as `isOut` in `lib/lore/schedule.ts`), so `now` is
 * the caller's: a page passes the request's clock, so a piece appears the moment its Monday comes. Not cached for that
 * reason: a publish instant moves nothing a cache key could follow.
 */

export type LoreOut = { card: string; art: string | null; slug: string | null };

export type PublicLorePiece = {
  slug: string;
  arcId: string;
  week: number;
  title: string;
  hook: string;
  writer: string;
  body: string;
  artNote: string;
  sources: LoreSource[];
  publishAt: Date;
  card: LoreCard | null;
};

const out = (now: Date) => and(eq(lorePieces.state, "scheduled"), isNotNull(lorePieces.slug), lte(lorePieces.publishAt, now));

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

/** Every arc's out weeks, for the strips: each week's card name, art crop and page. */
export async function readOutWeeks(now: Date): Promise<Map<string, Map<number, LoreOut>>> {
  const rows = await db
    .select({ arcId: lorePieces.arcId, week: lorePieces.week, slug: lorePieces.slug, card: cards.name, art: printings.artCropUri })
    .from(lorePieces)
    .innerJoin(printings, eq(printings.scryfallId, lorePieces.scryfallId))
    .innerJoin(cards, eq(cards.oracleId, printings.oracleId))
    .where(out(now));
  const byArc = new Map<string, Map<number, LoreOut>>();
  for (const r of rows) {
    const weeks = byArc.get(r.arcId) ?? new Map<number, LoreOut>();
    weeks.set(r.week, { card: r.card, art: r.art, slug: r.slug });
    byArc.set(r.arcId, weeks);
  }
  return byArc;
}

const PIECE = {
  slug: lorePieces.slug, arcId: lorePieces.arcId, week: lorePieces.week, title: lorePieces.title, hook: lorePieces.hook,
  writer: lorePieces.writer, body: lorePieces.body, artNote: lorePieces.artNote, sources: lorePieces.sources,
  publishAt: lorePieces.publishAt, scryfallId: lorePieces.scryfallId,
};

async function finish(row: { slug: string | null; arcId: string; week: number; title: string; hook: string; writer: string; body: string; artNote: string; sources: LoreSource[]; publishAt: Date; scryfallId: string | null }): Promise<PublicLorePiece | null> {
  if (!row.slug) return null;
  const card = row.scryfallId ? await readLoreCard(row.scryfallId) : null;
  const { scryfallId: _id, ...rest } = row;
  return { ...rest, slug: row.slug, card };
}

/** One piece by its address, if it is out. Null for a draft, a piece not out yet, or an unknown slug: the page 404s. */
export async function readOutPiece(slug: string, now: Date): Promise<PublicLorePiece | null> {
  const [row] = await db.select(PIECE).from(lorePieces).where(and(eq(lorePieces.slug, slug), out(now))).limit(1);
  return row ? finish(row) : null;
}

/** The newest piece out, for `/lore`'s This week. */
export async function readLatestOut(now: Date): Promise<PublicLorePiece | null> {
  const [row] = await db.select(PIECE).from(lorePieces).where(out(now)).orderBy(desc(lorePieces.publishAt)).limit(1);
  return row ? finish(row) : null;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** `/lore/[slug]`: the piece as the page draws it, with its arc's out weeks linked. Null: the page 404s. */
export async function loadLorePiece(slug: string, now: Date): Promise<LorePieceData | null> {
  const piece = await readOutPiece(slug, now);
  if (!piece) return null;
  const weeks = await readOutWeeks(now);
  return pieceData(piece, piece.card, weeks.get(piece.arcId) ?? new Map());
}

export type LoreIndexPage = { latest: { piece: LorePieceData; slug: string; thisWeek: boolean } | null; arcs: LoreArcView[] };

/**
 * `/lore` (L1): the newest piece out, and every arc with a week out, newest arc first. "This week" while the newest piece
 * is under a week old; in an off week (Y3) it is the latest.
 */
export async function loadLoreIndex(now: Date): Promise<LoreIndexPage> {
  const [piece, weeks] = await Promise.all([readLatestOut(now), readOutWeeks(now)]);
  const lead = piece?.arcId;
  // The newest piece's arc leads, then newest start first (an arc can run past the next one's planned start).
  const arcs = LORE_ARCS.filter((a) => weeks.has(a.id))
    .slice()
    .sort((a, b) => Number(b.id === lead) - Number(a.id === lead) || b.startsOn.localeCompare(a.startsOn))
    .map((a) => arcView(a, weeks.get(a.id) ?? new Map()));
  const data = piece && arcById(piece.arcId) ? pieceData(piece, piece.card, weeks.get(piece.arcId) ?? new Map()) : null;
  const latest = piece && data ? { piece: data, slug: piece.slug, thisWeek: now.getTime() - piece.publishAt.getTime() < WEEK_MS } : null;
  return { latest, arcs };
}
