/**
 * The Requests box's withdrawn notices: when the other side takes back a spare request, a spare offer or a trade offer,
 * the reader sees one quiet line the next time they open /friends ("Colin withdrew their request for Sol Ring."). Nothing
 * is pushed and nothing is stored for it: the event is the withdrawal's own row (`spare_requests.withdrawn_at`,
 * `trades.ended_at` with `ended_by_user_id`), written by the paths that already withdraw.
 *
 * - WHO: only the other side's press. A spare request is withdrawn by its asker (the holder is told); an OFFER by its
 *   holder (the wanter is told); a trade is withdrawn by its proposer or rescinded by either party. The reader's own
 *   withdrawal is never a notice, and a trade the other side declined is told by the trade itself.
 * - UNSEEN: newer than `user_prefs.withdrawn_seen_at`, this feature's own cursor (never `friends_seen_at`, which three
 *   other paths advance), and inside `NOTICE_WINDOW_DAYS`, so a reader back after weeks, or one with no cursor yet, is
 *   not handed a backlog. At most `NOTICE_LIMIT` lines, newest first.
 * - CLEARED: the visit that draws them moves the cursor in `after()` (`markWithdrawnSeen`), so the next visit shows none.
 *   The read happens before that write, as Your requests' unseen answers do. The cursor moves to now, so a visit with more
 *   than `NOTICE_LIMIT` unseen withdrawals tells the newest few and drops the older ones: a quiet line, not a backlog.
 * - PRIVACY: both statements join the live friendship (`friend_links`, viewer to the other party) in the same statement,
 *   so a notice from someone no longer a friend is simply out of reach. The friend is a public id and a `named()` name,
 *   never a Clerk id.
 */
import { sql, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { cards, friendLinks, socialProfiles, spareRequests, trades, userPrefs } from "../../db/schema";
import { named } from "../person-name/mint";
import type { ThirdPartyName } from "../person-name/brand";

/** How far back a notice is still told. */
export const NOTICE_WINDOW_DAYS = 14;
/** The most lines one visit draws. */
export const NOTICE_LIMIT = 5;

/** What the other side did. `ask` and `offer` name a card; a trade has no single card, so `card` is null. */
export type WithdrawnKind = "ask" | "offer" | "trade-withdrawn" | "trade-rescinded";

export type WithdrawnNotice = {
  /** The row's own id (the request's or the trade's), unique per notice. */
  key: string;
  kind: WithdrawnKind;
  at: Date;
  friend: { publicId: string; displayName: ThirdPartyName };
  card: string | null;
};

/** The earliest moment a notice may be told: the later of the reader's cursor and the window. */
const floorOf = (viewerId: string, now: Date): SQL => sql`greatest(
  coalesce((select wup.withdrawn_seen_at from ${userPrefs} wup where wup.user_id = ${viewerId}), '-infinity'::timestamptz),
  ${new Date(now.getTime() - NOTICE_WINDOW_DAYS * 86_400_000).toISOString()}::timestamptz)`;

/**
 * Every unseen withdrawal by the other side, the grant on the viewer joined in the same statement. One union: a spare
 * request or offer, then a trade. Apart for a test.
 */
export function withdrawnNoticesQuery(viewerId: string, now: Date, limit = NOTICE_LIMIT): SQL {
  const floor = floorOf(viewerId, now);
  return sql`select * from (
    select wsr.id::text as key,
        case when wsr.initiated_by = 'asker' then 'ask' else 'offer' end as kind,
        wsr.withdrawn_at as at, wsp.public_id::text as public_id, wsp.display_name, wc.name as card
      from ${spareRequests} wsr
      join ${friendLinks} wfl on wfl.user_id = ${viewerId}
        and wfl.friend_user_id = case when wsr.holder_user_id = ${viewerId} then wsr.asker_user_id else wsr.holder_user_id end
      join ${socialProfiles} wsp on wsp.user_id = wfl.friend_user_id
      join ${cards} wc on wc.oracle_id = wsr.oracle_id
      where wsr.status = 'withdrawn' and wsr.withdrawn_at > ${floor}
        and ((wsr.initiated_by = 'asker' and wsr.holder_user_id = ${viewerId})
          or (wsr.initiated_by = 'holder' and wsr.asker_user_id = ${viewerId}))
    union all
    select wtr.id::text as key, 'trade-' || wtr.status as kind, wtr.ended_at as at,
        wtp.public_id::text as public_id, wtp.display_name, null::text as card
      from ${trades} wtr
      join ${friendLinks} wtl on wtl.user_id = ${viewerId}
        and wtl.friend_user_id = case when wtr.proposer_user_id = ${viewerId} then wtr.recipient_user_id else wtr.proposer_user_id end
      join ${socialProfiles} wtp on wtp.user_id = wtl.friend_user_id
      where wtr.status in ('withdrawn', 'rescinded') and wtr.ended_at > ${floor}
        and wtr.ended_by_user_id <> ${viewerId}
        and ${viewerId} in (wtr.proposer_user_id, wtr.recipient_user_id)
  ) wn order by at desc, key limit ${limit}`;
}

type NoticeRow = { key: string; kind: WithdrawnKind; at: Date | string; public_id: string; display_name: string; card: string | null };

/** The reader's unseen withdrawn notices, newest first. Read before the visit's `markWithdrawnSeen`. */
export async function loadWithdrawnNotices(viewerId: string, now: Date): Promise<WithdrawnNotice[]> {
  const { rows } = await db.execute<NoticeRow>(withdrawnNoticesQuery(viewerId, now));
  return rows.map((r) => ({
    key: r.key,
    kind: r.kind,
    at: new Date(r.at),
    friend: { publicId: r.public_id, displayName: named(r.display_name) },
    card: r.card,
  }));
}

/**
 * The cursor write: moves `withdrawn_seen_at` to `now` only when a notice is unseen, so a visit with nothing to clear
 * writes nothing (the stamp trigger on `user_prefs` would retire the reader's cached pages for no reason). The cursor
 * never moves backward. Apart for a test.
 */
export function markWithdrawnSeenQuery(viewerId: string, now: Date): SQL {
  return sql`insert into ${userPrefs} as mup (user_id, withdrawn_seen_at)
    select ${viewerId}, ${now.toISOString()}::timestamptz
    where exists (${withdrawnNoticesQuery(viewerId, now, 1)})
    on conflict (user_id) do update set withdrawn_seen_at = excluded.withdrawn_seen_at
      where mup.withdrawn_seen_at is null or mup.withdrawn_seen_at < excluded.withdrawn_seen_at`;
}

/** A /friends visit's half for withdrawn notices. True when it wrote. */
export async function markWithdrawnSeen(viewerId: string, now: Date = new Date()): Promise<boolean> {
  const done = await db.execute(markWithdrawnSeenQuery(viewerId, now));
  return (done.rowCount ?? 0) > 0;
}
