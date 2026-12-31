/**
 * What a push says and how several become one (handoff README "Every kind", G4). Pure: items in, messages out.
 *
 * An ITEM is what a writer queues for one event (the `push_outbox.payload`): the kind, the item's key, and the words'
 * ingredients as plain data, so the notification can be built later and apart from the feed. A MESSAGE is one
 * notification: title, body, the route a tap lands on, `tag` (the kind, so a newer one replaces an older of its kind ON THE
 * DEVICE; a spare request's or a Wizards post's own key, so two asks or two posts never replace each other),
 * the item keys it stands for, and the card image where there is one.
 *
 * Collapse: `live` sends one per (kind, batch), `release` (what was held for its morning slot) one per kind. A spare request, a trade
 * and a Wizards post are never collapsed in either mode (each by its key: two friends' offers never fold into one push,
 * and a later post never replaces an earlier one on the device, #3894).
 */
import { formatCents } from "../decks/price";
import { feedCopy } from "../copy/feed";
import { pushCopy, type LogResult } from "../copy/push";
import { dollars } from "../precons/price-view";
import { announceWords, NO_DEVICE, saleWords, type SaleDevice } from "./sale-words";
import type { DropSale } from "../feed/drop-lines";
import { clockWords, weekdayWords } from "../time/clock";
import type { AdminAttention } from "./admin-attention";
import { isAnnouncementKind, type AnnouncementFeedKind, type ADMIN_PUSH_KIND, type LOG_PUSH_KIND, type SEAT_PUSH_KIND, type SpareShareEvent, type TradeEvent } from "../feed/kinds";
import { isRulesTitle } from "../announcements/classify";
import { logGameHref } from "../rule-zero/table-view";
import { SHARE_ROW_HASH } from "../social/client-rules";

export type PushItem =
  | { kind: "new-set"; key: string; batch: string; name: string; cards: number | null; href: string }
  | { kind: "new-precon"; key: string; batch: string; name: string; owned: number; of: number; href: string }
  /** A set release (R11): its name, the reader's fitting decks, its Commander decks, the headliner's image, its page. */
  | { kind: "release"; key: string; batch: string; name: string; fitDecks?: number; decks: number; image: string | null; href: string }
  /** A Card of the week piece (Lore handoff S1): its title and hook, the card's image, and its page. */
  | { kind: "lore"; key: string; batch: string; title: string; hook: string; image: string | null; href: string }
  | { kind: "price-drop"; key: string; batch: string; oracleId: string; card: string; wasCents: number; nowCents: number; image: string | null; printing?: string | null; precon?: undefined }
  /** A precon at or under its alert: `card` is the deck's name. `wasCents` is null when nothing dearer came before. */
  | { kind: "price-drop"; key: string; batch: string; card: string; wasCents: number | null; nowCents: number; image: string | null; precon: { alertCents: number; quantity: number | null } }
  | { kind: "trade-match"; key: string; batch: string; friend: string; publicId: string; oracleId: string; card: string; image: string | null; askable: boolean }
  | { kind: "spare-request"; key: string; batch: string; friend: string; card: string; image: string | null; answer?: "yes" | "no"; offer?: true }
  /** A friend's trade event (friend trades PR 2): `theirs` and `yours` are the round's card names already joined (`cardList`); `image` is the friend's first card. */
  | { kind: "trade"; key: string; batch: string; friend: string; publicId: string; trade: string; event: TradeEvent; theirs: string; yours: string; image: string | null }
  /** A spare-share event (Social R3 addendum): a friend asks to see the reader's spares, or shared theirs after the reader asked. */
  | { kind: "spare-share"; key: string; batch: string; friend: string; publicId: string; event: SpareShareEvent }
  | { kind: "combo"; key: string; batch: string; oracleId: string; variantId: string | null; a: string; b: string; added: string; image: string | null }
  /** A seat notice (Rule 0 revisions, item 6): not a feed kind. `deck` is the reader's own seated deck, null while the seat waits. */
  | { kind: typeof SEAT_PUSH_KIND; key: string; batch: string; tableId: string; host: string; pod: string | null; deck: string | null }
  /** A game to log (log reminder, PR 3): not a feed kind. `batch` is the table, so one table's games are one push. `deckId` is the reader's own deck at Start; `gameMs` is the game's id and orders a table's games. */
  | { kind: typeof LOG_PUSH_KIND; key: string; batch: string; tableId: string; gameMs: number; deckId: string; deck: string; pod: string | null; result: LogResult }
  /** The admin push (admin redesign B7): one window's counts and its newest arrival (`admin-attention.ts`). `since` starts the window. Not a feed kind; the owner's alone. */
  | { kind: typeof ADMIN_PUSH_KIND; key: string; batch: string; since: Date; attention: AdminAttention }
  /** A Secret Lair drop's sale-time push (`sale.ts`): the post's title and its times as instants, `zone` the store's. The words are the device's (`sale-words.ts`). */
  | { kind: "secret-lair"; sale: true; key: string; batch: string; title: string; onSaleAt: Date; preQueueAt: Date | null; zone: string; image: string | null; href: string }
  /** A Wizards post (Announcements UI 3b): `href` is its out route (`/out/wizards/<contentful id>`), `image` its hero. `drop` is a Secret Lair drop's announced sale, named in its words (`announceWords`). */
  | { kind: AnnouncementFeedKind; key: string; batch: string; title: string; excerpt: string | null; image: string | null; href: string; drop?: DropSale | null };

