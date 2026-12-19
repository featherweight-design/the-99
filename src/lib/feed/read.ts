/**
 * The news feed as one reader sees it (menu and Home, G1; plan `2026-10-22-menu-home.md`, "The feed model"). Read
 * PER REQUEST, never inside a cached payload: Home calls it outside `cachePageForUser` (PR 6 registers it in
 * `check:list-cache`'s `PER_REQUEST_READS` when it does).
 *
 * One union, three branches, each only for a kind that is AVAILABLE to the reader (`availableFeedKinds`) and newer
 * than that kind's own `enabledAt` in `user_prefs.feed_kinds` (a kind that is off has none, so it reads nothing, and
 * turning one on never backfills):
 * - New set: a `catalog_first_seen` set stamp that is not the BASELINE, of a release type (`RELEASE_SET_TYPES`),
 *   not digital, released by today. Its moment is the later of the stamp and the release day: a set the catalog
 *   showed before it released is news when it is out, and that same moment is what the kind's `enabledAt` is
  compared with (a reader who opts in while a set is upcoming still hears of its release).
 * - New precon: the same for a `precons` row (the stamp's key is its `file_name`), released by today, no twin. A
 *   precon is listed by MTGJSON only at release, so this is the released one; announced sets stay on /decks/precons.
 * - Wizards' announcements (Secret Lair, Commander decklists, Wizards news): a `wizards_announcements` post of that
 *   kind that is not the BASELINE, at its `first_seen_at`, keyed `post:<contentful id>`.
 * - The stored kinds, from the stored items, with the live friend grant re-joined (`lib/social/feed-items.ts`).
 *
 * Every item is inside the window (`FEED_WINDOW_DAYS`; a release inside its own `RELEASE_FEED_DAYS`) and at or before `now`. Unseen is created after the cursor:
 * `feed_seen_at` for Home, `friends_seen_at` for the Friends badge (trade matches only). Null is never seen.
 */
import { sql, type SQL } from "drizzle-orm";

import { db } from "../../db";
import { cards, catalogFirstSeen, feedDismissals, lorePieces, precons, printings, sets, userPrefs, wizardsAnnouncementDecklists, wizardsAnnouncements } from "../../db/schema";
import { LORE_ARCS, arcById } from "../lore/arcs";
import { RELEASES, RELEASE_FEED_DAYS, releaseMoment, type ReleaseRecord } from "../releases/records";
import { RELEASE_SET_TYPES } from "../catalog/index-due";
import { answerOpened, feedFriend, storedFeedBranch, type FeedFriend } from "../social/feed-items";
import { storePreferenceEnabled } from "../stores/flag";
import { unseenAnswersCount } from "../social/spare-requests";
import { answerOf, isOfferItem, type Answer } from "../social/spare-request-rules";
import { availableFeedKinds } from "./flag";
import type { DropSale } from "./drop-lines";
import { kindEnabledAt } from "./kind-gate";
import { rollCountKey, rollZoneSql } from "./rollup";
import { captureServerError } from "../sentry/capture";
import { saleJson } from "./sale-json";
import { CATALOG_KINDS, feedOrder, isAnnouncementKind, isStoredKind, windowFloor, type AnnouncementFeedKind, type CatalogKind, type FeedKind, type StoredKind } from "./kinds";

type Executor = Pick<typeof db, "execute">;

/** Today as a `date` column compares it: a UTC calendar day. */
const utcDay = (now: Date) => now.toISOString().slice(0, 10);

/** Which cursor an unseen test reads. */
export type FeedCursor = "feed_seen_at" | "friends_seen_at";

/**
 * What a catalog branch is filtered by, beyond the arrival rules every reader shares: `moment` is the item's time (the
 * later of the stamp and the release day), `prefs` the reader's `user_prefs` row (LEFT joined: a reader with no row
 * reads every column null, so the gate decides), `id` the set's code, the precon's file name, the post's Contentful id or the lore piece's slug.
 */
export type CatalogGate = (at: { moment: SQL; prefs: SQL; id: SQL }) => SQL;

