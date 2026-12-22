"use client";
// A friend's Spares tab (menu and Home PR 7; board `Friends`): the full cards the friend offers, each with its spare
// count, cards on the reader's wishlist first and marked under the count. View only: a press on the card opens card
// details, as every card does, and nothing asks for the card.
//
// With spare requests on (`asks`, signature card calls 8 and 9; handoff `design_handoff_the99_avatar`, board Spares), a
// tile press opens the shipped spares-only modal for that card instead, with Ask, the page's friend first and the box's
// kicker `on your wishlist` (or none); card details stay one press away, on the card's name in the box. The tile is
// ringed while its modal is open and when focus comes back to it, and its count line carries this friend's ask in the
// modal's words. `?spare={oracleId}` opens that card's modal on landing, or, the spare gone, draws the shared toast; the
// parameter is stripped either way.

import { NotLegalMark } from "../cards/not-legal-mark";
import { notLegalSpoken } from "../../lib/cards/not-legal";
import { deckNoticesCopy } from "../../lib/copy/notices";
import { FriendBackFrom } from "./friend-back";
import type { FriendBack } from "../../lib/social/trade-back";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FriendSpare, FriendSpareLine, FriendSpareList } from "../../lib/social/spares";
import type { ProfileCommander } from "../../lib/social/commander";
import { socialCopy, spareCopy, sparesSearchCopy } from "../../lib/copy/social";
import { PersonText, type ThirdPartyName } from "../../lib/person-name";
import { mirrorUrl } from "../../lib/url/mirror";
import { wishlistCopy } from "../../lib/copy/wishlist";
import {
  NO_SPARE_FILTERS, boxSpares, filterSpares, hasSpareFilters, newestWanted, sortSpares, withDecks, writeSpareParams,
  type SpareBox, type SpareBrowseLine, type SpareFilters, type SpareSort,
} from "../../lib/social/spare-browse";
import type { DecksNeeding } from "../../lib/decks/deck-need";
import type { PriceFact } from "../../lib/decks/price";
import { CardDetailProvider, CardDetailTrigger, cardDetailCopy, type SiblingCard } from "../cards/card-detail-provider";
import { HydratedImg } from "../ui/hydrated-art";
import { FriendSparesProvider, SparesSheetHost, usePageSpares, type SpareCard } from "./spare-markers";
import { rowAsk } from "./friend-spares";
import { SocialToast, type SocialToastState } from "./social-toast";
import { SparesChassis } from "./spares-chassis";
import { TradePressBridge, TradesOnTab, useNoteAsk, type TabTrades } from "./trades-on-tab";
import { TradeSheetHost } from "./trade-sheet-host";
import { TradeFromList } from "./trade-from-list";
import { SparesWantedCallout } from "./spares-wanted-callout";
import { AskChip, OtherDecksChip, TileChip, WantedChip } from "./tile-chip";
import { addableCopies } from "../../lib/social/spare-rules";
import { friendShareCopy } from "../../lib/copy/friend-share";
import { FriendSharesDown, FriendSharesOpen } from "./friend-share-empty";
import { tradeCopy } from "../../lib/copy/trades";
import { DeckBox } from "../decks/deck-box";
import { useStoredKeys } from "../decks/use-folded-shelves";
import { PendingReporter } from "../shell/pending-reporter";
import { WishlistBoxBand } from "../wishlist/wishlist-groups";
import { GhostButton, PrimaryButton } from "../ui/button";
import { ZERO_PRIMARY, ZERO_SECONDARY, ZeroState } from "../ui/zero-state";

/** Spare requests on this tab (`SOCIAL_FRIENDS_ENABLED` for the reader), decided by the page; absent, the tab is as shipped. */
export type FriendSparesAsks = {
  friend: { publicId: string; displayName: string | ThirdPartyName; commander: ProfileCommander | null };
  /** `?spare=`'s card, a uuid, or null. */
  spare: string | null;
  /** The catalog's name for `spare` when the friend no longer offers it (the toast's card), else null. */
  goneName: string | null;
  /** Each spare's price as Shopping reads it (`loadPrices`), for the modal's buy tag; a card absent draws the bare tag. */
  prices: Record<string, PriceFact>;
  newestAsOf: Date | null;
  /** Friend trades with this friend (the Trades box, the trade sheet, the spares sheet's Trade press). */
  trades?: TabTrades;
};