/** A sale-time push, told from the announcement's own item of the same kind. */
export const isSaleItem = (item: PushItem): item is Extract<PushItem, { sale: true }> => "sale" in item;

type PostItem = Extract<PushItem, { kind: AnnouncementFeedKind; excerpt: string | null }>;

/** A Wizards post's own push (not a drop's sale-time push): never collapsed, and ranked among the run's posts (`postRank`). */
export const isPostItem = (item: PushItem): item is PostItem => isAnnouncementKind(item.kind) && !isSaleItem(item);

const KIND_RANK: Record<AnnouncementFeedKind, number> = { "wizards-news": 0, "secret-lair": 1, "commander-decklists": 2 };
/** A post that changes how Commander is played outranks every kind (`isRulesTitle`). */
export const RULES_RANK = 3;

/**
 * Where a post's push goes in a run (handoff design_handoff_the99_wizards_post_push P3): posts are sent lowest rank first, so
 * the highest is the newest notification and sits on top of the shade. Other news 0, Secret Lair 1, Commander decklists 2, a
 * rules post 3. Null for anything that is not a post's own push (a sale-time push included): those keep the order the news happened.
 */
export function postRank(item: PushItem): number | null {
  if (!isPostItem(item)) return null;
  return isRulesTitle(item.title) ? RULES_RANK : KIND_RANK[item.kind];
}

export type PushMessage = {
  title: string;
  body: string;
  /** Where a tap lands. */
  route: string;
  /** The kind: a newer notification of it replaces an older one on the device. */
  tag: string;
  /** The feed items this stands for, in the order given. */
  keys: string[];
  /** Home opens this card's details on landing (price drop, combo); consumed by the landing PR. */
  openCard: string | null;
  /** `openCard` is opened for its combo. */
  openCombo: boolean;
  /** With `openCombo`: the combo (its Spellbook variant) whose sheet Home opens directly. Null: the card's details open with its combo block. */
  openVariant: string | null;
  /** The card at card shape where the system draws an image; never an art crop. */
  image: string | null;
};

export type CollapseMode = "live" | "release";

/** Groups in first-seen order. Spare requests are each their own group. */
export function collapse(items: readonly PushItem[], mode: CollapseMode): PushItem[][] {
  const groups = new Map<string, PushItem[]>();
  for (const item of items) {
    const id = item.kind === "spare-request" || item.kind === "trade" || item.kind === "spare-share" || item.kind === "rule_zero_seat" || isSaleItem(item) || isPostItem(item) || (item.kind === "price-drop" && item.precon) ? `${item.kind}\u0000${item.key}` : item.kind === "rule_zero_log" ? `${item.kind}\u0000${item.batch}` : item.kind === "admin_attention" ? item.kind : mode === "release" ? item.kind : `${item.kind}\u0000${item.batch}`;
    const g = groups.get(id);
    if (g) g.push(item);
    else groups.set(id, [item]);
  }
  return [...groups.values()];
}

const home = (tag: string, keys: string[], title: string, body: string, extra: Partial<PushMessage> = {}): PushMessage => ({
  title, body, route: "/", tag, keys, openCard: null, openCombo: false, openVariant: null, image: null, ...extra,
});

