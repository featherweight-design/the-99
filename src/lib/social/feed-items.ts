/**
 * The feed's STORED items as the viewer may see them (menu and Home, G1; plan `2026-10-22-menu-home.md`, "The feed
 * model"). It lives here because a stored item can name a friend (`feed_items.friend_user_id`), and every read that
 * reaches another account joins the live grant on the viewer in the same statement (`check:social-reads`).
 *
 * The persisted row never proves the friendship. Each read re-checks it:
 * - a TRADE MATCH ("Colin has a spare") stands only while Colin's spares are still shared with the viewer: the
 *   `spares.ts` grant (the friendship, and Colin sharing spares with the viewer directly or with a pod Colin is
 *   still in and the viewer is in too);
 * - any other item naming a friend stands only while the two are still friends.
 * - and a trade match stands only while Colin has NOT kept that card back (`spare_keep`, his `friend_user_id` and the
 *   row's `oracle_id`). Keeping a card back is his withdrawal of the offer, so it retracts the match. A later change
 *   to his threshold or to how many spare copies he holds does NOT: the row is a dated notice, like a price drop that
 *   later rises again (lead's ruling, PR #2184 review round 1).
 * - and a trade match stands only while the viewer still WANTS the card (`unionLines`: collected, or taken off the
 *   wishlist, drops it) and Colin still has a copy to give: not every spare he had when it was last noticed (`data.spare`,
 *   `trade-match.ts`) is promised in a Yes or an accepted trade. So the match names the cards the viewer can still get, as
 *   the friend's own page does. An item from before `data.spare` skips that last test until the next notice writes it.
 * - a SPARE REQUEST ("Ann wants your spare") stands only while its ask (`spare_requests`, by the request id the writer
 *   used as the dedupe key) is still open and unexpired: answering it, or fourteen days passing, drops it with no write.
 *   An ANSWER to the reader's own ask ("Colin can spare Jace", `answerOf`) stands while that ask still holds the answer
 *   it reports and the asker has not cleared it from Your requests (where its press leads), and the holder is still a friend.
 * - a TRADE item ("Ann offers a trade", friend trades PR 2) stands per event, by the trade id in `data.trade`, the reader a
 *   party: an `offer` or `counter` while the trade is still open, unexpired, on that round and offered by the other
 *   person; an `accept` while the trade is accepted or traded; a `decline` while it is declined (its 14 days are the
 *   feed window itself). A withdrawn, rescinded, expired or answered offer drops with no write.
 * An unfriend, a pod left, a share turned off or a card kept back drops the row from the feed and from both badges at once, with no
 * write. What comes back names the friend by `social_profiles.public_id` and display name, never a Clerk id.
 *
 * A fragment, not a query: `lib/feed/read.ts` unions it with the catalog kinds, so the feed, Home's count and the
 * Friends count are each one statement.
 */
import { sql, type SQL } from "drizzle-orm";
import { feedDismissals, feedItems, friendLinks, friendSpareShares, socialProfiles, spareKeep, spareRequests, spareShareAsks, trades, userPrefs } from "../../db/schema";
import { committedCopiesSql, spareGrantSql } from "./spares";
import { openFloor } from "./spare-request-rules";
import { tradeOpenFloor } from "./trade-rules";
import { kindEnabledAt } from "../feed/kind-gate";
import { handSide, ownerSyncedSide, unionLines } from "../wishlist/lines";
import type { StoredKind } from "../feed/kinds";
import type { ThirdPartyName } from "../person-name/brand";
import { named } from "../person-name/mint";

/** The friend a feed row names, as the feed draws it: the public id and the name, the name branded (PersonName PR D). */
export type FeedFriend = { publicId: string; displayName: ThirdPartyName };

/** A feed row's friend columns as a `FeedFriend`, or null for an item that names nobody. The one place a feed name is minted. */
export function feedFriend(publicId: string | null, displayName: string | null): FeedFriend | null {
  return publicId ? { publicId, displayName: named(displayName ?? "") } : null;
}

/**
 * The conditions that make a stored item STAND, on `fi` (the item), `sp` (the friend's profile) and the grant tables: a
 * spare request while its ask is open and unexpired, an item naming a friend while the friendship (and, for a trade
 * match, the shared spares) still holds, a spare-share ask while it is the pair's current ask (`data.ask`) and is open
 * with the asker not yet able to see the spares (a pod share answers it too), or was answered with a share that still stands, a spare-share granted while that share stands, and the reader has
 * not dismissed it (✕, `feed_dismissals`). Shared by the
 * feed's branch and the push resolver, so a push is made only for what Home would still show.
 *
 * A PRICE DROP stands only while it was written in the reader's store (store preference, design #3200): its
 * `data.store`, or Mana Pool for an item older than the field, against the reader's choice while `storeOn` (every
 * reader's read since `STORE_PREFERENCE_ENABLED` was retired, 2026-12-21) and Mana Pool when a caller leaves it off. A drop told in TCGplayer's figures is
 * not shown, nor pushed, beside Card Kingdom's prices.
 */