/**
 * The feed's gate: newer than the kind's `enabledAt` (`kindEnabledAt`): its stamp in `user_prefs.feed_kinds`, or always
 * for a default-on kind the reader never declined, so Wizards' announcements reach a reader who never chose (and one
 * with no prefs row at all). A kind that is neither stamped nor default on reads nothing.
 */
const feedGate = (kind: CatalogKind): CatalogGate => ({ moment, prefs }) => sql`${moment} > ${kindEnabledAt(prefs, sql`${kind}::text`)}`;

/**
 * One catalog kind's branch: its arrivals (`catalog_first_seen`, not the baseline, released by today; a set of a release
 * type and not digital, a precon with no twin), under `gate`. The feed's columns. Shared by the feed and by push
 * (`lib/push/catalog.ts`), so a push names exactly what Home lists.
 */
export function catalogBranch(kind: CatalogKind, viewerId: string, now: Date, gate: CatalogGate, hide: CatalogHide | null = null): SQL {
  if (isAnnouncementKind(kind)) return announcementBranch(kind, viewerId, gate);
  if (kind === "lore") return loreBranch(viewerId, now, gate);
  if (kind === "release") return releaseBranch(viewerId, now, gate);
  const today = utcDay(now);
  // A set a release reads (Set release C3): where THIS reader gets the release's item (their Releases kind on at its
  // moment, the item not dismissed), it stands for its sets and decks. Anyone else keeps New sets / New precons for them.
  const hidden = (col: SQL, prefs: SQL) => {
    if (!hide || hide.releases.length === 0) return sql``;
    const covers = sql.join(hide.releases.map((r) => sql`(${col} = any(${sql.param([...r.codes])}::text[])
      and ${hide.on(prefs, sql`${releaseMoment(r).toISOString()}::timestamptz`)}
      and not exists (select 1 from ${feedDismissals} hfd where hfd.user_id = ${viewerId} and hfd.key = ${`release:${r.code}`}))`), sql` or `);
    return sql`and not (${covers})`;
  };
  if (kind === "new-set") {
    const moment = sql`greatest(sf.first_seen_at at time zone 'UTC', s.released_at::timestamp at time zone 'UTC')`;
    return sql`select 'new-set'::text as kind, 'set:' || s.code as key,
        ${moment} as created_at,
        s.code as code, s.name as name, null::text as file_name,
        null::uuid as oracle_id, null::text as variant_id, null::text as friend_public_id, null::text as friend_name,
        '{}'::jsonb as data
      from ${sets} s
      join ${catalogFirstSeen} sf on sf.kind = 'set' and sf.key = s.code
      left join ${userPrefs} sup on sup.user_id = ${viewerId}
      where sf.baseline = false and s.digital = false
        and s.set_type = any(${sql.param([...RELEASE_SET_TYPES])}::text[])
        and s.released_at <= ${today}::date
        ${hidden(sql`s.code`, sql`sup`)}
        and not exists (select 1 from ${feedDismissals} sfd where sfd.user_id = ${viewerId} and sfd.key = 'set:' || s.code)
        and ${gate({ moment, prefs: sql`sup`, id: sql`s.code` })}`;
  }
  const moment = sql`greatest(pf.first_seen_at at time zone 'UTC', p.release_date::timestamp at time zone 'UTC')`;
  return sql`select 'new-precon'::text as kind, 'precon:' || p.file_name as key,
      ${moment} as created_at,
      lower(p.set_code) as code, p.name as name, p.file_name as file_name,
      null::uuid as oracle_id, null::text as variant_id, null::text as friend_public_id, null::text as friend_name,
      '{}'::jsonb as data
    from ${precons} p
    join ${catalogFirstSeen} pf on pf.kind = 'precon' and pf.key = p.file_name
    left join ${userPrefs} pup on pup.user_id = ${viewerId}
    where pf.baseline = false and p.twin_of is null
      and p.release_date <= ${today}::date
      ${hidden(sql`lower(p.set_code)`, sql`pup`)}
      and not exists (select 1 from ${feedDismissals} pfd where pfd.user_id = ${viewerId} and pfd.key = 'precon:' || p.file_name)
      and ${gate({ moment, prefs: sql`pup`, id: sql`p.file_name` })}`;
}