const distinct = <T,>(xs: readonly T[]): T[] => [...new Set(xs)];

/** One notification for a group of items of one kind. */
/** How far back an admin push's "Since" may reach as a clock time alone (last night's 9 p.m. at 9 a.m. is 12 hours). */
const ADMIN_CLOCK_ONLY_MS = 20 * 60 * 60 * 1000;

export function toMessage(group: readonly PushItem[], device: SaleDevice = NO_DEVICE): PushMessage {
  const first = group[0];
  if (!first) throw new Error("toMessage: an empty group");
  const keys = group.map((i) => i.key);
  const n = group.length;
  const c = pushCopy;
  switch (first.kind) {
    case "new-set": {
      const sets = group as (typeof first)[];
      if (n === 1) return home("new-set", keys, c.one.newSet.title(first.name), c.one.newSet.body(first.cards), { route: first.href });
      return home("new-set", keys, c.many.newSet.title(n), c.many.newSet.body(c.names(sets.map((s) => s.name))), { route: "/collection/sets" });
    }
    case "new-precon": {
      const precons = group as (typeof first)[];
      if (n === 1) return home("new-precon", keys, c.one.newPrecon.title(first.name), c.one.newPrecon.body(first.owned, first.of), { route: first.href });
      return home("new-precon", keys, c.many.newPrecon.title(n), c.many.newPrecon.body(c.names(precons.map((p) => p.name))), { route: "/decks/precons" });
    }
    case "release": {
      // One per release (R11): a group of more (two releases in one run) names the newest, the last in the outbox's order.
      const r = (group as (typeof first)[]).at(-1) ?? first;
      return home("release", keys, c.one.release.title(r.name), c.one.release.body(r.fitDecks, r.decks), { route: r.href, image: r.image });
    }
    case "lore": {
      // One piece a week: a group of more (a run that waited) names the newest, the last in the outbox's order.
      const piece = (group as (typeof first)[]).at(-1) ?? first;
      return home("lore", keys, c.one.lore.title(piece.title), c.one.lore.body(piece.hook), { route: piece.href, image: piece.image });
    }
    case "price-drop": {
      const drops = group as (typeof first)[];
      if (first.precon) {
        // Never collapsed: one alert, one push, tagged by its key so it never replaces another deck's or the wishlist's.
        const body = c.one.preconAlert.body(first.wasCents === null ? null : formatCents(first.wasCents), formatCents(first.nowCents), feedCopy.home.line.preconAlert(dollars(first.precon.alertCents), first.precon.quantity));
        return home(`price-drop:${first.key}`, keys, c.one.priceDrop.title(first.card), body, { image: first.image });
      }
      if (n === 1) {
        return home("price-drop", keys, c.one.priceDrop.title(first.card), c.one.priceDrop.body(formatCents(first.wasCents), formatCents(first.nowCents), first.printing), { openCard: first.oracleId, image: first.image });
      }
      return home("price-drop", keys, c.many.priceDrop.title(n), c.many.priceDrop.body(c.names(drops.map((d) => d.card))));
    }
    case "trade-match": {
      const matches = group as (typeof first)[];
      const friends = distinct(matches.map((m) => m.publicId));
      if (n === 1) return home("trade-match", keys, c.one.tradeMatch.title(first.friend, first.card), first.askable ? c.one.tradeMatch.bodyAsk(first.friend) : c.one.tradeMatch.body, { route: friendRoute(first.publicId, first.oracleId), image: first.image });
      if (friends.length === 1) return home("trade-match", keys, c.many.tradeMatchOne.title(first.friend, n), c.many.tradeMatchOne.body, { route: friendRoute(first.publicId), image: first.image });
      const names = distinct(matches.map((m) => m.friend));
      return home("trade-match", keys, c.many.tradeMatchMany.title(n), c.many.tradeMatchMany.body(c.names(names)), { route: "/friends" });
    }
    case "spare-request": {
      // Never collapsed: one group, one item. An answer to the reader's own ask reads as one, landing on Your requests.
      if (first.offer) {
        const words = first.answer ? c.one.spareOfferAnswer[first.answer] : c.one.spareOffer;
        return home(`spare-request:${first.key}`, keys, words.title(first.friend, first.card), words.body, { route: "/friends", image: first.image });
      }
      const words = first.answer ? c.one.spareAnswer[first.answer] : c.one.spareRequest;
      return home(`spare-request:${first.key}`, keys, words.title(first.friend, first.card), words.body, { route: "/friends", image: first.image });
    }
    case "trade": {
      // Never collapsed: one group, one item, tagged by its key. A tap lands on the friend's Spares tab (the sheet mounts in PR 5).
      const words = c.one.trade;
      return home(`trade:${first.key}`, keys, words.title(first.event, first.friend), words.body(first.event, first.theirs, first.yours), {
        route: `/friends/${encodeURIComponent(first.publicId)}/spares?trade=${encodeURIComponent(first.trade)}`, image: first.image,
      });
    }
    case "spare-share": {
      // Never collapsed: one item, tagged by its key. An ask lands on the friend's page with the share box washed (N4); a granted
      // share lands on the friend's Spares tab.
      const words = c.one.spareShare;
      const page = `/friends/${encodeURIComponent(first.publicId)}`;
      return home(`spare-share:${first.key}`, keys, words.title(first.event, first.friend), words.body(first.event, first.friend), { route: first.event === "granted" ? `${page}/spares` : `${page}#${SHARE_ROW_HASH}` });
    }
    case "admin_attention": {
      // Windows never overlap (one row per start, admin-attention.ts), so the morning release's rows add up; the newest arrival is the last window's.
      const windows = [...(group as (typeof first)[])].sort((a, b) => a.since.getTime() - b.since.getTime());
      const problems = windows.reduce((sum, w) => sum + w.attention.problems, 0);
      const disputes = windows.reduce((sum, w) => sum + w.attention.disputes, 0);
      const a = c.one.admin;
      const count = (words: { one: string; many: (count: number) => string }, k: number) => (k === 1 ? words.one : words.many(k));
      const title = problems > 0 && disputes > 0 ? a.both(count(a.problems, problems), count(a.disputesAfter, disputes))
        : problems > 0 ? count(a.problems, problems) : count(a.disputes, disputes);
      const newest = windows[windows.length - 1]!.attention.newest;
      const zone = device.zone ?? "UTC";
      const start = windows[0]!.since;
      const sinceClock = `${clockWords(start, zone)}${device.zone ? "" : " UTC"}`;
      // A clock time alone reads as today or last night; a start further back (nothing arrived for days) takes its weekday.
      const sinceText = device.now && device.now.getTime() - start.getTime() >= ADMIN_CLOCK_ONLY_MS ? a.sinceDay(weekdayWords(start, zone), sinceClock) : a.since(sinceClock);
      // One kind in one window names its newest arrival; a night's windows, or reports and disputes together, say since when.
      const body = n > 1 || (problems > 0 && disputes > 0) || newest === null ? sinceText
        : newest.kind === "dispute" ? (newest.amount === null ? a.disputePaused : newest.name === null ? a.newestDisputeUnnamed(newest.amount) : a.newestDispute(newest.amount, newest.name))
        : newest.name === null ? a.newestSignedOut
        : newest.group ? a.newestProblemGroup(newest.name, newest.group) : a.newestProblem(newest.name);
      return home("admin_attention", keys, title, body, { route: "/admin" });
    }
    case "rule_zero_seat": {
      // Never collapsed (one table, one reader): the table's own page, tagged by its key so two tables never replace each other.
      const seat = c.one.seat;
      // A pod-less (friends) table has no pod to name: `{host} seated you` and the deck line (life tracker entry F5).
      const full = first.pod === null ? null : seat.title(first.host, first.pod);
      const split = fitTitle(seat.splitTitle, first.host, seat.titleMax);
      const [title, body] = first.pod === null ? [split, seat.body(first.deck)]
        : full !== null && Array.from(full).length <= seat.titleMax ? [full, seat.body(first.deck)]
        : [split, seat.splitBody(first.pod, first.deck)];
      return home(`rule_zero_seat:${first.key}`, keys, title, body, { route: `/friends/table/${first.tableId}` });
    }
    case "rule_zero_log": {
      // One table's games (the batch is the table, live and release alike), oldest first. One game opens its Log form; several open Home, where the card lists them.
      const log = c.one.log;
      const tag = `rule_zero_log:${first.tableId}`;
      if (n === 1) {
        // A pod-less table: the split title with the plain body, which names no pod.
        const whole = first.pod === null ? null : log.title(first.result, first.pod);
        const split = fitWinnerTitle(log.splitTitle, first.result, log.titleMax);
        const [title, body] = first.pod === null ? [split, log.body(first.deck)]
          : whole !== null && Array.from(whole).length <= log.titleMax ? [whole, log.body(first.deck)]
          : [split, log.splitBody(first.pod, first.deck)];
        return home(tag, keys, title, body, { route: logGameHref({ tableId: first.tableId, viewerDeckId: first.deckId }, first.gameMs) ?? "/" });
      }
      const games = [...(group as (typeof first)[])].sort((a, b) => a.gameMs - b.gameMs);
      const many = log.many;
      const full = first.pod === null ? null : many.title(n, first.pod);
      const [title, body] = first.pod === null || (full !== null && Array.from(full).length <= log.titleMax)
        ? [full ?? many.splitTitle(n), many.body(games[0].result, n === 2 ? games[1].result : null)]
        : [many.splitTitle(n), many.splitBody(first.pod, n === 2)];
      return home(tag, keys, title, body);
    }
    case "combo": {
      if (n === 1) return home("combo", keys, c.one.combo.title, c.one.combo.body(first.a, first.b, first.added), { openCard: first.oracleId, openCombo: true, openVariant: first.variantId, image: first.image });
      return home("combo", keys, c.many.combo.title(n), c.many.combo.body);
    }
    case "secret-lair":
    case "commander-decklists":
    case "wizards-news": {
      // A drop's sale-time push is never collapsed (one drop, one push), tagged by its key so it never replaces the announcement's.
      if (isSaleItem(first)) {
        const words = saleWords(first, device);
        return home(`secret-lair:${first.key}`, keys, words.title, words.body, { route: first.href, image: httpsOnly(first.image) });
      }
      // Never collapsed (#3894): one post, one push, tagged by its key so a later post never replaces it on the device. It opens
      // the post (handoff call 4) through its out route.
      // Its own key only: a group handed in without `collapse` never marks another post's row as sent under these words.
      // A Secret Lair drop's announcement names its sale's day and hour in the device's zone (Hugh, 2026-12-21), while the sale is ahead.
      const when = first.kind === "secret-lair" && first.drop ? announceWords(first.drop, device) : null;
      const body = when ? [c.one.post.saleLine(when), first.excerpt].filter(Boolean).join(" ") : c.one.post.body(first.excerpt);
      return home(`${first.kind}:${first.key}`, [first.key], c.one.post.title(first.title), body, { route: first.href, image: httpsOnly(first.image) });
    }
  }
}

