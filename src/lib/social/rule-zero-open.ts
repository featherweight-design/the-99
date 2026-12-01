/**
 * When a Rule 0 table is open, in ONE place. A table is OPEN iff its setter has not closed it (`closed_at is null`)
 * and its morning has not come (`expires_at > now()`, the database's clock, never one passed in). Every read that
 * decides "open" uses `tableOpen`/`tableOpenAs`; none spells `expires_at > now()` on its own.
 *
 * Two deliberate exceptions, both about a seated player keeping *Log this game* after the night:
 * `tableKept` below, and `setTable`'s cleanup, which deletes only rows a week past their morning (`tablePastKept`), so a
 * clock-expired or host-closed row lingers that long. Neither can shadow a new table: every pod-table lookup filters
 * `tableOpen`, so a kept row never reads as open. `tableLoggable` stays inside the night (the tracker's own window).
 *
 */
import { sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { podMembers, ruleZeroSeats, ruleZeroTables } from "../../db/schema";
import { ruleZeroCopy } from "../copy/rule-zero";
import { faceInitials } from "../names/initials";

/** Open: not closed by its host and not past its morning. Qualified columns, for a query that joins the table. */
export const tableOpen = sql`(${ruleZeroTables.closedAt} is null and ${ruleZeroTables.expiresAt} > now())`;

/** Ended: closed by its host or past its morning. The exact complement of `tableOpen`. */
export const tableEnded = sql`(${ruleZeroTables.closedAt} is not null or ${ruleZeroTables.expiresAt} <= now())`;

/** Still inside its original night: where the game log keeps its seats, whether or not the host closed it. */
export const tableLoggable = sql`${ruleZeroTables.expiresAt} > now()`;

/** Within a week of its morning (the database's clock): where an ended table still draws its closed page and the log's prefill. A kept table is NOT open; see `tableOpen`. */
export const tableKept = sql`(${ruleZeroTables.expiresAt} + interval '7 days' > now())`;

/** Past its keep window: the rows `setTable` deletes. The exact complement of `tableKept`. */
export const tablePastKept = sql`(${ruleZeroTables.expiresAt} + interval '7 days' <= now())`;

/** `tableOpen` for raw SQL, over a table alias written in this repo's own code (never a client string). */
export const tableOpenAs = (alias: string) => sql.raw(`(${alias}.closed_at is null and ${alias}.expires_at > now())`);

/**
 * Whether `user` is in a table's circle, the people its rows may be drawn for, in ONE place:
 * - a pod table's pod members (decision 3: a player who leaves the pod drops out of its table);
 * - a pod-less table's (a friends table, life tracker entry C6) setter and the players seated at it, so a friend of
 *   the setter who is not seated sees nothing.
 * Every grant still asks for the viewer's own seat besides; this replaces only the pod-membership join. The reads
 * that name a table's pod join `pods` left, so a pod-less table draws with no pod name. Raw, over a
 * table alias written in this repo's own code (never a client string) and a user expression qualified by the caller,
 * so no column can resolve against the wrong table (a single-table select drops Drizzle's qualification).
 */
export const inTableCircleAs = (alias: string, user: SQL): SQL => {
  const t = sql.raw(alias);
  return sql`(case when ${t}.pod_id is null
    then (${user} = ${t}.set_by or exists (select 1 from ${ruleZeroSeats} circle_seat where circle_seat.table_id = ${t}.id and circle_seat.user_id = ${user}))
    else exists (select 1 from ${podMembers} circle_member where circle_member.pod_id = ${t}.pod_id and circle_member.user_id = ${user})
  end)`;
};

/** `inTableCircleAs` over `rule_zero_tables` by its own name, for a query that selects from it unaliased. */
export const inTableCircle = (user: SQL): SQL => inTableCircleAs('"rule_zero_tables"', user);

/** A seat's player, qualified by the seats table's own name: the `user` a seat filter hands `inTableCircle`. */
export const seatPlayer = sql.raw('"rule_zero_seats"."user_id"');

/**
 * Whether a seat's deck may be drawn for the viewer, by who the seat's player is to them: always at a pod table (its
 * members already see each other's decks); at a pod-less table only for the viewer's own seat or a friend's, so a
 * seated non-friend shows no deck (life tracker entry readiness F1). `seatUser` and `friend` are the caller's qualified
 * columns: the seat's player and the viewer's friend link to them (null when not friends).
 */
export const seatDeckSeen = (viewerId: string, seatUser: SQL | SQLWrapper, friend: SQL | SQLWrapper): SQL =>
  sql`(${ruleZeroTables.podId} is not null or ${seatUser} = ${viewerId} or ${friend} is not null)`;

/** Pure: a seated non-friend at a pod-less table, drawn as initials with no deck (readiness F1). */
export function seatStranger(r: { podId: string | null; userId: string; friend: string | null }, viewerId: string): boolean {
  return r.podId === null && r.userId !== viewerId && r.friend === null;
}

/**
 * Pure: the name a seat draws for the viewer: a stranger's initials only (`seatStranger`), so the name never leaves the
 * server; "A player" when the name has no letter or digit to take, so the seat still labels a logged game.
 */
export function seatDisplayName(r: { podId: string | null; userId: string; friend: string | null }, displayName: string, viewerId: string): string {
  return seatStranger(r, viewerId) ? faceInitials(displayName) || ruleZeroCopy.seat.stranger : displayName;
}

/**
 * A pod-less (friends) table's setter lock, the advisory lock that stands where a pod table's pod row does: setup, a
 * reseat, a seat's deck swap and the account purge take it first, before the friendship, deck and table rows, so one
 * setter's tables are written one at a time (one open friends table per setter) and no writer holds a table while
 * another holds what it waits for. `closeTable` alone skips it: one UPDATE that only ends a table holds nothing else. Keyed on the setter's account id, never on a client string.
 */
export const friendsTableLock = (setter: string): SQL => sql`select pg_advisory_xact_lock(hashtextextended(${`rule_zero_friends:${setter}`}, 0))`;
