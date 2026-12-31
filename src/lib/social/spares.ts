/**
 * "A friend has a spare" (plan `boards/plan-social-foundation-2026-10-12.md`, PR 2; Hugh's rulings Q3, Q12,
 * and view-only spares). A friend's spare copies show to the viewer only when ALL of these hold, checked in
 * one statement on the viewer:
 *
 * - the two are friends (the viewer's own `friend_links` row);
 * - and EITHER the friend shares spares with the viewer directly (`friend_spare_shares`, Social R3 addendum),
 *   OR the friend shares with a pod (`pod_spare_shares`) the friend is still a member of and the viewer is in too.
 *
 * A spare is a copy no deck of the friend's, committed or draft, is asking for: `owned − hard − soft`
 * from the friend's own claim model, never restated here (Q12: a copy only in a draft is NOT spare).
 * What comes back is the card, the friend (public id, display name, face, and the names of the pods the
 * grant holds through), and the spare count. Never `owned`, never a claim, never a deck name: a share is a
 * fact about spares, not about decks.
 *
 * Nothing here moves a card or asks for one (no borrowing, no cart change). It is served by
 * `GET /api/friend-spares`, uncached, so no cached key carries a friend's data.
 */
import type { TradePrint } from "./trade-print";
import { notLegalFlag } from "../cards/not-legal";
import { SPARE_SHARE_ASK_DAYS } from "./client-rules";
import { and, asc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { ownerLinesQuery, type LineSource, type UnionRow } from "../wishlist/lines";
import { friendWantsQuery } from "./wishlist";
import { cards, collectionItems, friendLinks, friendSpareShares, podMembers, podSpareShares, pods, socialProfiles, spareRequests, spareShareAsks, tradeCards, trades, userDataStamps } from "../../db/schema";
import { loadAvailability } from "../decks/availability-query";
import { resolveFriend, type Reader } from "./access";
import { lockFriendshipQuery, shareAskPairLockQuery } from "./friendship-lock";
import { recordFeedItem } from "./feed-write";
import { commanderCard, commanderColumns, facePrinting, faceJoin, toCommander, type ProfileCommander } from "./commander";
import { named } from "../person-name/mint";
import type { ThirdPartyName } from "../person-name/brand";
import { MAX_SPARES_BATCH } from "./client-rules";
import { isUuid } from "./rules";
import { logEvent } from "../sentry/log-event";
import { isOffered, isUnder, spareCount } from "./spare-rules";
import { spareSettingsIn, type SpareSettings } from "./spare-settings";
import { daysSince } from "./when";

/**
 * The friend (`friend`, an account column) shares spares with the viewer (`viewer`) DIRECTLY (Social R3 addendum,
 * T4): their `friend_spare_shares` row naming the viewer. The row's foreign key is the friend's own link to the
 * viewer, so it cannot outlive the friendship.
 */
function directGrantSql(viewer: SQL, friend: SQL) {
  return sql`exists (select 1 from ${friendSpareShares} ds
    where ds.user_id = ${friend} and ds.friend_user_id = ${viewer})`;
}

/**
 * The pod shares behind a grant: a `pod_spare_shares` row of the friend's for a pod the friend is still a member of
 * and the viewer is a member of too. `select` is what each such share yields.
 */
function podGrantsSql(viewer: SQL, friend: SQL, select: SQL) {
  return sql`select ${select} from ${podSpareShares} gs
    join ${podMembers} gf on gf.pod_id = gs.pod_id and gf.user_id = gs.user_id
    join ${podMembers} gv on gv.pod_id = gs.pod_id and gv.user_id = ${viewer}
    join ${pods} gp on gp.id = gs.pod_id
    where gs.user_id = ${friend}`;
}

/**
 * The spares grant, the ONE statement of it: the friend shares with the viewer directly, or through a pod they are
 * both in (T4: the grants add up, so either one alone opens the spares). It assumes the friendship: every caller
 * joins its own `friend_links` row. Exported so the feed's trade-match read (`feed-items.ts`) states the same rule.
 */
export function spareGrantSql(viewer: SQL, friend: SQL) {
  return sql`(${directGrantSql(viewer, friend)} or exists (${podGrantsSql(viewer, friend, sql`1`)}))`;
}

/** The viewer as a bound value and the friend as the select's `friend_links` column. */
const grantSides = (viewerId: string) => [sql`${viewerId}`, sql`${friendLinks.friendUserId}`] as const;

/**
 * The friends whose spares the viewer may see: one row per friend, however many ways they share. Apart so a test
 * can render its SQL.
 */
export function spareGrantorsQuery(viewerId: string, q: Reader = db) {
  return q
    .select({
      userId: friendLinks.friendUserId,
      publicId: socialProfiles.publicId,
      displayName: socialProfiles.displayName,
    })
    .from(friendLinks)
    .innerJoin(socialProfiles, eq(socialProfiles.userId, friendLinks.friendUserId))
    .where(and(eq(friendLinks.userId, viewerId), spareGrantSql(...grantSides(viewerId))))
    .orderBy(asc(friendLinks.friendUserId));
}

/**
 * The same grant, with what a spare row draws of the friend (Social R2, plan `2026-10-15-social-r2.md` PR 2):
 * the face, through the friendship this statement already joins (D1), and the names of the pods the grant
 * holds through, `shares with {pod}`, in name order. One row per friend. `pods` is EMPTY when the friend shares
 * only directly (`direct`), so every reader of it must draw an empty list.
 */
export function spareGrantDetailsQuery(viewerId: string, q: Reader = db) {
  return q
    .select({
      userId: friendLinks.friendUserId,
      publicId: socialProfiles.publicId,
      displayName: socialProfiles.displayName,
      ...commanderColumns,
      direct: sql<boolean>`${directGrantSql(...grantSides(viewerId))}`,
      pods: sql<string[]>`coalesce((${podGrantsSql(...grantSides(viewerId), sql`array_agg(gp.name order by gp.name, gp.id)`)}), '{}'::text[])`,
    })
    .from(friendLinks)
    .innerJoin(socialProfiles, eq(socialProfiles.userId, friendLinks.friendUserId))
    .leftJoin(commanderCard, eq(commanderCard.oracleId, socialProfiles.commanderOracleId))
    .leftJoin(facePrinting, faceJoin)
    .where(and(eq(friendLinks.userId, viewerId), spareGrantSql(...grantSides(viewerId))))
    .orderBy(asc(friendLinks.friendUserId));
}

type GrantDetails = Awaited<ReturnType<typeof spareGrantDetailsQuery>>[number];

export { spareCount };

/** How many friends' claim models one read runs at once. */
export const CLAIM_MODELS_AT_ONCE = 4;

export type SpareFriend = {
  publicId: string;
  /** Another reader's name: branded (PersonName plan, PR C). */
  displayName: ThirdPartyName;
  /** The friend's face (G10), or null for initials. */
  commander: ProfileCommander | null;
  /** The pods the share reaches the viewer through, in name order: `shares with {pod}`. */
  pods: ThirdPartyName[];
};

/** A grant's friend as a spare row draws it: the name and the pods' names branded where they leave the read. */
export function spareFriendOf(g: Pick<GrantDetails, "publicId" | "displayName" | "pods"> & Parameters<typeof toCommander>[0]): SpareFriend {
  return { publicId: g.publicId, displayName: named(g.displayName), commander: toCommander(g), pods: g.pods.map((pod) => named(pod)) };
}
export type FriendSpare = { oracleId: string; friend: SpareFriend; spare: number };

// The most cards one spares read asks about: a request past it is refused rather than cut. It lives in client-rules
// so the deck page batches by the same number the route refuses past.
export { MAX_SPARES_BATCH } from "./client-rules";

/**
 * Each granting friend's claim model narrowed to `asked`, in input order, at most CLAIM_MODELS_AT_ONCE at a
 * time. Each one runs in its own repeatable-read transaction (never a read-only one, which poisons the
 * pooled connection: `draft-state-snapshot.test.ts`) that FIRST re-reads the viewer's
 * grants inside it, so the authorization and the friend's rows are one snapshot: a friend whose grant is
 * absent at that instant reads as `null` and nothing of theirs is read.
 */
export async function claimModelsFor(
  viewerId: string,
  friends: readonly string[],
  asked: readonly string[],
  /** Called with the milliseconds one friend's grant re-read took (timing only, `loadFriendSpares`). */
  onGrantRead?: (ms: number) => void,
) {
  type Read = { grant: GrantDetails; model: Awaited<ReturnType<typeof loadAvailability>>; settings: SpareSettings };
  const models: (Read | null)[] = new Array(friends.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(CLAIM_MODELS_AT_ONCE, friends.length) }, async () => {
    for (let i = next++; i < friends.length; i = next++) {
      const friend = friends[i];
      models[i] = await db.transaction(async (tx) => {
        // The grant with its pods and face, read in the same snapshot as the model, so a row never names a
        // pod the share stopped reaching the viewer through before the friend's rows were read.
        const grantStarted = performance.now();
        const grant = (await spareGrantDetailsQuery(viewerId, tx)).find((g) => g.userId === friend);
        onGrantRead?.(performance.now() - grantStarted);
        if (!grant) return null;
        // The friend's own threshold and keeps (Settings' Spares, G3), in the same snapshot and only past its grant
        // check: they are the GRANTOR's settings, so a friend's choice never reaches another friend's rows.
        const model = await loadAvailability(friend, { oracleIds: [...asked] }, tx);
        return { grant, model, settings: await spareSettingsIn(tx, friend, asked) };
      }, { isolationLevel: "repeatable read" });
    }
  }));
  return models;
}