/** A title built from a host name, cut with an ellipsis (U+2026) on the host only when it runs past `max` characters (code points, as `clip` counts). */
const fitTitle = (make: (host: string) => string, host: string, max: number): string => {
  const whole = make(host);
  if (Array.from(whole).length <= max) return whole;
  const room = max - Array.from(make("")).length - 1;
  return make(`${Array.from(host).slice(0, Math.max(room, 0)).join("")}\u2026`);
};

/** The log reminder's split title, with the winner cut by an ellipsis only when the title still runs past `max` (a draw or unknown result names no one). */
const fitWinnerTitle = (make: (result: LogResult, winner: string) => string, result: LogResult, max: number): string => {
  const winner = "winner" in result ? result.winner : "";
  const whole = make(result, winner);
  if (Array.from(whole).length <= max || winner === "") return whole;
  const room = max - Array.from(make(result, "")).length - 1;
  return make(result, `${Array.from(winner).slice(0, Math.max(room, 0)).join("")}\u2026`);
};

/** An image the device may fetch: https only (the worker refuses anything else too). */
const httpsOnly = (url: string | null): string | null => (url && url.startsWith("https://") ? url : null);

/** A friend's page, on the Spares tab; with `spare`, that card's modal opens on landing (call 9). */
export const friendRoute = (publicId: string, spare?: string): string =>
  `/friends/${encodeURIComponent(publicId)}/spares${spare ? `?spare=${encodeURIComponent(spare)}` : ""}`;

/** The messages for items due now, in the order their first item arrived. */
export function messagesFor(items: readonly PushItem[], mode: CollapseMode, device: SaleDevice = NO_DEVICE): PushMessage[] {
  return collapse(items, mode).map((group) => toMessage(group, device));
}