function standing(viewerId: string, now: Date, storeOn: boolean): SQL {
  return sql`
      and (fi.kind <> 'price-drop' or coalesce(fi.data ->> 'store', 'manapool') = ${readerStoreSql(viewerId, storeOn)})
      and not exists (select 1 from ${feedDismissals} ffd where ffd.user_id = fi.user_id and ffd.key = 'item:' || fi.id::text)
      and (fi.kind <> 'spare-request' or exists (
        select 1 from ${spareRequests} fsr
        where fsr.id = (case when fi.kind = 'spare-request' then fi.dedupe_key::uuid end)
          and fsr.initiated_by = (case when fi.data ->> 'offer' is not null then 'holder' else 'asker' end)
          and (case when fi.data ->> 'answer' is not null
            then fsr.status = fi.data ->> 'answer'
              and (case when fi.data ->> 'offer' is not null then fsr.holder_user_id else fsr.asker_user_id end) = fi.user_id
              and (fi.data ->> 'offer' is not null or fsr.asker_cleared_at is null)
            else fsr.status = 'open'
              and (case when fi.data ->> 'offer' is not null then fsr.asker_user_id else fsr.holder_user_id end) = fi.user_id
              and fsr.created_at > ${openFloor(now).toISOString()}::timestamptz end)))
      and (fi.kind <> 'trade' or exists (
        select 1 from ${trades} ft
        where ft.id::text = fi.data ->> 'trade'
          and (ft.proposer_user_id = fi.user_id or ft.recipient_user_id = fi.user_id)
          and fi.friend_user_id = (case when ft.proposer_user_id = fi.user_id then ft.recipient_user_id else ft.proposer_user_id end)
          and (case when fi.data ->> 'event' in ('offer', 'counter')
            then ft.status = 'open' and ft.round::text = fi.data ->> 'round' and ft.offered_by_user_id <> fi.user_id
              and ft.created_at > ${tradeOpenFloor(now).toISOString()}::timestamptz
            when fi.data ->> 'event' = 'accept' then ft.status in ('accepted', 'traded')
            when fi.data ->> 'event' = 'decline' then ft.status = 'declined'
            else false end)))
      and (fi.kind <> 'spare-share' or (case
        when fi.data ->> 'event' = 'ask' then exists (
          select 1 from ${spareShareAsks} fsa
          where fsa.asker_user_id = fi.friend_user_id and fsa.sharer_user_id = fi.user_id
            and fsa.ask_id::text = fi.data ->> 'ask'
            and ((fsa.closed_at is null and not ${spareGrantSql(sql`fi.friend_user_id`, sql`fi.user_id`)}) or exists (
              select 1 from ${friendSpareShares} fss where fss.user_id = fi.user_id and fss.friend_user_id = fi.friend_user_id)))
        when fi.data ->> 'event' = 'granted' then exists (
          select 1 from ${friendSpareShares} fss where fss.user_id = fi.friend_user_id and fss.friend_user_id = fi.user_id)
        else false end))
      and (fi.friend_user_id is null or (sp.public_id is not null and (
        (fi.kind = 'trade-match' and exists (
          select 1 from ${friendLinks} gl
          where gl.user_id = fi.user_id and gl.friend_user_id = fi.friend_user_id
            and ${spareGrantSql(sql`gl.user_id`, sql`gl.friend_user_id`)})
          and not exists (
            select 1 from ${spareKeep} sk
            where sk.user_id = fi.friend_user_id and sk.oracle_id = fi.oracle_id)
          and exists (
            select 1 from (${unionLines(handSide(sql`select fi.user_id`, sql`fi.oracle_id`), ownerSyncedSide(sql`select fi.user_id`, sql`fi.oracle_id`))}) fwl)
          and (fi.data ->> 'spare' is null
            or (fi.data ->> 'spare')::int > ${committedCopiesSql(sql`fi.user_id`, sql`fi.friend_user_id`, sql`fi.oracle_id`)}))
        or (fi.kind <> 'trade-match' and exists (
          select 1 from ${friendLinks} gl
          where gl.user_id = fi.user_id and gl.friend_user_id = fi.friend_user_id)))))`;
}