/** Share my spares with a friend (Social R3 addendum): the friend, for the empty states, and the reader's last ask. */
export type FriendSparesShare = {
  friend: { publicId: string; displayName: ThirdPartyName; commander: ProfileCommander | null };
  /** The reader's last ask to this friend, open or answered, or null. */
  myAskAt: Date | null;
  nowMs: number;
};

const p = socialCopy.friendPage;
const EAGER_TILES = 4;
/** The wanted boxes this browser has folded, `hand` or a deck's id, on any friend's page. */
const SPARE_FOLD_KEY = "the99.friend-spares.folded";

/** The tab's search, filters and order as the address carries them (`?q=`, `?colors=`, `?types=`, `?wanted=`, `?sort=`). */
export type SparesView = { filters: SpareFilters; sort: SpareSort };
const NO_DECKS: DecksNeeding = { byCard: {}, decks: [] };
const REST_VIEW: SparesView = { filters: NO_SPARE_FILTERS, sort: "wanted" };

export function FriendSparesTab({ back = null, ...props }: Parameters<typeof SparesTabBody>[0] & {
  /** The place Open the trade came from, for the friend head's way back (FromDeck D4); checked on the server. */
  back?: FriendBack | null;
}) {
  const { asks, spares, decks = NO_DECKS } = props;
  // The trade picker's friend side is one plain list, in the plain grid's wanted order (wishlist, then deck, then name).
  const theirSpares = useMemo(() => sortSpares(withDecks(spares?.lines ?? NO_LINES, decks), "wanted"), [spares, decks]);
  return (
    <>
      <FriendBackFrom back={back} />
      {asks?.trades ? (
        <TradesOnTab friend={asks.trades.friend} theirSpares={theirSpares} decks={decks.decks} trades={asks.trades}>
          <SparesTabBody {...props} />
        </TradesOnTab>
      ) : <SparesTabBody {...props} />}
    </>
  );
}

const NO_LINES: FriendSpareLine[] = [];

