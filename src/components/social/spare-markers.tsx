"use client";
// Friends' spares on a deck's rows (Social R2 PR A; handoff R3 `Spares` S1 to S4, foil addendum #1875): one read of every
// card the deck is buying, the row's one other-ways press (⇄ and the spare glyph) on line 2 at both widths, the Shopping
// key's item, and the spares-only modal the press opens where the swap tools' provider is not mounted (the cart).
//
// Spares land after the page, so a row draws the glyph only once the read arrives; the press keeps no slot (#1875: neither
// is no press). Off, the provider is not mounted and every piece here draws nothing.

import { captureClientError } from "../../lib/sentry/capture-client";
import { TOUCH_HIT } from "../ui/touch-hit";
import { useMergedRef } from "../ui/use-merged-ref";
import { momentsCopy } from "../../lib/copy/moments";
import { useMomentAnchor } from "../moments/moments-provider";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { dropAsks } from "../../lib/social/trade-session";
import type { FriendSpare } from "../../lib/social/spares";
import type { AskStateLine } from "../../lib/social/spare-requests";
import type { DeckDetailCard } from "../../lib/decks/grouping";

/**
 * What the press and the spares-only modal draw of a card: a deck row's card, or a cart line mapped to it. `quantity`
 * is the copies the row is short (a Shopping row buys its whole line; a cart line its line count): what an Ask names.
 */
export type SpareCard = Pick<DeckDetailCard, "oracleId" | "name" | "printedName" | "layout" | "imageUri" | "price"> & { quantity?: number };
import { printedFaceName } from "../../lib/collection/browse";
import { spareCopy } from "../../lib/copy/social";
import { MAX_SPARES_BATCH } from "../../lib/social/client-rules";
import { useSwapTools } from "../../lib/swaps/context";
import { CardDetailTrigger } from "../cards/card-detail-provider";
import { BuyTag } from "../decks/buy-tag";
import { HoverPreviewProvider } from "../decks/hover-preview";
import { ModalChrome } from "../decks/receipt-modal";
import { ReplacingLine, Thumb } from "../decks/stand-ins-sheet";
import { FieldsFailed } from "../ui/fields-failed";
import { SheetLoading } from "../ui/sheet-loading";
import { askInsteadAction, askSpareAction } from "../../app/friends/spare-actions";
import { SPARE_REQUEST_DAYS, isOpenAskerState } from "../../lib/social/spare-request-rules";
import {
  FriendSpareSection, SpareRequestsContext, type AskPress, type RequestsCtx,
} from "./friend-spares";
import { StandInGlyph } from "../decks/stand-in-glyph";
import { MarkedSpareGlyph, SparesContext, SpareKeyItem, markWhy, usePageSpares, type Ctx, type SpareMark, type TradeMarkLine } from "./spare-key-item";
import { captureEngagement } from "../../lib/analytics/posthog";

export { SpareKeyItem, usePageSpares };

/** The route's own batch cap: a longer list is read in pieces, never cut. One constant, so the two cannot part. */
export const SPARES_PAGE_BATCH = MAX_SPARES_BATCH;

/**
 * Every asked card's spares, read in batches after the page. A batch that fails draws as none on a row (G3): the marker
 * is absent on failure, never an error a row has to draw. Its cards are named in `failed`, so a reader that would
 * otherwise SAY there is none (the cart's By friend, v2 G5) can tell a failed read from an empty one.
 */
export async function fetchSpares(oracleIds: readonly string[]): Promise<{ spares: FriendSpare[]; failed: string[] }> {
  const out: FriendSpare[] = [];
  const failed: string[] = [];
  for (let i = 0; i < oracleIds.length; i += SPARES_PAGE_BATCH) {
    const ids = oracleIds.slice(i, i + SPARES_PAGE_BATCH);
    try {
      const res = await fetch(`/api/friend-spares?ids=${ids.map(encodeURIComponent).join(",")}`, { cache: "no-store" });
      const body = res.ok ? ((await res.json()) as { spares?: FriendSpare[] } | null) : null;
      if (Array.isArray(body?.spares)) out.push(...body.spares);
      else failed.push(...ids);
    } catch (e) {
      captureClientError("spares.markers-read", e);
      // Absent on failure: the next batch still reads.
      failed.push(...ids);
    }
  }
  return { spares: out, failed };
}

