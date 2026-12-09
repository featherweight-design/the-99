"use client";
// Friends with a spare of one card (Social R2 PR 8a; handoff R3 `Option B opened` O1 and O2, `Spares` S3): the
// stand-ins modal's section, and the read that feeds it. View only (Q3): a row names the friend, the pods their share
// reaches the reader through and how many they hold spare, and nothing on it is pressable.
//
// With spare requests on (`SOCIAL_FRIENDS_ENABLED` since their own switch retired, plan `2026-10-22-spare-requests.md` PR 3b; handoff
// `design_handoff_the99_spare_requests`, calls 2, 4 and 6), each row is one line of status with ONE thing on the right
// (Ask, Ask instead, Ask again, or Requested, Accepted, Declined), the foot line moves behind an ⓘ on the head, and one
// state sentence sits under the rows. Off, the section is as shipped.

import { PendingReporter } from "../shell/pending-reporter";
import Link from "next/link";
import { captureClientError } from "../../lib/sentry/capture-client";
import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import type { FriendSpare } from "../../lib/social/spares";
import type { AskStateLine } from "../../lib/social/spare-requests";
import type { TradePressFacts } from "../../lib/social/trade-reads";
import { SPARE_REQUEST_DAYS } from "../../lib/social/spare-request-rules";
import { spareCopy } from "../../lib/copy/social";
import { cardList, tradeCopy } from "../../lib/copy/trades";
import { PersonName, PersonText, compareNames, personAttrs, type PersonParts, type ThirdPartyName } from "../../lib/person-name";
import { printedFaceName } from "../../lib/collection/browse";
import type { DeckDetailCard } from "../../lib/decks/grouping";
import { InfoTip } from "../ui/info-tip";
import { Face } from "./face";
import { BUSY_HOST, BusyEdge, held, waiting } from "../ui/pending-mark";
import { MutationError } from "../decks/mutation-error";
import { useGotIt } from "../decks/got-it";
import { SpareChip, SpareGlyph, isOpen, type TradeMarkLine } from "./spare-key-item";
import { tradeHref, type TradeFrom } from "../../lib/social/trade-from";
import { useCartGotIt } from "../decks/cart/cart-got-it";

/** One Ask or Ask instead from the modal: the friend, the card and the copies the row is short. */
export type AskPress = {
  friend: { publicId: string; displayName: ThirdPartyName };
  oracleId: string;
  copies: number;
  /** The open ask Ask instead withdraws; absent for a plain Ask (or Ask again). */
  fromRequestId?: string;
};

/** Spare requests on this surface (`SOCIAL_FRIENDS_ENABLED` for the reader), or null with the switch off. */
export type RequestsCtx = {
  /** The reader's shown asks for one card, newest first, as the route served them and as the presses since moved them. */
  asksFor: (oracleId: string) => readonly AskStateLine[];
  /** The live trades carrying one card to the reader, every friend (Shopping marks addendum C1). */
  tradesFor?: (oracleId: string) => readonly TradeMarkLine[];
  /** Sends the ask; true once the action answered ok (and the asks moved), false on any refusal or failure. */
  ask: (press: AskPress) => Promise<boolean>;
};

/** Provided by `FriendSparesProvider` beside its own context; null outside it or with the switch off. */
export const SpareRequestsContext = createContext<RequestsCtx | null>(null);

/**
 * Friend trades on the spares sheet (handoff `design_handoff_the99_friend_trades`, Ask S1 and D1): a friend's row gains
 * a quiet Trade beside Ask, or `Offer waiting` while an offer of the reader's to them is unanswered (Q10), and the how
 * line sits under the rows. A friend's Spares tab provides it for its one friend; the deck page and All shopping for
 * every friend on the opened card. Null everywhere else, which draws the sheet as shipped.
 */
export type TradePress = {
  /** What the row draws for this friend, or null for a row with no Trade (not read yet, or not a friend). */
  of: (friendPublicId: string) => TradePressFacts | null;
  onTrade: (friendPublicId: string, oracleId: string, from: HTMLElement) => void;
  /** Where the sheet opened from, for Open the trade's way back (Shopping marks addendum C5). */
  from?: TradeFrom;
};
export const TradePressContext = createContext<TradePress | null>(null);

