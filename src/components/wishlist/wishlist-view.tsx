"use client";
// Collection › Wishlist (Social R2 PR 4, boards W1–W5 and WP1–WP5): the search over the grid, the desktop sort, the
// one-time collected strip, the meta line and the tiles, or the empty state.
//
// The tiles are the server's, with what this visit's writes changed laid over them, so a card added from the search
// shows at once; every settled write also asks the router for the page again, and the fresh list then agrees.

import { notLegalSpoken } from "../../lib/cards/not-legal";
import { captureClientError } from "../../lib/sentry/capture-client";
import { useCallback, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { wishlistCopy } from "../../lib/copy/wishlist";
import { CardDetailProvider, CardDetailTrigger, cardDetailCopy, type SiblingCard } from "../cards/card-detail-provider";
import { CARD_GRID_TRACKS } from "../ui/card-grid";
import { ArrivalDismiss } from "../decks/arrival-strip";
import { ToastFrame, useToastClock } from "../collection/edit-toast";
import { GRID_EAGER_TILES } from "../collection/grid-view";
import { dismissCollectedAction } from "../../app/collection/wishlist/actions";
import { FriendSparesProvider, SparesSheetHost, usePageSpares } from "../social/spare-markers";
import { useSpareKeyEntries } from "../social/spare-key-item";
import { MarkKey } from "../decks/mark-key";
import { useStoredKeys } from "../decks/use-folded-shelves";
import { spareCopy } from "../../lib/copy/social";
import { WishlistSearch } from "./wishlist-search";
import { WishlistSparePress } from "./wishlist-spare-press";
import type { WishlistTileLine } from "../../lib/wishlist/tile-line";
import { Parts, WISHLIST_TILE_SHELL, WishlistTileFace, wishlistCaptionText } from "./wishlist-tile";
import { CartOffer, groupTiles, WISHLIST_FOLD_KEY, WishlistBoxBand } from "./wishlist-groups";
import { DeckBox } from "../decks/deck-box";
import { OrderMenu } from "../decks/deck-sort-menu";
import Link from "next/link";
import { PendingReporter } from "../shell/pending-reporter";

const copy = wishlistCopy;

/** A tile as the page hands it over: plain and serializable, `addedAt` an ISO string. */
export type WishlistViewTile = { oracleId: string; name: string; imageUri: string | null; want: number; have: number; addedAt: string; line?: WishlistTileLine | null;
  /** Not legal in Commander (banned mark handoff, C3). Absent when legal. */
  notLegal?: true;
  /** The card's price fact for the spares modal's buy tag, `asOf` an ISO string (the tile's own line is already drawn). */
  price?: { cents: number | null; foilCents: number | null; etchedCents: number | null; asOf: string; soldOut?: true } | null;
  /** Cart on your wishlist: `hand` while the hand side wants the card, else `deck`; and the decks a synced line serves. */
  source?: "hand" | "deck"; deckIds?: string[] };
/** A collected notice as the strip draws it and sends it back: `collectedAt` exactly as it was read, an ISO string. */
export type WishlistViewNotice = { oracleId: string; name: string; collectedAt: string };

type Sort = "newest" | "name" | "friends";
const SORT_ORDER: readonly Sort[] = ["newest", "name", "friends"];
const SORT_LABELS: Readonly<Record<Sort, string>> = {
  newest: copy.page.sort.newest,
  name: copy.page.sort.name,
  friends: copy.page.sort.friends,
};

export function WishlistView({
  tiles: served,
  notices,
  hasFriend,
  newestAsOf = null,
  decks = null,
  offer = 0,
}: {
  tiles: WishlistViewTile[];
  notices: WishlistViewNotice[];
  hasFriend: boolean;
  /** The newest price read behind the tiles, for the spares modal's buy tag; null when none. */
  newestAsOf?: string | null;
  /** The reader's decks by name while the wishlist sync is on: the tab splits into boxes (call 3). Null draws one grid. */
  decks?: { id: string; name: string }[] | null;
  /** The offer's count (call 2); 0 draws no offer. */
  offer?: number;
}) {
  const router = useRouter();
  const [sort, setSort] = useState<Sort>("newest");
  const [searching, setSearching] = useState(false);
  // Which boxes this browser has folded, `hand` or a deck's id; a box that appears later starts open.
  const folds = useStoredKeys(WISHLIST_FOLD_KEY);
  // The notices this visit's ✕ dismissed, by card and time, so a notice a later refresh brings is still drawn.
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const noticeKey = (n: WishlistViewNotice) => `${n.oracleId}|${n.collectedAt}`;
  const shownNotices = notices.filter((n) => !dismissed.has(noticeKey(n)));
  const [toast, setToast] = useState<"add" | "set" | "offer" | "offerDismiss" | null>(null);
  const toastRef = useRef<HTMLDivElement>(null);
  // Hover and focus hold the toast's window separately, as the other alert toasts do. The frame stays mounted while a
  // second failure replaces the first, so its holds stay true, and it only leaves once neither holds it.
  const [toastHover, setToastHover] = useState(false);
  const [toastFocus, setToastFocus] = useState(false);
  const { restart } = useToastClock(toastRef, toast !== null && !toastHover && !toastFocus, () => setToast(null));

  // The server's list is the only source of tiles: a settled write refreshes it, so a card collected elsewhere, or a
  // count moved elsewhere, is never held over by a copy this view kept.
  const tiles = useMemo(() => {
    if (sort === "name") return [...served].sort((a, b) => a.name.localeCompare(b.name));
    return [...served].sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  }, [served, sort]);
  const sparesAsOf = useMemo(() => (newestAsOf ? new Date(newestAsOf) : null), [newestAsOf]);
  const sparesIds = useMemo(() => served.map((t) => t.oracleId), [served]);
  // Within a box the sort still holds: each box keeps the sorted list's order.
  const boxes = useMemo(() => {
    if (!decks) return null;
    const byId = new Map(tiles.map((t) => [t.oracleId, t]));
    return groupTiles(tiles, decks).map((g) => ({ ...g, tiles: g.oracleIds.map((id) => byId.get(id)!) }));
  }, [tiles, decks]);

  const onWant = useCallback(() => router.refresh(), [router]);

  const onFailure = useCallback(
    (kind: "add" | "set" | "offer" | "offerDismiss") => {
      // A new failure gets the whole window, whatever the last one spent.
      restart();
      setToast(kind);
    },
    [restart],
  );

  function dismissToast() {
    setToast(null);
  }

  function dismissStrip() {
    const drawn = shownNotices;
    setDismissed((prev) => new Set([...prev, ...drawn.map(noticeKey)]));
    void dismissCollectedAction(drawn.map((n) => ({ oracleId: n.oracleId, collectedAt: n.collectedAt }))).catch((e) => captureClientError("wishlist.dismiss", e));
  }

  const names = shownNotices.map((n) => n.name);
  const strongStrip = "font-medium text-[color:var(--fg)]";

  return (
    <CardDetailProvider onWishlistWrite={onWant} browsePrintings>
      <FriendSparesProvider oracleIds={sparesIds} newestAsOf={sparesAsOf} requests={hasFriend} deckId={null} standalone noFriends={!hasFriend} hostSheet={false}>
      <SparesSheetHost kickerFor={() => copy.page.sparePress.kicker} />
      <div className="flex flex-col">
        <div className="flex items-center gap-[12px] px-[14px] pt-[14px] md:px-[34px] md:pt-[18px]">
          <WishlistSearch onOpenChange={setSearching} onWant={onWant} onFailure={onFailure} />
          {tiles.length > 0 && (
            // The pill reads `Sort: Newest ▾` and opens the app's order menu.
            <div className="ml-auto hidden flex-none md:block">
              <OrderMenu
                value={hasFriend || sort !== "friends" ? sort : "newest"}
                order={hasFriend ? SORT_ORDER : SORT_ORDER.filter((k) => k !== "friends")}
                labels={SORT_LABELS}
                triggerLabel={(label) => `${copy.page.sort.lead} ${label}`}
                heading={copy.page.sort.label}
                onChange={setSort}
                pill={{
                  trigger:
                    "inline-flex h-[44px] cursor-pointer items-center gap-[10px] rounded-[9px] border border-solid border-[color:var(--surface-raised)] bg-[color:var(--surface-raised)] px-[16px] text-[14.5px] font-medium text-[color:var(--fg)] focus-visible:border-[color:var(--accent)]",
                  menu: "right-0",
                }}
              />
            </div>
          )}
        </div>

        <div>
          {shownNotices.length > 0 && (
            <div
              role="status"
              className="mx-[14px] mt-[12px] flex items-start gap-[12px] rounded-[10px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-raised)] px-[16px] py-[12px] text-[13.5px] text-[color:var(--fg-body)] md:mx-[34px] md:mt-[14px] md:items-center md:text-[14px]"
            >
              <span aria-hidden className="flex-none text-[16px] text-[color:var(--success)]">✓</span>
              <span className="min-w-0 flex-1">
                <span className="hidden md:inline">
                  <Parts parts={copy.page.collectedLeft(names)} strong={strongStrip} />
                </span>
                <span className="md:hidden">
                  <Parts parts={copy.page.collectedLeftShort(names)} strong={strongStrip} />
                </span>
              </span>
              <ArrivalDismiss onDismiss={dismissStrip} label={copy.page.dismiss} />
            </div>
          )}

          {offer > 0 && <CartOffer cards={offer} onAdded={onWant} onFailure={(what) => onFailure(what === "add" ? "offer" : "offerDismiss")} />}

          {tiles.length > 0 ? (
            <>
              {/* On a phone the open panel covers this row, so it is not drawn then (WP2). */}
              <div
                className={`${searching ? "hidden md:flex" : "flex"} flex-col px-[14px] pt-[12px] font-mono text-[11.5px] md:flex-row md:items-center md:justify-between md:px-[34px] md:pt-[14px] md:text-[12.5px]`}
              >
                <span className="flex flex-wrap items-center gap-x-[16px] gap-y-[4px] text-[color:var(--fg-muted)]">
                  {copy.page.meta(tiles.length)}
                </span>
                {hasFriend && <span className="pt-[6px] text-[color:var(--fg-faint)] md:pt-0">{copy.page.friendsLine}</span>}
              </div>
              <WishlistKey searching={searching} />
              {boxes ? (
                <div
                  data-testid="wishlist-behind"
                  className={`flex flex-col gap-[28px] px-[14px] pb-[14px] pt-[24px] transition-opacity md:gap-[50px] md:px-[34px] md:pb-[34px] md:pt-[40px] ${searching ? "mt-[30px] md:mt-0" : ""}`}
                >
                  {boxes.map((b) => {
                    const folded = folds.has(b.key);
                    const bodyId = `wishlist-box-grid-${b.key}`;
                    return (
                      <DeckBox key={b.key} aria-labelledby={`wishlist-box-${b.key}`} data-testid="wishlist-box" data-folded={folded ? "true" : undefined} className="!mt-0">
                        <WishlistBoxBand
                          id={`wishlist-box-${b.key}`}
                          title={b.title}
                          count={b.tiles.length}
                          folded={folded}
                          onToggle={() => folds.toggle(b.key)}
                          bodyId={bodyId}
                          aside={
                            b.deck ? (
                              <Link
                                href={`/decks/${b.deck.id}`}
                                aria-label={copy.page.groups.openDeckAria(b.deck.name)}
                                className="flex min-h-[44px] flex-none items-center whitespace-nowrap font-sans text-[13px] font-medium text-[color:var(--fg-muted)] md:min-h-0 md:hover:text-[color:var(--accent-text)]"
                              >
                                {copy.page.groups.openDeck}
                                <PendingReporter href={`/decks/${b.deck.id}`} />
                              </Link>
                            ) : null
                          }
                        />
                        {folded ? null : <WishlistGrid id={bodyId} tiles={b.tiles} sort={sort} boxed />}
                      </DeckBox>
                    );
                  })}
                </div>
              ) : (
                <WishlistGrid tiles={tiles} sort={sort} searching={searching} />
              )}
            </>
          ) : (
            !searching && <EmptyState />
          )}
        </div>

        {toast && (
          <ToastFrame
            onDismiss={dismissToast}
            frameRef={toastRef}
            role="alert"
            onHold={(kind, on) => (kind === "hover" ? setToastHover : setToastFocus)(on)}
            title={toast === "add" ? copy.details.failedAdd : toast === "offer" ? copy.page.offer.failed : toast === "offerDismiss" ? copy.page.offer.dismissFailed : copy.details.failedSet}
          />
        )}
      </div>
      </FriendSparesProvider>
    </CardDetailProvider>
  );
}

/**
 * The tab's one key (keys addendum K1): the spare item and its requested and accepted marks, each only while a tile
 * draws it, in the house key box above the boxes. A phone hides it while the search panel covers the list (G2); a
 * desktop keeps it.
 */
function WishlistKey({ searching }: { searching: boolean }) {
  // The Wishlist press draws asks alone (no trades), so its key counts none.
  const entries = useSpareKeyEntries({ trades: false });
  if (entries.length === 0) return null;
  return (
    <div className={`${searching ? "hidden md:block" : ""} px-[14px] pt-[12px] md:px-[34px] md:pt-[14px]`} data-testid="wishlist-key">
      <MarkKey marks={entries} regionAria={spareCopy.keyRegionAria} phoneColumns={3} boxed />
    </div>
  );
}

/**
 * The tiles. Inside the spares provider, so `Friends' spares` can order by what the one read found: tiles with a press
 * first, most friends first, then the newest order the list already holds. Until the read lands every tile has none, so
 * the order is Newest, and it moves once, when the read lands.
 */
function WishlistGrid({ id, tiles, sort, searching = false, boxed = false }: { id?: string; tiles: WishlistViewTile[]; sort: Sort; searching?: boolean; boxed?: boolean }) {
  const ctx = usePageSpares();
  const ordered = useMemo(() => {
    if (sort !== "friends" || !ctx) return tiles;
    const friends = (id: string) => ctx.byCard.get(id)?.length ?? 0;
    return [...tiles].sort((a, b) => friends(b.oracleId) - friends(a.oracleId));
  }, [tiles, sort, ctx]);
  const siblings: SiblingCard[] = ordered.map((t) => ({ oracleId: t.oracleId, name: t.name, imageUri: t.imageUri }));
  return (
    <ul
      id={id}
      data-testid={boxed ? "wishlist-box-grid" : "wishlist-behind"}
      className={
        boxed
          ? `m-0 grid list-none ${CARD_GRID_TRACKS} gap-[8px] p-[12px] md:gap-[20px] md:p-[16px]`
          : `m-0 grid list-none ${CARD_GRID_TRACKS} gap-[8px] px-[14px] pb-[14px] pt-[12px] transition-opacity md:gap-[20px] md:px-[34px] md:pb-[34px] md:pt-[18px] ${searching ? "mt-[30px] md:mt-0" : ""}`
      }
    >
      {ordered.map((t, i) => (
        <WishlistTile key={t.oracleId} tile={t} eager={i < GRID_EAGER_TILES} siblings={siblings} />
      ))}
    </ul>
  );
}

function WishlistTile({ tile, eager, siblings }: { tile: WishlistViewTile; eager: boolean; siblings: SiblingCard[] }) {
  const ctx = usePageSpares();
  const friends = ctx?.byCard.get(tile.oracleId)?.length ?? 0;
  // The whole tile, art and caption, is the press that opens card details, so everything inside it is a span: a button
  // holds phrasing content only. The friend-spare press is its sibling, laid over the caption's lower right.
  return (
    <li className="relative flex flex-col" data-testid="wishlist-tile">
      <CardDetailTrigger
        oracleId={tile.oracleId}
        name={tile.name}
        siblings={siblings}
        imageUri={tile.imageUri}
        ariaLabel={`${cardDetailCopy.triggerAria(tile.name)}${notLegalSpoken(tile.notLegal)}, ${wishlistCaptionText(tile)}`}
        className={`${WISHLIST_TILE_SHELL} art-lift-host md:hover:border-[color:var(--accent)] transition-colors`}
      >
        <WishlistTileFace tile={tile} eager={eager} pressRoom={friends} />
      </CardDetailTrigger>
      <WishlistSparePress
        card={{ oracleId: tile.oracleId, name: tile.name, printedName: null, layout: null, imageUri: tile.imageUri, price: tile.price ? { ...tile.price, asOf: new Date(tile.price.asOf) } : null }}
        want={tile.want}
        have={tile.have}
      />
    </li>
  );
}

/** Nothing on the list yet (W4/WP4): two ghost cards, the title and what the list is for. */
function EmptyState() {
  const ghost =
    "h-[81px] w-[58px] md:h-[103px] md:w-[74px] flex-none rounded-[7px] border border-dashed border-[color:var(--border-dashed)] [background:repeating-linear-gradient(135deg,var(--surface)_0_3px,var(--surface-rail)_3px_6px)]";
  return (
    <div
      data-testid="wishlist-empty"
      className="mx-[14px] mt-[16px] block rounded-[12px] border border-dashed border-[color:var(--border-dashed)] px-[20px] py-[22px] md:mx-[34px] md:mt-[22px] md:flex md:items-center md:gap-[28px] md:px-[32px] md:py-[30px]"
    >
      <div aria-hidden className="mb-[16px] flex items-center gap-[10px] md:mb-0 md:flex-none">
        <span className={ghost} />
        <span className={`${ghost} rotate-[4deg]`} />
      </div>
      <div className="min-w-0">
        <h2 className="m-0 mb-[6px] font-display text-[18px] font-bold text-[color:var(--fg)] md:text-[19px]">{copy.page.emptyTitle}</h2>
        <p className="m-0 max-w-[600px] text-[14px] leading-[1.6] text-[color:var(--fg-muted)]">{copy.page.emptyBody}</p>
      </div>
    </div>
  );
}