/**
 * The reader's shown asks for the cards (`GET /api/spare-requests`), read in the same batches. A batch that fails reads
 * as none: the row draws the plain glyph and the modal its Ask, and the action re-checks every ask on the server.
 */
export async function fetchAsks(oracleIds: readonly string[]): Promise<{ asks: AskStateLine[]; trades: TradeMarkLine[]; landed: Set<string> }> {
  const out: AskStateLine[] = [];
  const trades: TradeMarkLine[] = [];
  /** The cards whose batch answered: a failed batch says nothing about its cards' trades, so they keep what they hold. */
  const landed = new Set<string>();
  for (let i = 0; i < oracleIds.length; i += SPARES_PAGE_BATCH) {
    const ids = oracleIds.slice(i, i + SPARES_PAGE_BATCH);
    try {
      const res = await fetch(`/api/spare-requests?ids=${ids.map(encodeURIComponent).join(",")}`, { cache: "no-store" });
      if (!res.ok) continue;
      const body = (await res.json()) as { asks?: AskStateLine[]; trades?: TradeMarkLine[] } | null;
      if (Array.isArray(body?.asks)) out.push(...body.asks);
      // Only an answer that carries the trades replaces them: an older server's asks-only answer leaves them as they were.
      if (Array.isArray(body?.trades)) {
        trades.push(...body.trades);
        for (const id of ids) landed.add(id);
      }
    } catch (e) {
      captureClientError("spares.asks-read", e);
      // Absent on failure: the next batch still reads.
    }
  }
  return { asks: out, trades, landed };
}

/**
 * A trades read applied to the held trades: each card it is the newest read of (`current`) and whose batch answered with
 * trades (`landed`) takes the read's trades, none included; every other card keeps what it holds.
 */
export function mergeTrades(
  now: readonly TradeMarkLine[], read: readonly TradeMarkLine[], current: ReadonlySet<string>, landed: ReadonlySet<string>,
): TradeMarkLine[] {
  const replaced = new Set([...current].filter((id) => landed.has(id)));
  return [...now.filter((t) => !replaced.has(t.oracleId)), ...read.filter((t) => replaced.has(t.oracleId))];
}

/** The asks after an ask landed: Ask instead's withdrawn ask leaves (a withdrawn ask is never shown), the new one leads. */
export function afterAsk(asks: readonly AskStateLine[], press: AskPress, id: string, now: Date): AskStateLine[] {
  const kept = press.fromRequestId ? asks.filter((a) => a.id !== press.fromRequestId) : [...asks];
  return [
    {
      id, oracleId: press.oracleId, holder: { publicId: press.friend.publicId, displayName: press.friend.displayName },
      state: "open", daysLeft: SPARE_REQUEST_DAYS, createdAt: now.toISOString(), answeredAt: null,
    },
    ...kept,
  ];
}

/** An ask still open to its holder: the press's own when the card was pressed since the read was sent. */
const isOpenAsk = (a: AskStateLine) => isOpenAskerState(a.state);

/**
 * A read landing over the asks held now. It answers only for the cards it `queried`: every other card keeps what is
 * held (a sheet left open on a card that left the list keeps its Requested while the next read asks only for the rest).
 * A queried card no press moved since the read was sent takes the read whole. A pressed one keeps what the press left
 * and adds the read's answered and expired asks it does not hold, never an open one: the read was sent before the
 * press, so its open ask is the one an Ask instead withdrew.
 */
export function mergeRead(
  now: readonly AskStateLine[], read: readonly AskStateLine[], pressed: ReadonlySet<string>, queried: ReadonlySet<string>,
): AskStateLine[] {
  const held = new Set(now.map((a) => a.id));
  return [
    ...now.filter((a) => !queried.has(a.oracleId) || pressed.has(a.oracleId)),
    ...read.filter((a) => queried.has(a.oracleId) && (!pressed.has(a.oracleId) || (!isOpenAsk(a) && !held.has(a.id)))),
  ];
}