/** Which read asked, for the timing log: Home's feed answers, Your requests, or any other caller. */
export type SparesSource = "feed" | "asks" | "other";

/**
 * The spare copies the viewer's friends hold of the named cards (the viewer's demand: their decks' buy
 * rows, and their wishlist once it exists). One grant read, then the friend's own claim model per
 * granting friend, narrowed to the asked cards, each in one snapshot with its own grant check. Ordered by card, then by friend name.
 *
 * A friend's card is offered by ONE rule (Settings' Spares, G3), `spareCount` then `isOffered` in `spare-rules`: at
 * least that friend's own `spare_min` spare copies (default 1, every spare, as before the setting) and not kept back
 * by that friend. The stand-ins modal and the feed read through here; a friend's Spares tab reads every card through
 * `loadFriendSpareList`, which applies the same two calls, so they agree.
 */
export async function loadFriendSpares(viewerId: string, oracleIds: readonly string[], source: SparesSource = "other"): Promise<FriendSpare[]> {
  const started = performance.now();
  const asked = [...new Set(oracleIds.filter(isUuid))];
  if (asked.length === 0) return [];
  const grantors = await spareGrantorsQuery(viewerId);
  // One claim model per friend, at most CLAIM_MODELS_AT_ONCE side by side: measured at ~100ms each on a
  // staging copy (`measure:friend-spares`), so a handful of friends costs about one model, not their sum,
  // and a large pod queues behind the bound rather than taking the whole connection pool.
  const grantReads: number[] = [];
  const models = await claimModelsFor(viewerId, grantors.map((g) => g.userId), asked, (ms) => grantReads.push(ms));
  // Timing only (docs/agents/social.md, "Reading the friend-spares timing"): the grant re-read runs once per friend,
  // so `grant_ms` is the cost of that repetition inside `ms`. Counts and milliseconds, nothing that names a person.
  if (grantors.length > 0) {
    logEvent("social.friend_spares", {
      source,
      friends: grantors.length,
      cards: asked.length,
      ms: Math.round(performance.now() - started),
      grant_ms: Math.round(grantReads.reduce((sum, ms) => sum + ms, 0)),
      grant_max_ms: Math.round(Math.max(0, ...grantReads)),
    });
  }
  const out: FriendSpare[] = [];
  // The sort reads the name as stored, before it is branded, so a name never leaves the read as a string.
  const rawName = new Map<string, string>();
  for (const read of models) {
    if (read === null) continue;
    const g = read.grant;
    const friend = spareFriendOf(g);
    rawName.set(g.publicId, g.displayName);
    const { min, kept } = read.settings;
    for (const [oracleId, a] of read.model) {
      const spare = spareCount(a);
      if (isOffered(spare, min, kept.has(oracleId))) out.push({ oracleId, friend, spare });
    }
  }
  return out.sort((x, y) =>
    (x.oracleId < y.oracleId ? -1 : x.oracleId > y.oracleId ? 1 : 0)
    || ((rawName.get(x.friend.publicId) ?? "") < (rawName.get(y.friend.publicId) ?? "") ? -1 : (rawName.get(x.friend.publicId) ?? "") > (rawName.get(y.friend.publicId) ?? "") ? 1 : 0)
    || (x.friend.publicId < y.friend.publicId ? -1 : 1));
}