/**
 * Card of the week (Lore handoff H1–H3): each piece that is out, at the instant it went out (`publish_at`, Mondays 8 AM
 * Central). Out is read here, at read time (`isOut`, `lib/lore/schedule.ts`): nothing is written when a Monday comes.
 * `data` carries what the row draws (title, hook, writer, the card and its art, the arc and week), so Home needs no lookup.
 */
/**
 * How long a piece stays on Home: two Mondays. Older pieces live on `/lore`; this keeps a switch turned on after weeks
 * of scheduled pieces (or a returning reader) from filling Home with a back catalogue.
 */
export const LORE_FEED_DAYS = 14;

function loreBranch(viewerId: string, now: Date, gate: CatalogGate): SQL {
  const moment = sql`lp.publish_at`;
  const since = new Date(now.getTime() - LORE_FEED_DAYS * 24 * 60 * 60 * 1000);
  // Only pieces of an arc the page can draw: a piece whose arc left `arcs.ts` 404s on `/lore/<slug>`.
  const arcs = LORE_ARCS.map((a) => a.id);
  return sql`select 'lore'::text as kind, 'lore:' || lp.slug as key,
      ${moment} as created_at,
      null::text as code, lp.title as name, null::text as file_name,
      null::uuid as oracle_id, null::text as variant_id, null::text as friend_public_id, null::text as friend_name,
      jsonb_build_object('title', lp.title, 'hook', lp.hook, 'writer', lp.writer, 'slug', lp.slug, 'arc', lp.arc_id, 'week', lp.week,
        'card', lc.name, 'oracle', lc.oracle_id, 'image', lpr.image_uri, 'art', lpr.art_crop_uri) as data
    from ${lorePieces} lp
    left join ${printings} lpr on lpr.scryfall_id = lp.scryfall_id
    left join ${cards} lc on lc.oracle_id = lpr.oracle_id
    left join ${userPrefs} lup on lup.user_id = ${viewerId}
    where lp.state = 'scheduled' and lp.slug is not null and lp.publish_at <= ${now}
      and lp.publish_at > ${since} and lp.arc_id = any(${sql.param(arcs)}::text[])
      and not exists (select 1 from ${feedDismissals} lfd where lfd.user_id = ${viewerId} and lfd.key = 'lore:' || lp.slug)
      and ${gate({ moment, prefs: sql`lup`, id: sql`lp.slug` })}`;
}

/**
 * Set release (handoff R9, readiness C1–C2): one item per release in `lib/releases/records.ts`, from its street date at
 * 07:00 UTC for `RELEASE_FEED_DAYS`. Read from the records at read time: nothing is written when a release comes out.
 * `data` carries what the card draws (the hero's three printings, the Commander decks' count), so Home needs no lookup.
 */
