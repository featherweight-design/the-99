// Admin › Lore writes (addendum M5–M8, readiness clarifications 1, 9, 11). Every caller must be a server action under
// `src/app/admin/lore/` that has passed `requireAdmin()` first (the Admin › Lore UI PR); this decides only what is written. Every
// write and its `admin_events` row commit in one transaction, the piece row read `for update`, so two tabs cannot
// half-apply each other. Revalidation is the caller's, after the commit.

import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "../../db";
import { adminEvents, lorePieces, magicStoryPosts, printings, sets } from "../../db/schema";
import { arcById } from "../lore/arcs";
import { checkPiece, freeSlug, isReady, normalizePiece, slugify, type PieceInput, type PieceRefusal } from "../lore/piece-rule";
import { isOut, publishAt } from "../lore/schedule";

export type LoreWriteError = PieceRefusal | "taken" | "card" | "piece" | "out" | "ready" | "past" | "state" | "set" | "post" | "failed";
export type LoreWriteResult = { ok: true; id: string } | { ok: false; error: LoreWriteError };

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type LoreWriteDeps = { transaction: typeof db.transaction; now: () => Date };
const DEPS: LoreWriteDeps = { transaction: (fn) => db.transaction(fn), now: () => new Date() };

/** A refusal thrown inside the transaction, so it rolls back and reaches the caller as its result. */
class Refused extends Error {
  constructor(readonly error: LoreWriteError) {
    super(error);
  }
}

const UNIQUE_VIOLATION = "23505";
/** The unique constraint a write broke, or null. */
function uniqueViolated(error: unknown): string | null {
  const e = error as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } } | null;
  if (e?.code === UNIQUE_VIOLATION) return e.constraint ?? "";
  if (e?.cause?.code === UNIQUE_VIOLATION) return e.cause.constraint ?? "";
  return null;
}

async function run(deps: LoreWriteDeps, fn: (tx: Tx) => Promise<string>): Promise<LoreWriteResult> {
  try {
    return { ok: true, id: await deps.transaction(fn) };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, error: error.error };
    const constraint = uniqueViolated(error);
    // The (arc, week) unique: another piece already holds that week.
    if (constraint === "lore_pieces_arc_week_unique") return { ok: false, error: "taken" };
    // The slug unique: another schedule took the same slug between our read and our write. Nothing was written; the
    // admin presses again and the next free slug is found.
    if (constraint === "lore_pieces_slug_idx") return { ok: false, error: "failed" };
    throw error;
  }
}

type Row = typeof lorePieces.$inferSelect;

async function lockPiece(tx: Tx, id: string): Promise<Row> {
  const [row] = await tx.select().from(lorePieces).where(eq(lorePieces.id, id)).for("update");
  if (!row) throw new Refused("piece");
  return row;
}

async function cardExists(tx: Tx, scryfallId: string): Promise<boolean> {
  const rows = await tx.select({ id: printings.scryfallId }).from(printings).where(eq(printings.scryfallId, scryfallId)).limit(1);
  return rows.length > 0;
}

/**
 * Creates (`id` null) or saves a piece. A draft may be incomplete; a scheduled piece must stay ready (M6), and one that is
 * out keeps its arc and week (its Monday is history). Moving a scheduled piece to another week re-dates it.
 */
export async function savePiece(actorId: string, id: string | null, input: PieceInput, deps: LoreWriteDeps = DEPS): Promise<LoreWriteResult> {
  const piece = normalizePiece(input);
  const refused = checkPiece(piece);
  if (refused) return { ok: false, error: refused };
  const arc = arcById(piece.arcId)!;
  const now = deps.now();
  return run(deps, async (tx) => {
    if (piece.scryfallId && !(await cardExists(tx, piece.scryfallId))) throw new Refused("card");
    const saved = id === null ? null : await lockPiece(tx, id);
    const moved = saved === null || saved.arcId !== piece.arcId || saved.week !== piece.week;
    // A piece keeps the instant it was dated at unless it moves: an arc's dates may be replanned in arcs.ts, and a save
    // that only fixes a typo must never move a piece readers have (or are about to have).
    const at = moved ? publishAt(arc, piece.week) : saved.publishAt;
    const fields = {
      arcId: piece.arcId, week: piece.week, publishAt: at, scryfallId: piece.scryfallId, title: piece.title, hook: piece.hook,
      writer: piece.writer, body: piece.body, artNote: piece.artNote, sources: piece.sources, updatedAt: now,
    };
    let pieceId: string;
    if (id === null) {
      const [row] = await tx.insert(lorePieces).values(fields).returning({ id: lorePieces.id });
      pieceId = row.id;
    } else {
      if (moved && isOut(saved!, now)) throw new Refused("out");
      if (saved!.state === "scheduled" && !isReady(piece)) throw new Refused("ready");
      if (moved && saved!.state === "scheduled" && at.getTime() <= now.getTime()) throw new Refused("past");
      await tx.update(lorePieces).set(fields).where(eq(lorePieces.id, id));
      pieceId = id;
    }
    await tx.insert(adminEvents).values({ actorId, kind: "lore_piece_saved", note: pieceId, newValue: piece.title || "(untitled)" });
    return pieceId;
  });
}

