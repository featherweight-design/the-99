/**
 * The news feed's kinds (menu and Home, handoff calls 6 to 8, G1; plan `2026-10-22-menu-home.md`, "The feed model").
 * A CLOSED set: `user_prefs.feed_kinds` keys, a stored item's kind (by constraint) and Settings' checkboxes are all
 * checked against it.
 *
 * Two families:
 * - CATALOG kinds are READ, never written: `new-set` and `new-precon` come from `catalog_first_seen` and the
 *   Announcements kinds from `wizards_announcements`, at read time (`read.ts`), so no ingest fans out per account.
 * - STORED kinds persist as stored items, written by the job that knows the event (`recordFeedItem`, `lib/social/feed-write.ts`).
 *
 * Client-safe: no imports.
 */
/**
 * The Announcements kinds (handoff `design_handoff_the99_announcements`): Wizards' own posts, one row per post in
 * `wizards_announcements` (its `kind` column holds exactly these keys) and nothing per account, so they are CATALOG
 * family, read at read time like `new-set`, and default on. `wizards-news` is the classifier's "Other" (the boards'
 * `wizards-other`: the key shipped in migration 0193 stands).
 */
export const ANNOUNCEMENT_KINDS = ["secret-lair", "commander-decklists", "wizards-news"] as const;
export type AnnouncementFeedKind = (typeof ANNOUNCEMENT_KINDS)[number];

/**
 * In Settings' order: the three Announcements kinds sit after New precons (handoff README, call 7), and Card of the week
 * is the last row (Lore handoff S1).
 */
export const FEED_KINDS = ["release", "new-set", "new-precon", ...ANNOUNCEMENT_KINDS, "price-drop", "trade-match", "spare-request", "spare-share", "trade", "combo", "lore"] as const;

export type FeedKind = (typeof FEED_KINDS)[number];

export const CATALOG_KINDS = ["release", "new-set", "new-precon", ...ANNOUNCEMENT_KINDS, "lore"] as const satisfies readonly FeedKind[];
export type CatalogKind = (typeof CATALOG_KINDS)[number];

export const STORED_KINDS = ["price-drop", "trade-match", "spare-request", "trade", "combo", "spare-share"] as const satisfies readonly FeedKind[];
export type StoredKind = (typeof STORED_KINDS)[number];

const ANNOUNCEMENT_SET = new Set<string>(ANNOUNCEMENT_KINDS);
export const isAnnouncementKind = (k: unknown): k is AnnouncementFeedKind => typeof k === "string" && ANNOUNCEMENT_SET.has(k);

/**
 * Every kind a `push_outbox` row may carry (its `push_outbox_kind_check`): every feed kind. Spelled in the order the
 * constraint was generated in (migration 0193, then `trade` after `spare-request` in 0277, then `spare-share` after `combo` in 0281, then `lore` in 0307, then `release` last in 0308), so the schema renders the same check as the migration.
 */
export const PUSH_OUTBOX_KINDS = ["new-set", "new-precon", "price-drop", "trade-match", "spare-request", "trade", "combo", "spare-share", ...ANNOUNCEMENT_KINDS, "lore", "release"] as const satisfies readonly FeedKind[];

/**
 * The seat notice's push kind (Rule 0 revisions, item 6): a `push_outbox` kind that is NOT a feed kind. It is a toast plus a
 * push and nothing else: no `FeedKind`, so no What's new row, no Settings checkbox, no `feed_kinds`/`push_kinds` key, and it
 * obeys the reader's master push switch alone. Snake case is the outbox column's own value, not a feed key.
 */
export const SEAT_PUSH_KIND = "rule_zero_seat" as const;

/**
 * The log reminder's push kind (log reminder, PR 3): "log your game" for a game the reader played and has not logged. Like the
 * seat notice it is a `push_outbox` kind that is NOT a feed kind (no Home row of its own, no Settings tick, no `push_kinds` key;
 * the master push switch alone), but unlike it, it keeps the overnight hold (`HOLD_EXEMPT_KINDS` leaves it out).
 */
export const LOG_PUSH_KIND = "rule_zero_log" as const;

