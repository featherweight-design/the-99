// Home's `Game to log` card (log reminder 2b, boards H1 to H3), read PER REQUEST, outside Home's cached payload: a game
// saved at someone else's table, a log made on the deck's Games tab and a hide all move nothing Home's key carries.
// Its own module so `check:list-cache` holds the claim once Home calls it (`PER_REQUEST_READS`).
//
// The games are the closed table page's own (`tableGamesIn`), so the card and the page agree on seats, result, deck and
// the week's end. Two reads: one statement names the viewer's unlogged, unhidden games at ended tables inside their
// keep window (their own result rows, at a table whose circle they are still in); then `tableGamesIn` draws each table's games
// under the table's grant. A table whose viewer left the pod, a game with no deck for them and a deleted deck draw
// nothing. A pod-less (friends) table draws with no pod name.
//
// Home's card also lists the viewer's own tracker games (game start, 4.6 PR 3): a finished game with no friends table has
// a `tracker_games` row, read here with no grant (the row is the player's alone). A game is ended when its result is
// saved, and is kept a week past `saved_at`; a log (`deck_games.tracker_game_id`) or a hide (`hidden_at`) takes it off.
import { and, eq, inArray, sql } from "drizzle-orm";
import { TRACKER_GAME_KEEP_DAYS } from "../tracker/games-store";
import { db } from "../../db";
import { captureServerError } from "../sentry/capture";
import { pods, ruleZeroTables } from "../../db/schema";
import type { ThirdPartyName } from "../person-name/brand";
import { named } from "../person-name/mint";
import { inTableCircle, inTableCircleAs, tableEnded, tableKept } from "./rule-zero-open";
import { drawTableGames, tableGamesIn, type TableGame, type TableGameDraft } from "./rule-zero-games";

/** One row of the card: a game to log, with the table it came from. */
export type HomeLogGame = TableGame & { tableId: string; /** Null at a pod-less (friends) table. */ podName: ThirdPartyName | null };

/**
 * One game to log that had no friends table: the viewer's own record (`tracker_games`). It holds a seat count and a place,
 * never a name (guest names stay on the device), and the deck only while it still exists. `gameMs` is the game's id.
 */
export type TrackedLogGame = {
  gameMs: number;
  startedAt: Date;
  deckId: string | null;
  deckName: string | null;
  seatCount: number;
  place: number;
  /** The end of the keep: a week past the save. */
  until: Date;
};

/** A row of Home's card: a game at a friends table, or a tracker game with none. */
export type HomeLogEntry = HomeLogGame | TrackedLogGame;

/** How many tables one read draws: a week of weekly nights is one or two, so this only bounds a stuffed fixture. */
const TABLES_CAP = 12;

type Candidate = { tableId: string; ms: number };

/**
 * The viewer's own results at ended, kept tables that carry their deck, are not logged and are not hidden, newest
 * first. Correlated subqueries alias and qualify (Drizzle drops the qualification in a single-table select).
 */
export const candidateGamesQuery = (viewerId: string, ended = true) => sql`
  select distinct rs.table_id as "tableId", round(extract(epoch from rs.started_at) * 1000)::bigint as ms, rs.started_at as at
  from rule_zero_result_seats rs
  join rule_zero_tables on rule_zero_tables.id = rs.table_id
  where rs.user_id = ${viewerId} and rs.deck_id is not null
    and ${inTableCircleAs("rule_zero_tables", sql`${viewerId}`)}
    and ${ended ? tableEnded : sql`true`} and ${tableKept}
    and not exists (
      select 1 from deck_games dg
      where dg.user_id = rs.user_id and dg.rule_zero_table_id = rs.table_id and dg.rule_zero_game_at = rs.started_at)
    and not exists (
      select 1 from rule_zero_log_hidden h
      where h.user_id = rs.user_id and h.table_id = rs.table_id and h.game_ms = round(extract(epoch from rs.started_at) * 1000)::bigint)
  order by rs.started_at desc
  limit ${TABLES_CAP * 4}`;

/** The Sentry tag for a failed tracker read (the site only, never who). */
const TRACKED_READ_FAILED_TAG = "home-log.tracked-read";

/** The most tracker games one read draws: a week of games, bounded like the tables. */
const TRACKED_CAP = TABLES_CAP * 4;