/** The failure set a reader with no friends publishes: nothing was read, so nothing failed. */
const NO_FAILED: ReadonlySet<string> = new Set();

export function FriendSparesProvider({
  oracleIds,
  newestAsOf,
  hostSheet = true,
  requests = false,
  deckId = null,
  standalone = false,
  sparesOnOpen = false,
  asksVersion,
  onAsk,
  noFriends = false,
  children,
}: {
  /** The cards the deck is buying: one read covers every row that can carry a marker. */
  oracleIds: readonly string[];
  newestAsOf: Date | null;
  /** `SOCIAL_FRIENDS_ENABLED` for the reader, decided by the page: the asks are read beside the spares, and the modal
   *  offers Ask. Off, nothing reads them and the modal is as shipped. */
  requests?: boolean;
  /** The deck an Ask is for: the deck page's Shopping names it, the cart sends null (G2). */
  deckId?: string | null;
  /** An Ask here is for no list (a friend's Spares tab), so Your requests never reads it as no longer needed. */
  standalone?: boolean;
  /** Read a card's spares only when its sheet opens, once per visit (a friend's Spares tab: the page already drew every
   *  tile, and the sheet draws the page's offer until the read lands). The asks are still read for every card. */
  sparesOnOpen?: boolean;
  /** Moves when the page's own asks changed outside this provider (a Your requests ✕ on /friends): every card's asks are
   *  read again, the ones this visit's presses moved since the read was sent kept as pressed (`mergeRead`). */
  asksVersion?: string;
  /** Called after an Ask or Ask instead lands, with its press, for a page that draws the reader's asks elsewhere (Your
   *  requests, the friend tab's trade picker). */
  onAsk?: (press: AskPress) => void;
  /** Draw the spares-only modal here. False where it must sit inside a card-detail provider mounted lower (the cart),
   *  which then renders `SparesSheetHost` itself. */
  hostSheet?: boolean;
  /** The reader has no friend (the cart, addendum R3 §4): no spares read is made, and every asked card reads as landed
   *  with no spare, so nothing reads, fails or offers a friend. */
  noFriends?: boolean;
  children: React.ReactNode;
}) {
  const key = useMemo(() => [...new Set(oracleIds)].sort().join(","), [oracleIds]);
  const [spares, setSpares] = useState<FriendSpare[]>([]);
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(() => new Set());
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const [opened, setOpened] = useState<SpareCard | null>(null);
  const [asks, setAsks] = useState<AskStateLine[]>([]);
  // The asks as the newest press or read left them. A queued press (below) reads it when it is sent, not when it was
  // pressed, so every move of the asks goes through `moveAsks`, which keeps the two the same.
  const asksNow = useRef<AskStateLine[]>([]);
  const moveAsks = useCallback((move: (now: AskStateLine[]) => AskStateLine[]) => {
    asksNow.current = move(asksNow.current);
    setAsks(asksNow.current);
  }, []);
  // Shopping marks addendum C1: the live trades carrying each card to the reader, read with the asks. None until it lands.
  const [tradeMarks, setTradeMarks] = useState<TradeMarkLine[]>([]);
  // Moved by Try again: the read below runs once more for the same cards.
  const [round, setRound] = useState(0);
  // On open, the read is the opened card alone, skipped once it has landed this visit.
  const sparesKey = sparesOnOpen ? (opened && !loaded.has(opened.oracleId) ? opened.oracleId : "") : key;
  useEffect(() => {
    if (!sparesKey || noFriends) return;
    let live = true;
    const ids = new Set(sparesKey.split(","));
    void fetchSpares([...ids]).then(({ spares: rows, failed: miss }) => {
      // A read replaces only the cards it asked about: a card that left the list keeps what was read for it.
      if (!live) return;
      setSpares((prev) => [...prev.filter((s) => !ids.has(s.oracleId)), ...rows]);
      setLoaded((prev) => new Set([...prev, ...ids]));
      // The newest read decides: a card read again after a failure leaves `failed` when that read lands.
      setFailed((prev) => new Set([...[...prev].filter((id) => !ids.has(id)), ...miss]));
    });
    return () => {
      live = false;
    };
  }, [sparesKey, round, noFriends]);
  const retry = useCallback(() => {
    // Only the cards the read asks for again: its failed ones go back to reading (v2 Loading A) until it lands. A card
    // that left the list keeps its history, since no read will land for it again.
    // Read on open, a card that failed counts as landed and is no longer in the key, so the failed ones are asked for by name.
    const ids = sparesOnOpen ? new Set(failed) : new Set(sparesKey ? sparesKey.split(",") : []);
    setLoaded((prev) => new Set([...prev].filter((id) => !(ids.has(id) && failed.has(id)))));
    setFailed((prev) => new Set([...prev].filter((id) => !ids.has(id))));
    setRound((r) => r + 1);
  }, [failed, sparesKey, sparesOnOpen]);
  // The asks land after the page, as the spares do. Each card is read ONCE per visit, when it first joins the list, and
  // no read is ever thrown away: a card leaving the list (a stand-in taken, its sheet left open) neither cancels its
  // read nor drops what it held, so its sheet keeps Requested or Declined. After that read, a card's state is moved by
  // this visit's own presses. A press that answers before its card's read lands wins for that card (`mergeRead`): each
  // press bumps its card's count, and a read takes as pressed every card whose count moved since it was sent.
  const read = useRef(new Set<string>());
  const presses = useRef(new Map<string, number>());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const readVersion = useRef(asksVersion);
  // Each card's newest read (Copilot round 2, #2288): a read sent before an `asksVersion` move can land after the one sent
  // for it, and would put back an ask withdrawn in between. A response is applied only for the cards it is still the
  // newest read of; a card that left the list keeps its read, as before.
  const readSeq = useRef(0);
  const newestRead = useRef(new Map<string, number>());
  useEffect(() => {
    if (!requests || !key) return;
    if (readVersion.current !== asksVersion) {
      readVersion.current = asksVersion;
      read.current.clear();
    }
    const ids = key.split(",").filter((id) => !read.current.has(id));
    if (ids.length === 0) return;
    for (const id of ids) read.current.add(id);
    const seq = ++readSeq.current;
    for (const id of ids) newestRead.current.set(id, seq);
    const sentAt = new Map(ids.map((id) => [id, presses.current.get(id) ?? 0]));
    void fetchAsks(ids).then(({ asks: rows, trades, landed }) => {
      if (!mounted.current) return;
      const current = new Set(ids.filter((id) => newestRead.current.get(id) === seq));
      if (current.size === 0) return;
      // A trade moves on its own sheet, never by a press here: the newest read that answered replaces the card's trades
      // (a failed batch leaves them as they were).
      setTradeMarks((now) => mergeTrades(now, trades, current, landed));
      const pressed = new Set([...current].filter((id) => (presses.current.get(id) ?? 0) !== sentAt.get(id)));
      moveAsks((now) => mergeRead(now, rows.filter((r) => current.has(r.oracleId)), pressed, current));
    });
  }, [key, requests, asksVersion, moveAsks]);
  const send = useCallback(
    async (queued: AskPress): Promise<boolean> => {
      // Sent after the card's earlier ask answered, so the ask it withdraws is the one open NOW, not the one the row drew
      // when it was pressed. A press for the friend who holds the open ask has nothing left to send.
      if (!mounted.current) return false;
      const open = asksNow.current.find((a) => a.oracleId === queued.oracleId && isOpenAsk(a));
      if (open?.holder.publicId === queued.friend.publicId) return true;
      const press: AskPress = { ...queued, fromRequestId: open?.id };
      const input = { friendPublicId: press.friend.publicId, oracleId: press.oracleId, copies: press.copies, deckId, standalone };
      let out: Awaited<ReturnType<typeof askSpareAction>>;
      try {
        out = press.fromRequestId ? await askInsteadAction({ ...input, fromRequestId: press.fromRequestId }) : await askSpareAction(input);
      } catch (e) {
        captureClientError("spares.ask", e);
        return false;
      } finally {
        dropAsks();
      }
      if (!out.ok) return false;
      captureEngagement("feature_used", { feature: "spare_ask" });
      presses.current.set(press.oracleId, (presses.current.get(press.oracleId) ?? 0) + 1);
      const now = new Date();
      moveAsks((prev) => [...afterAsk(prev.filter((a) => a.oracleId === press.oracleId), press, out.id, now), ...prev.filter((a) => a.oracleId !== press.oracleId)]);
      try {
        onAsk?.(press);
      } catch (e) {
        captureClientError("spares.ask", e);
      }
      return true;
    },
    [deckId, standalone, onAsk, moveAsks],
  );
  // One lane per card (a card holds one open ask, Q6): a press on another friend's row while the card's earlier ask is
  // out waits for its answer, so Ask instead withdraws the ask that answer made. Different cards never wait on each other.
  const lanes = useRef(new Map<string, Promise<boolean>>());
  const ask = useCallback(
    (press: AskPress): Promise<boolean> => {
      const lane = lanes.current;
      const next: Promise<boolean> = (lane.get(press.oracleId) ?? Promise.resolve(true))
        .catch((e) => {
          captureClientError("spares.ask", e);
          return true;
        })
        .then(() => send(press))
        .finally(() => {
          if (lane.get(press.oracleId) === next) lane.delete(press.oracleId);
        });
      lane.set(press.oracleId, next);
      return next;
    },
    [send],
  );
  const value = useMemo<Ctx>(() => {
    // Only the cards asked for NOW: a card that left the list (bought, cut, proxied) drops its spare at once, the
    // empty list included, rather than when a later read lands.
    const asked = new Set(key ? key.split(",") : []);
    const byCard = new Map<string, FriendSpare[]>();
    const seen = new Map<string, FriendSpare[]>();
    // No friend: nothing read before is published (a provider that stays mounted while `noFriends` turns on keeps its
    // state), so no spare, failure or open spares sheet outlives it.
    for (const s of noFriends ? [] : spares) {
      seen.set(s.oracleId, [...(seen.get(s.oracleId) ?? []), s]);
      if (asked.has(s.oracleId)) byCard.set(s.oracleId, [...(byCard.get(s.oracleId) ?? []), s]);
    }
    // The asks are NOT cut to the cards asked for now: a row only draws its own card's, and a sheet left open on a card
    // that just left the list (a stand-in taken) must still draw Requested, not offer an Ask the write would refuse.
    const asksByCard = new Map<string, AskStateLine[]>();
    for (const a of asks) asksByCard.set(a.oracleId, [...(asksByCard.get(a.oracleId) ?? []), a]);
    const req: RequestsCtx | null = requests ? {
      asksFor: (id) => asksByCard.get(id) ?? [], ask,
      tradesFor: (id) => tradeMarks.filter((t) => t.oracleId === id),
    } : null;
    return { byCard, seen, opened: noFriends ? null : opened, open: setOpened, close: () => setOpened(null), newestAsOf, requests: req, loaded: noFriends ? asked : loaded, failed: noFriends ? NO_FAILED : failed, retry };
  }, [spares, asks, tradeMarks, opened, key, newestAsOf, requests, ask, loaded, failed, retry, noFriends]);
  return (
    <SparesContext.Provider value={value}>
      <SpareRequestsContext.Provider value={value.requests}>
        {children}
        {hostSheet ? <SparesSheetHost /> : null}
      </SpareRequestsContext.Provider>
    </SparesContext.Provider>
  );
}