/**
 * The admin's push (admin redesign B7): new problem reports and disputes, to the owner's account alone, at most one an hour.
 * Like the log reminder a `push_outbox` kind that is NOT a feed kind (no Home row, no Settings tick, no `push_kinds` key; the
 * master push switch alone), and it keeps the overnight hold, waiting for the 09:00 slot.
 */
export const ADMIN_PUSH_KIND = "admin_attention" as const;

/** Every kind `push_outbox_kind_check` allows: the feed kinds' pushes, then the seat notice, the log reminder and the admin push (appended, so the constraint's earlier text is unchanged). */
export const PUSH_OUTBOX_ALL_KINDS = [...PUSH_OUTBOX_KINDS, SEAT_PUSH_KIND, LOG_PUSH_KIND, ADMIN_PUSH_KIND] as const;

/** The outbox kinds outside the feed (seat notice, log reminder, admin push): no Settings row, so the flush never settles them as unwanted. */
export const isNonFeedPushKind = (kind: string): boolean => kind === SEAT_PUSH_KIND || kind === LOG_PUSH_KIND || kind === ADMIN_PUSH_KIND;

/**
 * The kinds ON for a reader who never chose (spare requests G4): "a friend wants your spare" waits on the reader's
 * answer, so it is heard of by default, and Wizards' own announcements start on (handoff README, call 7). A default-on kind is on while it is stamped in `feed_kinds` or absent from both
 * `feed_kinds` and `feed_kinds_declined`; turned off, it moves to `feed_kinds_declined`. Every other kind starts off.
 */
export const DEFAULT_ON_KINDS = ["spare-request", "trade", "spare-share", ...ANNOUNCEMENT_KINDS, "lore", "release"] as const satisfies readonly FeedKind[];
export const isDefaultOn = (k: FeedKind): boolean => (DEFAULT_ON_KINDS as readonly FeedKind[]).includes(k);

const KIND_SET = new Set<string>(FEED_KINDS);
const STORED_SET = new Set<string>(STORED_KINDS);

export const isFeedKind = (k: unknown): k is FeedKind => typeof k === "string" && KIND_SET.has(k);
export const isStoredKind = (k: unknown): k is StoredKind => typeof k === "string" && STORED_SET.has(k);

/**
 * The lead story's order (Feed-Kinds board, Rules; Announcements call 2): the first UNSEEN item by this order leads
 * Home, waiting on you first. Every kind appears exactly once here or in `NEVER_LEADS`.
 */
export const LEAD_PRIORITY: readonly FeedKind[] = [
  "spare-request", "trade", "release", "trade-match", "combo", "price-drop", "commander-decklists", "new-precon", "new-set", "secret-lair", "lore",
];

/**
 * The kinds that are only ever a row (Announcements call 2: Wizards news never leads; Social R3 addendum: a spares ask
 * and its answer show on a Home row only).
 */
export const NEVER_LEADS: readonly FeedKind[] = ["wizards-news", "spare-share"];

/** A kind's place in `LEAD_PRIORITY`; a kind missing from it sorts LAST, never first (`indexOf`'s -1 would be best). */
const leadRank = (k: FeedKind): number => {
  const i = LEAD_PRIORITY.indexOf(k);
  return i === -1 ? Infinity : i;
};

/** How long an item stays in the feed (the board: "Fourteen days kept"). */
export const FEED_WINDOW_DAYS = 14;

/**
 * The kinds that wait on the reader's answer: they sort ahead of everything newer ("Order: waiting on you
 * first, then newest").
 */
export const WAITING_KINDS: readonly FeedKind[] = ["spare-request", "trade"];

/**
 * An item of a waiting kind that waits on nothing: the answer to the reader's OWN spare request (`answer` set, the
 * `answerOf` marker). It reads as an ordinary item, newest first, and never leads (the board draws it as a row).
 * A `trade` item waits PER EVENT (friend trades PR 2): an `offer` or a `counter` waits on the reader's answer; an
 * `accept` or a `decline` is news about the reader's own trade, so it never sorts first. `data` is the stored item's
 * payload, read only for `data.event`; a drawn view (`FeedView`) carries the same fact as `trade.event`.
 */
type MaybeAnswer = { answer?: string | null; data?: Record<string, unknown>; trade?: { event: string } };