function SparesTabBody({ name, spares, asks, share, decks = NO_DECKS, initial = REST_VIEW }: {
  name: string | ThirdPartyName;
  spares: FriendSpareList | null;
  asks?: FriendSparesAsks;
  share: FriendSparesShare;
  /** The reader's decks and which of them still need each card, for the marks, the sheet's deck line and the wanted boxes. */
  decks?: DecksNeeding;
  initial?: SparesView;
}) {
  const router = useRouter();
  // A wishlist write from a spare's details moves its mark and its place: refresh the page, as the Wishlist tab does.
  const onWishlistWrite = useCallback(() => router.refresh(), [router]);
  const [view, setView] = useState(initial);
  const all = useMemo(() => withDecks(spares?.lines ?? [], decks), [spares, decks]);
  const visible = useMemo(() => sortSpares(filterSpares(all, view.filters), view.sort), [all, view]);
  // Wanted on: the spares sit in the reader's own Wishlist's boxes (spares by deck addendum), and the first order is that
  // tab's Newest. Read before the other filters, so a search cannot flip the tab between boxes and a plain grid; with no
  // deck wanting any of this friend's spares there is nothing to split.
  const boxed = asks !== undefined && view.filters.wanted.length > 0 && all.some((l) => l.decks.length > 0);
  const boxes = useMemo(() => {
    if (!boxed) return null;
    const drawn = boxSpares(view.sort === "wanted" ? newestWanted(visible) : visible, decks.decks);
    // "A deck needs it" alone asks for the decks' boxes only.
    return view.filters.wanted.includes("wishlist") ? drawn : drawn.filter((b) => b.deck !== null);
  }, [boxed, visible, view, decks]);
  const update = useCallback((next: SparesView) => {
    setView(next);
    const url = new URL(window.location.href);
    writeSpareParams(url, next.filters, next.sort);
    mirrorUrl(url);
  }, []);
  if (spares === null || spares.lines.length === 0) {
    const f = share.friend;
    const empty = spares === null
      // Keyed on the server's last ask, so a refresh that brings a newer one redraws the held press.
      ? <FriendSharesDown key={share.myAskAt?.getTime() ?? "none"} publicId={f.publicId} name={f.displayName} commander={f.commander} myAskAt={share.myAskAt} nowMs={share.nowMs} />
      : <FriendSharesOpen name={f.displayName} commander={f.commander} title={p.spares.emptyTitle(f.displayName)} />;
    return asks ? <>{empty}<SpareLanding asks={asks} find={() => null} /></> : empty;
  }
  const siblings: SiblingCard[] = visible.map((l) => ({ oracleId: l.oracleId, name: l.name, imageUri: l.imageUri }));
  const frame = (
    <SparesChassis
      lines={all}
      shown={visible.length}
      filters={view.filters}
      onFilters={(filters) => update({ ...view, filters })}
      sort={view.sort}
      onSort={(sort) => update({ ...view, sort })}
      boxed={boxed}
    />
  );
  const none = visible.length === 0 ? (
    <NoSpares
      name={name}
      query={view.filters.search.trim()}
      filtered={hasSpareFilters({ ...view.filters, search: "" })}
      onKeepSearch={() => update({ ...view, filters: { ...NO_SPARE_FILTERS, search: view.filters.search } })}
      onClearAll={() => update({ ...view, filters: NO_SPARE_FILTERS })}
    />
  ) : null;
  const callout = asks?.trades ? (
    <SparesWantedCallout all={all} shown={visible} yours={asks.trades.yours} trades={asks.trades} wanted={view.filters.wanted} boxed={boxed}
      onWanted={(wanted) => update({ ...view, filters: { ...view.filters, wanted } })} />
  ) : null;
  const line = friendShareCopy.empty.line(spares.direct, spares.pods);
  if (asks) return <AskTab spares={spares} all={all} lines={visible} boxes={boxes} callout={callout} frame={frame} none={none} asks={asks} onWishlistWrite={onWishlistWrite} />;
  return (
    <>
      {frame}
      {line ? <p data-testid="friend-spares-line" className="m-0 mt-[12px] font-mono text-[11px] text-[color:var(--fg-faint)]"><PersonText text={line} /></p> : null}
      {none}
      <CardDetailProvider onWishlistWrite={onWishlistWrite}>
        {/* The board's grid: two columns on a phone, six from desktop. */}
        <ul className="m-0 mt-[12px] grid list-none grid-cols-2 gap-x-[8px] gap-y-[12px] p-0 md:grid-cols-6 md:gap-[20px]">
          {visible.map((line, i) => {
            const count = p.spares.count(line.spare);
            return (
              <li key={line.oracleId} data-testid="spare-tile" className="flex min-w-0 flex-col gap-[6px]">
                <CardDetailTrigger
                  oracleId={line.oracleId}
                  name={line.name}
                  siblings={siblings}
                  imageUri={line.imageUri}
                  ariaLabel={`${cardDetailCopy.triggerAria(line.name)}${notLegalSpoken(line.notLegal)}, ${count}${line.onWishlist ? `, ${p.spares.onWishlist}` : ""}`}
                  className="relative block w-full cursor-pointer overflow-hidden p-0 [aspect-ratio:63/88] [border-radius:4.5%/3.2%] [border:1px_solid_var(--border)] bg-[color:var(--surface-sunken)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)]"
                >
                  {line.imageUri ? (
                    <HydratedImg
                      eager={i < EAGER_TILES}
                      src={line.imageUri}
                      alt=""
                      decoding="async"
                      className="absolute inset-0 block h-full w-full object-cover object-center"
                    />
                  ) : (
                    // No art: the name in the card's place, so the spare can be told apart without opening it.
                    <span aria-hidden data-testid="spare-name" className="absolute inset-0 flex items-center justify-center p-[10px] text-center text-[12px] font-semibold leading-[1.3] text-[color:var(--fg-body)] [overflow-wrap:anywhere]">
                      {line.name}
                    </span>
                  )}
                </CardDetailTrigger>
                <span className="flex flex-col gap-[3px] font-mono text-[10.5px] text-[color:var(--fg-muted)]">
                  {/* Not legal in Commander (banned mark handoff, C4): first, as on the asks tile; the press says it. */}
                  {line.notLegal ? <span aria-hidden className="flex"><NotLegalMark /></span> : null}
                  <span>{count}</span>
                  {line.onWishlist && (
                    <span data-testid="spare-on-wishlist" className="inline-flex items-center gap-[4px] text-[color:var(--accent-text)]">
                      <svg aria-hidden width="11" height="11" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                        <path d="M6.5 3.5h11v17l-5.5-4-5.5 4z" />
                      </svg>
                      {p.spares.onWishlist}
                    </span>
                  )}
                  {line.deckNeed > 0 && <DeckNeedMark need={line.deckNeed} />}
                </span>
              </li>
            );
          })}
        </ul>
      </CardDetailProvider>
    </>
  );
}