/**
 * The spares-only modal for the card the press opened, where it is mounted; nothing while none is open. A friend's
 * Spares tab (signature card call 8) passes its friend `first`, the box's kicker per card, and `fallback`: what the page
 * already knows of the card's spares, drawn until the read lands (a read that lands empty replaces it). Shopping and the cart pass none of them.
 */
export function SparesSheetHost({
  first,
  kickerFor,
  decksFor,
  fallback,
  onClosed,
}: {
  first?: string;
  /** The reader closed the sheet. */
  onClosed?: () => void;
  kickerFor?: (oracleId: string) => string | null;
  /** The reader's decks still short of the card, by name (a friend's Spares tab: spare sheet decks R1); none draws no line. */
  decksFor?: (oracleId: string) => readonly string[];
  fallback?: (oracleId: string) => FriendSpare[];
} = {}) {
  const ctx = usePageSpares();
  if (!ctx?.opened) return null;
  const id = ctx.opened.oracleId;
  // Null until the card's read lands when the page knows nothing of its spares (a trade match opened in place): the
  // sheet draws its loader, never an empty list that the read then fills.
  // What is in hand: the card's read rows, else what the page knew. Neither is a list to call empty before the read lands.
  const failed = ctx.failed.has(id);
  const held = ctx.byCard.get(id) ?? (ctx.loaded.has(id) && !failed ? undefined : fallback?.(id));
  // A read that failed is not "nobody has one": with nothing in hand, the sheet says so with Try again (W3).
  const unread = failed && !held?.length;
  const spares = held?.length ? held : ctx.loaded.has(id) ? [] : null;
  return (
    <SparesSheet
      card={ctx.opened}
      spares={spares}
      newestAsOf={ctx.newestAsOf}
      onClose={() => {
        ctx.close();
        onClosed?.();
      }}
      {...(unread ? { onRetry: ctx.retry } : {})}
      {...(kickerFor ? { kicker: kickerFor(id) } : {})}
      {...(decksFor ? { decks: decksFor(id) } : {})}
      {...(first ? { first } : {})}
    />
  );
}