function releaseBranch(viewerId: string, now: Date, gate: CatalogGate): SQL {
  const since = new Date(now.getTime() - RELEASE_FEED_DAYS * 24 * 60 * 60 * 1000);
  const live = RELEASES.filter((r) => { const at = releaseMoment(r); return at <= now && at > since; });
  if (live.length === 0) {
    // No release in its window: a branch with the feed's columns and no rows, so the union keeps its shape.
    return sql`select 'release'::text as kind, null::text as key, null::timestamptz as created_at, null::text as code,
        null::text as name, null::text as file_name, null::uuid as oracle_id, null::text as variant_id,
        null::text as friend_public_id, null::text as friend_name, null::jsonb as data where false`;
  }
  const rows = sql.join(live.map((r) => sql`(${r.code}::text, ${r.name}::text, ${releaseMoment(r).toISOString()}::timestamptz,
      ${sql.param([...r.codes])}::text[], ${r.hero.headliner.set}::text, ${r.hero.headliner.number}::text,
      ${r.hero.sides[0].set}::text, ${r.hero.sides[0].number}::text, ${r.hero.sides[1].set}::text, ${r.hero.sides[1].number}::text,
      ${r.storyArt?.set ?? null}::text, ${r.storyArt?.number ?? null}::text)`), sql`, `);
  const card = (alias: string) => sql.raw(`jsonb_build_object('oracle', ${alias}c.oracle_id, 'name', ${alias}c.name, 'image', ${alias}p.image_uri, 'art', ${alias}p.art_crop_uri, 'identity', ${alias}c.color_identity)`);
  const join = (alias: string, set: string, num: string) => sql.raw(`left join printings ${alias}p on ${alias}p.set_code = r.${set} and ${alias}p.collector_number = r.${num}
    left join cards ${alias}c on ${alias}c.oracle_id = ${alias}p.oracle_id`);
  return sql`select 'release'::text as kind, 'release:' || r.code as key,
      r.at as created_at,
      r.code as code, r.name as name, null::text as file_name,
      null::uuid as oracle_id, null::text as variant_id, null::text as friend_public_id, null::text as friend_name,
      jsonb_build_object('decks', (select count(*)::int from ${precons} rp where lower(rp.set_code) = any(r.codes) and rp.twin_of is null),
        'cards', jsonb_build_array(${card("a")}, ${card("h")}, ${card("b")}),
        'storyArt', coalesce(sp.art_crop_uri, sc.art_crop_uri)) as data
    from (values ${rows}) as r(code, name, at, codes, hl_set, hl_num, a_set, a_num, b_set, b_num, st_set, st_num)
    ${join("h", "hl_set", "hl_num")}
    ${join("a", "a_set", "a_num")}
    ${join("b", "b_set", "b_num")}
    left join printings sp on sp.set_code = r.st_set and sp.collector_number = r.st_num
    left join cards sc on sc.oracle_id = sp.oracle_id
    left join ${userPrefs} rup on rup.user_id = ${viewerId}
    where not exists (select 1 from ${feedDismissals} rfd where rfd.user_id = ${viewerId} and rfd.key = 'release:' || r.code)
      and ${gate({ moment: sql`r.at`, prefs: sql`rup`, id: sql`r.code` })}`;
}

/**
 * What the new-set and new-precon branches leave to a release (C3): each release's set codes, for a reader for whom
 * `on(prefs, moment)` holds, i.e. whose Releases gate passes at the release's moment (on the branch's `user_prefs` alias,
 * which may be a missing row). Null when the kind is not available (flag off).
 */
export type CatalogHide = { releases: readonly ReleaseRecord[]; on: (prefs: SQL, moment: SQL) => SQL };

/** The reader's feed lists the release: the moment is after their Releases stamp (or Releases is default on for them). */
export const feedReadsRelease = (prefs: SQL, moment: SQL): SQL => sql`${moment} > ${kindEnabledAt(prefs, sql`'release'::text`)}`;

export const releaseHide = (kinds: readonly FeedKind[], on: (prefs: SQL, moment: SQL) => SQL = feedReadsRelease): CatalogHide | null =>
  kinds.includes("release") ? { releases: RELEASES, on } : null;

/**
 * One Announcements kind's posts: not the baseline (the back catalogue the first run found), at the moment the ingest
 * first saw the post. `data` carries what the row draws (title, excerpt, hero, the post's address, the lists promised and
 * the lists stored), so Home needs no lookup of its own. The lists' count is a correlated subquery: aliased and qualified.
 */
function announcementBranch(kind: AnnouncementFeedKind, viewerId: string, gate: CatalogGate): SQL {
  const moment = sql`wa.first_seen_at`;
  return sql`select wa.kind as kind, 'post:' || wa.contentful_id as key,
      ${moment} as created_at,
      null::text as code, wa.title as name, null::text as file_name,
      null::uuid as oracle_id, null::text as variant_id, null::text as friend_public_id, null::text as friend_name,
      jsonb_build_object('title', wa.title, 'excerpt', wa.excerpt, 'hero', wa.hero_image_url, 'url', wa.url,
        'promised', wa.promised_decks,
        'sale', ${saleJson(sql`wa`)},
        'lists', (select count(*) from ${wizardsAnnouncementDecklists} wad where wad.announcement_id = wa.id)::int) as data
    from ${wizardsAnnouncements} wa
    left join ${userPrefs} aup on aup.user_id = ${viewerId}
    where wa.kind = ${kind}::text and wa.baseline = false
      and not exists (select 1 from ${feedDismissals} afd where afd.user_id = ${viewerId} and afd.key = 'post:' || wa.contentful_id)
      and ${gate({ moment, prefs: sql`aup`, id: sql`wa.contentful_id` })}`;
}

