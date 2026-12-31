/**
 * Home's news feed, as the page draws it (menu and Home PR 6; plan `2026-10-22-menu-home.md`, "The feed model").
 * Read PER REQUEST, after `cachePageForUser` and never inside it: listed in `check:list-cache`'s `PER_REQUEST_READS`,
 * so Home's cached payload carries none of it. The feed's item table moves no data stamp, so a cached feed would go stale.
 *
 * `loadHomeFeed` answers two ways (it no longer answers null: the feed is always on):
 * - `{ chosen: false }`: the offer with nothing in the window (small items 5, `Offer-Empty`;
 *   `ERRATUM-offer-empty.md`): every kind the reader can be offered is off (`on` empty, the offer line alone), or the
 *   reader never chose (`neverChose`) and only default-on kinds are on, with nothing in the window yet (`on` names
 *   them, for the quiet line over the offer line);
 * - `{ chosen: true }`: the items in the window, each with the card it is drawn with, read in four catalog lookups
 *   and one ownership count over the whole list (never one per item). While the reader has never chosen, `offer`
 *   names the kinds still off, and What's new ends its items with the offer line (announcements call 3) until Show
 *   these or its ✕ saves a choice.
 *
 * `homeFeedAfter` is the visit's two writes, for `after()`: `markFeedSeen` (writes only while an unseen item exists)
 * and `noticeTradeMatches` (idempotent). Neither runs during the render, and neither reaches the cached path.
 */
import { preconDrop, type PreconDrop } from "./precon-drop";
import { sql, type SQL } from "drizzle-orm";

import { db } from "../../db";
import { cards, collectionItems, preconCards, precons, printings, sets } from "../../db/schema";
import { chainArt } from "../cards/chain-art";
import { storeCardUrl } from "../stores/links";
import type { Store } from "../stores/rows";
import { wishlistPrintingLabel } from "../wishlist/printing-label";
import { compareNames } from "../person-name";
import type { ThirdPartyName } from "../person-name/brand";
import { answerStandalone, type Answer } from "../social/spare-request-rules";
import { loadIncomingAsks, type IncomingAsk } from "../social/spare-requests";
import { loadIncomingOffers, offerAsAsk, type IncomingOffer } from "../social/spare-offers";
import { loadFriendShareBox, loadFriendSpareList, loadFriendSpares, type FriendSpare } from "../social/spares";
import { noticeTradeMatches } from "../social/trade-match";
import { SHARE_ROW_HASH } from "../social/client-rules";
import { captureServerError } from "../sentry/capture";
import { loadNewSetFits, type NewSetFits } from "./new-set-fits";
import { loadReleaseColourFits } from "../releases/fits";
import { RELEASE_LEAD_DAYS, releaseByCode } from "../releases/records";
import { arcAhead, teaserMonday } from "../releases/story";
import { arcById } from "../lore/arcs";
import { mondayOf } from "../lore/schedule";
import { loreEnabled } from "../lore/flag";
import { loadTradeFeedSides, tradeFeedKey, type TradeFeedSides } from "../social/trade-feed";
import { availableFeedKinds } from "./flag";
import type { FeedFriend } from "../social/feed-items";
import { isSpareShareEvent, isTradeEvent, leadStory, TRADE_WAITING_EVENTS, type FeedKind, type SpareShareEvent, type TradeEvent } from "./kinds";
import { effectiveKinds, markFeedSeen, neverChose, readFeedPrefs } from "./prefs";
import type { DropSale } from "./drop-lines";
import { loadFeed, type FeedItem, type FeedPost } from "./read";
import { readerZone, rollTradeMatches, rollZone } from "./rollup";
import { wizardsOutRoute } from "../push/wizards-out";
import { parseCatalogKey } from "../push/catalog-rule";
import { loadPostListTargets } from "../announcements/early-list-read";
import { reportSurvived } from "../sentry/survived";

type Executor = Pick<typeof db, "execute">;

/** The card an item is drawn with: the full card image (never the art crop) and the crop for the lead's backdrop. */
/** `colorIdentity`: the card's own, so a card with no art draws its identity gradient at card shape (`CommanderThumb`). */
export type FeedCard = { oracleId: string; name: string; image: string | null; art: string | null; colorIdentity: string[] | null; layout?: string | null };