/**
 * The provider's value over spares already in hand: no read and no modal, and a press opens nothing. For a figure that
 * draws the rows' spare glyph over fixtures (the About entry for friends' spares), where the page reads no friend.
 */
export function StaticSparesProvider({
  spares,
  newestAsOf,
  children,
}: {
  spares: readonly FriendSpare[];
  newestAsOf: Date | null;
  children: React.ReactNode;
}) {
  const value = useMemo<Ctx>(() => {
    const byCard = new Map<string, FriendSpare[]>();
    for (const s of spares) byCard.set(s.oracleId, [...(byCard.get(s.oracleId) ?? []), s]);
    return { byCard, seen: byCard, opened: null, open: () => {}, close: () => {}, newestAsOf, requests: null, loaded: new Set(byCard.keys()), failed: new Set(), retry: () => {} };
  }, [spares, newestAsOf]);
  return <SparesContext.Provider value={value}>{children}</SparesContext.Provider>;
}

/**
 * The row's one other-ways press (#1875: a single press on the card row's second line, at both widths): ⇄ when a
 * cheaper stand-in can be looked for, the spare glyph when a friend holds a spare, both in that order, and nothing at
 * all when neither (no slot is kept: the buy tag sits at the right). It opens the stand-ins modal, which names the
 * friends too (PR 8a), or outside a deck page (the cart, a locked row) the spares-only modal.
 */