/**
 * The union of every branch for these kinds, or null when none is left. Every branch LEFT JOINS the reader's own prefs
 * row. Every branch's feed gate is `kindEnabledAt`, so a default-on kind (a spare request, G4; Wizards' announcements)
 * reaches a reader with no row, and any other kind needs its stamp. `storeOn` is the reader's `STORE_PREFERENCE_ENABLED`:
 * a price drop stands only in the reader's store (`storedFeedBranch`), and off, or omitted, that store is Mana Pool.
 */
export function feedUnion(viewerId: string, kinds: readonly FeedKind[], now: Date, storeOn = false): SQL | null {
  const branches: SQL[] = [];
  const hide = releaseHide(kinds);
  for (const kind of CATALOG_KINDS) if (kinds.includes(kind)) branches.push(catalogBranch(kind, viewerId, now, feedGate(kind), hide));
  const stored = kinds.filter(isStoredKind);
  if (stored.length > 0) branches.push(storedFeedBranch(viewerId, stored, now, storeOn));
  if (branches.length === 0) return null;
  return sql.join(branches, sql` union all `);
}

/**
 * The window both reads share: inside `FEED_WINDOW_DAYS` (a release inside its own `RELEASE_FEED_DAYS`, so it stays
 * through Settling in), never after `now`. On the union's alias `f`.
 */
const inWindow = (now: Date) => {
  const releaseFloor = new Date(now.getTime() - RELEASE_FEED_DAYS * 86_400_000);
  return sql`(f.created_at > ${windowFloor(now).toISOString()}::timestamptz or (f.kind = 'release' and f.created_at > ${releaseFloor.toISOString()}::timestamptz))
    and f.created_at <= ${now.toISOString()}::timestamptz`;
};

/** The cursor column on the reader's prefs row `up`. A closed pair, never a caller's string. */
const cursorOf = (cursor: FeedCursor) => (cursor === "feed_seen_at" ? sql`up.feed_seen_at` : sql`up.friends_seen_at`);

/** The feed read, apart so a test can render it. `unseen` is measured against `cursor`: Home's, or the Friends badge's. */
export function feedQuery(
  viewerId: string, kinds: readonly FeedKind[], now: Date, cursor: FeedCursor = "feed_seen_at", storeOn = false,
): SQL | null {
  const union = feedUnion(viewerId, kinds, now, storeOn);
  if (!union) return null;
  return sql`select f.kind, f.key, f.created_at, f.code, f.name, f.file_name, f.oracle_id, f.variant_id,
      f.friend_public_id, f.friend_name, f.data,
      (f.created_at > coalesce(${cursorOf(cursor)}, '-infinity'::timestamptz) and not ${answerOpened(viewerId, sql`f.key`)}) as unseen
    from (${union}) f
    left join ${userPrefs} up on up.user_id = ${viewerId}
    where ${inWindow(now)}
    order by f.created_at desc, f.key`;
}

/**
 * The unseen count, apart so a test can render it: one statement over the same union. With `rolled` (a zone name or
 * `rollZoneSql`), it counts What's new's rows rather than items: a friend's trade matches on one reader-day are one
 * (`rollCountKey`, the twin of `rollTradeMatches`), unseen when any of them is. Without it, every item counts.
 */
export function unseenCountQuery(viewerId: string, kinds: readonly FeedKind[], now: Date, cursor: FeedCursor, storeOn = false, rolled: string | SQL | null = null): SQL | null {
  const union = feedUnion(viewerId, kinds, now, storeOn);
  if (!union) return null;
  return sql`select ${rolled === null ? sql`count(*)` : sql`count(distinct ${rollCountKey(rolled)})`}::int as n
    from (${union}) f
    left join ${userPrefs} up on up.user_id = ${viewerId}
    where ${inWindow(now)} and f.created_at > coalesce(${cursorOf(cursor)}, '-infinity'::timestamptz)
      and not ${answerOpened(viewerId, sql`f.key`)}`;
}