// The key's glyphs and marks live in `spare-key-item.tsx` (split 5i); re-exported so existing imports keep working.
export { MarkedSpareGlyph, SpareGlyph, cardMark, type SpareMark } from "./spare-key-item";

/** What one friend's row draws on the right, from the reader's shown asks for the card (newest first). */
export type RowAsk =
  | { kind: "ask" }
  | { kind: "requested"; daysLeft: number }
  | { kind: "askInstead"; fromRequestId: string; from: ThirdPartyName }
  | { kind: "accepted" }
  | { kind: "declined" }
  | { kind: "askAgain" };

/**
 * One ask per card (Q6): the friend holding the open ask reads Requested, and every other friend Ask instead, which
 * moves it. A No holds that friend back for the cooldown (a shown No is inside it: both are 14 days), so Declined offers
 * no Ask; a Yes reads Accepted; an expiry offers Ask again; anyone else Ask.
 */
export function rowAsk(asks: readonly AskStateLine[], publicId: string): RowAsk {
  const open = asks.find(isOpen);
  if (open && open.holder.publicId === publicId) return { kind: "requested", daysLeft: open.daysLeft ?? 0 };
  const mine = asks.filter((a) => a.holder.publicId === publicId);
  if (mine.some((a) => a.state === "no")) return { kind: "declined" };
  if (mine.some((a) => a.state === "yes")) return { kind: "accepted" };
  if (open) return { kind: "askInstead", fromRequestId: open.id, from: open.holder.displayName };
  if (mine[0]?.state === "expired") return { kind: "askAgain" };
  return { kind: "ask" };
}

/**
 * The one sentence under the rows for the state they are in, or null (Shopping and Asker-States boards). `canBuy`: the
 * row has its buy press (mark-bought on, so a got-it provider is mounted); without it Accepted points at the collection.
 */
export function stateLine(rows: readonly { name: ThirdPartyName; ask: RowAsk }[], canBuy: boolean): string | PersonParts | null {
  const instead = rows.find((r) => r.ask.kind === "askInstead");
  if (instead && instead.ask.kind === "askInstead") return spareCopy.request.oneAtATime(instead.ask.from);
  if (rows.some((r) => r.ask.kind === "accepted")) return canBuy ? spareCopy.request.whenYours : spareCopy.request.whenYoursNoBuy;
  if (rows.length > 0 && rows.every((r) => r.ask.kind === "declined")) return spareCopy.request.nobodyElse;
  return null;
}

/**
 * One card's spares from the uncached route (`GET /api/friend-spares`). Null on any failure: a spare is absent on
 * failure (G3), never an error the modal has to draw.
 */