/**
 * Which of `oracleIds` the reader THEMSELVES offers to friends, with each one's spare count: the rule
 * `loadFriendSpares` applies to a friend (`spareCount`, then `isOffered` with their own `spare_min` and keeps), on
 * the reader's own collection and claims, in one repeatable-read snapshot. Spare requests read it on the holder's
 * side (G3): an ask for a card the holder no longer offers leaves Waiting on you and the badge. Reads only the reader's
 * rows, so it needs no grant.
 */
export async function loadOwnOffered(userId: string, oracleIds: readonly string[]): Promise<Map<string, number>> {
  return (await loadOwnSpareSplit(userId, oracleIds)).offered;
}

/**
 * `loadOwnOffered`'s read, split: `offered` is what the reader offers, `under` the cards they hold spare copies of that
 * their own `spare_min` holds back (0 < spare < min, not kept back) with the spare count, and `min` the threshold. A card
 * the reader kept back is in neither: that is a choice, where `under` is a rule the reader can change. The same snapshot
 * serves both, so a card is never in `offered` and `under` at once (You have it R2).
 */
export async function loadOwnSpareSplit(userId: string, oracleIds: readonly string[]): Promise<{ offered: Map<string, number>; under: Map<string, number>; min: number }> {
  const asked = [...new Set(oracleIds.filter(isUuid))];
  const offered = new Map<string, number>();
  const under = new Map<string, number>();
  if (asked.length === 0) return { offered, under, min: 1 };
  const read = await db.transaction(async (tx) => ({
    model: await loadAvailability(userId, { oracleIds: asked }, tx),
    settings: await spareSettingsIn(tx, userId, asked),
  }), { isolationLevel: "repeatable read" });
  const { min, kept } = read.settings;
  for (const [oracleId, a] of read.model) {
    const spare = spareCount(a);
    if (isOffered(spare, min, kept.has(oracleId))) offered.set(oracleId, spare);
    else if (isUnder(spare, min, kept.has(oracleId))) under.set(oracleId, spare);
  }
  return { offered, under, min };
}

/**
 * Share spares with one of the viewer's pods, or stop. The viewer must be a member of the pod, checked
 * in the statement that writes; a pod id they do not belong to shares with nobody.
 */
export async function shareSparesWith(viewerId: string, podId: unknown, on: boolean): Promise<boolean> {
  if (!isUuid(podId)) return false;
  if (!on) {
    const gone = await db
      .delete(podSpareShares)
      .where(and(eq(podSpareShares.userId, viewerId), eq(podSpareShares.podId, podId)))
      .returning({ podId: podSpareShares.podId });
    return gone.length > 0;
  }
  // Locks in the order every removal takes them (leave, remove and unfriend lock the pod row FOR UPDATE,
  // then delete the membership): the pod first (FOR KEY SHARE, which waits on their FOR UPDATE), then the membership row while the grant is written. A
  // removal racing this either waits and then deletes the committed grant, or wins and leaves nothing to
  // insert from. The opposite order (membership, then the pod through the foreign key) can deadlock.
  return db.transaction(async (tx) => {
    const pod = await tx.execute(sql`select 1 from ${pods} where id = ${podId} for key share`);
    if (pod.rows.length === 0) return false;
    const written = await tx.execute<{ pod_id: string }>(sql`
      insert into ${podSpareShares} (user_id, pod_id)
      select ${viewerId}, m.pod_id from ${podMembers} m where m.pod_id = ${podId} and m.user_id = ${viewerId}
      for share of m
      on conflict do nothing
      returning pod_id
    `);
    if (written.rows.length > 0) return true;
    // Already shared reads as success; not a member reads as failure.
    const [member] = await tx
      .select({ podId: podMembers.podId })
      .from(podMembers)
      .where(and(eq(podMembers.podId, podId), eq(podMembers.userId, viewerId)));
    return member !== undefined;
  });
}

/**
 * Share spares with one friend directly, or stop (Social R3 addendum, T4). `friendPublicId` is the friend's public
 * id, never a Clerk id, resolved against the viewer's own links, so a public id that is not the viewer's friend
 * shares with nobody.
 *
 * ON runs in one transaction: both friendship rows FOR SHARE in the purge's order (`lockFriendshipQuery`, as every
 * pair write takes them), the pair's share-and-ask lock (`shareAskPairLockQuery`, so a racing ask either lands first
 * and is closed here or reads the share and refuses), the insert, then the friend's open ask to share closed
 * (`closeShareAskIn`). A racing
 * unfriend either waits and then cascades the committed share and ask away, or wins and the lock finds fewer than two
 * rows: refused, never a foreign-key error. No pod lock: an unfriend takes pods before links, and this takes only the
 * links. OFF deletes the viewer's own share row alone. Returns whether the viewer shares with that friend afterwards
 * (on), or whether a share was removed (off).
 */