const TILE_BOX = "relative block w-full cursor-pointer overflow-hidden p-0 [aspect-ratio:63/88] [border-radius:4.5%/3.2%] [border:1px_solid_var(--border)] bg-[color:var(--surface-sunken)]";
/** The board's `.ti.lit` (2px accent, 3px off): ringed while its modal is open, and when focus comes back to it. */
const RING = "outline-solid outline-2 outline-offset-[3px] outline-[color:var(--accent)]";
/** Keyboard focus only (focus rule F1): a tap that opens the sheet, and the sheet handing focus back after a tap on its ✕, draw no ring. */
const RING_ON_FOCUS = "focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[color:var(--accent)]";

function AskTab({ spares, all, lines, boxes, callout, frame, none, asks, onWishlistWrite }: {
  spares: FriendSpareList; asks: FriendSparesAsks; onWishlistWrite: () => void;
  /** Every spare the friend offers: the provider reads all of them and `?spare=` finds any, whatever the filters leave. */
  all: readonly SpareBrowseLine[];
  /** The spares the filters and the order leave. */
  lines: readonly SpareBrowseLine[];
  /** The same spares in the Wishlist's boxes, or null for the plain grid. */
  boxes: SpareBox[] | null;
  /** Friend trades' Wanted call-out and switch, above the chassis; null without trades. */
  callout: ReactNode;
  frame: ReactNode;
  none: ReactNode;
}) {
  const ids = useMemo(() => all.map((l) => l.oracleId), [all]);
  const byId = useMemo(() => new Map(all.map((l) => [l.oracleId, l])), [all]);
  const { friend } = asks;
  // What the page already knows of a card's spares (this friend's), drawn until the read of every friend's lands.
  const fallback = useCallback((id: string): FriendSpare[] => {
    const line = byId.get(id);
    return line ? [{ oracleId: id, friend: spares.friend, spare: line.spare }] : [];
  }, [byId, spares.friend]);
  const kickerFor = useCallback((id: string) => (byId.get(id)?.onWishlist ? p.spares.onWishlist : null), [byId]);
  // The box's deck line (call 1): the reader's decks still short of the card, by name, in `loadDecksNeeding`'s order.
  const decksFor = useCallback((id: string) => byId.get(id)?.deckNames ?? [], [byId]);
  // One card can sit in two boxes, so a tile is keyed by its box and card; `lead` is the first one drawn of each card.
  const tiles = useRef(new Map<string, HTMLButtonElement>());
  const [pressed, setPressed] = useState<{ oracleId: string; key: string } | null>(null);
  const line = friendShareCopy.empty.line(spares.direct, spares.pods);
  const press = asks.trades ? p.spares.pressToAskOrTrade : p.spares.pressToAsk;
  const noteAsk = useNoteAsk();
  const folds = useStoredKeys(SPARE_FOLD_KEY);
  const sheets = (
    <TradePressBridge friend={friend.publicId} held={asks.trades?.held ?? false}
      wants={asks.trades?.yours.filter((l) => l.onWishlist && addableCopies(l) > 0).map((l) => l.name) ?? []}
      open={asks.trades?.rows.filter((r) => r.status === "open" || r.status === "accepted").length ?? 0}>
      <SparesSheetHost first={friend.publicId} kickerFor={kickerFor} decksFor={decksFor} fallback={fallback} />
    </TradePressBridge>
  );
  const lead = new Map<string, string>();
  const drawn = new Set<string>();
  for (const b of boxes ?? []) {
    if (folds.has(b.key)) continue;
    for (const l of b.lines) {
      const key = `${b.key}:${l.oracleId}`;
      drawn.add(key);
      if (!lead.has(l.oracleId)) lead.set(l.oracleId, key);
    }
  }
  // The pressed tile can leave while its sheet is open (the card comes off the wishlist from its details): the first tile
  // left stands for it.
  const pressedKey = pressed && (boxes ? drawn.has(pressed.key) : pressed.key === pressed.oracleId) ? pressed.key : null;
  // Four columns until xl: at md's narrow end six leave a tile too narrow for its one-line Requested caption.
  const grid = (list: readonly SpareBrowseLine[], box: { id: string; key: string; deck: boolean } | null, first: boolean) => (
    <ul id={box?.id} className={`${box ? "p-[12px] md:p-[16px]" : "p-0"} m-0 grid list-none grid-cols-2 gap-x-[8px] gap-y-[12px] md:grid-cols-4 md:gap-[20px] xl:grid-cols-6`}>
      {list.map((line, i) => {
        const key = box ? `${box.key}:${line.oracleId}` : line.oracleId;
        // The ring goes on the tile that was pressed; a sheet opened from the address rings the card's first tile.
        const rings = pressed?.oracleId === line.oracleId && pressedKey ? pressedKey === key : (lead.get(line.oracleId) ?? key) === key;
        return (
          <AskTile key={key} line={line} box={box ? (box.deck ? "deck" : "hand") : null} price={asks.prices[line.oracleId] ?? null} eager={first && i < EAGER_TILES} friend={friend.publicId}
            rings={rings} onPress={() => setPressed({ oracleId: line.oracleId, key })}
            tileRef={(el) => { if (el) tiles.current.set(key, el); else tiles.current.delete(key); }} />
        );
      })}
    </ul>
  );
  // The providers wrap the call-out too: its key names the Asked and Accepted chips the tiles draw (addendum-agreed C10).
  return (
    <CardDetailProvider onWishlistWrite={onWishlistWrite}>
      <FriendSparesProvider oracleIds={ids} newestAsOf={asks.newestAsOf} requests deckId={null} standalone sparesOnOpen hostSheet={false} onAsk={noteAsk ?? undefined}>
        {callout}
        {frame}
        <p data-testid="friend-spares-line" className="m-0 mt-[12px] font-mono text-[11px] text-[color:var(--fg-faint)]">
          {line ? <PersonText text={line} /> : null}{line ? press : press.trimStart()}
        </p>
        {none}
        {/* Trade on every friend's row (spare sheet decks R1, call 2): this friend's opens the tab's own sheet; any other
            friend's opens theirs in place, as on a deck, its back reopening this sheet. Only where the tab has trades. */}
        {asks.trades ? (
          <TradeSheetHost>
            <TradeFromList from={{ kind: "friend", publicId: friend.publicId }} skip={friend.publicId}>{sheets}</TradeFromList>
          </TradeSheetHost>
        ) : sheets}
        {boxes ? (
          <div className="mt-[24px] flex flex-col gap-[28px] md:mt-[40px] md:gap-[50px]">
            {boxes.map((b, i) => {
              const folded = folds.has(b.key);
              const id = `spare-box-${b.key}`;
              return (
                <DeckBox key={b.key} aria-labelledby={id} data-testid="spare-box" data-folded={folded ? "true" : undefined} className="!mt-0">
                  <WishlistBoxBand id={id} title={b.deck ? wishlistCopy.page.groups.deck(b.deck.name) : sparesSearchCopy.wanted.added} count={b.lines.length}
                    folded={folded} onToggle={() => folds.toggle(b.key)} bodyId={`${id}-grid`}
                    aside={b.deck ? (
                      <Link href={`/decks/${b.deck.id}`} aria-label={wishlistCopy.page.groups.openDeckAria(b.deck.name)}
                        className="flex min-h-[44px] flex-none items-center whitespace-nowrap font-sans text-[13px] font-medium text-[color:var(--fg-muted)] md:min-h-0 md:hover:text-[color:var(--accent-text)]">
                        {wishlistCopy.page.groups.openDeck}
                        <PendingReporter href={`/decks/${b.deck.id}`} />
                      </Link>
                    ) : null} />
                  {folded ? null : grid(b.lines, { id: `${id}-grid`, key: b.key, deck: b.deck !== null }, i === 0)}
                </DeckBox>
              );
            })}
          </div>
        ) : <div className="mt-[12px]">{grid(lines, null, true)}</div>}
        <FocusLeftTile tileOf={(id) => tiles.current.get(lead.get(id) ?? id) ?? null} />
        <SpareLanding asks={asks} find={(id) => {
          const line = byId.get(id);
          return line ? { card: asSpareCard(line, asks.prices[id] ?? null), tile: tiles.current.get(lead.get(id) ?? id) ?? null } : null;
        }} />
      </FriendSparesProvider>
    </CardDetailProvider>
  );
}

