// A finished tracker game with no friends table (game start, 4.6 PR 1): the player's own record of it, so Game to log
// can list a game started with no friend picked or with guests only. The row is the player's alone, so it needs no
// grant; it holds a seat count, a place and the player's own deck, never a guest's name (guest names stay on the
// device). Saved once per game (the game's start time is its key). A game is listed for a week past the save: the
// reader filters on `saved_at`, and the owner's next save sweeps what has expired. Undo takes the row back unless a log
// already drew it.
import { and, count, eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { deckGames, decks, trackerGames } from "../../db/schema";
import { isUuid } from "../social/rules";

/** A week past the save, the keep every game to log has. */
export const TRACKER_GAME_KEEP_DAYS = 7;
/** More rows than a player can finish in a week is a loop or an abuse, and saves nothing. */
export const TRACKER_GAMES_MAX = 100;
/** A game cannot have started in the future, nor before its keep window. */
const FUTURE_SLACK_MS = 5 * 60 * 1000;
const PAST_LIMIT_MS = TRACKER_GAME_KEEP_DAYS * 24 * 60 * 60 * 1000;

export type TrackerGameInput = { startedMs: unknown; deckId: unknown; seatCount: unknown; place: unknown };
export type SaveTrackerGame = "saved" | "refused";

const wholeBetween = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

/** Saves (or re-saves, idempotent on the start time) the viewer's record of a finished game with no table. */
export async function saveTrackerGame(viewerId: string, input: TrackerGameInput, now = new Date()): Promise<SaveTrackerGame> {
  if (typeof input !== "object" || input === null) return "refused";
  const { startedMs, deckId, seatCount, place } = input;
  if (typeof startedMs !== "number" || !Number.isInteger(startedMs)) return "refused";
  if (startedMs > now.getTime() + FUTURE_SLACK_MS || startedMs < now.getTime() - PAST_LIMIT_MS) return "refused";
  if (!wholeBetween(seatCount, 2, 8) || !wholeBetween(place, 1, seatCount)) return "refused";
  if (deckId !== null && !isUuid(deckId)) return "refused";
  return db.transaction(async (tx) => {
    // One save at a time per player, so the cap cannot be passed by two games that finish together.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`tracker_games:${viewerId}`}))`);
    // The deck must be the viewer's own; one that is not saves the game with no deck, as a deleted deck does.
    let ownDeck: string | null = null;
    if (deckId !== null) {
      const [d] = await tx.select({ id: decks.id }).from(decks).where(and(eq(decks.id, deckId), eq(decks.userId, viewerId))).limit(1);
      ownDeck = d?.id ?? null;
    }
    const expired = sql`${trackerGames.savedAt} < now() - make_interval(days => ${TRACKER_GAME_KEEP_DAYS})`;
    await tx.delete(trackerGames).where(and(eq(trackerGames.userId, viewerId), expired));
    const startedAt = new Date(startedMs);
    const [live] = await tx.select({ n: count() }).from(trackerGames).where(eq(trackerGames.userId, viewerId));
    const [have] = await tx.select({ id: trackerGames.id }).from(trackerGames).where(and(eq(trackerGames.userId, viewerId), eq(trackerGames.startedAt, startedAt))).limit(1);
    if (!have && live.n >= TRACKER_GAMES_MAX) return "refused" as const;
    // A re-save of the same game (an undo that reopened it, then a new finish) takes the new result and a fresh keep.
    await tx
      .insert(trackerGames)
      .values({ userId: viewerId, startedAt, deckId: ownDeck, seatCount, place })
      .onConflictDoUpdate({
        target: [trackerGames.userId, trackerGames.startedAt],
        set: { deckId: ownDeck, seatCount, place, savedAt: sql`now()`, hiddenAt: null },
      });
    return "saved" as const;
  });
}

export type UndoTrackerGame = "undone" | "logged";

/** Takes the viewer's record back, unless a log already drew it (then the game stays, and the log is the record). */
export async function undoTrackerGame(viewerId: string, startedMs: unknown): Promise<UndoTrackerGame> {
  if (typeof startedMs !== "number" || !Number.isInteger(startedMs)) return "undone";
  const startedAt = new Date(startedMs);
  return db.transaction(async (tx) => {
    const [row] = await tx.select({ id: trackerGames.id }).from(trackerGames).where(and(eq(trackerGames.userId, viewerId), eq(trackerGames.startedAt, startedAt))).for("update");
    if (!row) return "undone" as const;
    const [logged] = await tx.select({ id: deckGames.id }).from(deckGames).where(and(eq(deckGames.userId, viewerId), eq(deckGames.trackerGameId, row.id))).limit(1);
    if (logged) return "logged" as const;
    await tx.delete(trackerGames).where(eq(trackerGames.id, row.id));
    return "undone" as const;
  });
}

/** The Home card's ✕ for a tracker game: hides the viewer's own row. False when they hold no such game. */
export async function hideTrackerGame(viewerId: string, startedMs: unknown): Promise<boolean> {
  return setTrackerGameHidden(viewerId, startedMs, true);
}

/** Takes the hiding back (Undo): the game draws again on the next Home read. */
export async function unhideTrackerGame(viewerId: string, startedMs: unknown): Promise<boolean> {
  return setTrackerGameHidden(viewerId, startedMs, false);
}

async function setTrackerGameHidden(viewerId: string, startedMs: unknown, hidden: boolean): Promise<boolean> {
  if (typeof startedMs !== "number" || !Number.isSafeInteger(startedMs) || startedMs <= 0) return false;
  const rows = await db
    .update(trackerGames)
    .set({ hiddenAt: hidden ? sql`coalesce(${trackerGames.hiddenAt}, now())` : null })
    .where(and(eq(trackerGames.userId, viewerId), eq(trackerGames.startedAt, new Date(startedMs))))
    .returning({ id: trackerGames.id });
  return rows.length > 0;
}