/** One item, as the row and the lead draw it. Client-safe: plain data, the time as an ISO string. */
export type FeedView = {
  key: string;
  kind: FeedKind;
  at: string;
  unseen: boolean;
  /** The card. A combo's row draws the ∞ mark instead; its lead draws this, the piece the write added. Null for a card the catalog no longer holds. */
  card: FeedCard | null;
  /** The friend who is the news (trade match, spare request), by public id. */
  friend: FeedFriend | null;
  /**
   * Where the press goes in the app, or null when it opens a card's detail (`opens`), goes off the app (`outbound`), or has no press yet (spare request).
   * A Commander decklists post on Home carries BOTH: this, its See the lists (`withListTargets`, Announcements UI 6b),
   * the row's main press, and `outbound`, its Read the post beside it. Only while a list in it declares a commander.
   */
  href: string | null;
  /** The card whose shipped detail the press opens: a combo's first piece. */
  opens: string | null;
  /**
   * An address OFF the app the press opens in a new tab: a price drop's card at the reader's store, by the card details
   * link's own builder (`storeCardUrl`; Hugh's ruling 2026-10-27, the menu-home plan's product call 7, over the boards'
   * "Open the card"), or a Wizards post on magic.wizards.com (`wizardsPostUrl`), through the app's own redirect
   * `/out/wizards/<contentful id>` (`wizardsOutRoute`, Announcements UI 3b). Null on every other item.
   */
  outbound: string | null;
  /** A price drop's store (store preference), whose name its press reads. Absent, Mana Pool; on no other item. */
  store?: Store;
  /** A Wizards post (Secret Lair, Commander decklists, Wizards news): what its row and its lead draw. Null or absent on every other item. */
  post?: PostView | null;
  /**
   * A set release (Set release R9): its name, its Commander decks' count and its hero's three cards (left, headliner,
   * right), what Home's release card and its row draw. Absent on every other item.
   */
  release?: { code: string; name: string; decks: number; cards: FeedCard[]; /** The reader's decks some new card suits by colour (R3), once read; absent before. */ fitDecks?: number; /** Lore boost H4–H6: the release's arc while its first Monday is still ahead, with Lore on; absent otherwise. */ story?: { arc: string; weeks: number; startsOn: string; art: string | null } };
  /** A Card of the week piece (Lore handoff H1): what its row and its lead draw. Absent on every other item. */
  lore?: { title: string; hook: string; writer: string; arc: string | null; week: number; weeks: number | null };
  /** A new set's or precon's name. */
  name: string | null;
  /** A new set's card count. */
  setSize: number | null;
  /** A new precon's cards the reader owns, of its total. */
  owned: { owned: number; of: number } | null;
  /** A price drop's two figures, in cents. */
  drop: { fromCents: number; toCents: number; /** `SLD 2125` when the wishlist entry named a printing; null for "any printing". */ printing: string | null } | null;
  /** A precon's price alert (kind `price-drop`, `precon-drop.ts`); absent on a card's drop, whose figures are `drop`. */
  precon?: PreconDrop;
  /** A combo's two pieces by name, the piece the reader's write added, and its Spellbook variant (what the press opens the sheet for). */
  combo: { pieces: [string, string]; added: string; variantId: string | null } | null;
  /**
   * A spare request LEADING Home, while its ask is still open and the holder still offers the card (`loadIncomingAsks`):
   * the request to answer with Yes and No on the story itself (spare requests PR 3d, board `Friend-Side`). Absent on
   * every other item, and on a request no longer answerable, which stays a line.
   */
  ask?: LeadAsk;
  /**
   * A spare request that ANSWERS the reader's own ask (handoff call 10, Home's "Your request"): the holder's Yes or No.
   * Null on every other item, an incoming ask included. Its press goes to `/friends`, where Your requests lists it.
   */
  answer: Answer | null;
  /** A spare request item of an OFFER (You have it): the reader's own offer's answer, or an offer made to the reader. */
  offer?: true;
  /**
   * A trade match whose press opens the card's spares sheet with Ask (always, since `SOCIAL_FRIENDS_ENABLED` retired).
   * False on every other item.
   */
  askable: boolean;
  /**
   * A trade item (friend trades PR 2): the event it tells, the trade's id and the round's cards, read live (`trade-feed.ts`):
   * `theirs` is what the friend gives, `yours` what the reader gives. Absent on every other kind, and on a trade whose
   * sides are gone (the trade or the friendship), which drops from a push and draws no row.
   */
  trade?: { id: string; event: TradeEvent; theirs: FeedCard[]; yours: FeedCard[] };
  /**
   * A spare-share item (Social R3 addendum): `ask`, a friend asks the reader to share their spares; `granted`, the friend
   * the reader asked shared with them. Absent on every other kind, and on a malformed item, which draws the kicker alone.
   */
  spareShare?: {
    event: SpareShareEvent;
    /** Home only (`withSpareShareDetails`), an ask: the reader shares with the asker directly now, so the row is the receipt. */
    shared?: boolean;
    /** Home only, granted: what the sharer offers the reader, read when the row is (G6), never stored. Absent while unread. */
    counts?: { spares: number; wanted: number };
  };
  /**
   * A trade match rolled up with the same friend's other matches that reader-day (`rollTradeMatches`, Cart on your
   * wishlist Q1): every member's key, the row's own first (its ✕ dismisses them all), and their cards, newest first (the
   * picture fans them, the line names them). Absent on a single match, which stays the shipped row, and on every other kind.
   */
  rollup?: { keys: string[]; cards: FeedCard[] };
  /**
   * New cards for your decks (design round 2026-12-17): on a new set, the set's cards that suit the reader's decks (new
   * in the set, on the commander's EDHREC page, in the deck's colours, not already in it), best EDHREC rank first, and
   * the decks they suit, most cards first. The picture fans the first three; the line counts them. Absent while no deck
   * fits, or before EDHREC has the set: the shipped row.
   */
  fits?: { cards: FeedCard[]; decks: string[] };
  /** Home only (`withAnswerDetails`): what the answer's line says. Absent on a push. */
  answerDetail?: AnswerDetail;
};

/**
 * A Wizards post as drawn: its title, its summary (the excerpt), its hero (null: the post-glyph plate), and for a
 * Commander decklists post the lists out of those promised (null: no line).
 */
export type PostView = {
  title: string; summary: string | null; hero: string | null; lists: { n: number; of: number } | null;
  /** A Secret Lair drop's sale: its row says when instead of the summary while the sale is ahead (`drop-lines.ts`). */
  sale?: DropSale | null;
};

/**
 * The post's address, ONLY when it is an https page on magic.wizards.com: the ingest stores what the sitemap said, and a
 * press must never send a reader anywhere else. Anything else is null, and the row draws no press.
 */
export function wizardsPostUrl(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === "magic.wizards.com" ? u.toString() : null;
  } catch {
    return null;
  }
}

/**
 * A Commander decklists post's lists line: the lists stored, of those the post promised (never fewer than are stored).
 * None before the first list is out, and none on another kind.
 */