export async function shareSparesWithFriend(viewerId: string, friendPublicId: unknown, on: boolean): Promise<boolean> {
  if (!isUuid(friendPublicId)) return false;
  if (!on) {
    const gone = await db.execute<{ friend_user_id: string }>(sql`
      delete from ${friendSpareShares} ds
      using ${socialProfiles} sp
      where ds.user_id = ${viewerId} and ds.friend_user_id = sp.user_id and sp.public_id = ${friendPublicId}
      returning ds.friend_user_id
    `);
    return gone.rows.length > 0;
  }
  return db.transaction(async (tx) => {
    const friendId = await resolveFriend(viewerId, friendPublicId, tx);
    if (friendId === null) return false;
    const links = await tx.execute(lockFriendshipQuery(viewerId, friendId));
    if (links.rows.length !== 2) return false;
    await tx.execute(shareAskPairLockQuery(viewerId, friendId));
    await tx.execute(sql`
      insert into ${friendSpareShares} (user_id, friend_user_id) values (${viewerId}, ${friendId})
      on conflict (user_id, friend_user_id) do nothing
    `);
    await closeShareAskIn(tx, viewerId, friendId, new Date());
    // Already shared reads as success.
    return true;
  });
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Defined beside the client's rules, which draw the held press's `You can ask again on` from it. */
export { SPARE_SHARE_ASK_DAYS };

export type ShareAskOutcome =
  | { ok: true }
  /** `held`: the last ask is under `SPARE_SHARE_ASK_DAYS` old; `askedAt` is when it was made. */
  | { ok: false; reason: "held"; askedAt: Date }
  /** `already`: the friend already shares their spares with the asker, directly or through a pod. */
  | { ok: false; reason: "already" | "not-friend" };

/**
 * The upsert behind an ask, apart so a test can render it: a first ask inserts; a re-ask rewrites the pair's one row
 * with a fresh `ask_id`, reopened, only when the last ask is `SPARE_SHARE_ASK_DAYS` old or older. No row back means
 * the last ask still holds.
 */
export function shareAskUpsertQuery(askerId: string, sharerId: string, now: Date): SQL {
  const at = now.toISOString();
  return sql`insert into ${spareShareAsks} as ssa (asker_user_id, sharer_user_id, asked_at)
    values (${askerId}, ${sharerId}, ${at}::timestamptz)
    on conflict (asker_user_id, sharer_user_id) do update
      set ask_id = gen_random_uuid(), asked_at = excluded.asked_at, closed_at = null
      where ssa.asked_at <= excluded.asked_at - make_interval(days => ${SPARE_SHARE_ASK_DAYS})
    returning ssa.ask_id`;
}

/**
 * "Ask {name} to share" (Social R3 addendum, A2): the viewer asks a friend to share their spares with them. One
 * transaction, both friendship rows locked first like every pair write, then the pair's share-and-ask lock a direct
 * share takes, so the grant read below cannot miss a share committing beside it. Refused for a non-friend, when the friend
 * already shares with the viewer (`spareGrantSql`, the one statement of the grant), and inside the 14 days since the
 * last ask. Otherwise the ask is written and the friend told (a `spare-share` item, `event: ask`, and its push), the
 * item keyed on the ask's own id so a re-ask is a new item. Says nothing about whether the friend has spares.
 */
export async function askFriendToShareSpares(viewerId: string, friendPublicId: unknown, now: Date = new Date()): Promise<ShareAskOutcome> {
  if (!isUuid(friendPublicId)) return { ok: false, reason: "not-friend" };
  return db.transaction(async (tx): Promise<ShareAskOutcome> => {
    const friendId = await resolveFriend(viewerId, friendPublicId, tx);
    if (friendId === null) return { ok: false, reason: "not-friend" };
    const links = await tx.execute(lockFriendshipQuery(viewerId, friendId));
    if (links.rows.length !== 2) return { ok: false, reason: "not-friend" };
    await tx.execute(shareAskPairLockQuery(viewerId, friendId));
    const granted = await tx.execute<{ granted: boolean }>(sql`select ${spareGrantSql(sql`${viewerId}`, sql`${friendId}`)} as granted`);
    if (granted.rows[0]?.granted === true) return { ok: false, reason: "already" };
    const asked = await tx.execute<{ ask_id: string }>(shareAskUpsertQuery(viewerId, friendId, now));
    const askId = asked.rows[0]?.ask_id;
    if (askId === undefined) {
      const last = await tx.execute<{ asked_at: Date | string }>(sql`select ssa.asked_at from ${spareShareAsks} ssa
        where ssa.asker_user_id = ${viewerId} and ssa.sharer_user_id = ${friendId}`);
      // The friendship rows are locked, so the row cannot have gone; none back reads as refused, never a made-up date.
      const at = last.rows[0]?.asked_at;
      return at === undefined ? { ok: false, reason: "not-friend" } : { ok: false, reason: "held", askedAt: new Date(at) };
    }
    await recordFeedItem(tx, {
      userId: friendId, kind: "spare-share", dedupeKey: `ask:${askId}`, friendUserId: viewerId, data: { event: "ask", ask: askId }, now,
    });
    return { ok: true };
  });
}

/**
 * The sharer just shared with the asker: closes the asker's open ask to them, if there is one, and only then tells
 * the asker (a `spare-share` item, `event: granted`). A share with no open ask tells nobody (ruling: the asker is told
 * only when an ask was open). Runs inside the share's transaction, after both friendship rows are locked. True when an
 * ask was closed, whether or not the asker's preferences let the item be written (they decide, as for every kind).
 */
export async function closeShareAskIn(tx: Tx, sharerId: string, askerId: string, now: Date): Promise<boolean> {
  const closed = await tx.execute<{ ask_id: string }>(sql`update ${spareShareAsks} ssa set closed_at = ${now.toISOString()}::timestamptz
    where ssa.asker_user_id = ${askerId} and ssa.sharer_user_id = ${sharerId} and ssa.closed_at is null
    returning ssa.ask_id`);
  const askId = closed.rows[0]?.ask_id;
  if (askId === undefined) return false;
  await recordFeedItem(tx, {
    userId: askerId, kind: "spare-share", dedupeKey: `granted:${askId}`, friendUserId: sharerId, data: { event: "granted", ask: askId }, now,
  });
  return true;
}

/** The pods the viewer shares spares with, among the pods they are still in. */
export function sharedPodsQuery(viewerId: string, q: Reader = db) {
  return q
    .select({ podId: podSpareShares.podId, name: pods.name })
    .from(podSpareShares)
    .innerJoin(pods, eq(pods.id, podSpareShares.podId))
    .innerJoin(podMembers, and(eq(podMembers.podId, podSpareShares.podId), eq(podMembers.userId, viewerId)))
    .where(eq(podSpareShares.userId, viewerId))
    .orderBy(asc(pods.name), asc(pods.id));
}

export type SharedPod = { podId: string; name: ThirdPartyName };

/** The pods the viewer shares spares with, for each pod's checkbox (E5). Only pods they are still in. */
export async function listSharedPods(viewerId: string, q: Reader = db): Promise<SharedPod[]> {
  return (await sharedPodsQuery(viewerId, q)).map((r) => ({ podId: r.podId, name: named(r.name) }));
}

/**
 * Settings › Spares › Who sees them (Social R3 addendum, W1 to W4; READINESS D5): every friend who sees the viewer's
 * spares, and how (directly, through which shared pods), plus every friend with an open ask to see them. One statement
 * on the viewer's own `friend_links` rows, so a pod member who is not the viewer's friend is never listed (W1). The
 * grant helpers take (reader, sharer): the friend reads, the viewer shares, as in `friendShareBoxQuery`. Apart so a test
 * can render its SQL.
 */
export function whoSeesQuery(viewerId: string, q: Reader = db) {
  const viewer = sql`${viewerId}`;
  const friend = sql`${friendLinks.friendUserId}`;
  const direct = directGrantSql(friend, viewer);
  const askedAt = sql`(select wa.asked_at from ${spareShareAsks} wa
    where wa.asker_user_id = ${friendLinks.friendUserId} and wa.sharer_user_id = ${viewerId} and wa.closed_at is null)`;
  return q
    .select({
      publicId: socialProfiles.publicId,
      displayName: socialProfiles.displayName,
      ...commanderColumns,
      direct: sql<boolean>`${direct}`,
      pods: sql<string[]>`coalesce((${podGrantsSql(friend, viewer, sql`array_agg(gp.name order by gp.name, gp.id)`)}), '{}'::text[])`,
      askedAt: sql<Date | null>`${askedAt}`.mapWith(spareShareAsks.askedAt),
    })
    .from(friendLinks)
    .innerJoin(socialProfiles, eq(socialProfiles.userId, friendLinks.friendUserId))
    .leftJoin(commanderCard, eq(commanderCard.oracleId, socialProfiles.commanderOracleId))
    .leftJoin(facePrinting, faceJoin)
    .where(and(eq(friendLinks.userId, viewerId), sql`(${direct} or exists (${podGrantsSql(friend, viewer, sql`1`)}) or ${askedAt} is not null)`))
    .orderBy(sql`lower(${socialProfiles.displayName})`, asc(socialProfiles.publicId));
}

/** One friend in Who sees them. `pods` is the viewer's pods the friend sees them through, in name order. */
export type WhoSeesFriend = {
  publicId: string;
  displayName: ThirdPartyName;
  commander: ProfileCommander | null;
  direct: boolean;
  pods: ThirdPartyName[];
};

/**
 * Who sees them, grouped as W2 draws it, each group in name order. `asks` are friends with an open ask who see nothing
 * yet: a friend who already sees through a pod is listed where they see (so the count line and the bands agree), and a
 * direct share closes the ask. `direct` holds friends shared both ways too. `pods` names the pods behind `throughPods`,
 * once each, in name order, for the count line.
 */
export type WhoSees = {
  /** `days` is how many calendar days the ask has been open in the reader's zone (`0` today), as the box's T3 counts it. */
  asks: (WhoSeesFriend & { days: number })[];
  direct: WhoSeesFriend[];
  throughPods: WhoSeesFriend[];
  pods: ThirdPartyName[];
};

export async function loadWhoSees(viewerId: string, now: Date = new Date(), timeZone?: string, q: Reader = db): Promise<WhoSees> {
  const out: WhoSees = { asks: [], direct: [], throughPods: [], pods: [] };
  const podNames = new Set<string>();
  for (const r of await whoSeesQuery(viewerId, q)) {
    const friend: WhoSeesFriend = {
      publicId: r.publicId,
      displayName: named(r.displayName),
      commander: toCommander(r),
      direct: r.direct === true,
      pods: r.pods.map((pod) => named(pod)),
    };
    if (friend.direct) out.direct.push(friend);
    else if (r.pods.length > 0) {
      out.throughPods.push(friend);
      for (const pod of r.pods) podNames.add(pod);
    } else if (r.askedAt !== null) out.asks.push({ ...friend, days: Math.max(0, daysSince(r.askedAt, now, timeZone)) });
  }
  out.pods = [...podNames].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).map((pod) => named(pod));
  return out;
}