/**
 * Moves the cursor to `now`, ONLY while an unseen item exists under it, and never backwards. `user_prefs` carries
 * the stamp trigger, which moves on any UPDATE, so an unconditional write would retire the reader's cached Home and
 * `/decks` on every visit (the `markUpcomingSeen` rule). One statement: the test and the write cannot disagree.
 * An UPSERT, because a reader with no prefs row can still have an unseen item (a default-on kind, G4); the shape of
 * `markAnswersSeenQuery`.
 */
export function markSeenQuery(viewerId: string, kinds: readonly FeedKind[], now: Date, cursor: FeedCursor, storeOn = false): SQL | null {
  const union = feedUnion(viewerId, kinds, now, storeOn);
  if (!union) return null;
  const column = cursor === "feed_seen_at" ? sql`feed_seen_at` : sql`friends_seen_at`;
  const stored = sql`(select cup.${column} from ${userPrefs} cup where cup.user_id = ${viewerId})`;
  return sql`insert into ${userPrefs} as up (user_id, ${column})
    select ${viewerId}, ${now.toISOString()}::timestamptz
    where exists (
      select 1 from (${union}) f
      where ${inWindow(now)} and f.created_at > coalesce(${stored}, '-infinity'::timestamptz))
    on conflict (user_id) do update set ${column} = excluded.${column}
      where ${cursorOf(cursor)} is null or ${cursorOf(cursor)} < excluded.${column}`;
}

type FeedBase = { key: string; createdAt: Date; unseen: boolean };

/** A Wizards post as the feed carries it: `lists` is the stored lists' count, `promised` the post's own count of them. */
export type FeedPost = {
  title: string; excerpt: string | null; hero: string | null; url: string; promised: number | null; lists: number;
  /** A Secret Lair drop's announced sale (`wizards_announcements.on_sale_*`), or null: not a drop, or no date read. */
  sale?: DropSale | null;
};

/** A Card of the week piece as the feed carries it. `arc` is its arc's name, null when the arc is no longer in `arcs.ts`. */
export type FeedLore = {
  title: string; hook: string; writer: string; slug: string;
  card: string | null; oracleId: string | null; image: string | null; art: string | null;
  arc: string | null; week: number; weeks: number | null;
};

/** One of a release's three hero cards as the feed carries it (Set release R2): left side, headliner, right side. */
export type FeedReleaseCard = { oracleId: string; name: string; image: string | null; art: string | null; identity: string[] };

/** A release as the feed carries it: its main code, its name, its Commander decks' count and its hero's cards. */
/** `cards`: the hero printings the catalog has, left side, headliner, right side, in that order; `headliner` by position. */
/** `storyArt`: the record's story art printing's crop (Lore boost Q3), for Home's teaser; null when the catalog lacks it. */
export type FeedRelease = { code: string; name: string; decks: number; cards: FeedReleaseCard[]; headliner: FeedReleaseCard | null; storyArt: string | null };

export type FeedItem =
  | (FeedBase & { kind: "release"; release: FeedRelease; href: string })
  | (FeedBase & { kind: "new-set"; code: string; name: string; href: string })
  | (FeedBase & { kind: "lore"; lore: FeedLore; href: string })
  | (FeedBase & { kind: "new-precon"; fileName: string; name: string; setCode: string; href: string })
  | (FeedBase & { kind: AnnouncementFeedKind; post: FeedPost })
  | (FeedBase & {
      kind: StoredKind;
      oracleId: string | null;
      variantId: string | null;
      /** The friend the item is about, by public id: never a Clerk id. */
      friend: FeedFriend | null;
      data: Record<string, unknown>;
      /** A spare request's answer to the reader's OWN ask (`answerOf`), or null: an incoming ask, or another kind. */
      answer: Answer | null;
      /** A spare request item of an OFFER (You have it, `isOfferItem`): the wanter's, or the offerer's answer. */
      offer?: boolean;
    });