export function postLists(kind: FeedKind, post: Pick<FeedPost, "lists" | "promised">): { n: number; of: number } | null {
  if (kind !== "commander-decklists" || post.lists <= 0) return null;
  return { n: post.lists, of: Math.max(post.promised ?? post.lists, post.lists) };
}

/**
 * An answer's line: Yes points at the buy press in Shopping, unless the ask was `standalone` (asked for no list, so the
 * card may be on no deck's list); No names who else has a spare now (`others`, empty on a Yes).
 */
export type AnswerDetail = { others: ThirdPartyName[]; standalone: boolean };

/** What the lead story's Yes and No need: the request, the holder's spare count, the copies and deck the ask names. */
export type LeadAsk = {
  id: string; spare: number; copies: number; deckName: ThirdPartyName | null; daysLeft: number;
  /** The lead is an OFFER made to the reader (You have it): what the reader wants of the card; Yes and No answer the offer. */
  offer?: { want: number };
};

export type HomeFeed =
  /**
   * Nothing in the window and something to offer: `offer`, the kinds the offer line's boxes hold; `on`, the kinds already
   * on (the reader never chose), which the quiet line names over it. `on` empty: the offer line alone.
   */
  | { chosen: false; offer: FeedKind[]; on: FeedKind[] }
  | {
      chosen: true; on: FeedKind[]; items: FeedView[]; unseen: number; lead: FeedView | null;
      /**
       * The offer line's boxes (announcements call 3): the kinds still off, while the reader has never chosen and the
       * window holds items. Absent or empty, What's new draws no offer line.
       */
      offer?: FeedKind[];
      /** The Upcoming drops group (`withUpcoming`): Secret Lair posts whose sale is ahead, soonest first. Absent or empty, no group. */
      upcoming?: FeedView[];
    };

/** One card from each new set: a mythic, then a rare, then the lowest collector number, with an image. */
export function setCardsQuery(codes: readonly string[]) {
  return sql`select distinct on (sp.set_code) sp.set_code as code, ss.card_count as size,
      sc.oracle_id as oracle_id, sc.name as name, sc.color_identity as identity,
      coalesce(sp.image_uri, sc.image_uri) as image, coalesce(sp.art_crop_uri, sc.art_crop_uri) as art
    from ${printings} sp
    join ${cards} sc on sc.oracle_id = sp.oracle_id
    join ${sets} ss on ss.code = sp.set_code
    where sp.set_code = any(${sql.param([...codes])}::text[]) and coalesce(sp.image_uri, sc.image_uri) is not null
    order by sp.set_code,
      case coalesce(sp.rarity, sc.rarity) when 'mythic' then 0 when 'rare' then 1 else 2 end,
      sp.collector_number`;
}

/** Each new precon's commander (its first, by position), drawn from the precon's own printing where it names one. */
export function preconCommandersQuery(files: readonly string[]) {
  return sql`select distinct on (pc.file_name) pc.file_name as file_name,
      pcc.oracle_id as oracle_id, pcc.name as name, pcc.color_identity as identity,
      coalesce(pcp.image_uri, pcc.image_uri) as image, coalesce(pcp.art_crop_uri, pcc.art_crop_uri) as art
    from ${preconCards} pc
    join ${cards} pcc on pcc.oracle_id = pc.oracle_id
    left join ${printings} pcp on pcp.scryfall_id = pc.scryfall_id
    where pc.file_name = any(${sql.param([...files])}::text[]) and pc.is_commander
    order by pc.file_name, pc.position`;
}

/**
 * How many of each new precon's cards the reader owns, of its total. A card is capped ONCE at its copies the precon
 * needs in all: `precon_cards` keeps a row per printing and commander status, so two rows of five Plains need ten
 * between them, and the reader's three count three, not six. The total also counts the copies the ingest could not map
 * to a card (`precons.unmapped_count`): the deck is that big, though the reader can own none of those.
 */
export function preconOwnedQuery(userId: string, files: readonly string[]) {
  return sql`select pn.file_name as file_name, (sum(pn.need) + max(pr.unmapped_count))::int as total,
      sum(least(pn.need, coalesce(oc.n, 0)))::int as owned
    from (select po.file_name as file_name, po.oracle_id as oracle_id, sum(po.quantity) as need
          from ${preconCards} po
          where po.file_name = any(${sql.param([...files])}::text[])
          group by po.file_name, po.oracle_id) pn
    join ${precons} pr on pr.file_name = pn.file_name
    left join (select oci.oracle_id as oracle_id, sum(oci.quantity) as n from ${collectionItems} oci
               where oci.user_id = ${userId} group by oci.oracle_id) oc on oc.oracle_id = pn.oracle_id
    group by pn.file_name`;
}

/** The stored kinds' cards, by oracle id. */
export function feedCardsQuery(ids: readonly string[]) {
  return sql`select fc.oracle_id as oracle_id, fc.name as name, fc.color_identity as identity, fc.image_uri as image, fc.art_crop_uri as art, fc.layout as layout
    from ${cards} fc where fc.oracle_id = any(${sql.param([...ids])}::uuid[])`;
}

type CardRow = { oracle_id: string; name: string; identity: string[] | null; image: string | null; art: string | null; layout?: string | null };
const toCard = (r: CardRow): FeedCard => ({ oracleId: r.oracle_id, name: r.name, image: r.image, art: r.art, colorIdentity: r.identity ?? null, ...(r.layout ? { layout: r.layout } : {}) });

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

type Pieces = { cards?: { oracleId?: unknown; name?: unknown }[]; added?: unknown[] };