/** M8: schedules a ready draft for its Monday. Takes its slug from the title, made unique against every other piece. */
export async function schedulePiece(actorId: string, id: string, deps: LoreWriteDeps = DEPS): Promise<LoreWriteResult> {
  const now = deps.now();
  return run(deps, async (tx) => {
    const row = await lockPiece(tx, id);
    if (row.state !== "draft") throw new Refused("state");
    if (!isReady(row)) throw new Refused("ready");
    if (row.publishAt.getTime() <= now.getTime()) throw new Refused("past");
    const base = slugify(row.title);
    const taken = await tx
      .select({ slug: lorePieces.slug })
      .from(lorePieces)
      .where(and(ne(lorePieces.id, id), sql`${lorePieces.slug} like ${`${base}%`}`));
    const slug = freeSlug(base, new Set(taken.map((t) => t.slug).filter((s): s is string => s !== null)));
    await tx.update(lorePieces).set({ state: "scheduled", slug, updatedAt: now }).where(eq(lorePieces.id, id));
    await tx.insert(adminEvents).values({ actorId, kind: "lore_piece_scheduled", note: id, newValue: row.title });
    return id;
  });
}

/** M8: back to draft, only while it has not gone out. Its slug goes with it: a re-schedule takes one from the title then. */
export async function unschedulePiece(actorId: string, id: string, deps: LoreWriteDeps = DEPS): Promise<LoreWriteResult> {
  const now = deps.now();
  return run(deps, async (tx) => {
    const row = await lockPiece(tx, id);
    if (row.state !== "scheduled") throw new Refused("state");
    if (isOut(row, now)) throw new Refused("out");
    await tx.update(lorePieces).set({ state: "draft", slug: null, updatedAt: now }).where(eq(lorePieces.id, id));
    await tx.insert(adminEvents).values({ actorId, kind: "lore_piece_unscheduled", note: id, oldValue: row.title });
    return id;
  });
}

/** M8: only a draft can be deleted. */
export async function deletePiece(actorId: string, id: string, deps: LoreWriteDeps = DEPS): Promise<LoreWriteResult> {
  return run(deps, async (tx) => {
    const row = await lockPiece(tx, id);
    if (row.state !== "draft") throw new Refused("state");
    await tx.delete(lorePieces).where(eq(lorePieces.id, id));
    await tx.insert(adminEvents).values({ actorId, kind: "lore_piece_deleted", note: id, oldValue: row.title || "(untitled)" });
    return id;
  });
}

/** M3: matches a Magic Story post to a set (`setCode`), or marks it not a set's story (null). Either way it leaves the list. */
export async function matchStoryPost(actorId: string, url: string, setCode: string | null, deps: LoreWriteDeps = DEPS): Promise<LoreWriteResult> {
  const now = deps.now();
  return run(deps, async (tx) => {
    if (setCode !== null) {
      const known = await tx.select({ code: sets.code }).from(sets).where(eq(sets.code, setCode)).limit(1);
      if (known.length === 0) throw new Refused("set");
    }
    const updated = await tx
      .update(magicStoryPosts)
      .set(setCode === null ? { match: "none", setCode: null, matchedAt: now } : { match: "set", setCode, matchedAt: now })
      .where(eq(magicStoryPosts.url, url))
      .returning({ url: magicStoryPosts.url });
    if (updated.length === 0) throw new Refused("post");
    await tx.insert(adminEvents).values({ actorId, kind: "story_post_matched", note: url, newValue: setCode ?? "none" });
    return url;
  });
}