export type FeedRow = {
  kind: FeedKind;
  key: string;
  created_at: Date | string;
  code: string | null;
  name: string | null;
  file_name: string | null;
  oracle_id: string | null;
  variant_id: string | null;
  friend_public_id: string | null;
  friend_name: string | null;
  data: Record<string, unknown> | null;
  unseen: boolean;
};

/** A row as the reader draws it. Exported for the tests. */
export function toFeedItem(r: FeedRow): FeedItem {
  const base = { key: r.key, createdAt: new Date(r.created_at), unseen: r.unseen === true };
  if (r.kind === "new-set") return { ...base, kind: r.kind, code: r.code!, name: r.name!, href: `/collection/sets/${encodeURIComponent(r.code!)}` };
  if (r.kind === "new-precon") {
    return { ...base, kind: r.kind, fileName: r.file_name!, name: r.name!, setCode: r.code!, href: `/decks/precons/${encodeURIComponent(r.file_name!)}` };
  }
  if (isAnnouncementKind(r.kind)) return { ...base, kind: r.kind, post: toPost(r.data ?? {}, r.name ?? "") };
  if (r.kind === "release") {
    const release = toRelease(r.data ?? {}, r.code ?? r.key.replace(/^release:/, ""), r.name ?? "");
    return { ...base, kind: r.kind, release, href: `/release/${encodeURIComponent(release.code)}` };
  }
  if (r.kind === "lore") {
    const lore = toLore(r.data ?? {}, r.name ?? "", r.key);
    return { ...base, kind: r.kind, lore, href: `/lore/${encodeURIComponent(lore.slug)}` };
  }
  return {
    ...base,
    kind: r.kind,
    oracleId: r.oracle_id,
    variantId: r.variant_id,
    friend: feedFriend(r.friend_public_id, r.friend_name),
    data: r.data ?? {},
    answer: r.kind === "spare-request" ? answerOf(r.data) : null,
    offer: r.kind === "spare-request" && isOfferItem(r.data),
  };
}

const text = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const count = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * A release's `data`, read defensively (it is jsonb): a hero printing the catalog lacks yet is left out of `cards`. The
 * headliner is read by its position (the middle of the three) BEFORE that, so a missing side never puts a side commander
 * in its place.
 */
export function toRelease(d: Record<string, unknown>, code: string, name: string): FeedRelease {
  const slots = (Array.isArray(d.cards) ? d.cards : []).map((x): FeedReleaseCard | null => {
    if (!x || typeof x !== "object") return null;
    const c = x as Record<string, unknown>;
    const oracleId = text(c.oracle);
    const cardName = text(c.name);
    if (!oracleId || !cardName) return null;
    return { oracleId, name: cardName, image: text(c.image), art: text(c.art), identity: Array.isArray(c.identity) ? c.identity.filter((v): v is string => typeof v === "string") : [] };
  });
  return { code, name, decks: count(d.decks) ?? 0, cards: slots.filter((c): c is FeedReleaseCard => c !== null), headliner: slots[1] ?? null, storyArt: text(d.storyArt) };
}

/** A piece's `data`, read defensively (it is jsonb); the slug falls back to the key's own. */
export function toLore(d: Record<string, unknown>, name: string, key: string): FeedLore {
  const arc = typeof d.arc === "string" ? arcById(d.arc) : null;
  return {
    title: text(d.title) ?? name, hook: text(d.hook) ?? "", writer: text(d.writer) ?? "", slug: text(d.slug) ?? key.replace(/^lore:/, ""),
    card: text(d.card), oracleId: text(d.oracle), image: text(d.image), art: text(d.art),
    arc: arc?.name ?? null, week: count(d.week) ?? 1, weeks: arc ? arc.weeks.length : null,
  };
}

/** A post's `data`, read defensively (it is jsonb): a missing excerpt or hero is null, the lists' count 0. */
export function toPost(d: Record<string, unknown>, name: string): FeedPost {
  return { title: text(d.title) ?? name, excerpt: text(d.excerpt), hero: text(d.hero), url: text(d.url) ?? "", promised: count(d.promised), lists: count(d.lists) ?? 0, sale: toSale(d.sale) };
}