/** A combo's two pieces and the added one, from the writer's own `data`, or null when it is not that shape. */
export function comboPieces(data: Record<string, unknown>): { pieces: [string, string]; added: string; first: string } | null {
  const d = data as Pieces;
  const list = Array.isArray(d.cards) ? d.cards : [];
  if (list.length !== 2) return null;
  const [a, b] = list;
  if (typeof a.name !== "string" || typeof b.name !== "string" || typeof a.oracleId !== "string") return null;
  const addedId = Array.isArray(d.added) ? d.added[0] : undefined;
  const added = list.find((c) => c.oracleId === addedId)?.name;
  return { pieces: [a.name, b.name], added: typeof added === "string" ? added : a.name, first: a.oracleId };
}

/** The view of every item, given what the catalog lookups found. Pure, so the tests need no database. */
export function toViews(
  items: readonly FeedItem[],
  found: {
    sets: Map<string, FeedCard & { size: number | null }>;
    precons: Map<string, FeedCard>;
    owned: Map<string, { owned: number; of: number }>;
    cards: Map<string, FeedCard>;
    /** A trade match's press asks (always, since `SOCIAL_FRIENDS_ENABLED` retired). */
    askable?: boolean;
    /** Each trade item's round cards, by `tradeFeedKey` (`loadTradeFeedSides`). Optional: the other readers of `toViews` carry no trade. */
    tradeSides?: Map<string, TradeFeedSides>;
  },
  /** The reader's store: a price drop's press goes there. The drops read are already that store's (`storedFeedBranch`). */
  store: Store = "manapool",
): FeedView[] {
  return items.map((item): FeedView => {
    const base = {
      key: item.key,
      kind: item.kind,
      at: item.createdAt.toISOString(),
      unseen: item.unseen,
      friend: null,
      href: null,
      opens: null,
      outbound: null,
      post: null,
      name: null,
      setSize: null,
      owned: null,
      drop: null,
      combo: null,
      answer: null,
      askable: false,
    } satisfies Omit<FeedView, "card">;
    if (item.kind === "new-set") {
      const s = found.sets.get(item.code) ?? null;
      return { ...base, card: s && { oracleId: s.oracleId, name: s.name, image: s.image, art: s.art, colorIdentity: s.colorIdentity }, href: item.href, name: item.name, setSize: s?.size ?? null };
    }
    if (item.kind === "new-precon") {
      return { ...base, card: found.precons.get(item.fileName) ?? null, href: item.href, name: item.name, owned: found.owned.get(item.fileName) ?? null };
    }
    if (item.kind === "release") {
      const r = item.release;
      const toCard = (x: (typeof r.cards)[number]) => ({ oracleId: x.oracleId, name: x.name, image: x.image, art: x.art, colorIdentity: x.identity });
      const cards = r.cards.map(toCard);
      // The row's card is the headliner (by its position, `toRelease`), else the first hero card the catalog has.
      const lead = r.headliner ?? r.cards[0] ?? null;
      return { ...base, card: lead && toCard(lead), href: item.href, name: r.name, release: { code: r.code, name: r.name, decks: r.decks, cards } };
    }
    if (item.kind === "lore") {
      const l = item.lore;
      const card = l.card && l.oracleId ? { oracleId: l.oracleId, name: l.card, image: l.image, art: l.art, colorIdentity: null } : null;
      return { ...base, card, href: item.href, name: l.title, lore: { title: l.title, hook: l.hook, writer: l.writer, arc: l.arc, week: l.week, weeks: l.weeks } };
    }
    if ("post" in item) {
      const p = item.post;
      return {
        ...base,
        card: null,
        // Through the app's own out route (Announcements UI 3b), which checks the host again at the press; the host rule
        // here decides only whether the row has a press at all.
        outbound: wizardsPostUrl(p.url) ? wizardsOutRoute(item.kind, item.key) : null,
        post: { title: p.title, summary: p.excerpt, hero: p.hero, lists: postLists(item.kind, p), sale: p.sale ?? null },
      };
    }
    const card = item.oracleId ? found.cards.get(item.oracleId) ?? null : null;
    const friend = item.friend;
    switch (item.kind) {
      case "price-drop": {
        const precon = preconDrop(item.data);
        if (precon) {
          return { ...base, card: (precon.file && found.precons.get(precon.file)) || null, outbound: precon.url, precon, ...(store === "manapool" ? {} : { store }) };
        }
        const from = num(item.data.fromCents);
        const to = num(item.data.toCents);
        const set = typeof item.data.setCode === "string" ? item.data.setCode : null;
        const number = typeof item.data.collectorNumber === "string" ? item.data.collectorNumber : null;
        const printing = set !== null && number !== null ? wishlistPrintingLabel({ setCode: set, collectorNumber: number }) : null;
        const drop = from !== null && to !== null ? { fromCents: from, toCents: to, printing } : null;
        // The card at the reader's store, every printing (the card details link, `storeCardUrl`): no store has a page
        // for one printing that the app can build (Mana Pool measured 2026-11-22, `manapool/links.ts`), so a drop on a
        // named printing links the same search. A card the catalog no longer holds has no name to send, and draws no press.
        return { ...base, card, outbound: card ? storeCardUrl(store, card.name, card.layout) : null, drop, ...(store === "manapool" ? {} : { store }) };
      }
      case "trade-match":
        // The card's modal opens on landing (signature card call 9): `?spare=` names it.
        return { ...base, card, friend, askable: found.askable === true, href: friend ? `/friends/${encodeURIComponent(friend.publicId)}/spares${item.oracleId ? `?spare=${encodeURIComponent(item.oracleId)}` : ""}` : null };
      case "trade": {
        const tradeId = typeof item.data.trade === "string" ? item.data.trade : null;
        const round = isTradeRound(item.data.round) ? item.data.round : null;
        const event = item.data.event;
        const sides = tradeId !== null && round !== null ? found.tradeSides?.get(tradeFeedKey(tradeId, round)) : undefined;
        const href = friend && tradeId ? `/friends/${encodeURIComponent(friend.publicId)}/spares?trade=${encodeURIComponent(tradeId)}` : null;
        // Missing sides (the trade or the friendship is gone, or the item is malformed): no `trade`, and `withTradeSides` drops the row.
        if (!sides || sides.theirs.length === 0 || sides.yours.length === 0 || !tradeId || !isTradeEvent(event)) return { ...base, card: null, friend, href };
        return { ...base, card: sides.theirs[0] ?? null, friend, href, trade: { id: tradeId, event, theirs: sides.theirs, yours: sides.yours } };
      }
      case "combo": {
        const c = comboPieces(item.data);
        return { ...base, card, opens: c?.first ?? item.oracleId, combo: c && { pieces: c.pieces, added: c.added, variantId: item.variantId } };
      }
      case "spare-share": {
        // Both events land on the friend's page: the sharer on its share box, washed (N4); the asker on its Spares tab.
        const event = item.data.event;
        const href = friend ? `/friends/${encodeURIComponent(friend.publicId)}${event === "granted" ? "/spares" : `#${SHARE_ROW_HASH}`}` : null;
        return { ...base, card: null, friend, href, ...(isSpareShareEvent(event) ? { spareShare: { event } } : {}) };
      }
      case "spare-request":
        return item.answer ? { ...base, card, friend, answer: item.answer, href: "/friends", ...(item.offer ? { offer: true as const } : {}) } : { ...base, card, friend, ...(item.offer ? { offer: true as const } : {}) };
    }
  });
}