const asSpareCard = (line: FriendSpareLine, price: PriceFact | null): SpareCard => ({
  oracleId: line.oracleId, name: line.name, printedName: null, layout: null, imageUri: line.imageUri, price,
});

function AskTile({ line, price, eager, friend, tileRef, box, rings, onPress }: {
  /** The box the tile sits in, whose title already says why the card is wanted; null in the plain grid. */
  box: "hand" | "deck" | null;
  /** This tile stands for the open sheet: the pressed one, when the card sits in two boxes. */
  rings: boolean;
  onPress: () => void;
  line: SpareBrowseLine; price: PriceFact | null; eager: boolean; friend: string; tileRef: (el: HTMLButtonElement | null) => void;
}) {
  const ctx = usePageSpares();
  const open = rings && ctx?.opened?.oracleId === line.oracleId;
  const count = p.spares.count(line.spare);
  // THIS friend's ask for the card, in the modal's words: Requested while open, Accepted after a yes, else nothing. A
  // live trade with this friend that carries the card and was accepted reads Accepted too (Shopping marks addendum C2:
  // accepted, then a trade, then an ask), the same as the glyph and the row mark on the other surfaces.
  const asked = ctx?.requests ? rowAsk(ctx.requests.asksFor(line.oracleId), friend).kind : null;
  const tradeAccepted = ctx?.requests?.tradesFor?.(line.oracleId).some((t) => t.friendPublicId === friend && t.state === "accepted") ?? false;
  const ask = tradeAccepted ? "accepted" : asked;
  const state = ask === "requested" ? p.spares.chipAsked : ask === "accepted" ? p.spares.chipYours : null;
  const others = box === "deck" ? line.decks.length - 1 : 0;
  // A deck can want the card without being short of it (its commander): the count above leaves it out, so its chip is said.
  const alsoBoxed = others > 0 && line.decks.length > line.deckNeed ? tradeCopy.chipOtherDecks(others) : null;
  const aria = [spareCopy.markerAria(line.name), line.notLegal ? deckNoticesCopy.card.spoken : null, count, line.onWishlist ? p.spares.onWishlist : null, line.deckNeed > 0 ? sparesSearchCopy.tile.deck(line.deckNeed) : null, alsoBoxed, state].filter(Boolean).join(", ");
  return (
    <li data-testid="spare-tile" data-card={line.oracleId} className="flex min-w-0 flex-col gap-[6px]">
      <button
        type="button"
        ref={tileRef}
        data-testid="spare-tile-press"
        data-open={open ? "" : undefined}
        aria-label={aria}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(e) => {
          // Safari does not focus a pressed button, and the sheet hands focus back to whatever held it at open: the tile
          // takes it first, so ✕ returns to the tile (and its ring) on every engine.
          e.currentTarget.focus();
          onPress();
          ctx?.open(asSpareCard(line, price));
        }}
        className={`${TILE_BOX} ${RING_ON_FOCUS} ${open ? RING : ""}`}
      >
        <TileArt line={line} eager={eager} />
      </button>
      {/* The `!` when the card is not legal, then two chips at most, aria-hidden (the press's label says it): the count or this friend's ask, then why you want it.
          A card not legal in Commander leads with the `!` (banned mark handoff, C4). */}
      <span aria-hidden className="flex min-w-0 items-center gap-[4px]">
        {line.notLegal ? <NotLegalMark /> : null}
        {ask === "requested" || ask === "accepted" ? (
          <AskChip ask={ask} />
        ) : (
          <TileChip tone="muted" testId="spare-count" label={count} />
        )}
        {box === null ? <WantedChip line={line} /> : <OtherDecksChip others={others} />}
      </span>
    </li>
  );
}