/**
 * A cache key part for any cached page that draws friends' spares (scope §5, option 3): each granting
 * friend's id, data stamp and display name, hashed. A friend's collection or deck write moves their stamp,
 * so this reader's key moves too; a rename moves the name (`social_profiles` carries no stamp trigger); a
 * friendship, membership or grant changing moves the set. One indexed read,
 * fresh per request like the reader's own stamp. `check:list-cache` fails a cached page that reaches this
 * module without putting it in its key.
 */
export async function friendGeneration(viewerId: string): Promise<string> {
  const grantors = spareGrantorsQuery(viewerId).as("grantors");
  const [row] = await db
    .select({
      // A structured aggregate, so a name holding `:` or `,` cannot forge a field or row boundary.
      g: sql<string>`coalesce(md5(json_agg(json_build_array(
        ${grantors.userId}, coalesce(${userDataStamps.stamp}, 0), ${grantors.displayName}) order by ${grantors.userId})::text), '')`,
    })
    .from(grantors)
    .leftJoin(userDataStamps, eq(userDataStamps.userId, grantors.userId));
  return row?.g ?? "";
}

export type FriendSpareLine = {
  /** Each printing a copy on a trade could be, the one to pick first leading (`withPrints`). Only the trade sheet's reads fill it. */
  prints?: readonly TradePrint[];
  oracleId: string;
  name: string;
  imageUri: string | null;
  spare: number;
  /** The viewer wants this card (a line on their own wishlist). */
  onWishlist: boolean;
  /**
   * That line on the viewer's own Wishlist: added by hand or by their decks, when, and the decks that want it. Only a
   * read of a friend's spares made for the viewer asks for it (`wishes: "lines"`); absent otherwise, and when there is no line.
   */
  wish?: { source: LineSource; addedAt: string; deckIds: string[] };
  /**
   * Of `spare`, the copies a Yes of the holder's already committed, to the viewer or any other friend (`committedQuery`):
   * drawn as committed and never added to a trade. `addableCopies` is what is left.
   */
  committed: number;
  /**
   * Of `committed`, the copies the holder's Yes promised to the viewer themself: when they are every committed copy, the
   * picker reads Accepted (the viewer's own ask) rather than Promised. Never says who else a copy went to.
   */
  committedToReader: number;
  /** The catalog's type line, whole: the Spares search reads it and the Type filter reads its front face. */
  typeLine: string;
  /** WUBRG letters, uppercase; empty for a colorless card. */
  colorIdentity: string[];
  /** Not legal in Commander (banned mark handoff, C4): a catalog fact about the card, never about the holder. */
  notLegal?: true;
};