export function OtherWaysPress({
  card,
  openStandIns,
  standIn,
  standInAria,
  limitFigure,
  className = "",
  oneLine = false,
}: {
  card: SpareCard;
  /** Opens the row's stand-ins modal: a deck row whose card may be cut (never a locked one).
   *  Absent (a locked row, the cart), the press opens the spares-only modal. */
  openStandIns?: () => void;
  /** The row may look for cheaper stand-ins (the swap tools' over-limit rule, decided by the row). */
  standIn: boolean;
  /** The row's shipped name for ⇄ alone. */
  standInAria: string;
  /** The limit `over` names, for the press's name when it holds both. */
  limitFigure: string;
  /** The row's placement classes. */
  className?: string;
  /**
   * The deck row's one-line press: the 26px box at every width, with a coarse pointer's 44px hit drawn past it
   * (`TOUCH_HIT`) so the row stays 34px. Off (the cart's lines), the phone keeps its 36px press in a 44px hit.
   */
  oneLine?: boolean;
}) {
  const ctx = usePageSpares();
  const tools = useSwapTools();
  const spare = ctx?.byCard.has(card.oracleId) ?? false;
  const swap = standIn && tools !== null && openStandIns !== undefined;
  // M5 and M6 (discovery R1) share this one press: Cheaper stand-ins while it holds ⇄, a friend's spare while it holds
  // the spare glyph. Many rows register; the provider shows the first on screen, and at most one shows at a time.
  const standInMoment = useMomentAnchor("stand-ins", { eligible: swap, copy: momentsCopy.standIns(limitFigure) });
  const spareMoment = useMomentAnchor("friend-spares", { eligible: spare, copy: momentsCopy.friendSpares });
  const ref = useMergedRef(standInMoment.ref, spareMoment.ref);
  const describedBy = standInMoment["aria-describedby"] ?? spareMoment["aria-describedby"];
  if (!swap && !spare) return null;
  const name = printedFaceName(card);
  // The spare glyph's mark (call 4): requested or accepted while the reader's ask says so, plain otherwise.
  const why = spare && ctx?.requests ? markWhy(ctx.requests.asksFor(card.oracleId), ctx.requests.tradesFor?.(card.oracleId)) : null;
  const mark: SpareMark = why === "accepted" ? "accepted" : why ? "requested" : null;
  const base = swap && spare ? spareCopy.pressBothAria(name, limitFigure) : swap ? standInAria : spareCopy.markerAria(name);
  const label = why ? spareCopy.request.markAria(base, why) : base;
  const on = tools && openStandIns ? tools.standIns?.oracleId === card.oracleId : ctx?.opened?.oracleId === card.oracleId;
  return (
    <button
      type="button"
      ref={ref}
      data-testid="other-ways"
      aria-label={label}
      aria-describedby={describedBy}
      aria-haspopup="dialog"
      aria-expanded={on}
      onClick={() => (tools && openStandIns ? openStandIns() : ctx?.open(card))}
      // Off the one-line row (the cart), the phone keeps the shipped 44px-tall hit around the 36px press it draws, as wide as the
      // press (#1875 sets it flush beside the tag); from md the hit is the press.
      className={`flex flex-none cursor-pointer items-center justify-center border-0 bg-transparent p-0 ${oneLine ? TOUCH_HIT : "h-[44px] md:h-auto"} ${className}`}
    >
      <span
        aria-hidden="true"
        // No pressed fill (#1875 draws none): the open modal is the state, and aria-expanded says it.
        // 8.4: centred. A lone ⇄ sits in a square (26 / 36 on the phone's two-line row); the glyph is drawn, not set in mono,
        // whose arrows ride above the centre line.
        className={`flex items-center justify-center bg-transparent [border:1px_solid_var(--border-strong)] ${swap && !spare ? (oneLine ? "size-[26px] rounded-[6px]" : "size-[36px] rounded-[9px] md:size-[26px] md:rounded-[6px]") : oneLine ? "h-[26px] gap-[6px] rounded-[6px] px-[7px]" : "h-[36px] gap-[8px] rounded-[9px] px-[10px] md:h-[26px] md:gap-[6px] md:rounded-[6px] md:px-[7px]"}`}
      >
        {swap ? <StandInGlyph testId="standin-glyph" className={`text-[color:var(--warning)] ${oneLine ? "size-[14px]" : "size-[16px] md:size-[14px]"}`} /> : null}
        {spare ? (
          <MarkedSpareGlyph mark={mark} size={16} testId="spare-glyph" />
        ) : null}
      </span>
    </button>
  );
}