/** The sale a post's `data` carries, read defensively (it is jsonb): no date, no sale. An instant is an ISO string. */
export function toSale(v: unknown): DropSale | null {
  if (!v || typeof v !== "object") return null;
  const s = v as Record<string, unknown>;
  const date = text(s.date);
  if (!date) return null;
  const instant = (x: unknown): string | null => {
    const t = text(x);
    return t && !Number.isNaN(Date.parse(t)) ? new Date(t).toISOString() : null;
  };
  const at = instant(s.at);
  return { date, at, preQueueAt: at ? instant(s.preQueueAt) : null, zone: at ? text(s.zone) : null };
}

/** The reader's feed: every item in the window, waiting on you first, then newest, each with `unseen`. */
export async function loadFeed(userId: string, env: NodeJS.ProcessEnv, now = new Date(), q: Executor = db): Promise<FeedItem[]> {
  const query = feedQuery(userId, availableFeedKinds(env), now, "feed_seen_at", storePreferenceEnabled(env));
  if (!query) return [];
  const { rows } = await q.execute<FeedRow>(query);
  return (rows as FeedRow[]).map(toFeedItem).sort(feedOrder);
}

/**
 * Home's badge: unseen What's new rows in the window, so a friend's trade matches on one reader-day count once, as the
 * list draws them (`rollTradeMatches`). One statement, the reader's zone read inside it (`rollZoneSql`); 0 while the
 * feed is off. A stored zone Postgres refuses is reported and the count runs again in UTC, so the badge still draws.
 */
export async function unseenCount(userId: string, env: NodeJS.ProcessEnv, now = new Date(), q: Executor = db): Promise<number> {
  return countRolled(userId, (zone) => countUnder(unseenCountQuery(userId, availableFeedKinds(env), now, "feed_seen_at", storePreferenceEnabled(env), zone), q));
}

/**
 * A badge count folded by friend and reader-day: in the reader's zone read inside the statement (`rollZoneSql`), and
 * again in UTC when Postgres refuses the stored zone (reported), so the badge still draws.
 */
async function countRolled(userId: string, count: (zone: string | SQL) => Promise<number>): Promise<number> {
  try {
    return await count(rollZoneSql(userId));
  } catch (error) {
    if (pgCode(error) !== INVALID_PARAMETER_VALUE) throw error;
    captureServerError("feed.badge-zone", error);
    return count("UTC");
  }
}

/** Postgres's code for a value it refuses, a time zone it does not know among them. */
const INVALID_PARAMETER_VALUE = "22023";
const pgCode = (error: unknown): unknown =>
  (error as { cause?: { code?: unknown }; code?: unknown })?.cause?.code ?? (error as { code?: unknown })?.code;

/**
 * The Friends badge's SEEN half: unseen trade matches (by `friends_seen_at`, the grant re-joined, a friend's matches on
 * one reader-day counted once; 0 while the kind is unavailable) and answers to the reader's spare requests not yet seen (`unseenAnswersCount`). Both clear on a `/friends`
 * visit; an answer also clears alone when it is opened over Home (`markAnswerSeen`). The asks waiting on the reader's own answer are the other half (`waitingAsksCount`), cleared by answering.
 */
export async function unseenFriendsCount(userId: string, env: NodeJS.ProcessEnv, now = new Date(), q: Executor = db): Promise<number> {
  const [matches, answers] = await Promise.all([
    // Folded as Waiting on you draws them (`loadTradeMatchRows`): a friend's matches on one reader-day count once (#3441).
    countRolled(userId, (zone) => countUnder(unseenCountQuery(userId, tradeMatchOnly(env), now, "friends_seen_at", false, zone), q)),
    unseenAnswersCount(userId, env, now, q),
  ]);
  return matches + answers;
}

const tradeMatchOnly = (env: NodeJS.ProcessEnv): FeedKind[] => availableFeedKinds(env).filter((k) => k === "trade-match");

async function countUnder(query: SQL | null, q: Executor): Promise<number> {
  if (!query) return 0;
  const { rows } = await q.execute<{ n: number }>(query);
  return Number((rows as { n: number }[])[0]?.n ?? 0);
}
