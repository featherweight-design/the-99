// /friends/[publicId]/spares: a friend's Spares tab, the last since Decks became the default (Hugh, 2026-10-30; menu and
// Home PR 7). View only. The friend's own threshold and keeps have already filtered it (`loadFriendSpareList`), so it
// agrees with the stand-ins modal and the feed. Each tab answers the friendship itself: a tab press reuses
// the mounted layout, which does not run again.
import { notFound } from "next/navigation";
import { requireUserId } from "../../../../../lib/auth";
import { loadFriend } from "../../../../../lib/social/access";
import { isUuid } from "../../../../../lib/social/rules";
import { catalogCardName, friendShareBox, friendSpareList } from "../../../../../lib/social/friend-page-data";
import { loadPrices } from "../../../../../lib/decks/price-query";
import { readerStoreForPage } from "../../../../../lib/stores/preference";
import { loadDecksNeeding } from "../../../../../lib/decks/deck-need";
import { parseSpareParams } from "../../../../../lib/social/spare-browse";
import { loadAskedOf, loadOfferedTo, loadOwnSparesFor, loadPromisedTo, loadTrade, loadTradePrints, loadTradesWith, tradePricesOf } from "../../../../../lib/social/trade-reads";
import { withPrints } from "../../../../../lib/social/held-prints";
import { resolveTradeBack } from "../../../../../lib/social/trade-back";
import { captureServerError } from "../../../../../lib/sentry/capture";
import { FriendSparesTab } from "../../../../../components/social/friend-spares-tab";
import { reportSurvived } from "../../../../../lib/sentry/survived";

// Spare requests (signature card calls 8 and 9): a tile opens the card's modal with Ask, and `?spare={oracleId}` opens it
// on landing; a spare gone since draws a toast naming the card, its name read from the catalog.
export default async function FriendSparesPage({
  params,
  searchParams,
}: {
  params: Promise<{ publicId: string }>;
  /** Optional: the tab's tests call it with params alone. */
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const userId = await requireUserId();
  const { publicId } = await params;
  // The reader's store prices the modal's buy tag, as its link goes there.
  // Friend trades (no switch: Hugh's ruling): the trades with this friend and the reader's own spares as they see them.
  const now = new Date();
  const [friend, spares, store, withThem, own, box] = await Promise.all([
    loadFriend(userId, publicId),
    friendSpareList(userId, publicId, true),
    readerStoreForPage(userId),
    loadTradesWith(userId, publicId, now),
    loadOwnSparesFor(userId, publicId),
    // Ask {name} to share (Social R3 addendum): the reader's last ask, for the held press. The layout's read, cached.
    friendShareBox(userId, publicId).catch((e: unknown) => { captureServerError("friend.share-box", e); return null; }),
  ]);
  if (!friend) notFound();
  const yours = own ?? [];
  const query = (await searchParams) ?? {};
  const raw = query.spare;
  // The tab's search, filters and order ride the address, so a shared or reloaded link draws the same list.
  const view = parseSpareParams(new URLSearchParams(Object.entries(query).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : []))));
  // Lowercased: the catalog's ids are, and both lookups below compare as strings.
  const spare = isUuid(raw) ? raw.toLowerCase() : null;
  // A card the friend still offers opens its modal; any other names the card for the toast (the catalog's name).
  const offered = spare !== null && (spares?.lines.some((l) => l.oracleId === spare) ?? false);
  // The modal's buy tag prices the card as Shopping does (`loadPrices`: one printing per card, cheapest live first).
  // A failed read degrades to the bare tag, never the page.
  // `decks` (the reader's decks, and which still need each card) is one more read beside them; it fails soft to none.
  // The trade sheet: `?trade=<id>` opens a trade with THIS friend on landing; the picker prices both sides and marks the
  // reader's spares already in another offer (Q9).
  // One price read serves both: the modal's tags (the friend's spares) and the trade sheet's (both sides' spares).
  const theirIds = spares?.lines.map((l) => l.oracleId) ?? [];
  const ownIds = yours.map((l) => l.oracleId);
  const tradeIds = [...new Set([...theirIds, ...ownIds])];
  const tradeId = isUuid(query.trade) ? query.trade.toLowerCase() : null;
  // `?from=` (Open the trade from a deck or All shopping, FromDeck D4): the head's way back, a closed set the server
  // checks; a deck not the reader's own draws `‹ Friends`.
  const [goneName, { prints, read }, decks, offeredTo, promisedTo, asked, landing, back] = await Promise.all([
    spare !== null && !offered ? catalogCardName(spare) : null,
    // The printings a trade can name, then one read that prices the cards and each printing.
    loadTradePrints(userId, publicId, theirIds, ownIds).then(async (p) => ({
      prints: p,
      read: await loadPrices(tradeIds, [], p.ids, store).catch((error) => {
        reportSurvived("friend.trade-prices", error);
        return null;
      }),
    })),
    spares && spares.lines.length > 0 ? loadDecksNeeding(userId) : { byCard: {}, decks: [] },
    loadOfferedTo(userId, ownIds, now),
    loadPromisedTo(userId, yours.filter((l) => l.committed > 0).map((l) => l.oracleId)),
    // The picker's Asked chip (addendum-agreed C6): the reader's open asks to this friend, as the trade sheet reads them.
    loadAskedOf(userId, friend.publicId, theirIds, now),
    tradeId ? loadTrade(userId, tradeId, store, now, friend.publicId) : null,
    // A failed read draws the plain Friends link rather than failing the page, and is reported.
    resolveTradeBack(userId, query.from, publicId).catch((e: unknown) => { captureServerError("trades.back", e); return null; }),
  ]);
  const theirSet = new Set(theirIds);
  const priced = read
    ? { prices: new Map([...read.prices].filter(([id]) => theirSet.has(id))), newestAsOf: read.newestAsOf }
    : { prices: new Map(), newestAsOf: null };
  const tradeCents = read ? tradePricesOf(read, tradeIds, store, now) : { store, cents: {}, dated: null };
  const who = { publicId: friend.publicId, displayName: friend.displayName, commander: friend.commander };
  return (
    <FriendSparesTab
      back={back}
      decks={decks}
      initial={view}
      name={friend.displayName}
      spares={spares ? { ...spares, lines: withPrints(spares.lines, prints.theirs, read, tradeCents.cents, true) } : spares}
      share={{ friend: who, myAskAt: box?.myAskAt ?? null, nowMs: now.getTime() }}
      asks={{
        friend: who,
        spare,
        goneName,
        prices: Object.fromEntries(priced.prices),
        newestAsOf: priced.newestAsOf,
        trades: {
          friend: who,
          rows: withThem.rows,
          held: withThem.held,
          yours: withPrints(yours, prints.yours, read, tradeCents.cents, false),
          sharing: own !== null,
          offered: offeredTo,
          promised: promisedTo,
          asked,
          prices: tradeCents,
          landing,
          now,
        },
      }}
    />
  );
}