/** The Spares tab's order: cards on the viewer's wishlist first, then by name, then by id so a tie is stable. */
export function spareLineOrder(a: FriendSpareLine, b: FriendSpareLine): number {
  return Number(b.onWishlist) - Number(a.onWishlist) || a.name.localeCompare(b.name, "en-US", { sensitivity: "base" }) || (a.oracleId < b.oracleId ? -1 : 1);
}

/**
 * The box on a friend's page (Social R3 addendum, T1 to T3, and the Spares tab's E2/E3), from the VIEWER's side: the
 * viewer's own direct share with the friend (`shared`), the viewer's pods that already reach the friend (`pods`, the
 * names of the viewer's `pod_spare_shares` for pods the friend is in), the friend's open ask to the viewer
 * (`theirAskAt`), and the viewer's own last ask to the friend (`myAskAt`, open or closed: the 14 days run from it
 * either way). One statement on the viewer's own `friend_links` row, so a public id that is not the viewer's friend
 * reads nothing. Apart so a test can render its SQL.
 */
export function friendShareBoxQuery(viewerId: string, friendPublicId: string, q: Reader = db) {
  const viewer = sql`${viewerId}`;
  const friend = sql`${friendLinks.friendUserId}`;
  // The grant helpers take (reader, sharer). The box asks whether the VIEWER shares with the friend, so the friend is
  // the reader here: the order is deliberate, not a swap.
  return q
    .select({
      shared: sql<boolean>`${directGrantSql(friend, viewer)}`,
      pods: sql<string[]>`coalesce((${podGrantsSql(friend, viewer, sql`array_agg(gp.name order by gp.name, gp.id)`)}), '{}'::text[])`,
      theirAskAt: sql<string | Date | null>`(select ta.asked_at from ${spareShareAsks} ta
        where ta.asker_user_id = ${friendLinks.friendUserId} and ta.sharer_user_id = ${viewerId} and ta.closed_at is null)`,
      myAskAt: sql<string | Date | null>`(select ma.asked_at from ${spareShareAsks} ma
        where ma.asker_user_id = ${viewerId} and ma.sharer_user_id = ${friendLinks.friendUserId})`,
    })
    .from(friendLinks)
    .innerJoin(socialProfiles, eq(socialProfiles.userId, friendLinks.friendUserId))
    .where(and(eq(friendLinks.userId, viewerId), eq(socialProfiles.publicId, friendPublicId)))
    .limit(1);
}

export type FriendShareBox = {
  /** The viewer shares their spares with this friend directly. */
  shared: boolean;
  /** The viewer's pods that already share with this friend, in name order. */
  pods: ThirdPartyName[];
  /** The friend's open ask to see the viewer's spares, or null. */
  theirAskAt: Date | null;
  /** The viewer's last ask to the friend, open or answered, or null: held while under `SPARE_SHARE_ASK_DAYS` old. */
  myAskAt: Date | null;
};

const asDate = (v: string | Date | null) => (v === null ? null : new Date(v));

/** The box's read (`friendShareBoxQuery`); null when the public id is not the viewer's friend. */
export async function loadFriendShareBox(viewerId: string, friendPublicId: unknown): Promise<FriendShareBox | null> {
  if (!isUuid(friendPublicId)) return null;
  const [row] = await friendShareBoxQuery(viewerId, friendPublicId);
  if (!row) return null;
  return { shared: row.shared === true, pods: row.pods.map((pod) => named(pod)), theirAskAt: asDate(row.theirAskAt), myAskAt: asDate(row.myAskAt) };
}

/** What one friend offers the viewer, for the friend page's Spares tab. */
export type FriendSpareList = {
  /** The pods the share reaches the viewer through, in name order: `shared with {pod}`. */
  pods: ThirdPartyName[];
  /** The friend, as a spare row draws them: the fallback until the read of every friend's lands. */
  friend: SpareFriend;
  /** Cards on the viewer's wishlist first, then by name; by name alone while the viewer's wishlist is off. */
  lines: FriendSpareLine[];
  /** Whether the friend shares with the viewer directly (`friend_spare_shares`), as well as or instead of `pods`. */
  direct: boolean;
  /** Whether the VIEWER's wishlist is read: off, no card is marked or ordered by it, and the line says nothing of it. Always true from the friend page now the wishlist's switch is retired. */
  wishlist: boolean;
};

/**
 * The copies `holderId` has already committed (accepted asks leave the trade): per card, the copies of every Yes the
 * holder gave, an ask or an offer, to any friend, that the asker has not cleared. A Yes never expires (`requestState`),
 * so nothing else ends it (rulings 2026-11-28: A, and cross-friend: a copy promised to one friend is committed in a trade
 * with any other). Joins the viewer's own friendship row to the holder in the same statement, and the holder's row to
 * the asker, so a Yes to a former friend commits nothing. Returns counts only, never who the Yes went to: a third
 * friend reading these spares must not learn it. `to_reader` is the part promised to the viewer themself (the picker's
 * Accepted), which tells the viewer only about their own asks. `exemptRequestId` is a trade's own Yes (Make it a trade, its
 * `from_request_id`): that trade carries the copy the Yes promised, so the Yes does not hold it against that trade.
 */
