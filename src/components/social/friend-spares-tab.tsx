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

import { FriendBackFrom } from "./friend-back";
import type { FriendBack } from "../../lib/social/trade-back";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { FriendSpare, FriendSpareLine, FriendSpareList } from "../../lib/social/spares";
import type { ProfileCommander } from "../../lib/social/commander";
import { socialCopy, spareCopy, sparesSearchCopy } from "../../lib/copy/social";
import { PersonText, type PersonParts, type ThirdPartyName } from "../../lib/person-name";
import { mirrorUrl } from "../../lib/url/mirror";
import {
  NO_SPARE_FILTERS, filterSpares, hasSpareFilters, sortSpares, withDeckNeed, writeSpareParams,
  type SpareBrowseLine, type SpareFilters, type SpareSort,
} from "../../lib/social/spare-browse";
import type { PriceFact } from "../../lib/decks/price";
import { CardDetailProvider, CardDetailTrigger, cardDetailCopy, type SiblingCard } from "../cards/card-detail-provider";
import { HydratedImg } from "../ui/hydrated-art";
import { FriendSparesProvider, SparesSheetHost, usePageSpares, type SpareCard } from "./spare-markers";
import { rowAsk } from "./friend-spares";
import { SocialToast, type SocialToastState } from "./social-toast";
import { SparesChassis } from "./spares-chassis";
import { TradePressBridge, TradesOnTab, type TabTrades } from "./trades-on-tab";
import { DeckDot, SparesWantedCallout } from "./spares-wanted-callout";
import { WishGlyph } from "./spare-key-item";
import { tradeCopy } from "../../lib/copy/trades";
import { addableCopies } from "../../lib/social/spare-rules";
import { friendShareCopy } from "../../lib/copy/friend-share";
import { FriendSharesDown, FriendSharesOpen } from "./friend-share-empty";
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

/** Share my spares with a friend (Social R3 addendum), set by the page while `SPARE_SHARE_LIVE`; absent, the tab is as shipped. */
export type FriendSparesShare = {
  friend: { publicId: string; displayName: ThirdPartyName; commander: ProfileCommander | null };
  /** The reader's last ask to this friend, open or answered, or null. */
  myAskAt: Date | null;
  nowMs: number;
};

const p = socialCopy.friendPage;
const EAGER_TILES = 4;

/** The tab's search, filters and order as the address carries them (`?q=`, `?colors=`, `?types=`, `?wanted=`, `?sort=`). */
export type SparesView = { filters: SpareFilters; sort: SpareSort };
const NO_NEED: Record<string, number> = {};
const REST_VIEW: SparesView = { filters: NO_SPARE_FILTERS, sort: "wanted" };

export function FriendSparesTab({ back = null, ...props }: Parameters<typeof SparesTabBody>[0] & {
  /** The place Open the trade came from, for the friend head's way back (FromDeck D4); checked on the server. */
  back?: FriendBack | null;
}) {
  const { asks, spares } = props;
  return (
    <>
      <FriendBackFrom back={back} />
      {asks?.trades ? (
        <TradesOnTab friend={asks.trades.friend} theirSpares={spares?.lines ?? NO_LINES} trades={asks.trades}>
          <SparesTabBody {...props} />
        </TradesOnTab>
      ) : <SparesTabBody {...props} />}
    </>
  );
}

const NO_LINES: FriendSpareLine[] = [];