/**
 * The spares-only modal (plan, "Stand-ins modal"): opened by the press where no stand-ins can be read (the swap tools
 * off here; the cart in PR B). The stand-ins modal's shell and Replacing box, with no deck line and no job line,
 * since both come from the stand-ins read; then the friends.
 */
export function SparesSheet({
  card,
  spares,
  newestAsOf,
  onClose,
  kicker,
  decks,
  first,
  onRetry,
}: {
  card: SpareCard;
  /** The read failed with nothing in hand: the friends' place says so, with this Try again. */
  onRetry?: () => void;
  /** Null while the card's spares are being read: the loader fills the body under the card. */
  spares: readonly FriendSpare[] | null;
  newestAsOf: Date | null;
  onClose: () => void;
  /** The box's kicker: the shipped `replacing` when absent, none when null (a friend's tab: `on your wishlist` or nothing). */
  kicker?: string | null;
  /** The reader's decks still short of the card, by name: the box's deck line. Absent or empty, no line. */
  decks?: readonly string[];
  /** A friend's public id listed first, then the shipped order (the friend whose page the modal opened on). */
  first?: string;
}) {
  return (
    <HoverPreviewProvider waitForMove>
      <ModalChrome title={spareCopy.modalTitleSpares} closeLabel={spareCopy.close} onClose={onClose} width={640} hold>
        <SparesSheetBody card={card} spares={spares} newestAsOf={newestAsOf} kicker={kicker} decks={decks} first={first} onRetry={onRetry} />
      </ModalChrome>
    </HoverPreviewProvider>
  );
}