/**
 * The catalog lookups for these items, each skipped when nothing asks for it. A stored kind's card is drawn down the
 * chain card details uses (\`chainArt\`: the reader's own printing, else the one details opens on), so its hover preview
 * and its press show one picture; the catalog's representative stays where the chain has none.
 */
export async function lookups(userId: string, items: readonly FeedItem[], q: Executor, _env: NodeJS.ProcessEnv, store: Store) {
  const codes = items.flatMap((i) => (i.kind === "new-set" ? [i.code] : []));
  const files = items.flatMap((i) => (i.kind === "new-precon" ? [i.fileName] : []));
  // A price alert's deck is drawn with its commander, as a new precon is; how much of it the reader owns is not said.
  const alerted = items.flatMap((i) => (i.kind === "price-drop" ? preconDrop(i.data)?.file ?? [] : []));
  const faces = [...new Set([...files, ...alerted])];
  const ids = [
    ...new Set(
      items.flatMap((i) => {
        if (i.kind === "new-set" || i.kind === "new-precon" || i.kind === "lore" || i.kind === "release" || "post" in i) return [];
        // A combo's row draws its mark, but as the lead story it is drawn with the piece the reader's write added.
        return i.oracleId ? [i.oracleId] : [];
      }),
    ),
  ];
  const tradeRefs = items.flatMap((i) => {
    if (i.kind !== "trade") return [];
    const { trade, round } = i.data;
    return typeof trade === "string" && isTradeRound(round) ? [{ trade, round }] : [];
  });
  const run = <R extends Record<string, unknown>>(query: SQL, when: boolean) => (when ? q.execute<R>(query).then((r) => r.rows as R[]) : Promise.resolve([] as R[]));
  const [setRows, preconRows, ownedRows, cardRows, art, tradeSides] = await Promise.all([
    run<CardRow & { code: string; size: number | null }>(setCardsQuery(codes), codes.length > 0),
    run<CardRow & { file_name: string }>(preconCommandersQuery(faces), faces.length > 0),
    run<{ file_name: string; total: number; owned: number }>(preconOwnedQuery(userId, files), files.length > 0),
    run<CardRow>(feedCardsQuery(ids), ids.length > 0),
    chainArt(userId, null, ids, store),
    loadTradeFeedSides(userId, tradeRefs, q),
  ]);
  return {
    sets: new Map(setRows.map((r) => [r.code, { ...toCard(r), size: r.size === null ? null : Number(r.size) }])),
    precons: new Map(preconRows.map((r) => [r.file_name, toCard(r)])),
    owned: new Map(ownedRows.map((r) => [r.file_name, { owned: Number(r.owned), of: Number(r.total) }])),
    cards: new Map(cardRows.map((r) => [r.oracle_id, { ...toCard(r), image: art.get(r.oracle_id) ?? r.image }])),
    askable: true,
    tradeSides,
  };
}

/**
 * Each new-set row's fits (`loadNewSetFits`), by its set code, the first fitting card as its picture. A set no deck fits
 * keeps the shipped row. Pure.
 */
export function withSetFits(views: FeedView[], items: readonly FeedItem[], fits: ReadonlyMap<string, NewSetFits>): FeedView[] {
  if (fits.size === 0) return views;
  const codeByKey = new Map(items.flatMap((i) => (i.kind === "new-set" ? [[i.key, i.code] as const] : [])));
  return views.map((v) => {
    const code = v.kind === "new-set" ? codeByKey.get(v.key) : undefined;
    const f = code ? fits.get(code) : undefined;
    // The row's picture is the first fitting card, and the fan the next two (H1): the set's own showcase card gives way.
    return f && f.cards.length > 0 ? { ...v, card: f.cards[0], fits: f } : v;
  });
}

/** Each release's count of the reader's decks its new cards suit by colour, by main code. */
export async function loadReleaseDeckCounts(userId: string, codes: readonly string[], q: Executor): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const code of codes) {
    const record = releaseByCode(code);
    if (!record) continue;
    out.set(code, (await loadReleaseColourFits(userId, record.codes, q)).length);
  }
  return out;
}