function SparesTabBody({ name, spares, asks, share, deckNeed = NO_NEED, initial = REST_VIEW }: {
  name: string | ThirdPartyName;
  spares: FriendSpareList | null;
  asks?: FriendSparesAsks;
  share?: FriendSparesShare;
  /** How many of the reader's decks still need each card (oracle id to count); a failed read is `{}`. */
  deckNeed?: Record<string, number>;
  initial?: SparesView;
}) {
  const router = useRouter();
  // A wishlist write from a spare's details moves its mark and its place: refresh the page, as the Wishlist tab does.
  const onWishlistWrite = useCallback(() => router.refresh(), [router]);
  const [view, setView] = useState(initial);
  const all = useMemo(() => withDeckNeed(spares?.lines ?? [], deckNeed), [spares, deckNeed]);
  const visible = useMemo(() => sortSpares(filterSpares(all, view.filters), view.sort), [all, view]);
  const update = useCallback((next: SparesView) => {
    setView(next);
    const url = new URL(window.location.href);
    writeSpareParams(url, next.filters, next.sort);
    mirrorUrl(url);
  }, []);
  if (spares === null || spares.lines.length === 0) {
    const f = share?.friend;
    const empty = share && f
      ? spares === null
        // Keyed on the server's last ask, so a refresh that brings a newer one redraws the held press.
        ? <FriendSharesDown key={share.myAskAt?.getTime() ?? "none"} publicId={f.publicId} name={f.displayName} commander={f.commander} myAskAt={share.myAskAt} nowMs={share.nowMs} />
        : <FriendSharesOpen name={f.displayName} commander={f.commander} title={p.spares.emptyTitle(f.displayName)} />
      : spares === null
      ? <Empty title={p.spares.noneTitle(name)} body={p.spares.noneBody(name)} />
      : <Empty title={p.spares.emptyTitle(name)} body={p.spares.emptyBody(name)} />;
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
    <SparesWantedCallout all={all} yours={asks.trades.yours} trades={asks.trades} wanted={view.filters.wanted}
      onWanted={(wanted) => update({ ...view, filters: { ...view.filters, wanted } })} />
  ) : null;
  if (asks) return <AskTab spares={spares} share={share} all={all} lines={visible} callout={callout} frame={frame} none={none} asks={asks} onWishlistWrite={onWishlistWrite} />;
  return (
    <>
      {frame}
      <p className="m-0 mt-[12px] font-mono text-[11px] text-[color:var(--fg-faint)]"><PersonText text={share ? friendShareCopy.empty.line(spares.direct, spares.pods) : p.spares.line(spares.pods)} /></p>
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
                  ariaLabel={`${cardDetailCopy.triggerAria(line.name)}, ${count}${line.onWishlist ? `, ${p.spares.onWishlist}` : ""}`}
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
const RING_ON_FOCUS = "focus:outline-solid focus:outline-2 focus:outline-offset-[3px] focus:outline-[color:var(--accent)]";

function AskTab({ spares, share, all, lines, callout, frame, none, asks, onWishlistWrite }: {
  share?: FriendSparesShare;
  spares: FriendSpareList; asks: FriendSparesAsks; onWishlistWrite: () => void;
  /** Every spare the friend offers: the provider reads all of them and `?spare=` finds any, whatever the filters leave. */
  all: readonly SpareBrowseLine[];
  /** The spares the filters and the order leave. */
  lines: readonly SpareBrowseLine[];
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
  const tiles = useRef(new Map<string, HTMLButtonElement>());
  return (
    <>
      {callout}
      {frame}
      <p className="m-0 mt-[12px] font-mono text-[11px] text-[color:var(--fg-faint)]">
        <PersonText text={share ? friendShareCopy.empty.line(spares.direct, spares.pods) : p.spares.line(spares.pods)} />{asks.trades ? p.spares.pressToAskOrTrade : p.spares.pressToAsk}
      </p>
      {none}
      <CardDetailProvider onWishlistWrite={onWishlistWrite}>
        <FriendSparesProvider oracleIds={ids} newestAsOf={asks.newestAsOf} requests deckId={null} standalone sparesOnOpen hostSheet={false}>
          <TradePressBridge friend={friend.publicId} held={asks.trades?.held ?? false}
            wants={asks.trades?.yours.filter((l) => l.onWishlist && addableCopies(l) > 0).map((l) => l.name) ?? []}
            open={asks.trades?.rows.filter((r) => r.status === "open" || r.status === "accepted").length ?? 0}>
            <SparesSheetHost first={friend.publicId} kickerFor={kickerFor} fallback={fallback} />
          </TradePressBridge>
          {/* Four columns until xl: at md's narrow end six leave a tile too narrow for its one-line Requested caption. */}
          <ul className="m-0 mt-[12px] grid list-none grid-cols-2 gap-x-[8px] gap-y-[12px] p-0 md:grid-cols-4 md:gap-[20px] xl:grid-cols-6">
            {lines.map((line, i) => (
              <AskTile key={line.oracleId} line={line} price={asks.prices[line.oracleId] ?? null} eager={i < EAGER_TILES} friend={friend.publicId}
                tileRef={(el) => { if (el) tiles.current.set(line.oracleId, el); else tiles.current.delete(line.oracleId); }} />
            ))}
          </ul>
          <SpareLanding asks={asks} find={(id) => {
            const line = byId.get(id);
            return line ? { card: asSpareCard(line, asks.prices[id] ?? null), tile: tiles.current.get(id) ?? null } : null;
          }} />
        </FriendSparesProvider>
      </CardDetailProvider>
    </>
  );
}

const asSpareCard = (line: FriendSpareLine, price: PriceFact | null): SpareCard => ({
  oracleId: line.oracleId, name: line.name, printedName: null, layout: null, imageUri: line.imageUri, price,
});

function AskTile({ line, price, eager, friend, tileRef }: {
  line: SpareBrowseLine; price: PriceFact | null; eager: boolean; friend: string; tileRef: (el: HTMLButtonElement | null) => void;
}) {
  const ctx = usePageSpares();
  const open = ctx?.opened?.oracleId === line.oracleId;
  const count = p.spares.count(line.spare);
  // THIS friend's ask for the card, in the modal's words: Requested while open, Accepted after a yes, else nothing.
  const ask = ctx?.requests ? rowAsk(ctx.requests.asksFor(line.oracleId), friend).kind : null;
  const state = ask === "requested" ? p.spares.chipAsked : ask === "accepted" ? p.spares.chipYours : null;
  const aria = [spareCopy.markerAria(line.name), count, line.onWishlist ? p.spares.onWishlist : null, line.deckNeed > 0 ? sparesSearchCopy.tile.deck(line.deckNeed) : null, state].filter(Boolean).join(", ");
  return (
    <li data-testid="spare-tile" className="flex min-w-0 flex-col gap-[6px]">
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
          ctx?.open(asSpareCard(line, price));
        }}
        className={`${TILE_BOX} ${RING_ON_FOCUS} ${open ? RING : ""}`}
      >
        <TileArt line={line} eager={eager} />
      </button>
      {/* Two chips at most, aria-hidden (the press's label says it): the count or this friend's ask, then why you want it. */}
      <span aria-hidden className="flex min-w-0 gap-[4px]">
        {ask === "requested" ? (
          <TileChip tone="accent" testId="spare-ask" ask="requested" glyph={<i className="size-[6px] shrink-0 rounded-full bg-current" />} label={p.spares.chipAsked} />
        ) : ask === "accepted" ? (
          <TileChip tone="success" testId="spare-ask" ask="accepted" glyph={<span className="shrink-0 text-[11px]">✓</span>} label={p.spares.chipYours} />
        ) : (
          <TileChip tone="muted" testId="spare-count" label={count} />
        )}
        {line.onWishlist ? (
          <TileChip tone="accent" testId="spare-on-wishlist" glyph={<><WishGlyph size={11} />{line.deckNeed > 0 && <DeckDot />}</>} label={tradeCopy.chipWishlist} />
        ) : line.deckNeed > 0 ? (
          <TileChip tone="muted" testId="spare-deck-need" glyph={<DeckDot />} label={tradeCopy.chipDeck} />
        ) : null}
      </span>
    </li>
  );
}

const CHIP_TONE = {
  muted: "text-[color:var(--fg-muted)] bg-[color-mix(in_oklab,var(--fg-muted)_12%,transparent)]",
  accent: "text-[color:var(--accent-text)] bg-[color-mix(in_oklab,var(--accent)_14%,transparent)]",
  success: "text-[color:var(--success)] bg-[color-mix(in_oklab,var(--success)_14%,transparent)]",
} as const;

/** A tile's chip: one fills the tile's width, two share it. The label truncates rather than wrapping. */
function TileChip({ tone, testId, ask, glyph, label }: {
  tone: keyof typeof CHIP_TONE; testId: string; ask?: "requested" | "accepted"; glyph?: ReactNode; label: string;
}) {
  return (
    <span data-testid={testId} data-ask={ask} className={`inline-flex h-[22px] min-w-0 flex-1 basis-0 items-center gap-[4px] whitespace-nowrap rounded-[4px] px-[6px] font-sans text-[11.5px] font-medium tabular-nums ${CHIP_TONE[tone]}`}>
      {glyph}
      <span className="min-w-0 truncate">{label}</span>
    </span>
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

function Empty({ title, body }: { title: string | PersonParts; body: string | PersonParts }) {
  return (
    <div className="mt-[16px] flex flex-col gap-[6px] rounded-[12px] px-[20px] py-[22px] [border:1px_dashed_var(--border-dashed)] md:mt-[18px] md:px-[32px] md:py-[30px]">
      <p className="m-0 font-display text-[18px] font-bold text-[color:var(--fg)] [overflow-wrap:anywhere] md:text-[19px]"><PersonText text={title} /></p>
      <p className="m-0 max-w-[600px] text-[14px] leading-[1.6] text-[color:var(--fg-muted)] [overflow-wrap:anywhere]"><PersonText text={body} /></p>
    </div>
  );
}
