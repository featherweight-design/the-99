/**
 * Rule 0 table check, the data (plan `docs/superpowers/plans/2026-10-16-rule-zero.md` §PR 2): setting a table for a
 * pod's night, seating it, a seat's own deck, what a seated player has seen, and the reads the pod row and Home's
 * card draw. Every read and write lives here because the tables are social (`check:social-reads`).
 *
 * **The grant is the seat.** A table is seen only by a player seated at it, while it is open (`tableOpen`: its setter has not closed it and `expires_at > now()`),
 * and while they are still in its circle (`inTableCircle`: a pod table's members, decision 3; a pod-less table's setter
 * and seated players): every read and write below joins all three on the session's viewer in the same statement. Seats
 * whose player has left the pod are omitted from what others see.
 *
 * **One open table per pod** (G7) is the check in `setTable`, under the pod row's `FOR UPDATE`; nothing else may
 * enforce it, so dropping it is how several tables per pod arrive later. Ended tables are never swept by a job: every
 * read applies the shared open predicate (not closed by its setter AND `expires_at > now()`, the database's clock), and
 * a pod's next setup deletes its rows a week past their morning (`tablePastKept`). An ended row stays that week so its
 * seated players keep Log this game (`tableKept`); every pod-table lookup filters on `tableOpen`, so such a row can
 * never be picked over a new open table.
 *
 * **One open friends table per setter** (life tracker entry A3) is the same rule for a pod-less table, in
 * `setFriendsTable`, under the setter's advisory lock (`friendsTableLock`), which every pod-less write but the close takes
 * where a pod table's writes take the pod row (a close only ends a table, so a setup that finds it gone sets a new one);
 * that setup also deletes the setter's own friends tables past their keep window.
 *
 * Nothing returned carries a Clerk id or another player's deck id (decision 5). Setup addresses every pod member by
 * `publicId`, the client-safe id, because it seats them; a player's face here is a display name and a commander.
 */