/** The release rows with the reader's fitting decks' count (`fitDecks`). Pure. */
export function withReleaseFits(views: FeedView[], counts: ReadonlyMap<string, number>): FeedView[] {
  if (counts.size === 0) return views;
  return views.map((v) => (v.release && counts.has(v.release.code) ? { ...v, release: { ...v.release, fitDecks: counts.get(v.release.code) } } : v));
}

/**
 * The release rows' story teaser (Lore boost H4–H6): the record's arc, while its first piece is still ahead and Lore is
 * on for the reader. The art is the record's story printing as the feed read it. Pure.
 */
export function withReleaseStory(views: FeedView[], items: readonly FeedItem[], now: Date, lore: boolean): FeedView[] {
  if (!lore) return views;
  const art = new Map(items.flatMap((i) => (i.kind === "release" ? [[i.release.code, i.release.storyArt] as const] : [])));
  return views.map((v) => {
    const record = v.release ? releaseByCode(v.release.code) : null;
    const arc = record?.loreArc ? arcById(record.loreArc) : null;
    if (!v.release || !arc || !arcAhead(arc, now)) return v;
    return { ...v, release: { ...v.release, story: { arc: arc.name, weeks: arc.weeks.length, startsOn: teaserMonday(mondayOf(arc, 1)), art: art.get(v.release.code) ?? null } } };
  });
}

/** The release items inside their lead window (`RELEASE_LEAD_DAYS` from the item's moment), which lead seen or not. Pure. */
export function releaseLeadKeys(views: readonly FeedView[], now: Date): string[] {
  const window = RELEASE_LEAD_DAYS * 24 * 60 * 60 * 1000;
  return views.flatMap((v) => (v.kind === "release" && now.getTime() - new Date(v.at).getTime() < window ? [v.key] : []));
}

/** The kinds the offer holds: while the reader has never chosen, every available kind not already on; else none. */
function offerKinds(prefs: Awaited<ReturnType<typeof readFeedPrefs>>, available: FeedKind[], on: FeedKind[]): FeedKind[] {
  return neverChose(prefs) ? available.filter((k) => !on.includes(k)) : [];
}

/**
 * The first-run Choose your news row's boxes: the kinds What's new's offer would hold (`offerKinds`), or null once the
 * reader has chosen or nothing is left to offer, when the row stays the link to Settings. One prefs read, made on a
 * first run only, so a Home past onboarding pays nothing for it.
 */
export async function loadFeedOffer(
  userId: string, env: NodeJS.ProcessEnv, q: Executor & Pick<typeof db, "select"> = db,
): Promise<FeedKind[] | null> {
  const available = availableFeedKinds(env);
  const prefs = await readFeedPrefs(userId, q);
  const effective = effectiveKinds(prefs);
  const offer = offerKinds(prefs, available, available.filter((k) => effective.includes(k)));
  return offer.length > 0 ? offer : null;
}

/**
 * Home's What's new for this reader. The lead story is the first unseen item by
 * `LEAD_PRIORITY` (`leadStory`), and it leaves the list it heads.
 */
export async function loadHomeFeed(
  userId: string, env: NodeJS.ProcessEnv, now: Date, q: Executor & Pick<typeof db, "select"> = db, store: Store = "manapool",
): Promise<HomeFeed | null> {
  const available = availableFeedKinds(env);
  const prefs = await readFeedPrefs(userId, q);
  const effective = effectiveKinds(prefs);
  const on = available.filter((k) => effective.includes(k));
  // No kind on: the offer only while the reader has never chosen. A reader who closed it or turned every kind off has
  // chosen, and is never asked again (small items 6, item 6): What's new says why the box is empty instead.
  if (on.length === 0) return neverChose(prefs) ? { chosen: false, offer: available, on: [] } : { chosen: true, on: [], items: [], unseen: 0, lead: null };
  const items = await loadFeed(userId, env, now, q);
  // A reader who never chose is offered the kinds still off for as long as they have not chosen (announcements call 3):
  // with nothing in the window, as the offer line under the quiet line (small items 5, `Offer-Empty`); with items, as the
  // offer line at the foot of What's new, since ending it at the first item would end it at the first Wizards post. It
  // leaves out the default-on kinds already on: its boxes start empty and it saves only what it offers, so an unticked
  // default would read as turned off.
  const offer = offerKinds(prefs, available, on);
  if (items.length === 0 && offer.length > 0) return { chosen: false, offer, on };
  // Every decklists post's See the lists in ONE read beside the catalog lookups, never one per row.
  const posts = items.flatMap((i) => {
    const id = i.kind === "commander-decklists" ? parseCatalogKey(i.kind, i.key) : null;
    return id ? [id] : [];
  });
  // An ask or offer that still waits leads whether or not it was seen (Q16 A), so they are read beside the lookups, and
  // only when the feed holds a spare-request row that is not an answer. The ask waits on the friend's side whatever the
  // feed shows, so the match is by card and asker: one open ask per asker and card (the index).
  const waiting = items.some((i) => i.kind === "spare-request" && !("answer" in i && i.answer));
  // The trade-match roll-up's day is the reader's (Q1), judged as the push cap judges it: read only when a match is here.
  const matches = items.some((i) => i.kind === "trade-match");
  // New cards for your decks (H1/H2): read only when a new set is in What's new. Its own failure leaves the shipped row.
  const newSets = items.flatMap((i) => (i.kind === "new-set" ? [i.code] : []));
  // A release's line counts the reader's decks its new cards suit by colour (R9, C22). Its own failure drops the count.
  const releases = items.flatMap((i) => (i.kind === "release" ? [i.release.code] : []));
  const [found, targets, asks, offers, zone, setFits, releaseFits] = await Promise.all([
    lookups(userId, items, q, env, store),
    loadPostListTargets(posts, now, q),
    waiting ? loadIncomingAsks(userId, env, now, q) : Promise.resolve([] as IncomingAsk[]),
    waiting ? loadIncomingOffers(userId, now, q) : Promise.resolve([] as IncomingOffer[]),
    matches ? readerZone(userId, q) : Promise.resolve(null),
    loadNewSetFits(userId, newSets, q).catch((error: unknown) => {
      captureServerError("feed.new-set-fits", error);
      return new Map<string, NewSetFits>();
    }),
    loadReleaseDeckCounts(userId, releases, q).catch((error: unknown) => {
      captureServerError("feed.release-fits", error);
      return new Map<string, number>();
    }),
  ]);
  const views = withReleaseStory(withReleaseFits(rollTradeMatches(withTradeSides(withListTargets(withSetFits(toViews(items, found, store), items, setFits), targets)), rollZone(zone)), releaseFits), items, now, loreEnabled(env));
  const incoming = [...asks, ...offers.map(offerAsLeadAsk)];
  // A release leads Home for its first days whether or not it was seen (R9, C4), as a waiting ask does.
  const open = new Set([...answerableKeys(views, asks, offers.map(offerAsLeadAsk)), ...releaseLeadKeys(views, now)]);
  const feed = offer.length > 0 ? { ...splitLead(views, on, open), offer } : splitLead(views, on, open);
  const standalone = new Set(items.flatMap((i) => ("answer" in i && i.answer && answerStandalone(i.data) ? [i.key] : [])));
  const [answered, shareDetails] = await Promise.all([answerDetails(userId, feed, standalone), spareShareDetails(userId, feed)]);
  const detailed = withSpareShareDetails(answered, shareDetails);
  return waiting ? withAsks(detailed, incoming) : detailed;
}