/**
 * The spares-only modal's body: the Replacing box and the friends. Its own component so the About entry for friends'
 * spares draws the modal's own parts in place over a fixture (inside `ModalPanel`), with no overlay and no read.
 */
export function SparesSheetBody({
  card,
  spares,
  newestAsOf,
  kicker = spareCopy.replacing,
  decks,
  first,
  onRetry,
}: {
  card: SpareCard;
  onRetry?: () => void;
  spares: readonly FriendSpare[] | null;
  newestAsOf: Date | null;
  kicker?: string | null;
  decks?: readonly string[];
  first?: string;
}) {
  const name = printedFaceName(card);
  return (
    <div data-testid="spares-sheet" className="flex flex-col gap-[12px] px-[16px] pb-[24px] pt-[14px] md:gap-[14px] md:px-[18px] md:pb-[18px] md:pt-[16px]">
      <section
        className="flex flex-col gap-[6px] rounded-[10px] border border-[color:var(--border)] px-[13px] pb-[12px] pt-[11px]"
        style={{ background: "var(--bg)" }}
      >
        {kicker === null ? null : (
          <span className="font-mono text-[9.5px] uppercase tracking-[0.12em]" style={{ color: "var(--fg-faint)" }}>
            {kicker}
          </span>
        )}
        <ReplacingLine imageUri={card.imageUri ?? null}>
          <Thumb imageUri={card.imageUri ?? null} side="head" />
          <span aria-hidden="true" className="h-[7px] w-[7px] flex-none rounded-full" style={{ border: "1px dashed var(--fg-faint)" }} />
          <CardDetailTrigger
            oracleId={card.oracleId}
            name={name}
            className="cursor-pointer border-0 bg-transparent p-0 text-left text-[14px] font-semibold"
            style={{ color: "var(--fg)", borderBottom: "1px dotted var(--accent)" }}
          >
            {name}
          </CardDetailTrigger>
          <BuyTag variant="row" price={card.price ?? null} newestAsOf={newestAsOf} />
        </ReplacingLine>
        {/* The deck line (spare sheet decks R1), in the stand-ins box's job-line slot: the tile's dashed deck dot and the
            decks still short of the card. It wraps, never truncates: a deck's name is the reader's own words. */}
        {decks && decks.length > 0 ? (
          <p data-testid="spares-sheet-decks" className="m-0 flex items-start gap-[7px] font-mono text-[10.5px] leading-[1.5] text-[color:var(--fg-muted)] [overflow-wrap:anywhere] [text-wrap:pretty]">
            <i aria-hidden="true" className="mt-[4px] size-[7px] flex-none rounded-full border border-dashed border-[color:var(--fg-muted)]" />
            {spareCopy.forDecks(decks)}
          </p>
        ) : null}
      </section>
      {onRetry ? <FieldsFailed message={spareCopy.request.readFailed} retryLabel={spareCopy.request.readRetry} onRetry={onRetry} /> : spares === null ? <SheetLoading heading={spareCopy.loadingHeading} /> : <FriendSpareSection spares={spares} card={card} first={first} />}
    </div>
  );
}