import { and, asc, desc, eq, inArray, isNull, notInArray, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "../../db";
import { cards, deckGames, decks, friendLinks, podMembers, pods, ruleZeroLogHidden, ruleZeroResultSeats, ruleZeroSeats, ruleZeroSeen, ruleZeroTables, socialProfiles, userPrefs } from "../../db/schema";
import type { ThirdPartyName } from "../person-name/brand";
import { named } from "../person-name/mint";
import { sortFriends, type Reader } from "./access";
import { commanderCard, commanderColumns, facePrinting, faceJoin, toCommander, type ProfileCommander } from "./commander";
import { friendDecksIn, pickerSeesDeck } from "./games";
import { tableClosesAt } from "../rule-zero/rules";
import { isUuid } from "./rules";
import { friendsTableLock, inTableCircle, inTableCircleAs, seatDisplayName, seatPlayer, tableOpen, tableOpenAs, tablePastKept } from "./rule-zero-open";
import { ownedDeckArt, type DeckArt } from "./rule-zero-art";
import { enqueueSeatPushQuery } from "../push/seat";
import { kickPush } from "../push/kick";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

import { SEATS_MAX, SEATS_MIN } from "./client-rules";
export { SEATS_MAX, SEATS_MIN };

/** A seat as setup asks for it: a pod member by `publicId`, and the deck the setter picked for them, if any. */
export type SeatAsk = { member: string; deck: string | null };

export type SeatRefusal = "invalid" | "notInPod" | "notSeated" | "notMember" | "deck";

export type SetTableResult =
  | { kind: "set"; tableId: string }
  /** The pod already has an open table and the viewer sits at it: open that one. */
  | { kind: "open"; tableId: string }
  /** The pod already has an open table the viewer is not seated at: nothing written. */
  | { kind: "occupied"; setBy: ThirdPartyName | null; closesAt: Date }
  | { kind: "refused"; reason: SeatRefusal };

/** The asks are a list of 2 to 8 distinct members, each a uuid, each deck a uuid or null. */
function validAsks(raw: unknown): raw is SeatAsk[] {
  if (!Array.isArray(raw) || raw.length < SEATS_MIN || raw.length > SEATS_MAX) return false;
  const ok = raw.every((a) => typeof a === "object" && a !== null && isUuid((a as SeatAsk).member) && ((a as SeatAsk).deck === null || isUuid((a as SeatAsk).deck)));
  return ok && new Set(raw.map((a: SeatAsk) => a.member)).size === raw.length;
}

/** Whether the viewer is a member of the pod. Called with the pod row already locked. */
async function isMemberIn(tx: Tx, podId: string, userId: string): Promise<boolean> {
  const [row] = await tx
    .select({ userId: podMembers.userId })
    .from(podMembers)
    .where(and(eq(podMembers.podId, podId), eq(podMembers.userId, userId)));
  return row !== undefined;
}

/**
 * The owners (of those given) whose deck rules apply to a friend's read: every one of them, since
 * `SOCIAL_FRIENDS_ENABLED` retired (always on). Kept async so its callers stay as they are.
 */
export async function ruledOwnersOf(userIds: readonly string[]): Promise<string[]> {
  return [...new Set(userIds)];
}

/** A table's players other than the viewer, seated now or in its stored result, whose deck rules apply (`ruledOwnersOf`). */
export async function ruledSeatOwnersOf(viewerId: string, tableId: string, q: Pick<typeof db, "select">): Promise<string[]> {
  const owners = await q.select({ userId: ruleZeroSeats.userId }).from(ruleZeroSeats).where(eq(ruleZeroSeats.tableId, tableId))
    .union(q.select({ userId: ruleZeroResultSeats.userId }).from(ruleZeroResultSeats).where(eq(ruleZeroResultSeats.tableId, tableId)));
  return ruledOwnersOf(owners.map((p) => p.userId).filter((u) => u !== viewerId));
}

/**
 * The join condition that draws a seated deck only while its owner's rules let friends see it (the setup list's rule),
 * so a deck hidden after it was seated reads as no deck. The viewer's own deck is always theirs. Needs `user_prefs`
 * joined on the seat's player AHEAD of the deck join. Undefined when no owner's switch is on: drawn as shipped.
 */
export function seatDeckVisible(viewerId: string, ruledOwners: readonly string[]): SQL | undefined {
  return ruledOwners.length === 0 ? undefined : or(eq(decks.userId, viewerId), notInArray(decks.userId, [...ruledOwners]), pickerSeesDeck);
}

/** Which of these friends' decks their owners' rules keep from friends (the picker's rule), under the owners' switches. */
async function hiddenFriendDecksIn(tx: Tx, rows: readonly { id: string; userId: string }[]): Promise<Set<string>> {
  if (rows.length === 0) return new Set();
  const ruled = await ruledOwnersOf(rows.map((d) => d.userId));
  const check = rows.filter((d) => ruled.includes(d.userId)).map((d) => d.id);
  if (check.length === 0) return new Set();
  const seen = await tx
    .select({ id: decks.id })
    .from(decks)
    .leftJoin(userPrefs, eq(userPrefs.userId, decks.userId))
    .where(and(inArray(decks.id, check), pickerSeesDeck));
  const ok = new Set(seen.map((d) => d.id));
  return new Set(check.filter((id) => !ok.has(id)));
}

type ResolvedSeat = { userId: string; deckId: string | null };

/**
 * Queue the seat notice's push for each NEWLY seated player but the setter (item 6): one row per (table, player), inside the
 * setup's own transaction, so a rolled-back setup sends nothing. Returns the players a push was queued for; the caller kicks
 * them once the transaction has committed (`kickSeated`).
 */
export async function queueSeatPushes(tx: Tx, tableId: string, setter: string, userIds: readonly string[], now: Date): Promise<string[]> {
  const queued: string[] = [];
  for (const userId of userIds) {
    if (userId === setter) continue;
    const { rows } = await tx.execute(enqueueSeatPushQuery(userId, tableId, now));
    if (rows.length > 0) queued.push(userId);
  }
  return queued;
}

/** After the commit: flush each notified player's outbox in the background (D1's kick). A no-op outside a request. */
const kickSeated = (userIds: readonly string[]): void => { for (const userId of userIds) kickPush(userId); };

/**
 * Turn the asks into seats, in order, or refuse them all. Under the pod row's lock: every seat must be a member of
 * the pod now, the viewer must be one of them, and a picked deck must be the seat's own player's: the viewer's own
 * deck for the viewer's seat, a friend's deck (`friendDecksIn`, through the viewer's own link) for a friend's seat.
 * A seat whose player is not the viewer's friend takes no deck (G3): its player picks their own.
 * The viewer's friendship rows to the seated friends are held FOR SHARE and the picked decks FOR KEY SHARE, the
 * order (pod, friendship, deck) every social write takes them, so an unfriend or a deck delete waits for this.
 */
async function resolveSeatsIn(tx: Tx, viewerId: string, podId: string | null, asks: readonly SeatAsk[]): Promise<ResolvedSeat[] | SeatRefusal> {
  const members = podId === null
    // A pod-less (friends) table seats the viewer and the viewer's friends: anyone else reads as no member. The
    // friendship rows are re-read FOR SHARE below; this read only maps public ids to players.
    ? await tx
      .select({ userId: socialProfiles.userId, publicId: socialProfiles.publicId })
      .from(socialProfiles)
      .where(and(
        inArray(socialProfiles.publicId, asks.map((a) => a.member)),
        or(eq(socialProfiles.userId, viewerId), sql`exists (select 1 from ${friendLinks} rf where rf.user_id = ${viewerId} and rf.friend_user_id = ${socialProfiles}.user_id)`),
      ))
    : await tx
      .select({ userId: podMembers.userId, publicId: socialProfiles.publicId })
      .from(podMembers)
      .innerJoin(socialProfiles, eq(socialProfiles.userId, podMembers.userId))
      .where(and(eq(podMembers.podId, podId), inArray(socialProfiles.publicId, asks.map((a) => a.member))));
  const byPublic = new Map(members.map((m) => [m.publicId, m.userId]));
  const userIds = asks.map((a) => byPublic.get(a.member));
  if (userIds.some((u) => u === undefined)) return "notMember";
  const seated = userIds as string[];
  if (!seated.includes(viewerId)) return "notSeated";
  const others = seated.filter((u) => u !== viewerId);
  const friends = others.length === 0 ? [] : await tx
    .select({ userId: friendLinks.friendUserId })
    .from(friendLinks)
    .where(and(eq(friendLinks.userId, viewerId), inArray(friendLinks.friendUserId, others)))
    .orderBy(asc(friendLinks.userId), asc(friendLinks.friendUserId))
    .for("share");
  const isFriend = new Set(friends.map((f) => f.userId));
  // Under the lock: a friend unfriended since the read above is no longer seatable at a friends table.
  if (podId === null && others.some((u) => !isFriend.has(u))) return "notMember";
  const own = asks.flatMap((a, i) => (a.deck !== null && seated[i] === viewerId ? [a.deck] : []));
  const theirs = asks.flatMap((a, i) => (a.deck !== null && seated[i] !== viewerId ? [a.deck] : []));
  const ownRows = own.length === 0 ? [] : await tx
    .select({ id: decks.id, userId: decks.userId })
    .from(decks)
    .where(and(inArray(decks.id, own), eq(decks.userId, viewerId)))
    .for("key share");
  const friendRows = theirs.length === 0 ? [] : await friendDecksIn(tx, viewerId, theirs);
  // A friend's deck their rules hide is refused as any foreign deck is, so a stale client cannot seat it (the setup
  // list leaves it out; "A deck not listed" is the way to seat that friend).
  const hidden = await hiddenFriendDecksIn(tx, friendRows);
  const deckOwner = new Map([...ownRows, ...friendRows.filter((d) => !hidden.has(d.id))].map((d) => [d.id, d.userId]));
  const out: ResolvedSeat[] = [];
  for (const [i, ask] of asks.entries()) {
    const userId = seated[i];
    if (ask.deck !== null) {
      if (userId !== viewerId && !isFriend.has(userId)) return "deck";
      if (deckOwner.get(ask.deck) !== userId) return "deck";
    }
    out.push({ userId, deckId: ask.deck });
  }
  return out;
}

/**
 * Set a table for the pod's night: 2 to 8 of its members, the viewer among them, seated in the order given. Under
 * the pod row's lock it applies the one rule (G7): an open table already there is answered `open` to a player seated
 * at it and `occupied` to anyone else, with nothing written. Two setups at once queue on the pod row, so the second
 * always finds the first's table. A setup that writes deletes the pod's tables past their keep window first. The table closes the next
 * morning in the setter's `timeZone` (`tableClosesAt`).
 */
export async function setTable(viewerId: string, podId: unknown, rawSeats: unknown, timeZone: string): Promise<SetTableResult> {
  if (!isUuid(podId) || !validAsks(rawSeats)) return { kind: "refused", reason: "invalid" };
  const asks = rawSeats;
  const notified: string[] = [];
  const result = await db.transaction(async (tx) => {
    const [pod] = await tx.select({ id: pods.id }).from(pods).where(eq(pods.id, podId)).for("update");
    if (!pod || !(await isMemberIn(tx, podId, viewerId))) return { kind: "refused", reason: "notInPod" } as const;
    const [open] = await tx
      .select({ id: ruleZeroTables.id, closesAt: ruleZeroTables.expiresAt, setBy: socialProfiles.displayName, seated: ruleZeroSeats.userId })
      .from(ruleZeroTables)
      .leftJoin(socialProfiles, eq(socialProfiles.userId, ruleZeroTables.setBy))
      .leftJoin(ruleZeroSeats, and(eq(ruleZeroSeats.tableId, ruleZeroTables.id), eq(ruleZeroSeats.userId, viewerId)))
      .where(and(eq(ruleZeroTables.podId, podId), tableOpen))
      .limit(1);
    if (open) {
      return open.seated !== null
        ? ({ kind: "open", tableId: open.id } as const)
        : ({ kind: "occupied", setBy: open.setBy === null ? null : named(open.setBy), closesAt: open.closesAt } as const);
    }
    const seats = await resolveSeatsIn(tx, viewerId, podId, asks);
    if (typeof seats === "string") return { kind: "refused", reason: seats } as const;
    // The pod's tables go only now, and only past their keep window (`tablePastKept`, a week after the morning). NOT
    // `tableEnded`: an ended table is kept so its seated players can still log; it cannot shadow the new table, since
    // every read of a pod's table filters `tableOpen`. After the picked decks are held: deleting them locks their seats, and a
    // deck delete locks its deck before its `set null` reaches a seat, so the seats must come after the decks here too.
    await tx.delete(ruleZeroTables).where(and(eq(ruleZeroTables.podId, podId), tablePastKept));
    const [table] = await tx
      .insert(ruleZeroTables)
      .values({ podId, setBy: viewerId, expiresAt: tableClosesAt(new Date(), timeZone) })
      .returning({ id: ruleZeroTables.id });
    // The setter's own seat is born seen: only the players they seat get a notice.
    await tx.insert(ruleZeroSeats).values(seats.map((s, i) => ({ tableId: table.id, userId: s.userId, seat: i + 1, deckId: s.deckId, noticeSeenAt: s.userId === viewerId ? new Date() : null })));
    notified.push(...await queueSeatPushes(tx, table.id, viewerId, seats.map((s) => s.userId), new Date()));
    return { kind: "set", tableId: table.id } as const;
  });
  kickSeated(notified);
  return result;
}

/** A friends table holds 2 to 6 seats, the viewer's among them: the tracker's own most (`MAX_SEATS`), guests included client-side. */
export const FRIENDS_SEATS_MAX = 6;

/** A seat as the Who's playing sheet picks it (`SeatPick` less guests, which never reach the server: readiness F4). */
export type FriendsSeatPick = { kind: "you"; deck: string | null } | { kind: "friend"; publicId: string; deck: string | null };

export type SetFriendsTableResult = { kind: "set"; tableId: string } | { kind: "refused"; reason: SeatRefusal };

/** The picks are 2 to 6, exactly one `you`, friends distinct uuids, each deck a uuid or null. Anything else (a guest) refuses. */
function validFriendsPicks(raw: unknown): raw is FriendsSeatPick[] {
  if (!Array.isArray(raw) || raw.length < SEATS_MIN || raw.length > FRIENDS_SEATS_MAX) return false;
  const deckOk = (d: unknown) => d === null || isUuid(d);
  let you = 0;
  const friends = new Set<string>();
  for (const p of raw as unknown[]) {
    if (typeof p !== "object" || p === null) return false;
    const pick = p as Record<string, unknown>;
    if (!deckOk(pick.deck)) return false;
    if (pick.kind === "you") you += 1;
    else if (pick.kind === "friend" && isUuid(pick.publicId) && !friends.has(pick.publicId)) friends.add(pick.publicId);
    else return false;
  }
  return you === 1;
}

/**
 * Set the viewer's friends table (life tracker entry A3): a pod-less table for the viewer and 1 to 5 of their friends,
 * seated in the order picked. Under the setter's lock (`friendsTableLock`, the pod row's stand-in) it applies one open
 * friends table per setter: an open one already set by the viewer is reseated in place (`reseatIn`, so a kept result
 * and its seats' notices stay), else a new one is set, after the setter's own friends tables past their keep window
 * are deleted (readiness F2). Every seat but the viewer's must be a friend now (`resolveSeatsIn`, FOR SHARE), and a
 * picked deck is checked as `setTable` checks it. The table closes the next morning in the setter's `timeZone`.
 */
export async function setFriendsTable(viewerId: string, rawSeats: unknown, timeZone: string): Promise<SetFriendsTableResult> {
  if (!validFriendsPicks(rawSeats)) return { kind: "refused", reason: "invalid" };
  const picks = rawSeats;
  const notified: string[] = [];
  const result = await db.transaction(async (tx): Promise<SetFriendsTableResult> => {
    await tx.execute(friendsTableLock(viewerId));
    const [me] = await tx.select({ publicId: socialProfiles.publicId }).from(socialProfiles).where(eq(socialProfiles.userId, viewerId));
    if (!me) return { kind: "refused", reason: "notSeated" };
    const asks: SeatAsk[] = picks.map((p) => ({ member: p.kind === "you" ? me.publicId : p.publicId, deck: p.deck }));
    // A friend's public id that is the viewer's own reads as a second seat for the viewer: refused.
    if (new Set(asks.map((a) => a.member)).size !== asks.length) return { kind: "refused", reason: "invalid" };
    const [open] = await tx
      .select({ id: ruleZeroTables.id })
      .from(ruleZeroTables)
      .where(and(isNull(ruleZeroTables.podId), eq(ruleZeroTables.setBy, viewerId), tableOpen))
      .orderBy(desc(ruleZeroTables.createdAt), desc(ruleZeroTables.id))
      .limit(1);
    if (open) {
      const reseated = await reseatIn(tx, viewerId, open.id, null, asks, notified);
      if (reseated.kind === "reseated") return { kind: "set", tableId: open.id };
      // `notFound`: the setter closed it (`closeTable` takes no setter lock) or its morning came between the lookup and
      // `reseatIn`'s FOR UPDATE, so no friends table is open now and this setup sets a new one.
      if (reseated.reason !== "notFound") return { kind: "refused", reason: reseated.reason };
    }
    const seats = await resolveSeatsIn(tx, viewerId, null, asks);
    if (typeof seats === "string") return { kind: "refused", reason: seats };
    // F2: the setter's own friends tables past their keep window, as `setTable` deletes a pod's. After the decks are held
    // (`resolveSeatsIn`), the order a deck delete takes them.
    await tx.delete(ruleZeroTables).where(and(isNull(ruleZeroTables.podId), eq(ruleZeroTables.setBy, viewerId), tablePastKept));
    const [table] = await tx
      .insert(ruleZeroTables)
      .values({ podId: null, setBy: viewerId, expiresAt: tableClosesAt(new Date(), timeZone) })
      .returning({ id: ruleZeroTables.id });
    await tx.insert(ruleZeroSeats).values(seats.map((s, i) => ({ tableId: table.id, userId: s.userId, seat: i + 1, deckId: s.deckId, noticeSeenAt: s.userId === viewerId ? new Date() : null })));
    notified.push(...await queueSeatPushes(tx, table.id, viewerId, seats.map((s) => s.userId), new Date()));
    return { kind: "set", tableId: table.id };
  });
  kickSeated(notified);
  return result;
}

export type ReseatResult = { kind: "reseated" } | { kind: "refused"; reason: SeatRefusal | "notFound" };

/**
 * The setter's `Seats`: the same checks as `setTable`, over an open table the viewer set. A player who stays keeps
 * their deck and `changed_at` unless the ask names a different deck: the setter may re-pick a staying seat's deck
 * exactly as they may pick it at setup (their own decks, a friend's listed ones, through `resolveSeatsIn`), and that
 * seat takes a new `changed_at`, so its dot shows the swap. A null ask, or the deck it already holds, keeps the seat as
 * it is. A player who leaves the table loses their seen row with it.
 */
export async function reseatTable(viewerId: string, tableId: unknown, rawSeats: unknown): Promise<ReseatResult> {
  if (!isUuid(tableId) || !validAsks(rawSeats)) return { kind: "refused", reason: "invalid" };
  const asks = rawSeats;
  const notified: string[] = [];
  const result = await db.transaction(async (tx) => {
    const [found] = await tx.select({ podId: ruleZeroTables.podId }).from(ruleZeroTables).where(eq(ruleZeroTables.id, tableId));
    // A pod-less table reseats through `reseatFriendsTable`, with the friends setup's seats.
    if (!found || found.podId === null) return { kind: "refused", reason: "notFound" } as const;
    // The pod row first, as `setTable` takes it, then the table (in `reseatIn`).
    await tx.select({ id: pods.id }).from(pods).where(eq(pods.id, found.podId)).for("update");
    return reseatIn(tx, viewerId, tableId, found.podId, asks, notified);
  });
  kickSeated(notified);
  return result;
}

/**
 * A reseat under the table's outer lock (its pod row, or a friends table's setter lock): the table, re-read under its own
 * lock, then the seats. The table row is the lock every seat writer takes (`setSeatDeck` too), so no swap lands between
 * the read of the seats below and their re-write.
 */
async function reseatIn(tx: Tx, viewerId: string, tableId: string, podId: string | null, asks: readonly SeatAsk[], notified: string[]): Promise<ReseatResult> {
  const [table] = await tx
    .select({ id: ruleZeroTables.id })
    .from(ruleZeroTables)
    .where(and(eq(ruleZeroTables.id, tableId), eq(ruleZeroTables.setBy, viewerId), tableOpen))
    .for("update");
  if (!table) return { kind: "refused", reason: "notFound" };
  if (podId !== null && !(await isMemberIn(tx, podId, viewerId))) return { kind: "refused", reason: "notInPod" };
  // The seated decks FOR KEY SHARE before the seats are read, the order a deck delete takes them (deck, then its
  // `set null` on the seat): a delete in flight is waited out here and its `set null` is then in the read below,
  // so a staying seat is never re-written naming a deck that is gone.
  await tx.execute(sql`
    select d.id from ${decks} d join ${ruleZeroSeats} s on s.deck_id = d.id
    where s.table_id = ${tableId} order by d.id for key share of d`);
  const before = await tx
    .select({ userId: ruleZeroSeats.userId, deckId: ruleZeroSeats.deckId, changedAt: ruleZeroSeats.changedAt, noticeSeenAt: ruleZeroSeats.noticeSeenAt })
    .from(ruleZeroSeats)
    .where(eq(ruleZeroSeats.tableId, tableId))
    // FOR UPDATE: the seats are deleted and re-written below, so a staying seat carries `noticeSeenAt` from THIS read. Under READ
    // COMMITTED a `markSeatNoticeSeen` committed after a plain read would be overwritten with null; the row lock makes its UPDATE
    // wait (and then find the old row gone) instead of racing, and a mark committed before is in this read.
    .for("update");
  const kept = new Map(before.map((s) => [s.userId, s]));
  // A staying seat's ask counts only when it names a deck other than the one held: null, or the same deck, keeps the
  // seat untouched (its deck is not re-checked, so a friend's deck hidden since they sat is not refused by a resend).
  const members = await tx
    .select({ userId: socialProfiles.userId, publicId: socialProfiles.publicId })
    .from(socialProfiles)
    .where(inArray(socialProfiles.publicId, asks.map((a) => a.member)));
  const userOf = new Map(members.map((m) => [m.publicId, m.userId]));
  const checked = asks.map((a) => (kept.get(userOf.get(a.member) ?? "")?.deckId === a.deck ? { ...a, deck: null } : a));
  const seats = await resolveSeatsIn(tx, viewerId, podId, checked);
  if (typeof seats === "string") return { kind: "refused", reason: seats };
  // A new or re-picked seat's stamp, read BEFORE the delete below empties the table it is measured against.
  const { rows: stamp } = await tx.execute<{ ms: string }>(sql`select round(extract(epoch from ${nextChange(tableId)}) * 1000)::bigint::text as ms`);
  const joinedAt = new Date(Number(stamp[0].ms));
  await tx.delete(ruleZeroSeats).where(eq(ruleZeroSeats.tableId, tableId));
  await tx.insert(ruleZeroSeats).values(seats.map((s, i) => {
    const stay = kept.get(s.userId);
    if (!stay) return { tableId, userId: s.userId, seat: i + 1, deckId: s.deckId, changedAt: joinedAt, noticeSeenAt: null };
    // `checked` nulled every ask that keeps the seat, so a deck here is a re-pick `resolveSeatsIn` allowed.
    return s.deckId === null
      ? { tableId, userId: s.userId, seat: i + 1, deckId: stay.deckId, changedAt: stay.changedAt, noticeSeenAt: stay.noticeSeenAt }
      : { tableId, userId: s.userId, seat: i + 1, deckId: s.deckId, changedAt: joinedAt, noticeSeenAt: stay.noticeSeenAt };
  }));
  // A stored result stays through a reseat: it names the players who played, at the seats they played (ruling (b)).
  // Only a NEW seat is pushed: a player who stays, changes seat or is removed gets no push (brief state 12). A re-picked
  // deck takes a new `changed_at` over the kept `noticeSeenAt`, so its seat reads "changed" in the app, as `setSeatDeck` does.
  notified.push(...await queueSeatPushes(tx, tableId, viewerId, seats.filter((s) => !kept.has(s.userId)).map((s) => s.userId), new Date()));
  const gone = before.map((s) => s.userId).filter((u) => !seats.some((s) => s.userId === u));
  if (gone.length > 0) await tx.delete(ruleZeroSeen).where(and(eq(ruleZeroSeen.tableId, tableId), inArray(ruleZeroSeen.userId, gone)));
  return { kind: "reseated" };
}

/**
 * The SQL that holds the viewer's grant over a table: seated at it, open, and still in its circle (`inTableCircleAs`).
 * Raw and aliased throughout, so no column can resolve against the wrong table.
 */
const seatedAt = (viewerId: string, tableId: string) => sql`exists (
  select 1 from ${ruleZeroSeats} gs
  join ${ruleZeroTables} gt on gt.id = gs.table_id
  where gs.table_id = ${tableId} and gs.user_id = ${viewerId} and ${tableOpenAs("gt")} and ${inTableCircleAs("gt", sql.raw("gs.user_id"))}
)`;

/**
 * The setter closes their own table now, for good (`closed_at`, `closed_by`). ONE guarded UPDATE: the viewer set it, is
 * seated at it, and it is still open on the database's clock, so a non-setter, an unknown id, an already-closed or
 * expired table and a lapsed seat all write nothing and answer the same `false` (no word of which). Two closes at
 * once cannot both win: the second finds `closed_at` set. It touches only the table row, so it takes no pod lock.
 */
export async function closeTable(viewerId: string, tableId: unknown): Promise<boolean> {
  if (!isUuid(tableId)) return false;
  const closed = await db
    .update(ruleZeroTables)
    .set({ closedAt: sql`now()`, closedBy: viewerId })
    .where(closeTableWhere(viewerId, tableId))
    .returning({ id: ruleZeroTables.id });
  return closed.length === 1;
}

/** The close's guard, apart so a test can render it: the setter's own open table, with the setter still seated. */
export const closeTableWhere = (viewerId: string, tableId: string) =>
  and(eq(ruleZeroTables.id, tableId), eq(ruleZeroTables.setBy, viewerId), tableOpen, seatedAt(viewerId, tableId));

/**
 * A seat's new change stamp, taken under the table row's lock: the wall clock NOW (not the transaction's start, which
 * may precede a wait on the lock), and strictly after every stamp the table already holds. Every seat writer takes
 * that lock first, so stamps follow commit order and a swap can never land behind a revision already acknowledged.
 */
const nextChange = (tableId: string) => sql`greatest(
  clock_timestamp(),
  (select max(nc.changed_at) from ${ruleZeroSeats} nc where nc.table_id = ${tableId}) + interval '1 millisecond'
)`;

export type SetSeatDeckResult = "set" | "unchanged" | "refused";

/**
 * The viewer's own seat, the viewer's own deck (or none). Moves `changed_at` only when the deck changes, so the
 * other seats' dots mean a real swap. `Undo` is this call with the previous deck.
 */
export async function setSeatDeck(viewerId: string, tableId: unknown, deckId: unknown): Promise<SetSeatDeckResult> {
  if (!isUuid(tableId) || (deckId !== null && !isUuid(deckId))) return "refused";
  return db.transaction(async (tx) => {
    // Pod, then table, then deck: the order setup, a reseat and the account purge take them, so a swap racing its
    // own player's purge queues on the pod rather than holding the table while the purge holds the deck.
    const [found] = await tx.select({ podId: ruleZeroTables.podId, setBy: ruleZeroTables.setBy }).from(ruleZeroTables).where(eq(ruleZeroTables.id, tableId));
    if (!found) return "refused";
    // A pod-less table's setter lock stands where the pod row does (`friendsTableLock`).
    if (found.podId === null) await tx.execute(friendsTableLock(found.setBy));
    else await tx.select({ id: pods.id }).from(pods).where(eq(pods.id, found.podId)).for("update");
    const [table] = await tx.select({ id: ruleZeroTables.id }).from(ruleZeroTables).where(eq(ruleZeroTables.id, tableId)).for("update");
    if (!table) return "refused";
    if (deckId !== null) {
      const [own] = await tx.select({ id: decks.id }).from(decks).where(and(eq(decks.id, deckId), eq(decks.userId, viewerId))).for("key share");
      if (!own) return "refused";
    }
    const written = await tx
      .update(ruleZeroSeats)
      .set({ deckId, changedAt: nextChange(tableId) })
      .where(and(
        eq(ruleZeroSeats.tableId, tableId),
        eq(ruleZeroSeats.userId, viewerId),
        sql`${ruleZeroSeats.deckId} is distinct from ${deckId}::uuid`,
        seatedAt(viewerId, tableId),
      ))
      .returning({ tableId: ruleZeroSeats.tableId });
    if (written.length > 0) return "set";
    const held = await tx.execute(sql`select ${seatedAt(viewerId, tableId)} as ok`);
    return (held.rows[0] as { ok: boolean } | undefined)?.ok ? "unchanged" : "refused";
  });
}

/**
 * The viewer has drawn the table through `seenThrough`: the snapshot's `revision` (its latest `changed_at`), never
 * the time of the acknowledgement, so a swap that landed after the drawn snapshot keeps its dot. Never moves back.
 */
export async function markSeen(viewerId: string, tableId: unknown, seenThrough: unknown): Promise<boolean> {
  if (!isUuid(tableId) || !(seenThrough instanceof Date) || Number.isNaN(seenThrough.getTime())) return false;
  return db.transaction(async (tx) => {
    // The table row FOR SHARE first, in its own statement: a reseat or a purge removing this player holds it FOR
    // UPDATE, so the grant below is checked on a snapshot taken after that removal commits, never before it, and a
    // seen row cannot outlive its seat.
    const [table] = await tx.select({ id: ruleZeroTables.id }).from(ruleZeroTables).where(eq(ruleZeroTables.id, tableId)).for("share");
    if (!table) return false;
    const written = await tx.execute(sql`
      insert into ${ruleZeroSeen} (table_id, user_id, seen_at)
      select ${tableId}, ${viewerId}, ${seenThrough.toISOString()}::timestamptz
      where ${seatedAt(viewerId, tableId)}
      on conflict (table_id, user_id) do update set seen_at = greatest(${ruleZeroSeen}.seen_at, excluded.seen_at)
      returning table_id`);
    return written.rows.length > 0;
  });
}

/** A seated player as the pod row and Home's card draw them: a face and a name, in seat order. */
/** `displayName` is branded unless the face is the viewer's own. */
export type TableFace = { displayName: string | ThirdPartyName; you: boolean; commander: ProfileCommander | null };

export type OpenTable = {
  tableId: string;
  /** Null for a friends table, set from Play a game: it has no pod, and Home names its other players instead. */
  podId: string | null;
  podName: ThirdPartyName | null;
  closesAt: Date;
  setByYou: boolean;
  /** The setter's display name (Home's `Colin seated you with …`), or null when they no longer have a profile. Branded unless the viewer set it. */
  setterName: string | ThirdPartyName | null;
  /** The viewer's own seated deck's name, or null while their seat waits. */
  yourDeck: string | null;
  seats: TableFace[];
};

const mine = alias(ruleZeroSeats, "mine");
const viewerIn = alias(podMembers, "viewer_in");
const setter = alias(socialProfiles, "setter");
const viewerFriend = alias(friendLinks, "viewer_friend");
const setterFriend = alias(friendLinks, "setter_friend");
const mineDeck = alias(decks, "mine_deck");

/**
 * The open tables the viewer sits at, a pod's or friends', while still in each table's circle (`inTableCircle`). Apart so a test can render its SQL: the clock is
 * the database's (`expires_at > now()`), never one passed in, so a closed or expired table leaves on the next read.
 */
export function openTablesQuery(viewerId: string, q: Reader = db) {
  return q
    .select({
      tableId: ruleZeroTables.id,
      // A left join: a friends table (Play a game) has no pod and is on Home's table card like any other. The pod rows on
      // `/friends` match by pod id, so it never draws there.
      podId: pods.id,
      podName: pods.name,
      closesAt: ruleZeroTables.expiresAt,
      setBy: ruleZeroTables.setBy,
      setterName: setter.displayName,
      setterFriend: setterFriend.friendUserId,
      yourDeck: mineDeck.name,
    })
    .from(ruleZeroTables)
    .innerJoin(mine, and(eq(mine.tableId, ruleZeroTables.id), eq(mine.userId, viewerId)))
    .leftJoin(pods, eq(pods.id, ruleZeroTables.podId))
    .leftJoin(setter, eq(setter.userId, ruleZeroTables.setBy))
    .leftJoin(setterFriend, and(eq(setterFriend.userId, viewerId), eq(setterFriend.friendUserId, ruleZeroTables.setBy)))
    .leftJoin(mineDeck, eq(mineDeck.id, mine.deckId))
    .where(and(tableOpen, inTableCircle(sql`${viewerId}`)))
    .orderBy(asc(ruleZeroTables.expiresAt), asc(ruleZeroTables.id));
}

/**
 * The seats of the given tables whose players are still in the table's circle (`inTableCircle`), with their faces. A player who
 * is not the viewer's friend is drawn as initials (D2, as the pod card draws them): `friend` says which.
 */
export function tableFacesQuery(viewerId: string, tableIds: readonly string[], q: Reader = db) {
  return q
    .select({
      tableId: ruleZeroSeats.tableId,
      userId: ruleZeroSeats.userId,
      displayName: socialProfiles.displayName,
      friend: viewerFriend.friendUserId,
      ...commanderColumns,
    })
    .from(ruleZeroSeats)
    .innerJoin(ruleZeroTables, eq(ruleZeroTables.id, ruleZeroSeats.tableId))
    .innerJoin(socialProfiles, eq(socialProfiles.userId, ruleZeroSeats.userId))
    .leftJoin(viewerFriend, and(eq(viewerFriend.userId, viewerId), eq(viewerFriend.friendUserId, ruleZeroSeats.userId)))
    .leftJoin(commanderCard, eq(commanderCard.oracleId, socialProfiles.commanderOracleId))
    .leftJoin(facePrinting, faceJoin)
    .where(and(inArray(ruleZeroSeats.tableId, [...tableIds]), inTableCircle(seatPlayer)))
    .orderBy(asc(ruleZeroSeats.tableId), asc(ruleZeroSeats.seat));
}

/**
 * Pure: an open table as the viewer may see it. At a friends table a player the viewer is not friends with, the setter
 * too, reads by initials (`seatDisplayName`), as on the table's own page, so their name never reaches Home.
 */
export function openTableSeen(
  t: Awaited<ReturnType<typeof openTablesQuery>>[number],
  faces: Awaited<ReturnType<typeof tableFacesQuery>>,
  viewerId: string,
): OpenTable {
  const setByYou = t.setBy === viewerId;
  return {
    tableId: t.tableId,
    podId: t.podId,
    podName: t.podName === null ? null : named(t.podName),
    closesAt: t.closesAt,
    setByYou,
    setterName: t.setterName === null || setByYou ? t.setterName : named(seatDisplayName({ podId: t.podId, userId: t.setBy, friend: t.setterFriend }, t.setterName, viewerId)),
    yourDeck: t.yourDeck,
    seats: faces.map((f) => {
      const you = f.userId === viewerId;
      const name = you ? f.displayName : named(seatDisplayName({ podId: t.podId, userId: f.userId, friend: f.friend }, f.displayName, viewerId));
      return { displayName: name, you, commander: you || f.friend !== null ? toCommander(f) : null };
    }),
  };
}

/** The viewer's open tables with their seated faces, from ONE snapshot (the pod row on `/friends`, Home's card). */
export async function openTablesFor(viewerId: string): Promise<OpenTable[]> {
  return db.transaction(async (tx) => {
    const tables = await openTablesQuery(viewerId, tx);
    if (tables.length === 0) return [];
    const faces = await tableFacesQuery(viewerId, tables.map((t) => t.tableId), tx);
    return tables.map((t) => openTableSeen(t, faces.filter((f) => f.tableId === t.tableId), viewerId));
  // Repeatable read, never read-only: a read-only transaction poisons the pooled connection (cuts-read.ts).
  }, { isolationLevel: "repeatable read" });
}

/**
 * A pod member as setup offers them. `you` is the viewer; a friend reads as `hasDecks` or `noDecks` from the
 * viewer's own link rows (G2); a member who is not the viewer's friend is `picksOwn`, since the viewer may not see
 * their decks (G3), and their `decks` are always empty.
 */
export type SetupMember = {
  publicId: string;
  /** Branded unless this member is the viewer (`kind: "you"`). */
  displayName: string | ThirdPartyName;
  commander: ProfileCommander | null;
  kind: "you" | "hasDecks" | "noDecks" | "picksOwn";
  isOwner: boolean;
  /** The member's decks, newest first (as the game log's picker lists a friend's): the viewer's own and a friend's. */
  decks: SetupDeck[];
  /** The deck a seat starts on (G8): the most recently played, else the most recently edited. */
  start: string | null;
};

/**
 * A deck as setup lists it: name and commander only, no bracket before the table exists. A friend's deck id goes to
 * the client here, as the game log's picker sends it (`listFriendDecks`): it is the id `setTable` checks against the
 * viewer's own friendship. A non-friend's never does, and the table's own payload carries none (decision 5).
 */
export type SetupDeck = { deckId: string; name: string | ThirdPartyName; commanderName: string; artCropUri: string | null };

export type PodSetup = {
  podId: string;
  podName: ThirdPartyName;
  /** The owner's display name, or null when the viewer owns the pod (the invite row's two sentences). */
  owner: ThirdPartyName | null;
  members: SetupMember[];
};

/** The seatable members' decks: the viewer's and each friend's in the pod. Raw and aliased, so nothing resolves wrong. */
export function setupDecksQuery(viewerId: string, podId: string, ruledOwners: readonly string[] = []) {
  // A friend's deck follows the owner's rules, as the game log's picker does
  // (`pickerSeesDeck`); the viewer's own decks are never filtered.
  const ruled = ruledOwners.length === 0 ? sql`` : sql`
      and (d.user_id = ${viewerId} or d.user_id not in (${sql.join(ruledOwners.map((u) => sql`${u}`), sql`, `)})
        or (not d.hidden_from_friends and coalesce(up.friends_see_decks, true)))`;
  return sql`
    select sp.public_id as "publicId", d.id as "deckId", d.name, c.name as "commanderName", c.art_crop_uri as "artCropUri",
      (select max(g.played_at) from ${deckGames} g where g.deck_id = d.id) as "lastPlayed", d.last_edited_at as "lastEdited"
    from ${podMembers} pm
    join ${socialProfiles} sp on sp.user_id = pm.user_id
    join ${decks} d on d.user_id = pm.user_id
    join ${cards} c on c.oracle_id = d.commander_oracle_id
    left join ${userPrefs} up on up.user_id = d.user_id
    where pm.pod_id = ${podId}
      and exists (select 1 from ${podMembers} vi where vi.pod_id = pm.pod_id and vi.user_id = ${viewerId})
      and (pm.user_id = ${viewerId}
        or exists (select 1 from ${friendLinks} fl where fl.user_id = ${viewerId} and fl.friend_user_id = pm.user_id))${ruled}
    order by sp.public_id, d.created_at desc, d.id`;
}

type SetupDeckRow = Omit<SetupDeck, "name"> & { name: string; publicId: string; lastPlayed: string | Date | null; lastEdited: string | Date };

const ms = (d: string | Date | null) => (d === null ? -Infinity : new Date(d).getTime());

/** G8: the most recently played deck, else the most recently edited. Ties keep the list's own order. */
export function startDeck(rows: readonly Pick<SetupDeckRow, "deckId" | "lastPlayed" | "lastEdited">[]): string | null {
  let best: (typeof rows)[number] | null = null;
  for (const r of rows) {
    if (best === null) best = r;
    else if (ms(r.lastPlayed) > ms(best.lastPlayed) || (ms(r.lastPlayed) === ms(best.lastPlayed) && ms(r.lastEdited) > ms(best.lastEdited))) best = r;
  }
  return best?.deckId ?? null;
}

async function podSetupIn(tx: Tx, viewerId: string, podId: string): Promise<PodSetup | null> {
  const [pod] = await tx
    .select({ name: pods.name, ownerUserId: pods.ownerUserId, owner: socialProfiles.displayName })
    .from(pods)
    .innerJoin(viewerIn, and(eq(viewerIn.podId, pods.id), eq(viewerIn.userId, viewerId)))
    .leftJoin(socialProfiles, eq(socialProfiles.userId, pods.ownerUserId))
    .where(eq(pods.id, podId));
  if (!pod) return null;
  const rows = await tx
    .select({
      userId: podMembers.userId,
      publicId: socialProfiles.publicId,
      displayName: socialProfiles.displayName,
      friend: viewerFriend.friendUserId,
      ...commanderColumns,
    })
    .from(podMembers)
    .innerJoin(socialProfiles, eq(socialProfiles.userId, podMembers.userId))
    .leftJoin(viewerFriend, and(eq(viewerFriend.userId, viewerId), eq(viewerFriend.friendUserId, podMembers.userId)))
    .leftJoin(commanderCard, eq(commanderCard.oracleId, socialProfiles.commanderOracleId))
    .leftJoin(facePrinting, faceJoin)
    .where(eq(podMembers.podId, podId))
    .orderBy(asc(podMembers.joinedAt), asc(podMembers.userId));
  const ruled = await ruledOwnersOf(rows.filter((r) => r.userId !== viewerId && r.friend !== null).map((r) => r.userId));
  const { rows: deckRows } = await tx.execute<SetupDeckRow>(setupDecksQuery(viewerId, podId, ruled));
  const byMember = new Map<string, SetupDeckRow[]>();
  for (const d of deckRows) byMember.set(d.publicId, [...(byMember.get(d.publicId) ?? []), d]);
  // You first, as setup draws you already in (U1); the rest in join order.
  const ordered = [...rows.filter((r) => r.userId === viewerId), ...rows.filter((r) => r.userId !== viewerId)];
  return {
    podId,
    podName: named(pod.name),
    owner: pod.ownerUserId === viewerId || pod.owner === null ? null : named(pod.owner),
    members: ordered.map((r) => {
      const own = r.userId === viewerId;
      const listed = own || r.friend !== null ? byMember.get(r.publicId) ?? [] : [];
      return {
        publicId: r.publicId,
        displayName: own ? r.displayName : named(r.displayName),
        // D2: a member who is not the viewer's friend is drawn as initials, as the pod card draws them.
        commander: own || r.friend !== null ? toCommander(r) : null,
        kind: own ? "you" : r.friend === null ? "picksOwn" : listed.length > 0 ? "hasDecks" : "noDecks",
        isOwner: r.userId === pod.ownerUserId,
        decks: listed.map((d) => ({ deckId: d.deckId, name: own ? d.name : named(d.name), commanderName: d.commanderName, artCropUri: d.artCropUri })),
        start: startDeck(listed),
      };
    }),
  };
}

/** Setup for a pod the viewer is in (`Rule 0 check`, PR 6), or null. */
export async function podSetup(viewerId: string, podId: unknown): Promise<PodSetup | null> {
  if (!isUuid(podId)) return null;
  const setup = await db.transaction((tx) => podSetupIn(tx, viewerId, podId), { isolationLevel: "repeatable read" });
  if (!setup) return null;
  return withSetupArt(setup, await ownedDeckArt(viewerId, setupDeckIds(setup)));
}

const setupDeckIds = (setup: PodSetup) => setup.members.flatMap((m) => m.decks.map((d) => d.deckId));

/** Setup's listed decks drawn from the copy each deck's owner holds (`ownedDeckArt`), else the oracle art read. */
function withSetupArt<T extends PodSetup>(setup: T, art: ReadonlyMap<string, DeckArt>): T {
  if (art.size === 0) return setup;
  return {
    ...setup,
    members: setup.members.map((m) => ({ ...m, decks: m.decks.map((d) => ({ ...d, artCropUri: art.get(d.deckId)?.commander ?? d.artCropUri })) })),
  };
}

/** The pod's members as setup offers them, for a viewer who is one of them; empty otherwise. */
export async function podSetupMembers(viewerId: string, podId: unknown): Promise<SetupMember[]> {
  return (await podSetup(viewerId, podId))?.members ?? [];
}

/** A friend as the Who's playing sheet seats them (`SheetFriend`, B1's shape): face, shared decks, and the deck they start on. */
export type FriendsSetupFriend = { publicId: string; displayName: ThirdPartyName; art: string | null; decks: SetupDeck[]; start: string | null };

/**
 * The viewer's friends' decks for the sheet, newest first: only through the viewer's own friend link, each under its
 * owner's deck rules (`pickerSeesDeck`, as the game log's picker and pod setup list a friend's). Raw and aliased.
 */
export function friendsSetupDecksQuery(viewerId: string) {
  return sql`
    select sp.public_id as "publicId", d.id as "deckId", d.name, c.name as "commanderName", c.art_crop_uri as "artCropUri",
      (select max(g.played_at) from ${deckGames} g where g.deck_id = d.id) as "lastPlayed", d.last_edited_at as "lastEdited"
    from ${friendLinks} fl
    join ${socialProfiles} sp on sp.user_id = fl.friend_user_id
    join ${decks} d on d.user_id = fl.friend_user_id
    join ${cards} c on c.oracle_id = d.commander_oracle_id
    left join ${userPrefs} up on up.user_id = d.user_id
    where fl.user_id = ${viewerId} and not d.hidden_from_friends and coalesce(up.friends_see_decks, true)
    order by sp.public_id, d.created_at desc, d.id`;
}

/**
 * The friends a friends table can seat (life tracker entry A3, B2's source): every current friend of the viewer, by
 * name, with the decks they share and their profile commander's art. The viewer's own decks are /play's own list.
 */
export async function friendsSetup(viewerId: string): Promise<FriendsSetupFriend[]> {
  const read = await db.transaction(async (tx) => {
    const friends = await tx
      .select({ publicId: socialProfiles.publicId, displayName: socialProfiles.displayName, ...commanderColumns })
      .from(friendLinks)
      .innerJoin(socialProfiles, eq(socialProfiles.userId, friendLinks.friendUserId))
      .leftJoin(commanderCard, eq(commanderCard.oracleId, socialProfiles.commanderOracleId))
      .leftJoin(facePrinting, faceJoin)
      .where(eq(friendLinks.userId, viewerId));
    const { rows } = await tx.execute<SetupDeckRow>(friendsSetupDecksQuery(viewerId));
    return { friends, rows };
  }, { isolationLevel: "repeatable read" });
  const byFriend = new Map<string, SetupDeckRow[]>();
  for (const d of read.rows) byFriend.set(d.publicId, [...(byFriend.get(d.publicId) ?? []), d]);
  const art = await ownedDeckArt(viewerId, read.rows.map((d) => d.deckId));
  return sortFriends(read.friends).map((f) => {
    const listed = byFriend.get(f.publicId) ?? [];
    return {
      publicId: f.publicId,
      displayName: named(f.displayName),
      art: toCommander(f)?.artCropUri ?? null,
      decks: listed.map((d) => ({ deckId: d.deckId, name: named(d.name), commanderName: d.commanderName, artCropUri: art.get(d.deckId)?.commander ?? d.artCropUri })),
      start: startDeck(listed),
    };
  });
}

/** A seat as `Seats` reopens it: its player, and the deck they sit with (any seat's, as the table shows it). */
export type SeatedNow = { publicId: string; deck: { name: string | ThirdPartyName; commanderName: string; artCropUri: string | null } | null };

export type TableSetup = PodSetup & { tableId: string; seated: SeatedNow[] };

/**
 * The setter's `Seats`: setup for the table's pod with the seats kept, through the setter's own grant (the table is
 * open, the viewer set it, sits at it and is still in its pod). Any other viewer gets null.
 */
export async function tableSetup(viewerId: string, tableId: unknown): Promise<TableSetup | null> {
  if (!isUuid(tableId)) return null;
  // Each drawn seat's deck, by the seat's public id, for its owner's art once the snapshot is done (no other player's
  // deck id leaves this function).
  const seatDecks = new Map<string, string>();
  const read = await db.transaction(async (tx) => {
    const { rows: [table] } = await tx.execute<{ podId: string | null }>(sql`
      select t.pod_id as "podId" from ${ruleZeroTables} t
      where t.id = ${tableId} and t.set_by = ${viewerId} and ${seatedAt(viewerId, tableId)}`);
    // A pod-less table's Seats read the friends setup, which arrives with it; no pod setup to draw here.
    if (!table || table.podId === null) return null;
    const setup = await podSetupIn(tx, viewerId, table.podId);
    if (!setup) return null;
    const { rows: seated } = await tx.execute<{ publicId: string; deckId: string | null; ownerId: string | null; name: string | null; commanderName: string | null; artCropUri: string | null }>(sql`
      select sp.public_id as "publicId", d.id as "deckId", d.user_id as "ownerId", d.name, c.name as "commanderName", c.art_crop_uri as "artCropUri"
      from ${ruleZeroSeats} s
      join ${ruleZeroTables} st on st.id = s.table_id
      join ${socialProfiles} sp on sp.user_id = s.user_id
      left join ${decks} d on d.id = s.deck_id
      left join ${cards} c on c.oracle_id = d.commander_oracle_id
      where s.table_id = ${tableId} and ${inTableCircleAs("st", sql.raw("s.user_id"))}
      order by s.seat`);
    // A friend's deck chosen while it was listed and hidden since is no longer drawn (the setup list's own rule).
    const hidden = await hiddenFriendDecksIn(tx, seated.flatMap((s) => (s.deckId !== null && s.ownerId !== null && s.ownerId !== viewerId ? [{ id: s.deckId, userId: s.ownerId }] : [])));
    for (const s of seated) if (s.deckId !== null && s.name !== null && !hidden.has(s.deckId)) seatDecks.set(s.publicId, s.deckId);
    return {
      ...setup,
      tableId,
      seated: seated.map((s) => ({
        publicId: s.publicId,
        deck: s.name === null || (s.deckId !== null && hidden.has(s.deckId)) ? null : { name: s.ownerId === viewerId ? s.name : named(s.name), commanderName: s.commanderName ?? "", artCropUri: s.artCropUri },
      })),
    };
  }, { isolationLevel: "repeatable read" });
  if (!read) return null;
  const art = await ownedDeckArt(viewerId, [...setupDeckIds(read), ...seatDecks.values()]);
  const withArt = withSetupArt(read, art);
  return {
    ...withArt,
    seated: withArt.seated.map((s) => {
      const own = art.get(seatDecks.get(s.publicId) ?? "")?.commander;
      return s.deck && own ? { ...s, deck: { ...s.deck, artCropUri: own } } : s;
    }),
  };
}

export type FriendsTablePick = { you: boolean; publicId: string | null; deckId: string | null };

/**
 * The setter's `Seats` on a pod-less (friends) table (D10 addendum, E4): the seats kept as Who's playing picks, in seat
 * order, through the setter's own grant (the table is open, has no pod, the viewer set it, sits at it and is still in
 * its circle). Any other viewer, and a pod table, gets null. A friend's deck is named only while it is still listed to
 * the viewer, the setup list's own rule; the deck ids are the ones `friendsSetup` already lists for the viewer.
 */
export async function friendsTablePicks(viewerId: string, tableId: unknown): Promise<FriendsTablePick[] | null> {
  if (!isUuid(tableId)) return null;
  return db.transaction(async (tx) => {
    const { rows: [table] } = await tx.execute<{ podId: string | null }>(sql`
      select t.pod_id as "podId" from ${ruleZeroTables} t
      where t.id = ${tableId} and t.set_by = ${viewerId} and ${seatedAt(viewerId, tableId)}`);
    if (!table || table.podId !== null) return null;
    const { rows: seated } = await tx.execute<{ userId: string; publicId: string; deckId: string | null; ownerId: string | null }>(sql`
      select s.user_id as "userId", sp.public_id as "publicId", d.id as "deckId", d.user_id as "ownerId"
      from ${ruleZeroSeats} s
      join ${ruleZeroTables} st on st.id = s.table_id
      join ${socialProfiles} sp on sp.user_id = s.user_id
      left join ${decks} d on d.id = s.deck_id
      where s.table_id = ${tableId} and ${inTableCircleAs("st", sql.raw("s.user_id"))}
      order by s.seat`);
    const hidden = await hiddenFriendDecksIn(tx, seated.flatMap((s) => (s.deckId !== null && s.ownerId !== null && s.ownerId !== viewerId ? [{ id: s.deckId, userId: s.ownerId }] : [])));
    return seated.map((s) => ({
      you: s.userId === viewerId,
      publicId: s.userId === viewerId ? null : s.publicId,
      deckId: s.deckId !== null && !hidden.has(s.deckId) ? s.deckId : null,
    }));
  }, { isolationLevel: "repeatable read" });
}

export type RuleZeroPurge = { seats: number; tables: number };

/**
 * The account purge's Rule 0 part, inside `purgeSocialIn`'s transaction and before the pod hand-on, since a table
 * belongs to the pod's night and not to its next owner: the account's seats and seen rows go, every table it set
 * goes (its seats and seen rows cascade), and so does any table it leaves with fewer than two seats (decision 7).
 */
export async function purgeRuleZeroIn(tx: Tx, userId: string): Promise<RuleZeroPurge> {
  // The caller already holds these tables' pods (`purgeSocialIn`); the table rows next, in id order, the lock every
  // seat writer takes, so a seat count below is never read past a seat write still in flight.
  await tx.execute(sql`
    select t.id from ${ruleZeroTables} t
    where t.set_by = ${userId} or t.closed_by = ${userId} or t.id in (select s.table_id from ${ruleZeroSeats} s where s.user_id = ${userId})
    order by t.id for update`);
  const left = await tx.delete(ruleZeroSeats).where(eq(ruleZeroSeats.userId, userId)).returning({ tableId: ruleZeroSeats.tableId });
  await tx.delete(ruleZeroSeen).where(eq(ruleZeroSeen.userId, userId));
  await tx.delete(ruleZeroLogHidden).where(eq(ruleZeroLogHidden.userId, userId));
  // A result without one of its players would read a tie as a win: every result they sat in goes, the others' included.
  const touched = [...new Set(left.map((s) => s.tableId))];
  await tx.delete(ruleZeroResultSeats).where(touched.length > 0
    ? or(inArray(ruleZeroResultSeats.tableId, touched), eq(ruleZeroResultSeats.userId, userId))
    : eq(ruleZeroResultSeats.userId, userId));
  const set = await tx.delete(ruleZeroTables).where(or(eq(ruleZeroTables.setBy, userId), eq(ruleZeroTables.closedBy, userId))).returning({ id: ruleZeroTables.id });
  const short = touched.length === 0 ? [] : await tx
    .delete(ruleZeroTables)
    .where(and(
      inArray(ruleZeroTables.id, touched),
      sql`(select count(*) from ${ruleZeroSeats} rs where rs.table_id = ${ruleZeroTables}.id) < ${SEATS_MIN}`,
    ))
    .returning({ id: ruleZeroTables.id });
  return { seats: left.length, tables: set.length + short.length };
}
