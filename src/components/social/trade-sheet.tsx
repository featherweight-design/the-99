"use client";
// The trade sheet (handoff `design_handoff_the99_friend_trades`, STATES.md "The trade sheet" and "Picker"; boards S2 to
// S9, T5 to T9, D4): the one place a trade is made and read. The trade box (`TradeBox`) draws the state; while the reader
// composes (a draft, a counter, a revision of their own offer) the side switch and the spares to pick from follow it,
// three across, four from md. Send offer turns the body into its receipt. Every press goes through a trade action, then
// the sheet reloads the trade (`openTradeAction`) and the page refreshes; a refusal draws the shared toast and leaves
// the sheet as it was, reloading it when the trade moved underneath.
import { NotLegalMark } from "../cards/not-legal-mark";
import { notLegalSpoken } from "../../lib/cards/not-legal";
import Link from "next/link";
import { PendingReporter } from "../shell/pending-reporter";
import { startTransition, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { TradePrint } from "../../lib/social/trade-print";
import { PrintChooser, PrintLine } from "./trade-printing";
import { ModalChrome, type SheetBack } from "../decks/receipt-modal";
import { leaveDialogsForNavigation } from "../../lib/a11y/dialog";
import { HoverPreviewProvider } from "../decks/hover-preview";
import { pullOrder } from "../../lib/social/trade-order";
import { DeckSearchField } from "../decks/deck-filter-column";
import { TilePrice } from "./tile-price";
import { matchesSearch } from "../../lib/collection/browse";
import { formatCents } from "../../lib/cards/price-fact";
import { spareCopy, sparesSearchCopy } from "../../lib/copy/social";
import { collectionPlaceCopy } from "../../lib/copy/collection-browse";
import { startUnder } from "../ui/scroll-reset";
import { SegmentedSwitch } from "../ui/segmented-switch";
import { GhostButton, PrimaryButton, ACTION_SIZE } from "../ui/button";
import { HydratedImg, useHydrated } from "../ui/hydrated-art";
import { PanelEmpty } from "./section-panel";
import { MutationError } from "../ui/mutation-error";
import { waiting } from "../ui/pending-mark";
import { SteadyLabel } from "../ui/steady-label";
import { friendShareCopy } from "../../lib/copy/friend-share";
import { shareSparesWithFriendAction } from "../../app/friends/actions";
import { SpareGlyph } from "./spare-key-item";
import { useSpareToast, type Answer } from "./spare-answer";
import { PersonName, PersonText, personAttrs, type PersonParts, type ThirdPartyName } from "../../lib/person-name";
import { TradePicture } from "./trade-rows";
import { useTradeConfirm } from "./trade-confirm";
import { cardSheetCopy } from "../../lib/copy/card-carousel";
import { tradeCopy as t } from "../../lib/copy/trades";
import { SheetLine } from "./sheet-line";
import { captureClientError } from "../../lib/sentry/capture-client";
import { tradeDay } from "../../lib/social/when";
import { TRADE_DAYS, TRADE_SIDE_MAX, printKey } from "../../lib/social/trade-rules";
import type { OfferedTo, PromisedTo, TradeCard, TradeListRow, TradePrices, TradeView, YesCard } from "../../lib/social/trade-reads";
import { dropTrade, keptStands, tradeKey } from "../../lib/social/trade-session";
import { dropReads, keptRead, readAgain } from "../../lib/session/session-reads";
import { TradeBoxLoading, TradePickerLoading } from "./trade-loading";
import { addableCopies } from "../../lib/social/spare-rules";
import { socialCopy } from "../../lib/copy/social";
import { useZone } from "../zone-context";
import type { FriendSpareLine } from "../../lib/social/spares";
import type { DeckRef } from "../../lib/decks/deck-need";
import { boxSpares, type SpareBrowseLine } from "../../lib/social/spare-browse";
import { wishlistCopy } from "../../lib/copy/wishlist";
import { FilterPanel } from "../ui/filter-panel";
import { FilterChipPill } from "../ui/filter-chassis";
import { AskChip, WantedChip, wantedKind } from "./tile-chip";
import { KEY_BOX, MarkKey } from "../decks/mark-key";
import { theirKeyMarks } from "./spares-wanted-callout";
import type { OtherSide } from "../../lib/social/spare-requests";
import {
  answerTradeAction, counterTradeAction, markTradedAction, openTradeAction, proposeTradeAction, rescindTradeAction,
  reviseTradeAction, withdrawTradeAction,
} from "../../app/friends/trade-actions";
import { CardSet } from "../cards/card-detail-context";
import { TradeBox, TradeCardPress, shortName, sideSum, type BoxBusy, type BoxCard, type BoxState } from "./trade-tab";
import { captureEngagement } from "../../lib/analytics/posthog";
import { foldQuery } from "../../lib/cards/fold-name";

/**
 * What the sheet opens on: a new trade (its first card from the friend, when a tile's Trade opened it), a trade, or
 * Make it a trade (A3): a new trade from the reader's Yes to the friend's ask `fromRequestId`, its card (`yes`) on the
 * reader's side as `YOUR YES`. The server puts that card on the offer whatever the sheet sends (`proposeTrade`).
 * A trade's `view` is one the page has just read; `row` is the Trades row it was pressed on, which says how many cards to
 * draw shapes for and whether what this session kept of the trade still stands (`keptStands`).
 */
export type TradeOpen =
  | { kind: "new"; first?: string; mine?: string; side?: "you" }
  | { kind: "askBack"; fromRequestId: string; yes: YesCard }
  | { kind: "trade"; id: string; view?: TradeView | null; row?: TradeListRow };

type Compose = {
  mode: "draft" | "askBack" | "counterDraft" | "revise"; theirs: string[]; yours: string[]; side: "them" | "you";
  /** The picker's search, one per side (addendum S7): each side keeps its own, and both go when the sheet closes. */
  query: { them: string; you: string };
  /** The picker's Wanted groups that are on, one list per side: `hand` or a deck's id on theirs, `theirs` on yours. */
  wanted: { them: readonly string[]; you: readonly string[] };
  /** Make it a trade: the Yes card, which stays on the reader's side (the picker cannot take it out). */
  agreed?: string;
  /** The printing picked for a card, or the one the offer being changed already named; one map per side. */
  prints?: { them?: Readonly<Record<string, TradePrint>>; you?: Readonly<Record<string, TradePrint>> };
};

const NO_QUERY = { them: "", you: "" };
const NO_WANTED = { them: [], you: [] };
/** Tiles drawn per side before Show more, and how many each press adds (addendum S8). */
const PAGE = 60;

/** A press's name with the line its aria-hidden ask chip would have said appended (addendum-agreed C5, C6). */
// The label ends with a period only when a why line follows it, so the joint supplies one when it does not.
const spoken = (label: string, after: PersonParts | null): string | PersonParts =>
  (after ? [label.endsWith(".") ? label : `${label}.`, " ", ...after] : label);

// `isolate`: the tile is its own stacking context, so the price plate's z-10 (and any overlay a tile draws) stays
// inside the card and never climbs over the sticky switch and field (z-[5]) as the grid scrolls under them.
const TILE_BOX = "relative isolate block w-full overflow-hidden p-0 [aspect-ratio:63/88] [border-radius:4.5%/3.2%] [border:1px_solid_var(--border)] bg-[color:var(--surface-sunken)]";
const RING = "outline-solid outline-2 outline-offset-[3px] outline-[color:var(--accent)]";
const CHIP = "inline-flex h-[22px] min-w-0 items-center gap-[3px] rounded-[4px] px-[4px] font-sans text-[10.5px] min-[375px]:text-[11px] font-medium";
const MUTED = "text-[color:var(--fg-muted)] bg-[color-mix(in_oklab,var(--fg-muted)_12%,transparent)]";
const PROMISED_WASH = "bg-[color:color-mix(in_oklab,var(--fg-muted)_10%,transparent)]";

/** The printings an offer already names, for a change to it to start from. A card that is gone starts with none. */
function printsOn(cards: readonly TradeCard[], gone: readonly string[]): Record<string, TradePrint> {
  return Object.fromEntries(cards.flatMap((c) => (c.print && !gone.includes(c.oracleId)
    ? [[c.oracleId, { ...c.print, key: printKey(c.print.setCode, c.print.number, c.print.finish), imageUri: c.imageUri, cents: c.cents ?? null }]] : [])));
}

/** The printings to choose from, led by the one on the offer when its owner's list does not have it. */
const withPicked = (prints: readonly TradePrint[], picked: TradePrint | undefined): readonly TradePrint[] =>
  (picked && !prints.some((p) => p.key === picked.key) ? [picked, ...prints] : prints);

/** The same card in the same printing; an offer from before printings were named matches by card. */
function sameCard(a: TradeCard, b: TradeCard): boolean {
  if (a.oracleId !== b.oracleId) return false;
  return !a.print || !b.print || (a.print.setCode === b.print.setCode && a.print.number === b.print.number && a.print.finish === b.print.finish);
}

export function TradeSheet({ friend, open, held, theirSpares, decks, yourSpares, sharing = true, onShared, offered, promised, asked, prices, ready = true, onNeedPicker, onUnread, onClose, onLeave = onClose, onOpen, back }: {
  friend: OtherSide;
  open: TradeOpen;
  /** Q10: an offer of the reader's to this friend is unanswered, so no new trade may start from this sheet. */
  held: boolean;
  theirSpares: readonly SpareBrowseLine[];
  /** The reader's own decks in `loadDecksNeeding`'s order: the Wanted groups on the friend's side. */
  decks: readonly DeckRef[];
  /** The reader's own spares as this friend sees them; `onWishlist` is the FRIEND's wishlist (`loadOwnSparesFor`). */
  yourSpares: readonly FriendSpareLine[];
  /** False while this friend can't see the reader's spares: `yourSpares` is then empty whatever the reader owns, and the picker offers the share. */
  sharing?: boolean;
  /** The share landed: read the sheet's spares again. A false answer means they didn't come, and the press can be made again. */
  onShared?: () => void | Promise<boolean>;
  /** Q9: the reader's spares already in an open offer of theirs, by oracle id. */
  offered: Readonly<Record<string, readonly OfferedTo[]>>;
  /** The reader's spares a Yes of theirs already promised, with who to, by oracle id (addendum-promised C2, C4). */
  promised: Readonly<Record<string, readonly PromisedTo[]>>;
  /** The reader's open asks to this friend, by card: the copies asked for (addendum-agreed C6). */
  asked: Readonly<Record<string, number>>;
  /** Every spare's price at the reader's store, for the totals while composing. */
  prices: TradePrices;
  /** False while the spares, cap and prices above are still being read: a trade draws without them, the picker waits. */
  ready?: boolean;
  /** The picker is on screen and has nothing to draw yet: read it now, and say so if it cannot be read. */
  onNeedPicker?: (needs: boolean) => void;
  /** The trade could not be read and nothing of it was kept: the caller closes the sheet and says so. */
  onUnread?: () => void;
  onClose: () => void;
  /** The sheet closes for something else to take its place (the confirm, another page), not by the reader's close. `onClose` when absent. */
  onLeave?: () => void;
  /** Open another trade with this friend in place (the receipt's Open the trade, an Offered popover's Open ›). */
  onOpen: (next: TradeOpen) => void;
  /** The way back to the spares sheet it was opened from (FromDeck D2), drawn until the offer is sent (D4 has none). */
  back?: SheetBack;
}) {
  const router = useRouter();
  const toast = useSpareToast();
  const confirm = useTradeConfirm();
  const hydrated = useHydrated();
  const timeZone = hydrated ? undefined : "UTC";
  const name = friend.displayName;
  const tradeId = open.kind === "trade" ? open.id : null;
  // A trade opened before this session draws as it was, at once, and is read again behind it (`session-reads.ts`).
  const [view, setView] = useState<TradeView | null>(() => {
    if (open.kind !== "trade") return null;
    if (open.view) return open.view;
    const kept = keptRead<TradeView>(tradeKey(open.id));
    return kept && (!open.row || keptStands(kept, open.row)) ? kept : null;
  });
  const [loaded, setLoaded] = useState(open.kind !== "trade" || open.view != null);
  const [compose, setCompose] = useState<Compose | null>(
    open.kind === "new"
      // From a friend's Wishlist tab the sheet opens on the reader's side (W1), or with the card the friend wants already
      // there and the picker on the friend's side, for what to ask back (W2).
      ? { mode: "draft", theirs: open.first ? [open.first] : [], yours: open.mine ? [open.mine] : [], side: open.mine ? "them" : open.first || open.side === "you" ? "you" : "them", query: NO_QUERY, wanted: NO_WANTED }
      : open.kind === "askBack" ? { mode: "askBack", theirs: [], yours: [open.yes.oracleId], side: "them", agreed: open.yes.oracleId, query: NO_QUERY, wanted: NO_WANTED }
      : null,
  );
  const fromRequestId = open.kind === "askBack" ? open.fromRequestId : null;
  const yesCard = open.kind === "askBack" ? open.yes : null;
  /** The receipt (D4): the new trade's id and both sides' first cards, kept from the press since the compose is gone. */
  const [sent, setSent] = useState<{ id: string; theirs: string | null; yours: string | null } | null>(null);
  const [busy, setBusy] = useState<BoxBusy>(null);
  // The press that didn't land, said under the box (W1); the next press clears it. `id` makes a second failure heard again.
  const [refused, setRefused] = useState<{ which: Exclude<BoxBusy, null>; id: number } | null>(null);
  const refuse = (which: Exclude<BoxBusy, null>) => setRefused((r) => ({ which, id: (r?.id ?? 0) + 1 }));

  // `useSpareToast` hands a fresh object each render; read through an effect event so a re-render never re-runs the read.
  const failed = useEffectEvent(() => { if (onUnread) onUnread(); else toast.fail(); });
  // The newest read alone draws: a press's own re-read overtakes the one the sheet opened with.
  const reads = useRef(0);
  // The trade as read now. A counter being composed answers the offer on screen: if that offer was replaced meanwhile (it
  // was drawn from what the session kept), the compose goes, so nothing is sent against an offer the reader never saw.
  const land = useEffectEvent((v: TradeView | null) => {
    if (view && (v?.round !== view.round || v.offeredAt !== view.offeredAt || v.state !== view.state)) setCompose(null);
    setView(v);
    setLoaded(true);
  });
  const missed = useEffectEvent(() => {
    // With the kept trade on screen a failed re-read says nothing: its presses are checked by the server.
    if (!view) failed();
    setLoaded(true);
  });
  // A trade opened without its view (a row press) reads it once; the sheet draws the kept trade or its shapes meanwhile.
  useEffect(() => {
    if (tradeId === null || loaded) return;
    const mine = ++reads.current;
    let live = true;
    readAgain(tradeKey(tradeId), () => openTradeAction(tradeId)).then((v) => { if (live && mine === reads.current) land(v); }, (e) => {
      captureClientError("trades.open", e);
      if (live && mine === reads.current) missed();
    });
    return () => { live = false; };
  }, [tradeId, loaded]);
  const needsPicker = compose !== null && !ready;
  const need = useEffectEvent((needs: boolean) => onNeedPicker?.(needs));
  useEffect(() => { need(needsPicker); }, [needsPicker]);

  const cardsById = useMemo(() => {
    const m = new Map<string, TradeCard>();
    if (yesCard) m.set(yesCard.oracleId, { ...yesCard, typeLine: "" });
    for (const l of [...theirSpares, ...yourSpares]) m.set(l.oracleId, { oracleId: l.oracleId, name: l.name, imageUri: l.imageUri, typeLine: l.typeLine, ...(l.notLegal ? { notLegal: true as const } : {}) });
    if (view) for (const c of [...view.cards.theirs, ...view.cards.yours, ...(view.cards.previous?.theirs ?? []), ...(view.cards.previous?.yours ?? [])]) m.set(c.oracleId, c);
    return m;
  }, [theirSpares, yourSpares, view, yesCard]);
  // The printing on the trade: the one picked, else the first of its line's. Its art and price are the card's here.
  const spareOf = (side: "them" | "you", id: string) => (side === "them" ? theirSpares : yourSpares).find((l) => l.oracleId === id);
  const printOf = (side: "them" | "you", id: string) => compose?.prints?.[side]?.[id] ?? spareOf(side, id)?.prints?.[0];
  // What there is to choose from: the holder's printings, with the one already on the offer where their list leaves it out.
  const choicesOf = (side: "them" | "you", id: string): readonly TradePrint[] => withPicked(spareOf(side, id)?.prints ?? [], compose?.prints?.[side]?.[id]);
  const drawnAs = (side: "them" | "you", id: string): TradeCard => {
    const card = cardsById.get(id) ?? { oracleId: id, name: "", imageUri: null, typeLine: "" };
    const p = printOf(side, id);
    // Only this offer's own facts: a mark the offer being changed carried says nothing about the new one.
    const { another: _another, print: _print, cents: _cents, ...bare } = card;
    return p ? { ...bare, imageUri: p.imageUri ?? bare.imageUri, cents: p.cents, ...(p.setCode ? { print: p } : {}) } : bare;
  };
  const [choosing, setChoosing] = useState<{ side: "them" | "you"; id: string } | null>(null);
  const cents = { ...prices.cents, ...(view?.prices.cents ?? {}) };
  const boxPrices: TradePrices = { store: view?.prices.store ?? prices.store, cents, dated: view?.prices.dated ?? prices.dated };

  async function reload(id: string) {
    const mine = ++reads.current;
    // Whatever the press did, the trade, and the spares and caps an offer holds, are no longer what was kept.
    dropTrade(id);
    try {
      const v = await readAgain(tradeKey(id), () => openTradeAction(id));
      if (mine === reads.current) { setView(v); setLoaded(true); }
    } catch (e) {
      captureClientError("trades.open", e);
    }
  }
  /** One press at a time: run it, and on ok reload the trade and refresh the page; a refusal says so under the box and reloads, since a
   *  refusal means the trade moved under the reader (answered, withdrawn, a card gone). */
  async function press(which: Exclude<BoxBusy, null>, act: () => Promise<{ ok: boolean; reason?: string }>, done?: (out: { ok: true } & Record<string, unknown>) => boolean | void) {
    if (busy) return;
    setBusy(which);
    setRefused(null);
    try {
      const out = await act();
      if (out.ok) {
        if (done?.(out as { ok: true }) === true) return;
        if (tradeId) await reload(tradeId);
        router.refresh();
      } else {
        refuse(which);
        if (tradeId) await reload(tradeId);
      }
    } catch (e) {
      captureClientError(`trades.${which}`, e);
      refuse(which);
    } finally {
      setBusy(null);
    }
  }

  const send = () => {
    if (!compose) return;
    const keys = (side: "them" | "you", ids: readonly string[]) => Object.fromEntries(ids.flatMap((id) => { const p = printOf(side, id); return p ? [[id, p.key]] : []; }));
    const prints = { theirs: keys("them", compose.theirs), yours: keys("you", compose.yours) };
    const named = Object.keys(prints.theirs).length + Object.keys(prints.yours).length > 0;
    const sides = { theirs: compose.theirs, yours: compose.yours, ...(named ? { prints } : {}) };
    if (compose.mode === "draft" || compose.mode === "askBack") {
      const art = (side: "them" | "you", id: string | undefined) => (id ? drawnAs(side, id).imageUri : null);
      const pictures = { theirs: art("them", sides.theirs[0]), yours: art("you", sides.yours[0]) };
      const from = compose.mode === "askBack" ? fromRequestId : null;
      void press("send", () => proposeTradeAction(friend.publicId, sides, from), (out) => { captureEngagement("feature_used", { feature: "trade" }); dropReads("trade-sheet:"); setSent({ id: String(out.id), ...pictures }); setCompose(null); });
    } else if (view) {
      const act = compose.mode === "revise" ? reviseTradeAction : counterTradeAction;
      void press("send", () => act(view.id, view.round, view.offeredAt, sides), () => { captureEngagement("feature_used", { feature: "trade" }); setCompose(null); });
    }
  };
  const startCounter = (mode: "counterDraft" | "revise") => {
    if (!view) return;
    // A gone card with another printing to spare opens its choices at once; nothing is put in its place without a press.
    const anotherOf = (side: "them" | "you", cs: readonly TradeCard[]) => cs.filter((c) => c.another && view.gone.includes(c.oracleId)).map((c) => ({ side, id: c.oracleId }))[0];
    const gone = anotherOf("them", view.cards.theirs) ?? anotherOf("you", view.cards.yours);
    const ids = (cs: readonly TradeCard[]) => cs.map((c) => c.oracleId).filter((id) => !view.gone.includes(id));
    setCompose({ mode, theirs: ids(view.cards.theirs), yours: ids(view.cards.yours), side: gone?.side ?? "them", query: NO_QUERY, wanted: NO_WANTED,
      prints: { them: printsOn(view.cards.theirs, view.gone), you: printsOn(view.cards.yours, view.gone) } });
    if (gone) setChoosing(gone);
  };

  // The box's state and cards.
  const state: BoxState | null = compose ? compose.mode : view?.state ?? null;
  /** A new trade drafted over an ended one draws nothing of the old one: its status, clock, traded day or offers. */
  const draft = compose?.mode === "draft" || compose?.mode === "askBack";
  let fromThem: BoxCard[] = [];
  let fromYou: BoxCard[] = [];
  let was: { them: number | null; you: number | null; day: string } | null = null;
  const build = (current: readonly TradeCard[], previous: readonly TradeCard[] | null, gone: readonly string[]): BoxCard[] => {
    const isGone = (c: TradeCard) => gone.includes(c.oracleId) || undefined;
    if (!previous) return current.map((c) => ({ ...c, gone: isGone(c), agreed: c.oracleId === compose?.agreed || undefined }));
    // The same card in another printing is a change too: the one that came in, and the one that went out.
    return [
      ...current.map((c) => ({ ...c, change: previous.some((p) => sameCard(p, c)) ? undefined : "added" as const, gone: isGone(c) })),
      ...previous.filter((p) => !current.some((c) => sameCard(p, c))).map((p) => ({ ...p, change: "removed" as const })),
    ];
  };
  // Order (addendum many-cards C3): composing, the newest pick first; reading, the order a collection is kept in (`pullOrder`). Marked cards lead either way.
  const arranged = (list: BoxCard[]) => {
    const marked = (c: BoxCard) => c.change !== undefined || c.gone || c.agreed;
    return [...list.filter(marked), ...list.filter((c) => !marked(c))];
  };
  const marks = (current: readonly TradeCard[], previous: readonly TradeCard[] | null, gone: readonly string[]) => {
    // A pick appends to the side, so composing reads it back to front.
    const built = build(compose ? [...current].reverse() : current, previous, gone);
    return arranged(compose ? built : pullOrder(built));
  };
  const priced = (on: readonly TradeCard[]) => {
    const s = sideSum(on, cents);
    return s.priced ? s.cents : null;
  };
  if (compose) {
    // A counter or a revision marks its changes against the offer it replaces; a draft has none.
    const base = draft || !view ? null : view.cards;
    fromThem = marks(compose.theirs.map((id) => drawnAs("them", id)), base ? base.theirs : null, []);
    fromYou = marks(compose.yours.map((id) => drawnAs("you", id)), base ? base.yours : null, []);
    if (base && view) was = { them: priced(base.theirs), you: priced(base.yours), day: tradeDay(new Date(view.offeredAt), timeZone) };
  } else if (view) {
    const prev = view.status === "open" ? view.cards.previous : null;
    fromThem = marks(view.cards.theirs, prev ? prev.theirs : null, view.gone);
    fromYou = marks(view.cards.yours, prev ? prev.yours : null, view.gone);
    if (prev) was = { them: priced(prev.theirs), you: priced(prev.yours), day: view.previousAt ? tradeDay(view.previousAt, timeZone) : "" };
  }
  const title = <PersonText text={t.sheet.title(name)} />;
  // A new trade is its picker, so it waits for the spares whole; a trade being read is drawn as its row counts it.
  const shapes = !view && !sent ? (compose ? (ready ? null : { theirs: compose.theirs.length, yours: compose.yours.length })
    : loaded ? null : { theirs: open.kind === "trade" ? open.row?.theirs.length : undefined, yours: open.kind === "trade" ? open.row?.yours.length : undefined, yoursFirst: open.kind === "trade" && open.row !== undefined && open.row.status === "accepted" }) : null;

  return (
    <ModalChrome title="" titleNode={title} pendingName={undefined} closeLabel={t.sheet.close} closeHeld={busy !== null} onClose={onClose} width={640} back={sent ? undefined : back} backLabel={cardSheetCopy.back.kinds.trade} backKind={cardSheetCopy.back.kinds.trade}
      eyebrow={t.feed.kicker} stand>
      <HoverPreviewProvider waitForMove className="flex grow flex-col">
      <div data-testid="trade-sheet" className="flex grow flex-col px-[14px] pb-[22px] pt-[12px] md:px-[18px] md:pb-[18px]">
        {sent ? (
          <Sent friend={friend} theirs={sent.theirs} yours={sent.yours} onDone={onClose} onOpen={() => { const id = sent.id; setSent(null); onOpen({ kind: "trade", id }); }} />
        ) : shapes ? (
          <>
            <TradeBoxLoading {...shapes} draft={compose !== null} />
            {compose ? <TradePickerLoading /> : null}
          </>
        ) : state === null ? (
          <p className="m-0 py-[18px] text-[13px] text-[color:var(--fg-muted)]">{t.row.nothingElse}</p>
        ) : (
          <>
            <TradeBox friend={name} state={state} status={draft ? undefined : view?.status} fromThem={fromThem} fromYou={fromYou} prices={boxPrices}
              daysLeft={draft ? TRADE_DAYS : view?.daysLeft ?? TRADE_DAYS} was={was} busy={busy}
              tradedDay={!draft && view?.tradedAt ? tradeDay(view.tradedAt, timeZone) : undefined}
              onSend={send}
              onRemove={compose ? (side, id) => {
                // The same removal the picker's toggle does; the agreed card never comes out.
                if (id === compose.agreed) return;
                const key = side === "them" ? "theirs" : "yours";
                setCompose({ ...compose, [key]: compose[key].filter((x) => x !== id) });
              } : undefined}
              onPrint={compose ? (side, id) => (choicesOf(side, id).length > 1 ? () => setChoosing({ side, id }) : undefined) : undefined}
              onKeepTheirs={() => setCompose(null)}
              onAnswer={(a: Answer) => view && void press(a, () => answerTradeAction(view.id, view.round, view.offeredAt, a), () => captureEngagement("feature_used", { feature: "trade" }))}
              onCounter={() => startCounter(view?.state === "lookYours" ? "revise" : "counterDraft")}
              onWithdraw={() => view && void press("withdraw", () => withdrawTradeAction(view.id, view.round))}
              onRescind={() => view && void press("rescind", () => rescindTradeAction(view.id))}
              confirmed={view?.confirmed}
              onUpdate={confirm && view ? () => { const day = tradeDay(view.tradedAt ?? view.markedAt ?? new Date(), timeZone); onLeave(); confirm.open({ tradeId: view.id, friend: name, day }); } : undefined}
              onMark={() => view && void press("mark", () => markTradedAction(view.id), () => {
                if (!confirm) return;
                // Either mark opens the confirm (D1): this sheet gives way to it, as the foot's Update collection does.
                const day = tradeDay(new Date(), timeZone);
                dropTrade(view.id);
                onLeave();
                confirm.open({ tradeId: view.id, friend: name, day });
                confirm.reread();
                return true;
              })}
              onNewTrade={held || !ready ? undefined : () => setCompose({ mode: "draft", theirs: [], yours: [], side: "them", query: NO_QUERY, wanted: NO_WANTED })} />
            <SheetLine line={refused ? { id: refused.id, text: t.failed[refused.which] } : null} />
            {compose && !ready ? <TradePickerLoading /> : compose ? (
              <Picker friend={friend} compose={compose} setCompose={setCompose} theirSpares={theirSpares} decks={decks} yourSpares={yourSpares} sharing={sharing} onShared={onShared} prices={boxPrices}
                offered={offered} promised={promised} asked={asked} exclude={draft ? null : view?.id ?? null} onOpen={onOpen} onLeave={onLeave} onChoose={(id) => setChoosing({ side: compose.side, id })} />
            ) : null}
          </>
        )}
      </div>
      </HoverPreviewProvider>
      {toast.node}
      {compose && choosing && choicesOf(choosing.side, choosing.id).length ? (() => {
        const { side, id } = choosing;
        const key = side === "them" ? "theirs" : "yours";
        const line = spareOf(side, id);
        const inTrade = compose[key].includes(id);
        return (
          <PrintChooser cardName={shortName(line?.name ?? "")} eyebrow={side === "them" ? <PersonText text={t.side.them(name)} /> : t.side.you}
            prints={choicesOf(side, id)} picked={printOf(side, id)?.key ?? ""} action={inTrade ? t.printing.use : t.printing.add} onClose={() => setChoosing(null)}
            onPick={(p) => {
              setCompose({ ...compose, [key]: inTrade ? compose[key] : [...compose[key], id], prints: { ...compose.prints, [side]: { ...compose.prints?.[side], [id]: p } } });
              setChoosing(null);
            }} />
        );
      })() : null}
    </ModalChrome>
  );
}

/** Your spares while this friend can't see them: the share, in place. It waits (busy edge) until the sheet reads the spares again. */
function ShareFirst({ friend, onShared }: { friend: OtherSide; onShared?: () => void | Promise<boolean> }) {
  const [phase, setPhase] = useState<"idle" | "saving" | "failed">("idle");
  async function share() {
    if (phase === "saving") return;
    setPhase("saving");
    let ok = false;
    try {
      ok = (await shareSparesWithFriendAction(friend.publicId, true)).ok;
    } catch (e) {
      captureClientError("friend.share-spares", e);
    }
    if (!ok) return setPhase("failed");
    // The share is idempotent, so a press after a re-read that brought no spares is safe. A page's refresh answers nothing:
    // in one transition with it, the failure lands only with the redraw, and only if this empty state is still there.
    const read: { answer?: void | Promise<boolean> } = {};
    startTransition(() => {
      read.answer = onShared?.();
      if (!read.answer) setPhase("failed");
    });
    if ((await read.answer) === false) setPhase("failed");
  }
  return (
    <PanelEmpty title={<PersonText text={t.empty.unsharedTitle(friend.displayName)} />} body={t.empty.unsharedBody}
      action={
        <>
          <PrimaryButton data-testid="trade-share-first" {...waiting(phase === "saving")} onClick={() => void share()} className={`${ACTION_SIZE} mt-[10px] font-medium`}>
            <SteadyLabel hold={[t.empty.unsharedAction, t.empty.unsharedBusy]}>{phase === "saving" ? t.empty.unsharedBusy : t.empty.unsharedAction}</SteadyLabel>
          </PrimaryButton>
          {phase === "failed" ? <MutationError message={friendShareCopy.box.failed} /> : null}
        </>
      } />
  );
}

function Picker({ friend, compose, setCompose, theirSpares, decks, yourSpares, sharing, onShared, prices, offered, promised, asked, exclude, onOpen, onLeave, onChoose }: {
  friend: OtherSide; compose: Compose; setCompose: (c: Compose) => void; prices: TradePrices;
  theirSpares: readonly SpareBrowseLine[]; decks: readonly DeckRef[]; yourSpares: readonly FriendSpareLine[];
  sharing: boolean; onShared?: () => void | Promise<boolean>;
  offered: Readonly<Record<string, readonly OfferedTo[]>>; promised: Readonly<Record<string, readonly PromisedTo[]>>;
  asked: Readonly<Record<string, number>>;
  exclude: string | null; onOpen: (next: TradeOpen) => void;
  /** Closes the sheet: a promise popover's Open › leaves for Request history. */
  onLeave: () => void;
  /** Opens the printings of a card that has more than one. */
  onChoose: (oracleId: string) => void;
}) {
  const name = friend.displayName;
  const [popOpen, setPopOpen] = useState<string | null>(null);
  const side = compose.side;
  const query = compose.query[side];
  // Show more is per side and a new query starts it over (S8): `type` is the only writer of the query, and it resets that side here.
  const [more, setMore] = useState<{ them: number; you: number }>({ them: PAGE, you: PAGE });
  const stack = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  // Own spares the friend wants come first (`loadOwnSparesFor` sorts them so; kept here should the order change).
  const mine = useMemo(() => [...yourSpares].sort((a, b) => Number(b.onWishlist) - Number(a.onWishlist)), [yourSpares]);
  // Q9: another open offer of the reader's carries the card; the trade being countered is not "another".
  const alsoIn = (id: string) => (offered[id] ?? []).filter((o) => o.tradeId !== exclude);
  const all = side === "them" ? theirSpares : mine;
  // Wanted: on their side the reader's own Wishlist boxes (`Added to your wishlist`, then `For {deck}`); on yours the
  // friend's wishlist as one group, since a reader may not see how a friend's wishlist lines came to be (`loadOwnSparesFor`).
  const groups = useMemo(() => (side === "them"
    ? boxSpares(theirSpares, decks).map((b) => ({ code: b.key, label: b.deck ? wishlistCopy.page.groups.deck(b.deck.name) : sparesSearchCopy.wanted.added, ids: b.lines.map((l) => l.oracleId) }))
    : [{ code: "theirs", label: t.pick.onTheirList, ids: mine.filter((l) => l.onWishlist).map((l) => l.oracleId) }].filter((g) => g.ids.length > 0)), [side, theirSpares, decks, mine]);
  // A group can leave while it is on (a refresh after the last card of a deck is taken): it stops filtering with its row.
  const on = useMemo(() => groups.filter((g) => compose.wanted[side].includes(g.code)), [groups, compose.wanted, side]);
  // The Spares tab's matcher (`filterSpares`' search): a name, or the words of the front face's type line. Order holds, so
  // Wanted first holds inside the results (S4).
  const lines = useMemo(() => {
    const q = foldQuery(query);
    const within = on.length ? new Set(on.flatMap((g) => g.ids)) : null;
    return all.filter((l) => (!within || within.has(l.oracleId)) && (!q || matchesSearch({ name: l.name, printedName: null, typeLine: l.typeLine }, q)));
  }, [all, query, on]);
  const pickedIds = side === "them" ? compose.theirs : compose.yours;
  const picked = new Set(pickedIds);
  // Every copy a Yes already promised (addendum-promised C1): drawn in place and never added. A picked card stays as it
  // is (In the trade, removable): the askBack card is its own Yes, and the server decides what an offer may carry.
  const allPromised = (l: FriendSpareLine) => l.committed > 0 && addableCopies(l) === 0 && !picked.has(l.oracleId);
  // C2: your fully promised card's chip names who; any open offer it is in moves into that chip's popover.
  const promisedTo = (l: FriendSpareLine) => (side === "you" && allPromised(l) ? promised[l.oracleId] ?? [] : []);
  const anyOffered = side === "you" && lines.some((l) => alsoIn(l.oracleId).length > 0 && promisedTo(l).length === 0);
  const anyPromised = side === "you" && lines.some(allPromised);
  // The wishlist line counts what can still be added (the orchestrator's ruling); a promised card keeps its Wants chip,
  // so the key still names the glyph.
  const wanted = lines.filter((l) => l.onWishlist && !allPromised(l)).length;
  const anyWants = lines.some((l) => l.onWishlist);
  // The friend's side: what the reader wants of theirs (the Spares tab's chip). Their lines carry `deckNeed`; yours never do.
  const theirWhy = (l: FriendSpareLine) => (side === "them" ? wantedKind(l as SpareBrowseLine) : null);
  const theirWanted = lines.filter((l) => theirWhy(l) && !allPromised(l)).length;
  const anyTheirWanted = lines.some((l) => theirWhy(l));
  // Addendum-agreed C1, C6: the reader's own ask on the friend's card. An open ask reads Asked (the Spares tab's order: the
  // open ask first), else a Yes of theirs to the reader with copies still free reads Accepted. Every copy agreed keeps the
  // flat label instead (promised C5), so a locked card draws no chip.
  const askOf = (l: FriendSpareLine): "requested" | "accepted" | null =>
    side !== "them" || allPromised(l) ? null : asked[l.oracleId] ? "requested" : l.committedToReader > 0 ? "accepted" : null;
  const anyAsked = lines.some((l) => askOf(l) === "requested");
  const anyAccepted = lines.some((l) => askOf(l) === "accepted");
  const shownIds = new Set(lines.map((l) => l.oracleId));
  // S6: a picked card the query or a Wanted group hides stays in the box above; one line says so.
  const hidden = query.trim() || on.length ? all.filter((l) => picked.has(l.oracleId) && !shownIds.has(l.oracleId)).map((l) => shortName(l.name)) : [];
  const drawn = lines.slice(0, more[side]);
  const toggle = (id: string) => {
    if (id === compose.agreed) return;
    const line = all.find((l) => l.oracleId === id);
    if (line && allPromised(line)) return;
    const key = side === "them" ? "theirs" : "yours";
    const now = compose[key];
    if (!now.includes(id) && now.length < TRADE_SIDE_MAX && withPicked(line?.prints ?? [], compose.prints?.[side]?.[id]).length > 1) return onChoose(id);
    const next = now.includes(id) ? now.filter((x) => x !== id) : now.length >= TRADE_SIDE_MAX ? now : [...now, id];
    setCompose({ ...compose, [key]: next });
  };
  // A new query, or the other side, puts the list's first row under the stuck switch and field, not wherever the scroll was (S8).
  const listFromTop = () => requestAnimationFrame(() => startUnder(anchor.current, stack.current));
  const type = (next: string) => {
    setPopOpen(null);
    setMore({ ...more, [side]: PAGE });
    setCompose({ ...compose, query: { ...compose.query, [side]: next } });
    listFromTop();
  };
  const setWanted = (codes: readonly string[]) => {
    setPopOpen(null);
    setMore({ ...more, [side]: PAGE });
    setCompose({ ...compose, wanted: { ...compose.wanted, [side]: codes } });
    listFromTop();
  };
  const onCodes = on.map((g) => g.code);
  const toggleWanted = (code: string) => setWanted(onCodes.includes(code) ? onCodes.filter((c) => c !== code) : [...onCodes, code]);
  // A chip's ✕ and Keep only search go with their own press, so focus moves to the control that still holds the filter.
  const dropWanted = (codes: readonly string[]) => {
    setWanted(codes);
    fieldRef.current?.querySelector<HTMLElement>("button[aria-haspopup]")?.focus({ preventScroll: true });
  };
  // After Show more the press goes with the button, so focus lands on the first tile it added (the Collection's pattern).
  const focusFrom = useRef<number | null>(null);
  useEffect(() => {
    if (focusFrom.current === null) return;
    list.current?.querySelectorAll<HTMLElement>('[data-testid="trade-pick-press"]')[focusFrom.current]?.focus();
    focusFrom.current = null;
  }, [drawn.length]);
  const count = (n: number) => <span className="ml-[6px] font-mono text-[11px] text-[color:var(--fg-faint)]">{n.toLocaleString("en-US")}</span>;
  const cents = prices.cents;
  const searching = query.trim() !== "";
  const narrowed = searching || on.length > 0;
  return (
    <div data-testid="trade-picker" className="flex flex-col">
      {/* The switch and the field stick under the sheet's head (S8). One step under the Offered popover's z-10, so the
          popover opens over them rather than behind. */}
      <div ref={stack} data-testid="trade-pick-stack" className="sticky top-0 z-[5] -mx-[2px] mt-[18px] flex flex-col gap-[10px] bg-[color:var(--surface-raised)] px-[2px] pb-[10px] [border-bottom:1px_solid_var(--border)] shadow-[0_8px_16px_-10px_rgba(0,0,0,.7)]">
        <div className="flex">
          <SegmentedSwitch kind="tabs" ariaLabel={t.pick.aria} fill value={side} onChange={(s) => { setPopOpen(null); setCompose({ ...compose, side: s }); listFromTop(); }}
            segments={[
              { value: "them", label: <PersonText text={t.pick.theirs(name)} />, count: count(theirSpares.length), data: { "data-testid": "trade-pick-them" } },
              { value: "you", label: t.pick.yours, count: sharing ? count(yourSpares.length) : undefined, data: { "data-testid": "trade-pick-you" } },
            ]} />
        </div>
        {/* Nothing to search until the friend can see the reader's spares: the share press takes the field's place. */}
        {side === "you" && !sharing ? null : (
        <div ref={fieldRef} data-testid="trade-pick-search" className="flex items-center gap-[8px]">
          <div className="min-w-0 flex-1">
            <DeckSearchField size="sheet" narrow value={query} onChange={type} active={searching}
              placeholder={sparesSearchCopy.search.placeholderCompact}
              label={side === "them" ? t.pick.searchAria.them(name) : t.pick.searchAria.you} />
          </div>
          {/* Nothing wanted on this side: no control, as the Spares tab draws no switch. */}
          {groups.length > 0 ? (
            <FilterPanel key={side} copy={t.pick.wanted} inDialog desktopTriggerHeightPx={44} desktopRowMinPx={44} widthPx={300} footerStatus={false}
              options={groups.map((g) => ({ code: g.code, label: g.label, count: g.ids.length, disabled: false }))}
              selected={onCodes} onToggle={toggleWanted} onClear={() => setWanted([])} />
          ) : null}
        </div>
        )}
      </div>
      <div ref={anchor} />
      {all.length === 0 ? (
        side === "them"
          ? <PanelEmpty title={<PersonText text={t.empty.theirsTitle(name)} />} body={<PersonText text={t.empty.theirsBody(name)} />} />
          : sharing ? <PanelEmpty title={t.empty.yoursTitle} body={t.empty.yoursBody} /> : <ShareFirst friend={friend} onShared={onShared} />
      ) : (
        <>
          {on.length ? (
            <div data-testid="trade-pick-wanted-on" className="mt-[12px] flex flex-wrap gap-[6px]">
              {on.map((g) => <FilterChipPill key={g.code} fit chip={{ key: g.code, label: g.label, onRemove: () => dropWanted(onCodes.filter((c) => c !== g.code)) }} />)}
            </div>
          ) : null}
          {narrowed ? (
            <p data-testid="trade-pick-result" role="status" aria-live="polite" className="m-0 mt-[10px] font-mono text-[11px] text-[color:var(--fg-faint)]">
              {sparesSearchCopy.result(lines.length, all.length)}
            </p>
          ) : null}
          {hidden.length ? (
            <p data-testid="trade-pick-hidden" className="m-0 mt-[6px] font-mono text-[11px] text-[color:var(--fg-muted)]">{t.pick.hidden(hidden)}</p>
          ) : null}
          {lines.length === 0 ? (
            <PanelEmpty title={sparesSearchCopy.none.heading(query.trim())}
              body={side === "them" ? <PersonText text={sparesSearchCopy.none.body(name)} /> : sparesSearchCopy.none.bodyOwn}
              action={on.length ? <GhostButton data-testid="trade-pick-keep-search" onClick={() => dropWanted([])} className={`${ACTION_SIZE} mt-[8px]`}>{sparesSearchCopy.none.keepSearch}</GhostButton> : undefined} />
          ) : (
            <>
              {/* Wanted on, every card is one: the count above says it. */}
              {on.length ? null : <p className="m-0 mt-[10px] font-mono text-[11px] text-[color:var(--fg-faint)]">
                {side === "you" ? (wanted ? <PersonText text={t.wantsListed(name, wanted)} /> : t.pickYours) : <PersonText text={theirWanted ? t.youWantListed(name, theirWanted) : t.pickTheirs(name)} />}
              </p>}
              {/* C9, C10: the house key box, two columns on a phone. An entry only while a tile it decodes is in the list. */}
              {side === "them" && (anyTheirWanted || anyAsked || anyAccepted) ? (
                <div data-testid="trade-pick-key" className={`${KEY_BOX} mt-[8px]`}>
                  <MarkKey phoneColumns={2} regionAria={spareCopy.keyRegionAria} marks={theirKeyMarks({ wanted: anyTheirWanted, asked: anyAsked, accepted: anyAccepted })} />
                </div>
              ) : null}
              {side === "you" && (anyWants || anyOffered || anyPromised) ? (
                <div data-testid="trade-pick-key" className={`${KEY_BOX} mt-[8px]`}>
                  <MarkKey phoneColumns={2} regionAria={spareCopy.keyRegionAria} marks={[
                    ...(anyWants ? [{ id: "wants", sample: <span className="inline-flex text-[color:var(--fact)]"><SpareGlyph size={12} stroke={2} /></span>, word: t.key.wants }] : []),
                    ...(anyOffered ? [{ id: "offered", sample: <span className="inline-flex text-[color:var(--fg-muted)]"><OfferedGlyph /></span>, word: t.key.offered }] : []),
                    ...(anyPromised ? [{ id: "promised", sample: <span className="inline-flex text-[color:var(--fg-muted)]"><LockGlyph /></span>, word: t.key.promised }] : []),
                  ]} />
                </div>
              ) : null}
              <CardSet cards={drawn}>
              <ul ref={list} className="m-0 mt-[12px] grid list-none grid-cols-3 gap-x-[8px] gap-y-[12px] p-0 md:grid-cols-4 md:gap-x-[12px]">
                {drawn.map((line, i) => {
                  const inTrade = picked.has(line.oracleId);
                  const want = side === "you" && line.onWishlist;
                  const kind = theirWhy(line);
                  const why = kind ? t.wantedWhy[kind] : undefined;
                  const also = side === "you" ? alsoIn(line.oracleId) : [];
                  const picks = withPicked(line.prints ?? [], compose.prints?.[side]?.[line.oracleId]);
                  const many = picks.length > 1 ? picks : null;
                  const onTrade = inTrade ? compose.prints?.[side]?.[line.oracleId] ?? picks[0] : undefined;
                  // One printing is the card's own; of several, the first stands until one is on the trade.
                  const face = onTrade ?? picks[0];
                  const version = many && onTrade ? onTrade : null;
                  const art = face?.imageUri ?? line.imageUri;
                  const price = face ? face.cents : cents[line.oracleId] ?? null;
                  const figure = price === null ? undefined : formatCents(price);
                  const locked = allPromised(line);
                  // C5: on the friend's side, a Yes that went only to the reader reads Accepted; anyone else's, Promised.
                  const agreed = locked && side === "them" && line.committedToReader === line.committed;
                  const free = !inTrade && line.committed > 0 && !locked ? addableCopies(line) : null;
                  const toWhom = promisedTo(line);
                  const ask = askOf(line);
                  // C5, C6: the ask chip is aria-hidden, so Add's name says it.
                  const askSaid = ask === "requested" ? t.askedAria(name, asked[line.oracleId])
                    : ask === "accepted" ? t.agreedPartAria(name, line.committedToReader) : null;
                  const pop = (
                    <OfferedChip key="o" offered={also} promised={toWhom} open={popOpen === line.oracleId} solo={toWhom.length > 0 || !want} friend={friend}
                      onToggle={() => setPopOpen(popOpen === line.oracleId ? null : line.oracleId)} onClose={() => setPopOpen(null)}
                      onOpen={(id) => { setPopOpen(null); onOpen({ kind: "trade", id }); }} onLeave={onLeave} />
                  );
                  // C2: the promise chip takes the left half and Wants keeps the right; Offered otherwise sits right of Wants.
                  const chips = toWhom.length
                    ? [pop, want ? <WantsChip key="w" friend={name} squeeze={false} /> : null].filter(Boolean)
                    : [want ? <WantsChip key="w" friend={name} squeeze={also.length > 0} /> : null, also.length ? pop : null].filter(Boolean);
                  // C3: Asked or Accepted left; beside it the wanted chip hugs (its glyph alone below md). Alone, a chip fills.
                  // Not legal in Commander (banned mark handoff, C4): first in the chip row, as on the Spares tile; this tile
                  // draws no name for it to follow. The press's label says it.
                  const notLegal = line.notLegal ? <NotLegalMark key="nl" ground="--surface-raised" /> : null;
                  const theirChips = [
                    notLegal,
                    ask ? <AskChip key="a" ask={ask} size="picker" /> : null,
                    kind ? <WantedChip key="w" line={line as SpareBrowseLine} size="picker" hug={ask !== null} /> : null,
                  ].filter(Boolean);
                  return (
                    <li key={line.oracleId} data-testid="trade-pick-tile" className="flex min-w-0 flex-col">
                      {/* Card, then the press 10px under it (clear of the picked ring), so every row's presses line up. */}
                      <TradeCardPress card={{ ...line, imageUri: art }} as="plain" ariaLabel={`${line.name}${notLegalSpoken(line.notLegal)}`} className={`${TILE_BOX} ${inTrade ? RING : ""} ${locked ? "![border-style:dashed] !border-[color:var(--border-dashed)]" : ""}`}>
                        {/* Every copy promised (K8 O1): the art keeps full strength, greyed, inside a dashed edge; the Promised label says why. */}
                        {art ? <HydratedImg eager={i < 6} src={art} alt="" className={`absolute inset-0 block h-full w-full object-cover ${locked ? "grayscale" : ""}`} /> : (
                          <span className={`absolute inset-0 flex items-center justify-center p-[6px] text-center text-[11px] font-semibold leading-[1.25] [overflow-wrap:anywhere] ${locked ? "text-[color:var(--fg-muted)] line-through" : "text-[color:var(--fg-body)]"}`}>{line.name}</span>
                        )}
                        <TilePrice cents={price} />
                      </TradeCardPress>
                      {locked ? (
                        // C1: a label, not a press; the press's exact height, so the row stays level.
                        <p data-testid="trade-pick-promised" className={`m-0 mt-[10px] inline-flex h-[32px] w-full items-center justify-center gap-[5px] rounded-[7px] px-[6px] font-sans text-[12.5px] font-medium md:h-[28px] ${agreed ? "bg-[color:color-mix(in_oklab,var(--success)_10%,transparent)] text-[color:var(--success)]" : `${PROMISED_WASH} text-[color:var(--fg-muted)]`}`}>
                          <span aria-hidden className="inline-flex items-center gap-[5px]">
                            {agreed ? <>✓ {socialCopy.friendPage.spares.chipYours}</> : <><LockGlyph />{t.promised}</>}
                          </span>
                          <span className="sr-only">
                            {agreed ? <PersonText text={t.agreedAria(line.name, name, why)} />
                              : toWhom.length ? <PersonText text={t.promisedAria.yours(line.name, toWhom.map((p) => p.friend.displayName))} />
                              : t.promisedAria.theirs(line.name, why)}
                          </span>
                        </p>
                      ) : (
                        <button type="button" data-testid="trade-pick-press" aria-pressed={inTrade}
                          disabled={line.oracleId === compose.agreed}
                          onClick={() => toggle(line.oracleId)}
                          {...personAttrs({ "aria-label": spoken(inTrade ? t.inAria(line.name, figure, why) : free === null ? t.addAria(line.name, figure, why) : t.addFreeAria(line.name, free, line.spare, figure, why), askSaid) },
                          `mt-[10px] inline-flex h-[32px] w-full cursor-pointer items-center justify-center gap-[5px] rounded-[7px] px-[6px] font-sans text-[12.5px] font-medium md:h-[28px] ${inTrade ? "bg-[color:color-mix(in_oklab,var(--success)_14%,transparent)] text-[color:var(--success)] [border:1px_solid_color-mix(in_oklab,var(--success)_40%,transparent)]" : "bg-transparent text-[color:var(--fg)] [border:1px_solid_var(--border-strong)]"}`)}>
                          {inTrade ? <>✓ {t.inPress}</> : <>+ {t.addPress}{free !== null ? <span data-testid="trade-pick-free" className="font-mono text-[10.5px] font-normal text-[color:var(--fg-faint)]">{t.free(free)}</span> : null}</>}
                        </button>
                      )}
                      {/* A choice of printing: how many, then the one on the trade, on the same line so adding it moves nothing. */}
                      {many && !locked ? (
                        <span className="mt-[6px] flex h-[16px] min-w-0 items-center">
                          {version ? <PrintLine print={version} cardName={line.name} onPress={() => onChoose(line.oracleId)} /> : <span className="font-mono text-[11px] leading-[1.3] text-[color:var(--fg-muted)]">{t.printing.printings(many.length)}</span>}
                        </span>
                      ) : null}
                      {theirChips.length > (notLegal ? 1 : 0) || (notLegal && !chips.length) ? (
                        // W2: the friend's side draws its chips the full tile width, with no spacer beside them.
                        <div aria-hidden data-testid="trade-pick-chips" className="relative mt-[6px] flex min-w-0 gap-[4px]">{theirChips}</div>
                      ) : chips.length ? (
                        <div className="relative mt-[6px] flex min-w-0 items-center gap-[4px]">
                          {notLegal ? <span aria-hidden className="flex">{notLegal}</span> : null}
                          {chips}
                          {chips.length === 1 ? <span className="flex-1 basis-0" /> : null}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              </CardSet>
              {drawn.length < lines.length ? (
                <GhostButton type="button" data-testid="trade-pick-more" className="mx-auto mt-[18px] px-[16px] py-[9px] text-[13px]"
                  onClick={() => { focusFrom.current = drawn.length; setMore({ ...more, [side]: more[side] + PAGE }); }}>
                  {collectionPlaceCopy.showMore(lines.length - drawn.length)}
                </GhostButton>
              ) : null}
            </>
          )}
        </>
      )}
    </div>
  );
}

function Sent({ friend, theirs, yours, onDone, onOpen }: {
  friend: OtherSide; theirs: string | null; yours: string | null; onDone: () => void; onOpen: () => void;
}) {
  const name = friend.displayName;
  return (
    <div data-testid="trade-sent" className="flex grow flex-col gap-[14px] pb-[6px] pt-[2px]">
      <div className="flex items-center gap-[16px] rounded-[10px] px-[14px] py-[14px] [border:1px_solid_color-mix(in_oklab,var(--success)_35%,var(--border))] bg-[color:color-mix(in_oklab,var(--success)_7%,var(--surface-inset))]">
        <TradePicture theirs={theirs} yours={yours} friend={friend} className="ml-[6px] flex-none" />
        <span className="flex min-w-0 flex-col gap-[4px]">
          <span className="font-mono text-[9.5px] font-medium uppercase tracking-[.12em] text-[color:var(--success)]">{t.row.kind.offered}</span>
          <b className="text-[15px] font-semibold text-[color:var(--fg)]"><PersonText text={t.sheet.sentTitle(name)} /></b>
          <span className="text-[12.5px] leading-[1.5] text-[color:var(--fg-body)]"><PersonText text={t.sheet.sentBody(name)} /></span>
        </span>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-[10px]">
        <PrimaryButton data-testid="trade-sent-done" onClick={onDone} className={`${ACTION_SIZE} font-medium`}>{t.sheet.done}</PrimaryButton>
        <GhostButton data-testid="trade-sent-open" onClick={onOpen} className={`${ACTION_SIZE} font-medium`}>{t.sheet.openTrade}</GhostButton>
      </div>
    </div>
  );
}

/** The out-arrow: a spare already sent in another offer. */
function OfferedGlyph() {
  return (
    <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 17 17 7" /><path d="M9 7h8v8" />
    </svg>
  );
}

/** The Wants chip (half width; beside Offered, just its glyph, which the key names). */
function WantsChip({ friend, squeeze }: { friend: ThirdPartyName; squeeze: boolean }) {
  return (
    <span data-testid="trade-chip-wants" className={`${CHIP} flex-1 basis-0 text-[color:var(--fact)] bg-[color-mix(in_oklab,var(--fact)_14%,transparent)]`}>
      <span className="inline-flex flex-none"><SpareGlyph size={12} /></span>
      <span aria-hidden className={`min-w-0 truncate ${squeeze ? "hidden md:inline" : ""}`}><PersonName n={friend} /></span>
      <span className="sr-only"><PersonText text={t.onTheirWishlist(friend)} /></span>
    </span>
  );
}

/** The lock: every copy a Yes already promised (addendum-promised C1, C2, C6). */
function LockGlyph() {
  return (
    <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

/** A popover section's inset heading band (addendum-promised C4). */
function PopHeading({ children }: { children: string }) {
  return (
    <p className="m-0 mb-[2px] rounded-[6px] bg-[color:var(--surface-inset)] px-[8px] py-[4px] font-mono text-[9.5px] uppercase tracking-[0.14em] text-[color:var(--fg-muted)] [border:1px_solid_var(--border)]">{children}</p>
  );
}

/**
 * Offered, a press: one name, or "N friends". Opens who, with each trade's days left and Open ›. With `promised` (C2),
 * the same press names who a Yes promised the card to instead, behind the lock, and its popover leads with them (C4)
 * before any open offer the card is also in.
 */
function OfferedChip({ offered, promised, open, solo, friend, onToggle, onClose, onOpen, onLeave }: {
  offered: readonly OfferedTo[]; promised: readonly PromisedTo[]; open: boolean; solo: boolean; friend: OtherSide;
  onToggle: () => void; onClose: () => void; onOpen: (tradeId: string) => void; onLeave: () => void;
}) {
  const chip = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const zone = useZone();
  const isPromise = promised.length > 0;
  const names = (isPromise ? promised : offered).map((o) => o.friend.displayName);
  // The board anchors the popover to the chip's side (left alone, right beside Wants); on a tile at the sheet's edge that
  // side runs out of the sheet and is clipped, so it takes the other side when it would not fit.
  const [side, setSide] = useState<"left" | "right">(solo ? "left" : "right");
  useLayoutEffect(() => {
    if (!open || !pop.current) return;
    const sheet = pop.current.parentElement?.closest('[role="dialog"]')?.getBoundingClientRect();
    const box = pop.current.getBoundingClientRect();
    if (!sheet) return;
    if (box.left < sheet.left) setSide("left");
    else if (box.right > sheet.right) setSide("right");
  }, [open]);
  // The parent hands a fresh onClose each render; read through an effect event so a re-render with the popover open
  // neither re-runs this effect nor pulls focus back to its first control.
  const close = useEffectEvent(() => onClose());
  useEffect(() => {
    if (!open) return;
    pop.current?.querySelector<HTMLElement>("a,button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // The popover closes first; the sheet stays.
      e.stopPropagation();
      close();
      chip.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!pop.current?.contains(e.target as Node) && !chip.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);
  return (
    <>
      <button ref={chip} type="button" data-testid="trade-chip-offered" aria-expanded={open} aria-haspopup="dialog" onClick={onToggle}
        className={`${CHIP} ${MUTED} flex-1 basis-0 cursor-pointer [border:0] ${open ? "ring-1 ring-[color:var(--border-strong)]" : ""}`}>
        <span className={`${names.length > 1 ? "hidden md:inline-flex" : "inline-flex"} flex-none`}>{isPromise ? <LockGlyph /> : <OfferedGlyph />}</span>
        <span aria-hidden className="min-w-0 truncate">{names.length === 1 ? <PersonName n={names[0]} /> : t.offeredCount(names.length)}</span>
        <span className="sr-only"><PersonText text={isPromise ? t.promisedChipAria(names) : t.alsoOffered(names)} /></span>
      </button>
      {open ? (
        <div ref={pop} role="dialog" aria-label={isPromise ? t.promisedPop.title : t.offeredPop.title} data-testid="trade-offered-pop"
          className={`absolute top-[28px] z-10 flex w-[232px] flex-col gap-[2px] rounded-[10px] bg-[color:var(--surface-raised)] p-[10px] shadow-[0_10px_28px_rgba(0,0,0,.5)] [border:1px_solid_var(--border-strong)] ${side === "left" ? "left-0" : "right-0"}`}>
          {isPromise ? (
            <>
              <PopHeading>{t.promisedPop.title}</PopHeading>
              {promised.map((p) => (
                <div key={p.requestId} data-testid="trade-promised-row" className="flex items-center gap-[8px] py-[5px] [border-top:1px_solid_var(--border)] first-of-type:[border-top:0]">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="truncate text-[13px] font-semibold text-[color:var(--fg)]"><PersonName n={p.friend.displayName} /></b>
                    <span className="font-mono text-[10.5px] text-[color:var(--fg-muted)]">{t.promisedPop.line(tradeDay(new Date(p.at), zone ?? "UTC"))}</span>
                  </span>
                  {/* The Yes lives in Request history's Of you tab; the sheet closes as the page changes. */}
                  <Link href="/friends/requests?tab=ofYou" onClick={() => { leaveDialogsForNavigation(); onLeave(); }} className="flex-none text-[12.5px] font-medium text-[color:var(--accent-text)] no-underline">{t.promisedPop.open}<PendingReporter href="/friends/requests" /></Link>
                </div>
              ))}
              {offered.length ? <div className="mt-[10px]"><PopHeading>{t.offeredPop.title}</PopHeading></div> : null}
            </>
          ) : (
            <p className="m-0 pb-[4px] font-mono text-[9.5px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{t.offeredPop.title}</p>
          )}
          {offered.map((o, i) => (
            <div key={o.tradeId} className={`flex items-center gap-[8px] py-[5px] ${i > 0 ? "[border-top:1px_solid_var(--border)]" : ""}`}>
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="truncate text-[13px] font-semibold text-[color:var(--fg)]"><PersonName n={o.friend.displayName} /></b>
                <span className="font-mono text-[10.5px] text-[color:var(--fg-muted)]">{t.offeredPop.line(o.daysLeft)}</span>
              </span>
              {/* This friend's trade opens in place; another friend's opens on their Spares tab. */}
              {o.friend.publicId === friend.publicId ? (
                <button type="button" onClick={() => onOpen(o.tradeId)} className="flex-none cursor-pointer border-0 bg-transparent p-0 font-sans text-[12.5px] font-medium text-[color:var(--accent-text)]">{t.offeredPop.open}</button>
              ) : (
                <Link href={`/friends/${o.friend.publicId}/spares?trade=${o.tradeId}`} className="flex-none text-[12.5px] font-medium text-[color:var(--accent-text)] no-underline">{t.offeredPop.open}<PendingReporter href={`/friends/${o.friend.publicId}/spares`} /></Link>
              )}
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}
