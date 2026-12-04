/**
 * Request history (#2984, R1d): every spare request the viewer asked or offered ("From you") or was asked or offered to ("To you"), by who started the row (an ask starts with the asker, an offer with the holder), newest first,
 * 30 a page. Every read here lives in `src/lib/social/` and joins the viewer's own friendship row in the same statement, so a
 * request whose other side is no longer a friend is simply not read (README Q2: hidden; rows survive `unfriend`, so re-friending
 * restores them). Cleared asks show (✕ sets `asker_cleared_at`, never deletes). A withdrawn ask or offer never shows on the other side.
 */
import { sql, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { cards, decks, feedItems, friendLinks, printings, socialProfiles, spareRequests, tradeCards, trades } from "../../db/schema";
import { parseDismissKey } from "./feed-dismiss";
import { named } from "../person-name/mint";
import type { OtherSide, AskCard } from "./spare-requests";
import type { ProfileCommander } from "./commander";
import { tradeStatus, type TradeStatus } from "./trade-rules";
import { expiresAt, requestState, type RequestState, type StoredStatus } from "./spare-request-rules";

type Executor = Pick<typeof db, "execute">;

export const HISTORY_PAGE = 30;
export type HistoryDirection = "asked" | "received";
/** Keyset on (created_at, id), newest first: the last row of the page before. `createdAt` is the database's own ISO text for the stamp in UTC with microseconds (`to_char`, so no session DateStyle or zone can change it), never a JS Date, so a tie within a millisecond neither repeats nor skips a row. */
export type HistoryCursor = { createdAt: string; id: string };

export type HistoryEntry = {
  id: string; oracleId: string; card: AskCard; copies: number;
  /** The asker's deck by name, or null (none, or since deleted). On the holder's side the asker chose to send it with the ask. */
  deckName: string | null;
  other: OtherSide;
  state: RequestState;
  createdAt: Date;
  /** When it ended: the answer's time for a Yes or No, the 14th day for no answer, the withdrawal's time (null for one withdrawn before `withdrawn_at` existed), the day asked while open. */
  endedAt: Date | null;
  /** An offer (`initiated_by = 'holder'`): From you, the viewer made it; To you, it was made to the viewer. An offer row carries no deck line. */
  offer: boolean;
};
export type HistoryPage = { entries: HistoryEntry[]; next: HistoryCursor | null };

type Row = {
  id: string; oracle_id: string; status: StoredStatus; created_at: Date | string; answered_at: Date | string | null; withdrawn_at: Date | string | null; cursor_at: string;
  copies: number; public_id: string; display_name: string; card_name: string; card_image: string | null; deck_name: string | null;
  commander_oracle_id: string | null; commander_name: string | null; commander_art: string | null; offer: boolean;
};

const CURSOR_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A cursor comes back from a client: a malformed one reads as no cursor (the first page) rather than a cast error. */
export function validCursor(c: HistoryCursor): boolean {
  return CURSOR_AT.test(c.createdAt) && UUID.test(c.id);
}

/**
 * One page. The direction is who STARTED the row (You have it R2): `asked` (From you) is every ask the viewer made (the asker) and every
 * offer the viewer made (the holder); `received` (To you) the reverse, and `withdrawn` is left out (the starter withdrew it; the other
 * side never sees it). The other side is the row's other user either way. The friendship join is the viewer's own row
 * (`friend_links.user_id = viewer`). Fetches one row past the page to know a next exists.
 */
export function requestHistoryQuery(viewerId: string, direction: HistoryDirection, cursor: HistoryCursor | null, limit = HISTORY_PAGE, only: string | null = null): SQL {
  const asked = direction === "asked";
  // An ask is started by its asker, an offer by its holder: the starter and the other side follow `initiated_by`, not the column.
  const starter = sql`(case when hsr.initiated_by = 'asker' then hsr.asker_user_id else hsr.holder_user_id end)`;
  const nonStarter = sql`(case when hsr.initiated_by = 'asker' then hsr.holder_user_id else hsr.asker_user_id end)`;
  const mine = asked ? starter : nonStarter;
  const theirs = asked ? nonStarter : starter;
  // The same test written on the plain columns, so the viewer's id is a bare column equality the planner can use (`spare_requests_asker_idx` on (asker, created_at); the holder side has only (holder, status), a pre-existing shape).
  const mineIsViewer = asked
    ? sql`((hsr.initiated_by = 'asker' and hsr.asker_user_id = ${viewerId}) or (hsr.initiated_by = 'holder' and hsr.holder_user_id = ${viewerId}))`
    : sql`((hsr.initiated_by = 'asker' and hsr.holder_user_id = ${viewerId}) or (hsr.initiated_by = 'holder' and hsr.asker_user_id = ${viewerId}))`;
  const notWithdrawn = asked ? sql`` : sql` and hsr.status <> 'withdrawn'`;
  const after = cursor && validCursor(cursor) ? sql` and (hsr.created_at, hsr.id) < (${cursor.createdAt}::timestamptz, ${cursor.id}::uuid)` : sql``;
  const one = only === null ? sql`` : sql` and hsr.id = ${only}::uuid`;
  return sql`select hsr.id, hsr.oracle_id, hsr.status, hsr.created_at, hsr.answered_at, hsr.withdrawn_at, to_char(hsr.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_at, hsr.copies, (hsr.initiated_by = 'holder') as offer,
      hsp.public_id::text as public_id, hsp.display_name, hc.name as card_name, hc.image_uri as card_image, hdk.name as deck_name,
      hcc.oracle_id as commander_oracle_id, hcc.name as commander_name, coalesce(hfp.art_crop_uri, hcc.art_crop_uri) as commander_art
    from ${spareRequests} hsr
    join ${friendLinks} hfl on hfl.user_id = ${mine} and hfl.friend_user_id = ${theirs}
    join ${socialProfiles} hsp on hsp.user_id = ${theirs}
    join ${cards} hc on hc.oracle_id = hsr.oracle_id
    left join ${decks} hdk on hdk.id = hsr.deck_id and hdk.user_id = hsr.asker_user_id and hsr.initiated_by = 'asker'
    left join ${cards} hcc on hcc.oracle_id = hsp.commander_oracle_id
    left join ${printings} hfp on hfp.scryfall_id = hsp.commander_printing_id and hfp.oracle_id = hsp.commander_oracle_id
    where ${mineIsViewer}${notWithdrawn}${after}${one}
    order by hsr.created_at desc, hsr.id desc
    limit ${limit + 1}`;
}

/** How many requests and offers the history would show the viewer (a withdrawn row never shows on the non-starter's side: the holder of an ask, the wanter of an offer) that name someone who is not a friend now. A count: no names are read (G3). */
export function hiddenHistoryCountQuery(viewerId: string): SQL {
  return sql`select count(*)::int as n from ${spareRequests} hcr
    where (hcr.asker_user_id = ${viewerId} or hcr.holder_user_id = ${viewerId})
      and not (hcr.status = 'withdrawn' and (case when hcr.initiated_by = 'asker' then hcr.holder_user_id else hcr.asker_user_id end) = ${viewerId})
      and not exists (
        select 1 from ${friendLinks} hcl
        where hcl.user_id = ${viewerId}
          and hcl.friend_user_id = case when hcr.asker_user_id = ${viewerId} then hcr.holder_user_id else hcr.asker_user_id end)`;
}

/** When the request ended, by its state (README call 4: the kicker's date). */
export function endedAtOf(state: RequestState, r: { createdAt: Date; answeredAt: Date | null; withdrawnAt: Date | null }): Date | null {
  switch (state) {
    case "yes":
    case "no":
      return r.answeredAt;
    case "expired":
      return expiresAt(r.createdAt);
    case "withdrawn":
      return r.withdrawnAt;
    default:
      return r.createdAt;
  }
}

function faceOf(r: Pick<Row, "commander_oracle_id" | "commander_name" | "commander_art">): ProfileCommander | null {
  if (r.commander_oracle_id === null || r.commander_name === null) return null;
  return { oracleId: r.commander_oracle_id, name: r.commander_name, artCropUri: r.commander_art };
}

function entryOf(r: Row, now: Date): HistoryEntry {
  const createdAt = new Date(r.created_at);
  const answeredAt = r.answered_at === null ? null : new Date(r.answered_at);
  const withdrawnAt = r.withdrawn_at === null ? null : new Date(r.withdrawn_at);
  const state = requestState({ status: r.status, createdAt }, now);
  return {
    id: r.id, oracleId: r.oracle_id, card: { name: r.card_name, imageUri: r.card_image }, copies: Number(r.copies),
    deckName: r.deck_name, other: { publicId: r.public_id, displayName: named(r.display_name), commander: faceOf(r) },
    state, createdAt, endedAt: endedAtOf(state, { createdAt, answeredAt, withdrawnAt }), offer: r.offer === true,
  };
}

export async function loadRequestHistory(
  viewerId: string, direction: HistoryDirection, cursor: HistoryCursor | null = null, now = new Date(), q: Executor = db,
): Promise<HistoryPage> {
  const rows = (await q.execute<Row>(requestHistoryQuery(viewerId, direction, cursor))).rows as Row[];
  const page = rows.slice(0, HISTORY_PAGE);
  const entries = page.map((r) => entryOf(r, now));
  const last = page[page.length - 1];
  const next = rows.length > HISTORY_PAGE && last ? { createdAt: last.cursor_at, id: last.id } : null;
  return { entries, next };
}

export async function hiddenHistoryCount(viewerId: string, q: Executor = db): Promise<number> {
  const rows = (await q.execute<{ n: number }>(hiddenHistoryCountQuery(viewerId))).rows as { n: number }[];
  return Number(rows[0]?.n ?? 0);
}

/** Whether the viewer has any request to show on `/friends/requests` (either side), for the Requests box's foot link. One row each, the same grant join. */
export async function hasRequestHistory(viewerId: string, q: Executor = db): Promise<boolean> {
  const [asked, received] = await Promise.all([
    q.execute(requestHistoryQuery(viewerId, "asked", null, 1)),
    q.execute(requestHistoryQuery(viewerId, "received", null, 1)),
  ]);
  return asked.rows.length > 0 || received.rows.length > 0;
}

/**
 * The offer an OFFERER's answer item on Home names (`item:<feed id>`): the reader's own stored answer item
 * (`answerOffer`'s `recordFeedItem`, marked `offer`), whose `dedupe_key` is the offer it answers, joined to that offer as
 * the reader's own (`initiated_by = 'holder'`, the holder the reader). Apart for a test.
 */
export function offerAnswerIdQuery(userId: string, feedItemId: string): SQL {
  return sql`select aor.id from ${feedItems} ofi
    join ${spareRequests} aor on aor.id::text = ofi.dedupe_key and aor.holder_user_id = ofi.user_id and aor.initiated_by = 'holder'
    where ofi.user_id = ${userId} and ofi.id = ${feedItemId}::uuid and ofi.kind = 'spare-request'
      and ofi.data ->> 'offer' = 'true' and ofi.data ->> 'answer' is not null and aor.status in ('yes', 'no')`;
}

/**
 * The one request-history row an offerer's answer item opens over Home (You have it R2): read through the same query as
 * `/friends/requests` (the live friendship joined in the statement), so the sheet and the list say the same thing. Null
 * when the key names no answer to the reader's own offer, or the friend is gone.
 */
export async function loadOfferAnswer(userId: string, key: string, now = new Date(), q: Executor = db): Promise<HistoryEntry | null> {
  const target = typeof key === "string" ? parseDismissKey(key) : null;
  if (target?.kind !== "item") return null;
  const id = (await q.execute<{ id: string }>(offerAnswerIdQuery(userId, target.id))).rows[0]?.id;
  if (!id) return null;
  const row = (await q.execute<Row>(requestHistoryQuery(userId, "asked", null, 1, id))).rows[0] as Row | undefined;
  const entry = row ? entryOf(row, now) : null;
  // The sheet draws an answer only: whatever the history's state words say, a row that is not yes or no opens nothing.
  return entry && (entry.state === "yes" || entry.state === "no") ? entry : null;
}

// ---- Trades tab (trade confirm C11): every trade between the viewer and a current friend, cleared, folded or not -----------------------

export type TradeHistoryEntry = {
  id: string;
  status: TradeStatus;
  other: OtherSide;
  /** The card names each side gives, by whose spare they are: what the friend gives the viewer, what the viewer gives. */
  theirs: string[];
  yours: string[];
  createdAt: Date;
  /** Whether the viewer wrote their side into their collection. */
  confirmed: boolean;
};
export type TradeHistoryPage = { entries: TradeHistoryEntry[]; next: HistoryCursor | null };

type TradeRow = {
  id: string; status: TradeStatus; created_at: Date | string; cursor_at: string; role: "proposer" | "recipient"; confirmed: boolean;
  public_id: string; display_name: string; commander_oracle_id: string | null; commander_name: string | null; commander_art: string | null;
  cards: string | { side: string; name: string }[];
};

/**
 * One page of the viewer's trades, newest first. The viewer's own party row and friendship row are joined in the same
 * statement, so a trade whose other side is no longer a friend is not read; the ✕ columns are not consulted (cleared
 * and folded trades stay), and there is no correlated subquery on a single table: the cards aggregate is a lateral
 * subquery over `trade_cards` aliased and qualified against the trade.
 */
export function tradeHistoryQuery(viewerId: string, cursor: HistoryCursor | null, limit = HISTORY_PAGE): SQL {
  const after = cursor && validCursor(cursor) ? sql` and (htr.created_at, htr.id) < (${cursor.createdAt}::timestamptz, ${cursor.id}::uuid)` : sql``;
  return sql`select htr.id, htr.status, htr.created_at,
      to_char(htr.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_at,
      (case when htr.proposer_user_id = ${viewerId} then 'proposer' else 'recipient' end) as role,
      ((case when htr.proposer_user_id = ${viewerId} then htr.proposer_confirmed_at else htr.recipient_confirmed_at end) is not null) as confirmed,
      hsp.public_id::text as public_id, hsp.display_name, hcc.oracle_id as commander_oracle_id, hcc.name as commander_name,
      coalesce(hfp.art_crop_uri, hcc.art_crop_uri) as commander_art, hcd.cards
    from ${trades} htr
    join ${friendLinks} hfl on hfl.user_id = ${viewerId}
      and hfl.friend_user_id = (case when htr.proposer_user_id = ${viewerId} then htr.recipient_user_id else htr.proposer_user_id end)
    join ${socialProfiles} hsp on hsp.user_id = hfl.friend_user_id
    left join ${cards} hcc on hcc.oracle_id = hsp.commander_oracle_id
    left join ${printings} hfp on hfp.scryfall_id = hsp.commander_printing_id and hfp.oracle_id = hsp.commander_oracle_id
    left join lateral (
      select coalesce(json_agg(json_build_object('side', htc.side, 'name', hc.name) order by hc.name, htc.oracle_id), '[]'::json) as cards
      from ${tradeCards} htc join ${cards} hc on hc.oracle_id = htc.oracle_id
      where htc.trade_id = htr.id and htc.round = htr.round
    ) hcd on true
    where (htr.proposer_user_id = ${viewerId} or htr.recipient_user_id = ${viewerId})${after}
    order by htr.created_at desc, htr.id desc
    limit ${limit + 1}`;
}

export async function loadTradeHistory(
  viewerId: string, cursor: HistoryCursor | null = null, now = new Date(), q: Executor = db,
): Promise<TradeHistoryPage> {
  const rows = (await q.execute<TradeRow>(tradeHistoryQuery(viewerId, cursor))).rows as TradeRow[];
  const page = rows.slice(0, HISTORY_PAGE);
  const entries = page.map((r): TradeHistoryEntry => {
    const createdAt = new Date(r.created_at);
    const cs = (typeof r.cards === "string" ? JSON.parse(r.cards) : r.cards) as { side: string; name: string }[];
    return {
      id: r.id, status: tradeStatus({ status: r.status, createdAt }, now),
      other: { publicId: r.public_id, displayName: named(r.display_name), commander: faceOf(r) },
      theirs: cs.filter((c) => c.side !== r.role).map((c) => c.name), yours: cs.filter((c) => c.side === r.role).map((c) => c.name),
      createdAt, confirmed: r.confirmed === true,
    };
  });
  const last = page[page.length - 1];
  return { entries, next: rows.length > HISTORY_PAGE && last ? { createdAt: last.cursor_at, id: last.id } : null };
}