function TileArt({ line, eager }: { line: FriendSpareLine; eager: boolean }) {
  return line.imageUri ? (
    <HydratedImg eager={eager} src={line.imageUri} alt="" decoding="async" className="absolute inset-0 block h-full w-full object-cover object-center" />
  ) : (
    <span aria-hidden data-testid="spare-name" className="absolute inset-0 flex items-center justify-center p-[10px] text-center text-[12px] font-semibold leading-[1.3] text-[color:var(--fg-body)] [overflow-wrap:anywhere]">
      {line.name}
    </span>
  );
}

/** A hollow dot (the shopping list's "missing" mark) and the decks of the reader's that still need the card. */
function DeckNeedMark({ need }: { need: number }) {
  return (
    <span data-testid="spare-deck-need" className="inline-flex items-center gap-[5px]">
      <i aria-hidden className="size-[7px] shrink-0 rounded-full border border-dashed border-[color:var(--fg-muted)]" />
      {sparesSearchCopy.tile.deck(need)}
    </span>
  );
}

/** The filters leave nothing: the shared `ZeroState`, as the Collection draws it. Keep only search leads only when a query and a filter are both on. */
function NoSpares({ name, query, filtered, onKeepSearch, onClearAll }: {
  name: string | ThirdPartyName; query: string; filtered: boolean; onKeepSearch: () => void; onClearAll: () => void;
}) {
  const c = sparesSearchCopy.none;
  return (
    <ZeroState
      heading={c.heading(query)}
      body={<PersonText text={c.body(name)} />}
      primary={query && filtered ? <PrimaryButton type="button" onClick={onKeepSearch} className={ZERO_PRIMARY}>{c.keepSearch}</PrimaryButton> : undefined}
      secondary={<GhostButton type="button" onClick={onClearAll} className={ZERO_SECONDARY}>{c.clear}</GhostButton>}
    />
  );
}