/**
 * The viewer's own saved, unlogged, unhidden tracker games inside their keep, newest first. The join keeps the
 * qualification of every column, and the `not exists` is aliased and qualified (Drizzle drops it in a single-table select).
 */
export const trackedGamesQuery = (viewerId: string) => sql`
  select round(extract(epoch from tg.started_at) * 1000)::bigint as ms, tg.started_at as "startedAt", tg.saved_at as "savedAt",
    tg.seat_count as "seatCount", tg.place, d.id as "deckId", d.name as "deckName"
  from tracker_games tg
  left join decks d on d.id = tg.deck_id and d.user_id = tg.user_id
  where tg.user_id = ${viewerId} and tg.hidden_at is null
    and tg.saved_at > now() - make_interval(days => ${TRACKER_GAME_KEEP_DAYS})
    and not exists (select 1 from deck_games dg where dg.user_id = tg.user_id and dg.tracker_game_id = tg.id)
  order by tg.started_at desc
  limit ${TRACKED_CAP}`;

type TrackedRow = { ms: string | number; startedAt: string | Date; savedAt: string | Date; seatCount: number; place: number; deckId: string | null; deckName: string | null };

async function loadTrackedGames(viewerId: string): Promise<TrackedLogGame[]> {
  const { rows } = await db.execute<TrackedRow>(trackedGamesQuery(viewerId));
  return rows.map((r) => ({
    gameMs: Number(r.ms),
    startedAt: new Date(r.startedAt),
    deckId: r.deckId,
    deckName: r.deckName,
    seatCount: Number(r.seatCount),
    place: Number(r.place),
    until: new Date(new Date(r.savedAt).getTime() + TRACKER_GAME_KEEP_DAYS * 86_400_000),
  }));
}

/** The viewer's games to log, newest first (Home's card): ended tables' games and tracker games. Empty when there is nothing to remind of. */
export async function loadHomeLogGames(viewerId: string): Promise<HomeLogEntry[]> {
  // Each source stands alone: a failed tracker read is reported and draws no tracker games, never taking the table games with it.
  const [tables, tracked] = await Promise.all([
    loadLogGames(viewerId, true),
    loadTrackedGames(viewerId).catch((e): TrackedLogGame[] => {
      captureServerError(TRACKED_READ_FAILED_TAG, e);
      return [];
    }),
  ]);
  return [...tables, ...tracked].sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
}

/**
 * The viewer's games to log, newest first. `ended` false also draws a game at a table still open (a game saved at 7 pm is
 * pushed that evening, before the table's morning): the push's read; Home's card keeps to ended tables.
 */
export async function loadLogGames(viewerId: string, ended: boolean): Promise<HomeLogGame[]> {
  const { rows } = await db.execute<{ tableId: string; ms: string | number }>(candidateGamesQuery(viewerId, ended));
  const found: Candidate[] = rows.map((r) => ({ tableId: r.tableId, ms: Number(r.ms) }));
  if (found.length === 0) return [];
  const tableIds = [...new Set(found.map((c) => c.tableId))].slice(0, TABLES_CAP);
  const wanted = new Set(found.map((c) => `${c.tableId}:${c.ms}`));
  const drafts = await db.transaction(async (tx) => {
    const names = await tx
      .select({ tableId: ruleZeroTables.id, name: pods.name })
      .from(ruleZeroTables)
      .leftJoin(pods, eq(pods.id, ruleZeroTables.podId))
      .where(and(inArray(ruleZeroTables.id, tableIds), inTableCircle(sql`${viewerId}`)));
    // A table the grant no longer draws is left out; one it draws with no pod is a pod-less table.
    const podOf = new Map(names.map((n) => [n.tableId, n.name === null ? null : named(n.name)]));
    const out: { draft: TableGameDraft; tableId: string; podName: HomeLogGame["podName"] }[] = [];
    for (const tableId of tableIds) {
      if (!podOf.has(tableId)) continue;
      const podName = podOf.get(tableId) ?? null;
      for (const draft of await tableGamesIn(tx, viewerId, tableId)) {
        if (draft.game.loggedAt === null && wanted.has(`${tableId}:${draft.game.gameMs}`)) out.push({ draft, tableId, podName });
      }
    }
    return out;
  });
  const games = await drawTableGames(viewerId, drafts.map((d) => d.draft));
  return games
    .map((g, i) => ({ ...g, tableId: drafts[i].tableId, podName: drafts[i].podName }))
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
}