/** The reader's store as SQL: their `preferred_store` while `storeOn`, else Mana Pool. Keyed on the viewer, not the row,
    so Postgres reads it once per statement (an InitPlan), not once per item. */
function readerStoreSql(viewerId: string, storeOn: boolean): SQL {
  return storeOn
    ? sql`coalesce((select sup.preferred_store from ${userPrefs} sup where sup.user_id = ${viewerId}), 'manapool')`
    : sql`'manapool'`;
}

/**
 * True for a feed row (`key`, the union's `item:<id>`) that ANSWERS the reader's own spare request the reader has
 * opened one by one since it landed (`asker_seen_at`, the answer sheet over Home): it reads seen whatever the cursor
 * says, as the Friends badge's `unseenAnswers` does. Every other row is false. On the feed union's alias.
 */
export function answerOpened(viewerId: string, key: SQL): SQL {
  return sql`exists (select 1 from ${feedItems} ofi
    join ${spareRequests} osr on osr.id::text = ofi.dedupe_key and osr.asker_user_id = ofi.user_id and osr.initiated_by = 'asker'
    where 'item:' || ofi.id::text = ${key} and ofi.user_id = ${viewerId} and ofi.kind = 'spare-request'
      and ofi.data ->> 'answer' is not null
      and osr.asker_seen_at is not null and osr.asker_seen_at >= osr.answered_at)`;
}

/**
 * The stored branch of the feed union, for `viewerId`, of `kinds` (non-empty; already the kinds available to the
 * reader). Each row is newer than its kind's own `enabledAt` (`kindEnabledAt`: its `user_prefs.feed_kinds` stamp, or
 * always for a default-on kind the reader has not declined), so a kind turned off and on again never brings back what
 * it held before; a kind that is off has no `enabledAt` and reads nothing. The prefs row is LEFT JOINED: a reader
 * with none still reads a default-on kind (G4).
 *
 * Columns, in the union's order: kind, key, created_at, code, name, file_name, oracle_id, variant_id,
 * friend_public_id, friend_name, data. Every column is written out by alias (AGENTS.md, alias and qualify), and typed
 * as the catalog branches type it: `public_id` is a uuid and the union's other branches give `null::text`, which
 * Postgres refuses to match ("UNION types text and uuid cannot be matched"), so it is cast to text.
 */
export function storedFeedBranch(viewerId: string, kinds: readonly StoredKind[], now: Date, storeOn = false): SQL {
  return sql`select fi.kind as kind, 'item:' || fi.id::text as key, fi.created_at as created_at,
      null::text as code, null::text as name, null::text as file_name,
      fi.oracle_id as oracle_id, fi.variant_id as variant_id,
      sp.public_id::text as friend_public_id, sp.display_name as friend_name, fi.data as data
    from ${feedItems} fi
    left join ${userPrefs} fup on fup.user_id = fi.user_id
    left join ${socialProfiles} sp on sp.user_id = fi.friend_user_id
    where fi.user_id = ${viewerId}
      and fi.kind = any(${sql.param([...kinds])}::text[])
      and fi.created_at > ${kindEnabledAt(sql`fup`, sql`fi.kind`)}
      ${standing(viewerId, now, storeOn)}`;
}

/**
 * Stored items by their opaque feed keys (`item:<id>`, the outbox's own `item_key` and Home's own key), for one reader,
 * regardless of the reader's FEED toggles (push can be on with the feed kind off) but only while each item still STANDS
 * (`standing`). Never by a writer's dedupe key: a trade match's names another account. Columns match the union's, with
 * `unseen` false: the push never reads the cursor.
 */
export function storedItemsByKeyQuery(
  viewerId: string, refs: readonly { kind: StoredKind; key: string }[], now: Date, storeOn = false,
): SQL | null {
  if (refs.length === 0) return null;
  const pairs = sql.join(refs.map((r) => sql`(${r.kind}::text, ${r.key}::text)`), sql`, `);
  return sql`select fi.kind as kind, 'item:' || fi.id::text as key, fi.created_at as created_at,
      null::text as code, null::text as name, null::text as file_name,
      fi.oracle_id as oracle_id, fi.variant_id as variant_id,
      sp.public_id::text as friend_public_id, sp.display_name as friend_name, fi.data as data,
      false as unseen
    from ${feedItems} fi
    left join ${socialProfiles} sp on sp.user_id = fi.friend_user_id
    where fi.user_id = ${viewerId}
      and (fi.kind, 'item:' || fi.id::text) in (${pairs})
      ${standing(viewerId, now, storeOn)}`;
}