type SpareShareDetail = { shared?: boolean; counts?: { spares: number; wanted: number }; gone?: true };

/**
 * Each spare-share row's live detail, by item key, read when Home is (G6): an ask, whether the reader shares with the
 * asker directly now (the receipt); granted, how many cards the sharer spares the reader and how many are on the
 * reader's wishlist, by the friend page's own read (the grant joined on the reader). One read per friend and event,
 * however many of that friend's rows the page holds, and none on a feed with no spare-share row. A granted row whose
 * grant is gone (the list reads null: unshared or unfriended) is marked `gone`, and `withSpareShareDetails` drops it.
 */
export async function spareShareDetails(userId: string, feed: HomeFeed): Promise<Map<string, SpareShareDetail>> {
  const out = new Map<string, SpareShareDetail>();
  if (!feed.chosen) return out;
  const rows = [...(feed.lead ? [feed.lead] : []), ...feed.items].filter((v) => v.spareShare && v.friend);
  const reads = new Map<string, Promise<SpareShareDetail | null>>();
  const read = (event: SpareShareEvent, publicId: string): Promise<SpareShareDetail | null> => {
    const key = `${event}:${publicId}`;
    const cached = reads.get(key);
    if (cached) return cached;
    // A failed read leaves that row as its push said (no receipt, no counts) rather than failing Home, and is reported.
    const next = (async (): Promise<SpareShareDetail | null> => {
      try {
        if (event === "ask") {
          const box = await loadFriendShareBox(userId, publicId);
          return { shared: box?.shared === true };
        }
        const list = await loadFriendSpareList(userId, publicId, true);
        return list ? { counts: { spares: list.lines.length, wanted: list.lines.filter((l) => l.onWishlist).length } } : { gone: true };
      } catch (e) {
        captureServerError("feed.spare-share-detail", e);
        return null;
      }
    })();
    reads.set(key, next);
    return next;
  };
  await Promise.all(rows.map(async (v) => {
    const d = await read(v.spareShare!.event, v.friend!.publicId);
    if (d) out.set(v.key, d);
  }));
  return out;
}

/** The spare-share rows' details (`spareShareDetails`) attached by key. Pure, for the tests. */
export function withSpareShareDetails(feed: HomeFeed, details: ReadonlyMap<string, SpareShareDetail>): HomeFeed {
  if (!feed.chosen || details.size === 0) return feed;
  const attach = (v: FeedView): FeedView => {
    const d = v.spareShare ? details.get(v.key) : undefined;
    if (!d || !v.spareShare) return v;
    const { gone: _gone, ...rest } = d;
    return { ...v, spareShare: { ...v.spareShare, ...rest } };
  };
  const live = (v: FeedView) => !(v.spareShare && details.get(v.key)?.gone);
  return { ...feed, lead: feed.lead && live(feed.lead) ? attach(feed.lead) : null, items: feed.items.filter(live).map(attach) };
}

/**
 * Each Commander decklists post's See the lists (`href`), given every post's address by Contentful id
 * (`loadPostListTargets`, one read for the page). A post with none keeps its one press. Pure, for the tests.
 */
export function withListTargets(views: FeedView[], targets: ReadonlyMap<string, string>): FeedView[] {
  if (targets.size === 0) return views;
  return views.map((v) => {
    if (v.kind !== "commander-decklists") return v;
    const id = parseCatalogKey(v.kind, v.key);
    const href = id === null ? undefined : targets.get(id);
    return href ? { ...v, href } : v;
  });
}

/**
 * Each answer item's line (`AnswerDetail`). Who else offers the card is read only for a No, in ONE friend-spares read
 * over those cards (the grant rule every spares surface reads), and never on a feed with no answer in it.
 */