/** The four events a `trade` feed item tells (friend trades PR 2): the item's `data.event`. */
export const TRADE_EVENTS = ["offer", "counter", "accept", "decline"] as const;
export type TradeEvent = (typeof TRADE_EVENTS)[number];
export const isTradeEvent = (v: unknown): v is TradeEvent => typeof v === "string" && (TRADE_EVENTS as readonly string[]).includes(v);

/** The trade events that wait on the reader's answer. */
export const TRADE_WAITING_EVENTS: readonly string[] = ["offer", "counter"];

/**
 * The two events a `spare-share` feed item tells (Social R3 addendum): `ask`, to the sharer, when a friend asks them to
 * share their spares; `granted`, to the asker, when the sharer shares while that ask is open. Neither waits: the ask
 * is a Home row only, never in Waiting on you or the badges (ruling, A2).
 */
export const SPARE_SHARE_EVENTS = ["ask", "granted"] as const;
export type SpareShareEvent = (typeof SPARE_SHARE_EVENTS)[number];
export const isSpareShareEvent = (v: unknown): v is SpareShareEvent => typeof v === "string" && (SPARE_SHARE_EVENTS as readonly string[]).includes(v);

const waits = (i: { kind: FeedKind } & MaybeAnswer): boolean => {
  if (!WAITING_KINDS.includes(i.kind)) return false;
  if (i.kind === "trade") {
    const event = i.trade?.event ?? i.data?.event;
    return typeof event === "string" && TRADE_WAITING_EVENTS.includes(event);
  }
  return !i.answer;
};

/**
 * The lead story: the first unseen item by `LEAD_PRIORITY`, newest first within a kind; null when nothing is unseen.
 * `answerable` are the keys of waiting asks and offers still open to answer: they lead seen or not.
 * An answer item never leads, nor a kind in `NEVER_LEADS`. A trade `accept` or `decline` leads like any unseen news
 * (by `LEAD_PRIORITY`) but is never `open`: only an `offer` or a `counter` waits, and within one kind a waiting item
 * leads ahead of a newer one that does not.
 */
export function leadStory<T extends { kind: FeedKind; unseen: boolean; createdAt: Date; key?: string } & MaybeAnswer>(items: readonly T[], answerable: ReadonlySet<string> = new Set()): T | null {
  let best: T | null = null;
  for (const item of items) {
    // An ask that still waits on the reader leads seen or not (Q16 A): unseen is the rule for news only. A release in its
    // lead window (`releaseLeadKeys`, Set release R9) leads seen or not too, and is never "waiting" in the feed's order.
    const open = item.key !== undefined && answerable.has(item.key) && (waits(item) || item.kind === "release");
    if ((!item.unseen && !open) || item.answer || NEVER_LEADS.includes(item.kind)) continue;
    if (!best) {
      best = item;
      continue;
    }
    const a = leadRank(item.kind);
    const b = leadRank(best.kind);
    // Within one kind, an item waiting on the reader beats news (a trade offer over a newer decline), then newest.
    const w = (waits(item) ? 1 : 0) - (waits(best) ? 1 : 0);
    if (a < b || (a === b && (w > 0 || (w === 0 && item.createdAt.getTime() > best.createdAt.getTime())))) best = item;
  }
  return best;
}

/** The feed's order: waiting on you first, then newest, then by key so equal times never shuffle. */
export function feedOrder<T extends { kind: FeedKind; createdAt: Date; key: string } & MaybeAnswer>(a: T, b: T): number {
  const wa = waits(a) ? 0 : 1;
  const wb = waits(b) ? 0 : 1;
  if (wa !== wb) return wa - wb;
  const t = b.createdAt.getTime() - a.createdAt.getTime();
  if (t !== 0) return t;
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

/** Unseen: created after the reader last saw Home's feed. Never seen (null) is every item unseen. */
export const isUnseen = (createdAt: Date, seenAt: Date | null): boolean => seenAt === null || createdAt.getTime() > seenAt.getTime();

/** The window's floor: an item at or before it has left the feed. */
export const windowFloor = (now: Date): Date => new Date(now.getTime() - FEED_WINDOW_DAYS * 86_400_000);

/** Settings' Notifications section: Home's "Choose your news" row lands on it, and it washes on arrival (`useWashFromHash`). */
export const NEWS_SETTINGS_ID = "settings-notifications";
export const NEWS_SETTINGS_HREF = `/settings#${NEWS_SETTINGS_ID}`;