export function committedQuery(viewerId: string | SQL, holderId: string | SQL, exemptRequestId: string | null = null) {
  return sql`select csr.oracle_id, sum(csr.copies)::int as copies,
      coalesce(sum(csr.copies) filter (where csr.asker_user_id = ${viewerId}), 0)::int as to_reader
    from ${spareRequests} csr
    join ${friendLinks} cfl on cfl.user_id = ${viewerId} and cfl.friend_user_id = csr.holder_user_id
    join ${friendLinks} cal on cal.user_id = csr.holder_user_id and cal.friend_user_id = csr.asker_user_id
    where csr.holder_user_id = ${holderId} and csr.status = 'yes' and csr.asker_cleared_at is null
      ${exemptRequestId === null ? sql`` : sql`and csr.id <> ${exemptRequestId}::uuid`}
    group by csr.oracle_id`;
}

/**
 * The part of `copies` (the committed copies, clamped to the spare) promised to the reader, counted after every other
 * friend's Yes: when the holder's Yes rows outnumber the spare, another friend's share uses it up first, so Accepted (all
 * of it the reader's) shows only when no one else's Yes holds a copy.
 */
export function readerShare(held: { copies: number; toReader: number } | undefined, copies: number): number {
  return held ? Math.max(0, copies - (held.copies - held.toReader)) : 0;
}

/**
 * The copies `holderId` has committed to ACCEPTED trades (accepted asks leave the trade, and so do accepted trades): per
 * card on the holder's side of every trade the holder is in with a current friend, status `accepted` only, so a trade that
 * is rescinded, declined, withdrawn, traded or still open holds nothing, and a side that has confirmed its trade (one-sided
 * confirm) holds nothing either: its copies already left the holder's collection. An accepted trade never expires (`tradeStatus`
 * expires only `open`). Each card is one copy. Joins the viewer's friendship row to the holder and the holder's to the
 * other party in the same statement, and returns counts only, never who the trade is with; `to_reader` is the part in a
 * trade with the viewer themself. A trade is never counted against itself: every check that asks about an offer
 * (`goneCards`) runs on an `open` trade, which this query does not read.
 */
export function committedByTradeQuery(viewerId: string | SQL, holderId: string | SQL) {
  return sql`select ttc.oracle_id, count(*)::int as copies,
      count(*) filter (where (case when ttr.proposer_user_id = ${holderId} then ttr.recipient_user_id else ttr.proposer_user_id end) = ${viewerId})::int as to_reader
    from ${trades} ttr
    join ${friendLinks} tvl on tvl.user_id = ${viewerId} and tvl.friend_user_id = ${holderId}
    join ${friendLinks} tol on tol.user_id = ${holderId}
      and tol.friend_user_id = (case when ttr.proposer_user_id = ${holderId} then ttr.recipient_user_id else ttr.proposer_user_id end)
    join ${tradeCards} ttc on ttc.trade_id = ttr.id and ttc.round = ttr.round
      and ttc.side = (case when ttr.proposer_user_id = ${holderId} then 'proposer' else 'recipient' end)
    where ttr.status = 'accepted' and (ttr.proposer_user_id = ${holderId} or ttr.recipient_user_id = ${holderId})
      and (case when ttr.proposer_user_id = ${holderId} then ttr.proposer_confirmed_at else ttr.recipient_confirmed_at end) is null
    group by ttc.oracle_id`;
}

/**
 * The copies of one card a holder has already committed, Yes rows and accepted trades together, as one SQL number:
 * the same two reads as `readCommitted`, for a statement that already has the viewer, the holder and the card as columns.
 */
export function committedCopiesSql(viewer: SQL, holder: SQL, oracleId: SQL): SQL {
  return sql`(select coalesce(sum(cc.copies), 0) from (${committedQuery(viewer, holder)} union all ${committedByTradeQuery(viewer, holder)}) cc
    where cc.oracle_id = ${oracleId})`;
}

/** `readCommitted` for every friend of the viewer at once, as `committedKey(public id, card)` to copies: one statement, for a count over all of them. */
export function committedByFriendQuery(viewerId: string): SQL {
  const viewer = sql`bfl.user_id`;
  const holder = sql`bfl.friend_user_id`;
  return sql`select bsp.public_id::text as public_id, bc.oracle_id, sum(bc.copies)::int as copies
    from ${friendLinks} bfl
    join ${socialProfiles} bsp on bsp.user_id = bfl.friend_user_id
    cross join lateral (${committedQuery(viewer, holder)} union all ${committedByTradeQuery(viewer, holder)}) bc
    where bfl.user_id = ${viewerId}
    group by bsp.public_id, bc.oracle_id`;
}

export const committedKey = (publicId: string, oracleId: string): string => `${publicId}:${oracleId}`;

export async function loadCommittedByFriend(viewerId: string): Promise<Map<string, number>> {
  const { rows } = await db.execute<{ public_id: string; oracle_id: string; copies: number }>(committedByFriendQuery(viewerId));
  return new Map(rows.map((r) => [committedKey(r.public_id, r.oracle_id), Number(r.copies)]));
}

type Held = { copies: number; toReader: number };

/** Both reads of what the holder already committed (Yes rows and accepted trades), summed by card. */
export async function readCommitted(q: Pick<typeof db, "execute">, viewerId: string, holderId: string, exemptRequestId: string | null = null): Promise<Record<string, Held>> {
  // One after the other: `q` can be a repeatable-read transaction, whose client runs one statement at a time.
  const asks = await q.execute<{ oracle_id: string; copies: number; to_reader: number }>(committedQuery(viewerId, holderId, exemptRequestId));
  const byTrade = await q.execute<{ oracle_id: string; copies: number; to_reader: number }>(committedByTradeQuery(viewerId, holderId));
  const out: Record<string, Held> = {};
  for (const r of [...asks.rows, ...byTrade.rows]) {
    const h = (out[r.oracle_id] ??= { copies: 0, toReader: 0 });
    h.copies += Number(r.copies);
    h.toReader += Number(r.to_reader);
  }
  return out;
}

/** `readCommitted`, the copies by card. */
export async function loadCommittedCopies(viewerId: string, holderId: string, exemptRequestId: string | null = null): Promise<Record<string, number>> {
  return Object.fromEntries(Object.entries(await readCommitted(db, viewerId, holderId, exemptRequestId)).map(([id, h]) => [id, h.copies]));
}