async function answerDetails(userId: string, feed: HomeFeed, standalone: ReadonlySet<string>): Promise<HomeFeed> {
  if (!feed.chosen) return feed;
  const views = [...(feed.lead ? [feed.lead] : []), ...feed.items];
  if (!views.some((v) => v.answer)) return feed;
  const noCards = [...new Set(views.flatMap((v) => (v.answer === "no" && v.card ? [v.card.oracleId] : [])))];
  const spares = noCards.length === 0 ? [] : await loadFriendSpares(userId, noCards, "feed");
  return withAnswerDetails(feed, spares, standalone);
}

/** The answers' lines, given the friends' spares of the declined cards and the keys of standalone asks' answers. Pure, for the tests. */
export function withAnswerDetails(
  feed: HomeFeed, spares: readonly Pick<FriendSpare, "oracleId" | "spare" | "friend">[], standalone: ReadonlySet<string> = new Set(),
): HomeFeed {
  if (!feed.chosen) return feed;
  const detail = (v: FeedView): FeedView => {
    if (!v.answer) return v;
    const others = v.answer !== "no" || !v.card ? [] : spares
      .filter((s) => s.oracleId === v.card!.oracleId && s.friend.publicId !== v.friend?.publicId)
      .sort((x, y) => y.spare - x.spare || compareNames(x.friend.displayName, y.friend.displayName))
      .map((s) => s.friend.displayName);
    return { ...v, answerDetail: { others, standalone: standalone.has(v.key) } };
  };
  return { ...feed, lead: feed.lead && detail(feed.lead), items: feed.items.map(detail) };
}

/** An incoming offer as the lead's ask: the offer's own parts, plus what the reader wants of the card. */
const offerAsLeadAsk = (o: IncomingOffer): IncomingAsk & { offer: { want: number } } => ({ ...offerAsAsk(o), offer: { want: o.want } });

/**
 * Each answerable spare request, the lead's and every row's, with its ask attached (Q18 A: a row answers in place), by
 * card and asker among `asks`; a row whose ask is not among them keeps its line. One read serves the whole feed. Pure, for the tests.
 */
export function withAsks(feed: HomeFeed, asks: readonly (IncomingAsk & { offer?: { want: number } })[]): HomeFeed {
  if (!feed.chosen) return feed;
  const attach = (v: FeedView): FeedView => {
    if (v.kind !== "spare-request" || v.answer || !v.card || !v.friend) return v;
    const { card, friend } = v;
    const ask = asks.find((a) => a.oracleId === card.oracleId && a.asker.publicId === friend.publicId && (a.offer !== undefined) === Boolean(v.offer));
    return ask ? { ...v, ask: { id: ask.id, spare: ask.spare, copies: ask.copies, deckName: ask.deckName, daysLeft: ask.daysLeft, ...(ask.offer ? { offer: ask.offer } : {}) } } : v;
  };
  return { ...feed, lead: feed.lead && attach(feed.lead), items: feed.items.map(attach) };
}

/** A trade round's number as the feed stores it: a whole number from 1. */
const isTradeRound = (r: unknown): r is number => typeof r === "number" && Number.isInteger(r) && r >= 1;

/** Drops a trade row whose sides could not be read: it would draw a bare kicker, and lead or count as unseen. Pure, for the tests. */
export function withTradeSides(views: FeedView[]): FeedView[] {
  return views.filter((v) => v.kind !== "trade" || v.trade !== undefined);
}

/**
 * The keys of the rows still open to answer: a spare-request row whose ask or offer is still open (the read holds only
 * those), and a trade offer or counter with its sides drawn (the feed's `standing` already holds it to an open round
 * offered by the friend, friend trades PR 2). Pure, for the tests.
 */
export function answerableKeys(views: readonly FeedView[], asks: readonly IncomingAsk[], offers: readonly IncomingAsk[]): Set<string> {
  const keys = new Set<string>();
  for (const v of views) {
    if (v.kind === "trade") {
      if (v.trade && TRADE_WAITING_EVENTS.includes(v.trade.event)) keys.add(v.key);
      continue;
    }
    if (v.kind !== "spare-request" || v.answer || !v.card || !v.friend) continue;
    const { card, friend } = v;
    if ((v.offer ? offers : asks).some((a) => a.oracleId === card.oracleId && a.asker.publicId === friend.publicId)) keys.add(v.key);
  }
  return keys;
}

/** The lead out of the list, by the shared rule; the head's count is every unseen item, the lead's included. */
export function splitLead(views: FeedView[], on: FeedKind[], answerable: ReadonlySet<string> = new Set()): HomeFeed {
  const lead = leadStory(views.map((v) => ({ ...v, createdAt: new Date(v.at) })), answerable);
  const leadView = lead ? views.find((v) => v.key === lead.key) ?? null : null;
  return {
    chosen: true,
    on,
    lead: leadView,
    items: leadView ? views.filter((v) => v.key !== leadView.key) : views,
    unseen: views.filter((v) => v.unseen).length,
  };
}

/**
 * The Home visit's writes, for `after()`, with the clock the page rendered at: an item that arrives after the render
 * stays unseen. Each write fails alone and quietly; nothing on the page was drawn from either.
 */
export function homeFeedAfter(userId: string, env: NodeJS.ProcessEnv, now: Date): () => Promise<void> {
  return async () => {
    try {
      await markFeedSeen(userId, env, now);
    } catch (error) {
      reportSurvived("feed.seen-write", error);
      // not a fallback: the cursor stays where it was, so the items read as unseen once more next visit.
      console.error("home: the feed's seen write failed", error instanceof Error ? error.message : "");
    }
    try {
      await noticeTradeMatches(userId, env);
    } catch (error) {
      reportSurvived("feed.trade-match-notice", error);
      // not a fallback: the next visit notices again; the dedupe key makes that idempotent.
      console.error("home: the trade-match notice failed", error instanceof Error ? error.message : "");
    }
  };
}