/**
 * The sheet hands focus back to the tile that opened it. When that tile left while the sheet was open (its box lost the
 * card, or folded), focus has nowhere to go: the card's first tile still drawn takes it.
 */
function FocusLeftTile({ tileOf }: { tileOf: (oracleId: string) => HTMLButtonElement | null }) {
  const opened = usePageSpares()?.opened?.oracleId ?? null;
  const last = useRef<string | null>(null);
  useEffect(() => {
    const closed = opened === null ? last.current : null;
    last.current = opened;
    if (closed && document.activeElement === document.body) tileOf(closed)?.focus();
  }, [opened, tileOf]);
  return null;
}

/**
 * `?spare=` on landing (call 9), once: the parameter is stripped first (so the modal's own history entry carries the
 * clean address), then a card the friend still offers has its modal opened over its tile, focused first so ✕ hands
 * focus back to it; a spare gone since draws the shared toast and no modal.
 */
function SpareLanding({ asks, find }: {
  asks: FriendSparesAsks;
  /** The card and its tile when the card is on the tab, else null. */
  find: (oracleId: string) => { card: SpareCard; tile: HTMLButtonElement | null } | null;
}) {
  const ctx = usePageSpares();
  const done = useRef(false);
  const [toast, setToast] = useState<SocialToastState | null>(null);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const url = new URL(window.location.href);
    // Only a parameter still in the address lands: Back can restore this payload and remount the tab after the strip,
    // and that remount must neither reopen the sheet nor replay the toast.
    if (!url.searchParams.has("spare")) return;
    url.searchParams.delete("spare");
    mirrorUrl(url);
    if (!asks.spare) return;
    const found = find(asks.spare);
    if (!found) {
      // A spare gone since: the toast, and no modal.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is read only after mount, and decides the toast
      if (asks.goneName) setToast({ id: 1, text: p.spares.gone(asks.friend.displayName, asks.goneName) });
      return;
    }
    found.tile?.focus();
    ctx?.open(found.card);
  }, [asks, find, ctx]);
  return <SocialToast toast={toast} onDone={() => setToast(null)} />;
}