/** Whose eyes a spare list's wishlist marks are for (`loadFriendSpareList`). */
export type SpareWishes = "own" | "lines" | "seen";

/**
 * Every spare ONE friend offers the viewer (menu and Home plan, PR 7; erratum 9): `loadFriendSpares` answers only
 * for cards the viewer asks about, and this tab asks about everything the friend owns. Null when the friend is not
 * the viewer's, or shares no spares with a pod the viewer is in: the tab says so, and nothing of the friend's is read.
 *
 * The grant is read INSIDE the repeatable-read transaction that reads the friend's claim model, as `claimModelsFor`
 * does, so the authorization and the rows are one snapshot, and the friend's own threshold and keeps filter the
 * result through `isOffered`, the one place a spare is decided offered (Settings' Spares, G3). `wishlist` says whether the VIEWER's wishlist is read (always, from the friend page, since its switch retired).
 *
 * `wishes` says how the VIEWER's wishlist marks the lines, by who will read them:
 * - `own` (default): every card the viewer wants, their decks' lines included. For the viewer's own screen.
 * - `lines`: `own`, plus what each line says (`FriendSpareLine.wish`). The Spares tab and `loadTradeSheet`.
 * - `seen`: only what the owner of the spares may see of the viewer's wishlist, the cut their Wishlist tab makes, so a
 *   card only decks they can't see need never shows. `loadOwnSparesFor` and `loadTradePresses` run this read AS the friend
 *   and send its lines to the reader, so they must pass it.
 */
export async function loadFriendSpareList(viewerId: string, publicId: unknown, wishlist: boolean, wishes: SpareWishes = "own"): Promise<FriendSpareList | null> {
  const friend = await resolveFriend(viewerId, publicId);
  if (friend === null) return null;
  const read = await db.transaction(async (tx) => {
    const grant = (await spareGrantDetailsQuery(viewerId, tx)).find((g) => g.userId === friend);
    if (!grant) return null;
    const owned = (await tx
      .selectDistinct({ oracleId: collectionItems.oracleId })
      .from(collectionItems)
      .where(eq(collectionItems.userId, friend))).map((r) => r.oracleId);
    const model = await loadAvailability(friend, { oracleIds: owned }, tx);
    const settings = await spareSettingsIn(tx, friend, owned);
    const offered: { oracleId: string; spare: number }[] = [];
    for (const [oracleId, a] of model) {
      const spare = spareCount(a);
      if (isOffered(spare, settings.min, settings.kept.has(oracleId))) offered.push({ oracleId, spare });
    }
    const committed = offered.length > 0 ? await readCommitted(tx, viewerId, friend) : {};
    return { grant, offered, committed };
  }, { isolationLevel: "repeatable read" });
  if (read === null) return null;
  const ids = read.offered.map((o) => o.oracleId);
  const shown = spareFriendOf(read.grant);
  const committed = read.committed;
  const direct = read.grant.direct === true;
  if (ids.length === 0) return { pods: shown.pods, direct, friend: shown, lines: [], wishlist };
  const [info, wanted, seen] = await Promise.all([
    db.select({
      oracleId: cards.oracleId, name: cards.name, imageUri: cards.imageUri, typeLine: cards.typeLine, colorIdentity: cards.colorIdentity,
      layout: cards.layout, commanderLegal: cards.commanderLegal, unreleased: cards.unreleased,
    }).from(cards).where(inArray(cards.oracleId, ids)),
    wishlist && wishes !== "seen"
      // The viewer's own still-wanted lines, both sides (cart on your wishlist): a card a deck put there counts too.
      ? db.execute<Pick<UnionRow, "oracle_id" | "source" | "added_at" | "deck_ids">>(ownerLinesQuery(viewerId, ids)).then((r) => r.rows)
      : Promise.resolve([]),
    wishlist && wishes === "seen"
      ? db.execute<{ oracle_id: string }>(friendWantsQuery(friend, viewerId, ids)).then((r) => r.rows)
      : Promise.resolve([]),
  ]);
  const byId = new Map(info.map((c) => [c.oracleId, c]));
  const onList = new Map(wanted.map((w) => [w.oracle_id, w]));
  const seenOnList = new Set(seen.map((w) => w.oracle_id));
  const lines = read.offered.flatMap((o) => {
    const c = byId.get(o.oracleId);
    const held = committed[o.oracleId];
    const copies = Math.min(held?.copies ?? 0, o.spare);
    const w = onList.get(o.oracleId);
    return c ? [{
      oracleId: o.oracleId, name: c.name, imageUri: c.imageUri, spare: o.spare, committed: copies, committedToReader: readerShare(held, copies),
      onWishlist: w !== undefined || seenOnList.has(o.oracleId), typeLine: c.typeLine, colorIdentity: c.colorIdentity, ...notLegalFlag(c),
      ...(wishes === "lines" && w ? { wish: { source: w.source, addedAt: new Date(w.added_at).toISOString(), deckIds: w.deck_ids } } : {}),
    }] : [];
  });
  lines.sort(spareLineOrder);
  return { pods: shown.pods, direct, friend: shown, lines, wishlist };
}

/**
 * The viewer's OWN copies of the named cards that they can spare (You have it, G2): each card's spare count under their
 * rule (`owned − hard − soft`, then Settings › Spares' threshold and Keep), whether or not those spares are shared with
 * any pod. Reads only the viewer's rows. A card with nothing to spare is absent. Null when the ids are not a batch
 * (1 to `MAX_SPARES_BATCH` card ids), checked before anything is read.
 */
export async function loadMyCopies(viewerId: string, oracleIds: readonly unknown[]): Promise<{ oracleId: string; spare: number }[] | null> {
  if (oracleIds.length === 0 || oracleIds.length > MAX_SPARES_BATCH || !oracleIds.every(isUuid)) return null;
  const offered = await loadOwnOffered(viewerId, oracleIds as string[]);
  return [...offered].map(([oracleId, spare]) => ({ oracleId, spare })).sort((a, b) => (a.oracleId < b.oracleId ? -1 : 1));
}