export async function fetchCardSpares(oracleId: string): Promise<FriendSpare[] | null> {
  try {
    const res = await fetch(`/api/friend-spares?ids=${encodeURIComponent(oracleId)}`, { cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { spares?: FriendSpare[] } | null;
    return Array.isArray(body?.spares) ? body.spares.filter((s) => s.oracleId === oracleId) : null;
  } catch (e) {
    captureClientError("friend.spares-read", e);
    return null;
  }
}

/**
 * The card's spares as the modal reads them: `loading` until the route answers, then the rows (empty when nobody
 * has one, or when the read failed).
 */
export function useCardSpares(oracleId: string): FriendSpare[] | "loading" {
  const [read, setRead] = useState<{ oracleId: string; spares: FriendSpare[] } | null>(null);
  useEffect(() => {
    let live = true;
    void fetchCardSpares(oracleId).then((spares) => {
      if (live) setRead({ oracleId, spares: spares ?? [] });
    });
    return () => {
      live = false;
    };
  }, [oracleId]);
  return read?.oracleId === oracleId ? read.spares : "loading";
}

/** Most spares first, then by name (R1 decision 16's order for people). */
export function orderSpares(spares: readonly FriendSpare[]): FriendSpare[] {
  return [...spares].sort((a, b) =>
    b.spare - a.spare
    || compareNames(a.friend.displayName, b.friend.displayName, "en-US", { sensitivity: "base" })
    || (a.friend.publicId < b.friend.publicId ? -1 : 1));
}

/** `orderSpares`, with one friend (the page's own, signature card call 8) lifted to the head when given. */
export function orderSparesFirst(spares: readonly FriendSpare[], first?: string): FriendSpare[] {
  const rows = orderSpares(spares);
  if (!first) return rows;
  return [...rows.filter((s) => s.friend.publicId === first), ...rows.filter((s) => s.friend.publicId !== first)];
}

/** What the section needs of the card to Ask: its id, its name for the presses' names, and the copies it is short. */
export type SectionCard = Pick<DeckDetailCard, "oracleId" | "name" | "printedName" | "layout"> & { quantity?: number };

/**
 * The section: its head, a row per friend, and the foot line saying what a spare is. With spare
 * requests on (and the card given), the rows ask instead (`RequestSection`).
 */
export function FriendSpareSection({ spares, card, first }: { spares: readonly FriendSpare[]; card?: SectionCard; first?: string }) {
  const requests = useContext(SpareRequestsContext);
  if (requests && card) return <RequestSection spares={spares} card={card} requests={requests} first={first} />;
  const rows = orderSparesFirst(spares, first);
  return (
    <section aria-label={spareCopy.modalTitleSpares} data-testid="friend-spares" className="flex flex-col">
      <div className="pb-[6px]">
        <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[color:var(--fg-faint)]">{spareCopy.section(rows.length)}</span>
      </div>
      <ul role="list" className="m-0 list-none p-0">
        {rows.map((s) => (
          <li key={s.friend.publicId} data-testid="friend-spare" className="flex items-center gap-[12px] py-[9px]">
            <Face name={s.friend.displayName} commander={s.friend.commander} size={30} />
            <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
              <b className="truncate text-[15px] font-semibold text-[color:var(--fg)]"><PersonName n={s.friend.displayName} /></b>
              {/* The pods wrap rather than truncate: they are why this friend can see you, and an ellipsis hid the second
                  one at 390 (bb's R2 walk). */}
              <span className="font-mono text-[11.5px] leading-[1.45] text-[color:var(--fg-faint)] [overflow-wrap:anywhere] [text-wrap:pretty]">
                <PersonText text={spareCopy.via(s.friend.pods)} />
              </span>
            </span>
            <SpareChip>{spareCopy.count(s.spare)}</SpareChip>
          </li>
        ))}
      </ul>
      <p className="m-0 mt-[4px] text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)] [text-wrap:pretty]">{spareCopy.foot}</p>
    </section>
  );
}

export const ASK_PRESS = "flex flex-none cursor-pointer items-center justify-center whitespace-nowrap bg-transparent font-sans disabled:cursor-default";
/** The press's box: the modal's friend row (`.ask`, 36px at phone, 32px from md), Your requests' row, or the all-decks
 *  cart's action stack. */
export const ASK_SIZE = {
  sheet: "h-[36px] min-w-[64px] rounded-[9px] px-[14px] text-[13px] md:h-[32px] md:rounded-[8px]",
  /** Your requests' Ask again on `/friends` (`.fi .ac .ask`): 36px at both widths. */
  row: "h-[36px] min-w-[64px] rounded-[9px] px-[14px] text-[13px] md:rounded-[8px]",
  /**
   * The all-decks cart's action stack (v2 call 3, plan A16), Ask over the buy tag: the sheet's 36px at phone with a 72px
   * floor, 28px on desktop (`xl`, where the cart's row turns to columns) with a 64px floor. On a coarse pointer
   * its hit reaches down to the gap’s midline (10px at phone, 7 on desktop), where the tag’s own hit stops, and up to
   * about 44px tall (12px up on desktop, the row’s own padding, so it never reaches the row above).
   */
  cart: "relative h-[36px] min-w-[72px] rounded-[9px] px-[14px] text-[13px] xl:h-[28px] xl:min-w-[64px] xl:rounded-[7px] xl:px-[12px] xl:text-[12.5px] pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-top-[3px] pointer-coarse:after:-bottom-[5px] pointer-coarse:after:content-[''] xl:pointer-coarse:after:-top-[12px] xl:pointer-coarse:after:-bottom-[3.5px]",
} as const;
/** The status in a size's place: the cart's reads 12.5px on desktop (`.act .fst`), the rest 13. */
const STATUS_SIZE: Record<keyof typeof ASK_SIZE, string> = { sheet: "", row: "", cart: "xl:text-[12.5px]" };
export const ASK_INK = "font-semibold text-[color:var(--accent-text)] [border:1px_solid_var(--accent)]";
export const ASK_ALT_INK = "font-medium text-[color:var(--fg-body)] [border:1px_solid_var(--border-strong)]";
export const STATUS = "inline-flex flex-none items-center gap-[6px] whitespace-nowrap font-sans text-[13px] font-medium";

/**
 * Open the trade › in Ask's place (Shopping marks addendum C4, C7): a live trade with this friend already carries the
 * card, so the row's one action is FromDeck D4's link to it, their Spares tab with the trade open, back named for `from`.
 */
export function OpenTradeLink({ friend, trade, from, size }: { friend: string; trade: TradeMarkLine; from: TradeFrom; size: keyof typeof ASK_SIZE }) {
  const href = tradeHref(friend, trade.tradeId, from);
  return (
    <Link data-testid="friend-spare-open-trade" href={href}
      className={`${ASK_PRESS} ${ASK_SIZE[size]} ${ASK_ALT_INK} no-underline`}>
      {tradeCopy.sheet.openTrade}
      <PendingReporter href={href} />
    </Link>
  );
}

/** The rows with Ask (`.fsx2`, `.fsr`): one sub line and one thing on the right per friend, the ⓘ, the state line. */
function RequestSection({ spares, card, requests, first }: { spares: readonly FriendSpare[]; card: SectionCard; requests: RequestsCtx; first?: string }) {
  const tipId = useId();
  const rows = orderSparesFirst(spares, first).map((s) => ({ s, name: s.friend.displayName, ask: rowAsk(requests.asksFor(card.oracleId), s.friend.publicId) }));
  // Both providers mount only with mark-bought on (the deck page's and the cart's), so either one means a buy press.
  const deckGotIt = useGotIt();
  const cartGotIt = useCartGotIt();
  const canBuy = deckGotIt !== null || cartGotIt !== null;
  const line = stateLine(rows, canBuy);
  const cardName = printedFaceName(card);
  const trade = useContext(TradePressContext);
  // Waits (press registry): the pressed Ask draws the busy edge until its answer, and every other row stays live. A press
  // on another friend's row waits behind it in the provider's lane for the card, so it never reuses a stale ask id.
  const [busy, setBusy] = useState<ReadonlySet<string>>(() => new Set());
  // A refused ask says why under the row it was pressed on (error placement W1, no toast): that friend's public id.
  const [refused, setRefused] = useState<string | null>(null);
  // FOCUS AFTER AN ASK. The pressed Ask gives way to the row's Requested, so the focused control leaves the document
  // and focus would fall to <body>. It lands on that status instead (focusable, so a screen reader reads Requested),
  // unless the reader has moved on (as `StandInsSheet` does after a take).
  const listRef = useRef<HTMLUListElement | null>(null);
  // A ref read after every render: the ask's answer redraws this section (the provider's asks move), and that render
  // is the one whose status takes focus.
  const landOn = useRef<string | null>(null);
  useEffect(() => {
    const friend = landOn.current;
    if (!friend) return;
    landOn.current = null;
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return;
    const row = [...(listRef.current?.querySelectorAll<HTMLElement>("li[data-friend]") ?? [])].find((li) => li.dataset.friend === friend);
    row?.querySelector<HTMLElement>('[data-testid="friend-spare-status"]')?.focus();
  });
  async function press(s: FriendSpare, fromRequestId?: string) {
    if (busy.has(s.friend.publicId)) return;
    setRefused(null);
    setBusy((b) => new Set(b).add(s.friend.publicId));
    const ok = await requests.ask({
      friend: { publicId: s.friend.publicId, displayName: s.friend.displayName },
      oracleId: card.oracleId,
      copies: Math.max(1, card.quantity ?? 1),
      fromRequestId,
    });
    setBusy((b) => {
      const n = new Set(b);
      n.delete(s.friend.publicId);
      return n;
    });
    if (!ok) setRefused(s.friend.publicId);
    else landOn.current = s.friend.publicId;
  }
  return (
    <section aria-label={spareCopy.modalTitleSpares} data-testid="friend-spares" className="flex flex-col">
      {/* The head anchors the ⓘ's tip (`.tip`, 26px down from the head's top). From md the modal is only as tall as its
          rows, so a tip drawn down would be cut at the modal's foot: there it opens up, over the Replacing box. */}
      <div className="relative flex items-center justify-between gap-[12px] pb-[6px] font-mono text-[10.5px] uppercase tracking-[0.16em] text-[color:var(--fg-faint)]">
        <span className="flex items-center">
          {spareCopy.section(rows.length)}
          <InfoTip
            id={tipId}
            label={spareCopy.request.tipLabel}
            lines={[spareCopy.request.tip]}
            className="inline-flex"
            buttonClassName="ml-[6px] border-[color:var(--border-strong)] font-serif text-[11px] font-semibold italic normal-case tracking-normal aria-expanded:border-[color:var(--accent)] aria-expanded:text-[color:var(--accent-text)]"
            tipClassName="left-0 right-auto top-[26px] w-[min(300px,100%)] gap-0 rounded-[9px] px-[12px] py-[10px] font-sans normal-case tracking-normal shadow-[0_8px_24px_rgba(0,0,0,0.35)] md:bottom-[calc(100%+2px)] md:top-auto md:w-[min(300px,100%)]"
          />
        </span>
      </div>
      <ul ref={listRef} role="list" className="m-0 list-none p-0">
        {rows.map(({ s, ask }) => {
          const facts = trade?.of(s.friend.publicId) ?? null;
          // C5: a live trade with this friend already carries the card: the sub line says where it is, and the one thing on
          // the right is Open the trade › (FromDeck D4's link), in place of Trade and Ask.
          // Only under a list that names its origin (TradeFromList), so the trade's back link goes home.
          const from = trade?.from;
          const live = from ? requests.tradesFor?.(card.oracleId).find((t) => t.friendPublicId === s.friend.publicId) ?? null : null;
          return (
            <li key={s.friend.publicId} data-testid="friend-spare" data-friend={s.friend.publicId} data-ask={ask.kind} className="py-[9px]">
              <div className="flex min-h-[34px] items-center gap-[12px]">
              <Face name={s.friend.displayName} commander={s.friend.commander} size={30} />
              <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                <b className="truncate text-[15px] font-semibold leading-[normal] text-[color:var(--fg)]"><PersonName n={s.friend.displayName} /></b>
                <span data-testid="friend-spare-sub" className="truncate font-mono text-[11.5px] leading-[1.45] text-[color:var(--fg-faint)]">
                  <em className="not-italic text-[color:var(--fact)]">{spareCopy.request.count(s.spare)}</em>
                  {" · "}
                  {live ? (
                    live.state === "accepted"
                      ? <em className="not-italic text-[color:var(--success)]">✓ {spareCopy.request.tradeAccepted}</em>
                      : <em className="not-italic text-[color:var(--accent-text)]"><i aria-hidden="true" className="mr-[5px] inline-block size-[6px] rounded-full bg-[color:var(--accent)] align-[1px]" />{spareCopy.request.tradeOffered}</em>
                  ) : ask.kind === "requested"
                    ? spareCopy.request.daysLeft(ask.daysLeft)
                    : ask.kind === "askAgain"
                      ? spareCopy.request.noAnswer(SPARE_REQUEST_DAYS)
                      : <PersonText text={spareCopy.request.pods(s.friend.pods)} />}
                </span>
                {!live && facts && (facts.wants.length > 0 || facts.open > 0) ? (
                  <span data-testid="friend-spare-trade-line" className="flex min-w-0 items-center gap-[6px] font-mono text-[11px] leading-[1.45]">
                    {facts.wants.length > 0 ? (
                      <span className="flex min-w-0 items-center gap-[6px] text-[color:var(--fact)]">
                        <SpareGlyph size={12} />
                        <span className="truncate">{tradeCopy.wantsShort(cardList(facts.wants))}</span>
                      </span>
                    ) : null}
                    {facts.open > 0 ? (
                      <span className="flex-none text-[color:var(--fg-faint)]">{facts.wants.length > 0 ? "· " : ""}{tradeCopy.openCount(facts.open)}</span>
                    ) : null}
                  </span>
                ) : null}
              </span>
              {live && from ? (
                <OpenTradeLink friend={s.friend.publicId} trade={live} from={from} size="sheet" />
              ) : trade && facts ? (
                facts.held ? (
                  <span data-testid="friend-spare-trade-held" className={`${STATUS} text-[color:var(--fg-body)]`}>{tradeCopy.capShort}</span>
                ) : (
                  <button type="button" data-testid="friend-spare-trade" aria-haspopup="dialog"
                    {...personAttrs({ "aria-label": tradeCopy.sheet.pressAria(s.friend.displayName, cardName) }, `${ASK_PRESS} ${ASK_SIZE.sheet} ${ASK_ALT_INK}`)}
                    onClick={(e) => trade.onTrade(s.friend.publicId, card.oracleId, e.currentTarget)}>
                    {tradeCopy.sheet.press}
                  </button>
                )
              ) : null}
              {/* One column for the row's last thing, as wide as Ask instead: Ask, Ask instead and Requested share one centre line. */}
              {live ? null : <span className="flex w-[100px] flex-none justify-center"><RowEnd ask={ask} friend={s.friend.displayName} card={cardName} busy={busy.has(s.friend.publicId)} locked={false}
                onAsk={() => void press(s, ask.kind === "askInstead" ? ask.fromRequestId : undefined)} /></span>}
              </div>
              {refused === s.friend.publicId ? <div className="pl-[42px]"><MutationError message={spareCopy.request.failed} /></div> : null}
            </li>
          );
        })}
      </ul>
      {line ? <p data-testid="friend-spares-line" className="m-0 mt-[4px] text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)] [text-wrap:pretty]"><PersonText text={line} /></p> : null}
      {trade ? <p data-testid="friend-spares-how" className="m-0 mt-[4px] text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)] [text-wrap:pretty]">{tradeCopy.sheet.how}</p> : null}
    </section>
  );
}

/**
 * The row's one right element: a press for Ask, Ask instead and Ask again, one word for the rest. The modal's friend
 * rows and the cart's By friend lines both draw it over `rowAsk`, so the two always agree.
 */
export function RowEnd({ ask, friend, card, busy, locked, onAsk, size = "sheet" }: {
  ask: RowAsk; friend: string | ThirdPartyName; card: string; busy: boolean; locked: boolean; onAsk: () => void;
  /** `cart` in the all-decks cart's action stack (`.act .ask`). */
  size?: keyof typeof ASK_SIZE;
}) {
  const r = spareCopy.request;
  if (ask.kind === "ask" || ask.kind === "askAgain" || ask.kind === "askInstead") {
    const [label, aria] = ask.kind === "ask" ? [r.ask, r.askAria(friend, card)]
      : ask.kind === "askAgain" ? [r.askAgain, r.askAgainAria(friend, card)]
        : [r.askInstead, r.askInsteadAria(friend, card)];
    return (
      <button type="button" data-testid="friend-spare-ask" {...personAttrs({ "aria-label": aria }, `${ASK_PRESS} ${BUSY_HOST} ${ASK_SIZE[size]} ${ask.kind === "askInstead" ? ASK_ALT_INK : ASK_INK}`)}
        {...held(locked)} {...waiting(busy)} onClick={() => { if (locked) return; onAsk(); }}>
        {label}
        <BusyEdge busy={busy} />
      </button>
    );
  }
  if (ask.kind === "requested") {
    return (
      <span data-testid="friend-spare-status" tabIndex={-1} className={`${STATUS} ${STATUS_SIZE[size]} text-[color:var(--accent-text)]`}>
        <i aria-hidden="true" className="size-[7px] rounded-full bg-[color:var(--accent)]" />
        {r.requested}
      </span>
    );
  }
  if (ask.kind === "accepted") {
    return (
      <span data-testid="friend-spare-status" tabIndex={-1} className={`${STATUS} ${STATUS_SIZE[size]} text-[color:var(--success)]`}>
        <i aria-hidden="true" className="text-[12px] not-italic">✓</i>
        {r.accepted}
      </span>
    );
  }
  return (
    <span data-testid="friend-spare-status" tabIndex={-1} className={`${STATUS} ${STATUS_SIZE[size]} text-[color:var(--fg-muted)]`}>
      <i aria-hidden="true" className="size-[7px] rounded-full bg-[color:var(--fg-faint)]" />
      {r.declined}
    </span>
  );
}
