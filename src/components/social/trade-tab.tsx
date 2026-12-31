"use client";
// The trade box (handoff `design_handoff_the99_friend_trades`, Propose S2/S3, Answer S5/T5/S8/S7, Waiting T6/S6/T8/T8b/T9,
// MakeTrade A3; STATES.md, the sheet table): the band names the state, the two sides each draw their cards, their own
// total and `N cards`, the store's provenance once under them, then the foot's presses for the state. Built from shipped
// parts only: `DeckBox` with the To buy box's cells (a mono label, the 17px figure, the mono notes), the Spares tab's
// tile shape, and Yes and No as `AnswerPresses` with Counter after No. Totals are each side's own figure at the reader's
// store, never a comparison. Presentational: `TradeSheet` owns the reads and the presses.
import { NotLegalMark } from "../cards/not-legal-mark";
import { deckNoticesCopy } from "../../lib/copy/notices";
import { notLegalSpoken } from "../../lib/cards/not-legal";
import { useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { DeckBox, DeckBoxBand, DeckBoxFoot } from "../decks/deck-box";
import { GhostButton, PrimaryButton, ACTION_SIZE } from "../ui/button";
import { HydratedImg } from "../ui/hydrated-art";
import { held as heldMark, waiting } from "../ui/pending-mark";
import { WarningMark } from "../ui/warning-mark";
import { SteadyLabel } from "../ui/steady-label";
import { CardDetailActionsContext, CardDetailTrigger, CardSet } from "../cards/card-detail-context";
import { CopyLines } from "../copy-lines";
import { PersonText, personAttrs, type PersonParts, type ThirdPartyName } from "../../lib/person-name";
import { formatCents } from "../../lib/decks/price";
import { onSegmentKeys } from "../ui/segment-keys";
import { startUnder } from "../ui/scroll-reset";
import { priceCopy } from "../../lib/copy/price";
import { storeCopy } from "../../lib/copy/store";
import { STORE_INFO } from "../../lib/stores/info";
import { tradeCopy as t } from "../../lib/copy/trades";
import type { SheetState, TradeStatus } from "../../lib/social/trade-rules";
import type { TradeCard, TradePrices } from "../../lib/social/trade-reads";
import { AnswerPresses, type Answer } from "./spare-answer";
import { TilePrice } from "./tile-price";
import { PrintLine } from "./trade-printing";

/** A card as the box draws it: its counter mark, whether it stopped being spare, and Make it a trade's agreed card. */
export type BoxCard = TradeCard & {
  /** In a counter, against the offer it replaces: new to the side (ringed), or taken out (faded, still drawn). */
  change?: "added" | "removed";
  /** No longer spare (the danger ⊘ badge). */
  gone?: boolean;
  /** Make it a trade: the card the reader already said yes to. */
  agreed?: boolean;
};

/** The sheet's states (`sheetState`), and the three a press opens while the reader composes. */
export type BoxState = SheetState | "draft" | "askBack" | "counterDraft" | "revise";
/** `revise`: Counter on the reader's own offer while a card on it needs a look (lookYours), changing it in place. */
/** Agreed, and not yet traded: the reader has cards to pull. */
type Which = "them" | "you";

export const yoursFirst = (state: BoxState) => state === "accepted" || state === "themMarked" || state === "youMarked";
const COMPOSING: ReadonlySet<BoxState> = new Set(["draft", "askBack", "counterDraft", "revise"]);

/** Which press is in flight, so it alone reads busy and every other press holds. */
export type BoxBusy = "send" | "yes" | "no" | "withdraw" | "rescind" | "mark" | null;

export type TradeBoxProps = {
  /** Composing: takes a card out of a side (the list's ×). Never offered for the agreed card or a taken-out one. */
  onRemove?: (side: "them" | "you", oracleId: string) => void;
  /** Composing: opens the printings of a card there is a choice of, else answers nothing. */
  onPrint?: (side: "them" | "you", oracleId: string) => (() => void) | undefined;
  friend: ThirdPartyName;
  state: BoxState;
  /** An ended trade's status, for its band. */
  status?: TradeStatus;
  fromThem: readonly BoxCard[];
  fromYou: readonly BoxCard[];
  prices: TradePrices;
  daysLeft: number;
  /** A counter's totals in the offer it replaces (null where that side had no priced card), and that offer's day. */
  was?: { them: number | null; you: number | null; day: string } | null;
  tradedDay?: string;
  /** The reader's side is already in their collection (C10): the foot says so and draws no Update press. */
  confirmed?: boolean;
  onUpdate?: () => void;
  busy: BoxBusy;
  onSend?: () => void;
  onKeepTheirs?: () => void;
  onAnswer?: (a: Answer, from: Element) => void;
  onCounter?: () => void;
  onWithdraw?: () => void;
  onRescind?: () => void;
  onMark?: () => void;
  onNewTrade?: () => void;
};

/** A card's width in the row (addendum many-cards C1): 64px, 78px from md. Where two (three from md) cannot fit, the cards narrow to fit them. */
export const CARD_W = "w-[min(64px,calc((100%-8px)/2))] md:w-[min(78px,calc((100%-20px)/3))]";
const LABEL = "font-sans text-[14px] font-semibold leading-[1.35] text-[color:var(--fg)]";
const NOTE = "m-0 font-mono text-[11px] leading-[1.5]";
export const CELL = "flex min-w-0 flex-col gap-[8px] px-[14px] py-[14px] md:px-[16px] [border-left:1px_solid_var(--border)] first:[border-left:0]";
const TILE = "relative block w-full overflow-hidden [aspect-ratio:63/88] [border-radius:4.5%/3.2%] [border:1px_solid_var(--border)] bg-[color:var(--surface-sunken)]";
/** A card that is out of the trade (K8 O1): never translucent; a dashed edge, and its name struck in the muted ink. */
const OUT_EDGE = "![border-style:dashed] !border-[color:var(--border-dashed)]";
const STRUCK = "text-[color:var(--fg-muted)] line-through";
const RING = "outline-solid outline-2 outline-offset-[3px] outline-[color:var(--accent)]";
const LINE = "m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]";
const LINK = "inline-flex min-h-[44px] cursor-pointer items-center border-0 bg-transparent p-0 font-sans text-[13px] font-medium md:min-h-[36px]";
const PRESS_ROW = "flex min-h-[44px] flex-wrap items-center gap-x-[14px] gap-y-[6px]";

/** A card's name in a sentence: the front face's. */
export const shortName = (name: string) => name.split(" // ")[0].split(",")[0];

/** Needs a look: what is gone and what to press, in the warning ink with its mark. */
function LookLine({ children }: { children: ReactNode }) {
  return <p data-testid="trade-look-line" className={`${LINE} flex gap-[7px] text-pretty !text-[color:var(--warning)]`}><WarningMark className="" /><span>{children}</span></p>;
}

/** A card's name as a tile draws it: the front face's, whole. */
const shortFace = (name: string) => name.split(" // ")[0];

/** A card's figure: its printing's own where one is on the trade, else the card's. */
const centsOf = (c: TradeCard, cents: TradePrices["cents"]): number | null => (c.cents !== undefined ? c.cents : cents[c.oracleId] ?? null);

/** A side's figures: the cards still on it, how many have a price, and their sum. */
export function sideSum(cards: readonly TradeCard[], cents: TradePrices["cents"]) {
  const priced = cards.map((c) => centsOf(c, cents)).filter((c): c is number => c !== null);
  return { n: cards.length, priced: priced.length, cents: priced.reduce((s, c) => s + c, 0) };
}

/**
 * A card on the trade sheet, pressed: its details open over the sheet (the sheet's pill reads `Back to trade`). Where no card
 * details provider is mounted the card is drawn as before, a picture with a spoken name.
 */
export function TradeCardPress({ card, className, ariaLabel, as = "img", children }: { card: { oracleId: string; name: string; imageUri: string | null }; className: string; ariaLabel: string; as?: "img" | "plain"; children: ReactNode }) {
  // The split context only: the whole value re-renders its readers on every swipe in the card details.
  if (!useContext(CardDetailActionsContext)) return as === "img" ? <span role="img" aria-label={ariaLabel} className={className}>{children}</span> : <span className={className}>{children}</span>;
  return <CardDetailTrigger oracleId={card.oracleId} name={card.name} imageUri={card.imageUri} preview ariaLabel={ariaLabel} className={`cursor-pointer p-0 text-left ${className}`}>{children}</CardDetailTrigger>;
}

function Card({ card, reserve, large = false, cents = null }: { card: BoxCard; reserve: boolean; large?: boolean; cents?: number | null }) {
  const out = card.change === "removed" || card.gone;
  // A gone card is marked on the card (grey art, a dashed edge, the ⊘ badge), not by a caption under it.
  const note = card.gone ? null : card.change === "added" ? t.added : card.change === "removed" ? t.removed : card.agreed ? t.agreed : null;
  const ink = card.change === "added" ? "text-[color:var(--accent-text)]" : card.agreed ? "text-[color:var(--success)]" : "text-[color:var(--fg-faint)]";
  const aria = [card.name, card.notLegal ? deckNoticesCopy.card.spoken : null, card.gone ? t.gone : note].filter(Boolean).join(", ");
  return (
    <li data-testid="trade-card" data-change={card.change} data-gone={card.gone ? "" : undefined} className={`flex ${large ? "min-w-0" : `${CARD_W} flex-none`} flex-col gap-[5px]`}>
      <span className="relative isolate block">
        <TradeCardPress card={card} ariaLabel={aria} className={`${TILE} ${card.change === "added" ? RING : ""} ${out ? OUT_EDGE : ""}`}>
          {/* Out (K8 O1): the art keeps full strength, greyed; the edge goes dashed; a name drawn in place of art is struck. */}
          {card.imageUri ? <HydratedImg eager src={card.imageUri} alt="" className={`absolute inset-0 block h-full w-full object-cover ${out ? "grayscale" : ""}`} /> : (
            <span aria-hidden className={`absolute inset-0 flex items-center justify-center p-[6px] text-center text-[10px] font-semibold leading-[1.25] [overflow-wrap:anywhere] ${out ? STRUCK : "text-[color:var(--fg-body)]"}`}>{card.name}</span>
          )}
          {large ? <TilePrice cents={cents} /> : null}
        </TradeCardPress>
        {card.gone ? (
          <span aria-hidden className="absolute right-[-6px] top-[-6px] grid h-[22px] w-[22px] place-items-center rounded-full bg-[color:color-mix(in_srgb,var(--danger)_16%,var(--bg))] text-[color:var(--critical-fg)] [border:1px_solid_color-mix(in_srgb,var(--danger)_45%,transparent)]">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><circle cx="12" cy="12" r="8.5" /><path d="M6 18 18 6" /></svg>
          </span>
        ) : null}
      </span>
      {large ? <span aria-hidden className={`truncate text-[12px] leading-[1.25] md:text-[12.5px] ${out ? STRUCK : "text-[color:var(--fg)]"}`}>{shortFace(card.name)}</span> : null}
      {large && card.print ? <PrintLine print={card.print} cardName={card.name} className="-mt-[2px]" /> : null}
      {/* Not legal in Commander (banned mark handoff, C4): under the card, where this art-only tile puts what it says about
          it; the press's label says it. */}
      {card.notLegal ? <span aria-hidden className="flex"><NotLegalMark ground="--surface-inset" /></span> : null}
      {note ? <span aria-hidden className={`font-mono text-[9.5px] uppercase leading-[1.3] tracking-[.08em] ${ink}`}>{note}</span>
        // The caption's row stays while the box composes a counter, so a card's mark arriving moves nothing (addendum Q4).
        : reserve ? <span aria-hidden className="block h-[12.35px]" /> : null}
    </li>
  );
}

/** The settled sheet's grid (the picker's own columns), so a card reads from arm's length. Shared with its loading shapes. */
export const SIDE_GRID = "m-0 grid list-none grid-cols-3 gap-x-[8px] gap-y-[14px] p-0 md:grid-cols-4 md:gap-x-[12px] md:gap-y-[16px]";
export const SIDE_SECTION = "px-[14px] pb-[16px] pt-[14px] md:px-[16px]";

/** The two sides as tabs, on a settled trade: each names its side, its total and its card count, and the chosen one's cards are drawn whole below. */
export const SIDE_TAB = "flex min-w-0 cursor-pointer flex-col gap-[5px] border-0 border-b-2 border-solid px-[14px] pb-[10px] pt-[12px] text-left md:px-[16px]";
export const SIDE_TABS = "sticky top-0 z-[4] grid grid-cols-2 bg-[color:var(--surface-inset)] [border-bottom:1px_solid_var(--border)]";

function SideTabs({ value, onChange, idOf, panelId, tabs, bar }: {
  value: Which; onChange: (side: Which) => void; idOf: (side: Which) => string; panelId: string; bar: RefObject<HTMLDivElement | null>;
  tabs: readonly { side: Which; label: ReactNode; cards: readonly BoxCard[]; was: number | null | undefined; cents: TradePrices["cents"] }[];
}) {
  return (
    <div ref={bar} role="tablist" aria-label={t.side.aria} data-testid="trade-sides" onKeyDown={(e) => onSegmentKeys(e, tabs.map((x) => x.side), idOf, onChange)} className={SIDE_TABS}>
      {tabs.map(({ side, label, cards, was, cents }) => {
        const s = sideSum(cards.filter((c) => c.change !== "removed"), cents);
        const on = side === value;
        return (
          <button key={side} type="button" role="tab" id={idOf(side)} aria-selected={on} aria-controls={on ? panelId : undefined} tabIndex={on ? 0 : -1} data-testid={`trade-side-${side}`} onClick={() => onChange(side)}
            className={`${SIDE_TAB} ${on ? "border-b-[color:var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_16%,transparent)]" : "border-b-transparent bg-transparent"}`}>
            <span className={`w-full truncate font-sans text-[15px] font-semibold leading-[1.3] ${on ? "text-[color:var(--fg)]" : "text-[color:var(--fg-muted)]"}`}>{label}</span>
            <span className="flex items-baseline gap-[8px]">
              <span data-testid="trade-total" className={`text-[15px] font-semibold tabular-nums ${on ? "text-[color:var(--fg)]" : "text-[color:var(--fg-muted)]"}`}>{s.n === 0 ? formatCents(0) : s.priced ? formatCents(s.cents) : priceCopy.strip.box.unpriced}</span>
              <span className={`${NOTE} text-[color:var(--fg-muted)]`}>{t.cards(s.n)}</span>
            </span>
            {s.priced > 0 && s.priced < s.n ? <span className={`${NOTE} text-[color:var(--fg-muted)]`}>{priceCopy.strip.pricedClause(s.priced, s.n)}</span> : null}
            {was != null ? <span data-testid="trade-was" className={`${NOTE} text-[color:var(--fg-muted)]`}>{t.was(formatCents(was))}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/** The chosen side's cards, whole and named. */
function SideCards({ side, id, labelledBy, cards, cents }: { side: Which; id: string; labelledBy: string; cards: readonly BoxCard[]; cents: TradePrices["cents"] }) {
  return (
    <section role="tabpanel" id={id} aria-labelledby={labelledBy} data-testid={`trade-cards-${side}`} className={SIDE_SECTION}>
      <ul className={SIDE_GRID}>
        {cards.map((c) => <Card key={`${c.oracleId}${c.change ?? ""}`} card={c} reserve={false} large cents={centsOf(c, cents)} />)}
      </ul>
    </section>
  );
}

/** How many card-wide slots a row holds, at least two: the width measured, never a fixed count. */
function slotsIn(width: number) {
  const md = typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(min-width: 768px)").matches;
  const [card, gap] = md ? [78, 10] : [64, 8];
  return Math.max(2, Math.floor((width + gap) / (card + gap)));
}

/**
 * The card row, one line (addendum many-cards C2): the cards that fit whole, newest first, and past them the last slot is
 * a card-shaped +N tile. The tile is the side's list press too (C4). No sideways scroll.
 */
function CardRow({ cards, reserve, open, listId, spoken, onToggle, tileRef, onOverflow }: {
  cards: readonly BoxCard[]; reserve: boolean; open: boolean; listId: string; spoken: string | PersonParts;
  onToggle: () => void; tileRef: RefObject<HTMLButtonElement | null>; onOverflow: (has: boolean) => void;
}) {
  const row = useRef<HTMLUListElement>(null);
  const [slots, setSlots] = useState(2);
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const measure = () => setSlots((n) => { const next = slotsIn(el.clientWidth); return next === n ? n : next; });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const more = cards.length > slots ? cards.length - (slots - 1) : 0;
  const hasTile = more > 0;
  // The box learns whether this side draws a +N tile: a list with no tile to stand for it closes.
  useEffect(() => { onOverflow(hasTile); }, [hasTile, onOverflow]);
  const shown = more ? cards.slice(0, slots - 1) : cards;
  return (
    <ul ref={row} data-testid="trade-card-row" className="m-0 flex list-none flex-nowrap gap-[8px] p-0 md:gap-[10px]">
      {shown.map((c) => <Card key={`${c.oracleId}${c.change ?? ""}`} card={c} reserve={reserve} />)}
      {more ? (
        <li className={`flex ${CARD_W} flex-none flex-col gap-[5px]`}>
          <button ref={tileRef} type="button" data-testid="trade-more" aria-expanded={open} aria-controls={listId} onClick={onToggle} {...personAttrs({ "aria-label": spoken }, `${TILE} flex cursor-pointer flex-col items-center justify-center gap-[2px] p-0 ${open ? "!border-[color:var(--accent)] !bg-[color:color-mix(in_oklab,var(--accent)_8%,var(--surface-sunken))]" : "[border-color:var(--border-strong)]"}`)}>
            <span aria-hidden className={`font-sans text-[17px] font-semibold leading-[1.1] tabular-nums md:text-[18px] ${open ? "text-[color:var(--accent-text)]" : "text-[color:var(--fg)]"}`}>{t.moreTile(more)}</span>
            <span aria-hidden className="font-mono text-[9.5px] uppercase leading-[1.2] tracking-[.08em] text-[color:var(--fg-faint)]">{t.moreLabel}</span>
          </button>
          {reserve ? <span aria-hidden className="block h-[12.35px]" /> : null}
        </li>
      ) : null}
    </ul>
  );
}

/** One side's whole list (addendum many-cards C4): a row per card, newest first as the box draws them. */
function SideList({ id, head, cards, cents, onClose, onRemove, onPrint, panel }: {
  id?: string; head: ReactNode; cards: readonly BoxCard[]; cents: TradePrices["cents"]; onClose?: () => void;
  /** Present while composing: the × for a card that can still come out. */
  onRemove?: (oracleId: string) => void; panel?: RefObject<HTMLElement | null>;
  /** Present while composing: opens the printings of a card there is a choice of, else answers nothing. */
  onPrint?: (oracleId: string) => (() => void) | undefined;
}) {
  const own = useRef<HTMLElement>(null);
  const box = panel ?? own;
  // A card taken out hands focus to the next × in the list, or the previous one when it was the last (keyboard users stay in the list).
  const takeOut = (button: HTMLButtonElement, oracleId: string) => {
    const buttons = Array.from(box.current?.querySelectorAll<HTMLButtonElement>('[data-testid="trade-remove"]') ?? []);
    const at = buttons.indexOf(button);
    const next = buttons[at + 1] ?? buttons[at - 1] ?? null;
    onRemove?.(oracleId);
    requestAnimationFrame(() => (next?.isConnected ? next : box.current)?.focus({ preventScroll: true }));
  };
  return (
    <section ref={box} id={id} tabIndex={-1} data-testid="trade-list" className="border-t border-[color:var(--border)] bg-[color:var(--surface-sunken)] px-[14px] py-[10px] outline-none md:px-[16px]">
      <div className="flex min-h-[44px] items-center justify-between gap-[12px] md:min-h-[36px]">
        <span className={LABEL}>{head}</span>
        {onClose ? <button type="button" data-testid="trade-list-close" onClick={onClose} className={`${LINK} text-[color:var(--accent-text)]`}>{t.showFewer}</button> : null}
      </div>
      <ul className="m-0 flex list-none flex-col p-0">
        {cards.map((c) => {
          const out = c.change === "removed" || c.gone;
          const cents1 = centsOf(c, cents);
          const note = c.gone ? t.gone : c.change === "added" ? t.added : c.change === "removed" ? t.removed : c.agreed ? t.agreed : null;
          return (
            <li key={`${c.oracleId}${c.change ?? ""}`} data-testid="trade-list-row" className="flex items-center gap-[10px] [border-top:1px_solid_var(--border)] py-[8px] first:border-t-0">
              <div className="relative min-w-0 flex-1">
              <TradeCardPress card={c} as="plain" ariaLabel={`${c.name}${notLegalSpoken(c.notLegal)}`} className="flex w-full min-w-0 items-center gap-[10px]">
              <span aria-hidden className={`relative block w-[40px] flex-none overflow-hidden [aspect-ratio:63/88] [border-radius:4.5%/3.2%] [border:1px_solid_var(--border)] bg-[color:var(--surface-inset)] ${c.change === "added" ? RING : ""} ${out ? OUT_EDGE : ""}`}>
                {c.imageUri ? <HydratedImg src={c.imageUri} alt="" className={`absolute inset-0 block h-full w-full object-cover ${out ? "grayscale" : ""}`} /> : null}
              </span>
              {/* Out (K8 O1): the name struck in the muted ink; the type line and the note keep their own. */}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex min-w-0 items-center gap-[6px]">
                  <span className={`truncate text-[13.5px] leading-[1.35] ${out ? STRUCK : "text-[color:var(--fg)]"}`}>{c.name}</span>
                  {/* Not legal in Commander (banned mark handoff, C4), after the name; the press's label says it. */}
                  {c.notLegal ? <span aria-hidden className="flex"><NotLegalMark ground="--surface-sunken" /></span> : null}
                </span>
                {/* The printing is its own press, laid over this line. */}
                {c.print ? <span aria-hidden className="h-[18px]" /> : c.typeLine ? <span className="truncate text-[11px] leading-[1.35] text-[color:var(--fg-faint)]">{c.typeLine}</span> : null}
              </span>
              </TradeCardPress>
              {c.print ? <span className="absolute left-[50px] right-0 top-[calc(50%+2px)] flex"><PrintLine print={c.print} cardName={c.name} onPress={onPrint?.(c.oracleId)} /></span> : null}
              </div>
              {note ? <span className="flex-none font-mono text-[9.5px] uppercase tracking-[.08em] text-[color:var(--fg-faint)]">{note}</span> : null}
              {cents1 !== null ? <span className="flex-none font-mono text-[11px] text-[color:var(--fg-muted)]">{formatCents(cents1)}</span> : null}
              {onRemove && !c.agreed && c.change !== "removed" ? (
                <button type="button" data-testid="trade-remove" aria-label={t.takeOutAria(shortName(c.name))} onClick={(e) => takeOut(e.currentTarget, c.oracleId)}
                  className="-mr-[10px] grid h-[44px] w-[44px] flex-none cursor-pointer place-items-center border-0 bg-transparent p-0 text-[color:var(--fg-muted)] md:-mr-[6px] md:h-[36px] md:w-[36px]">
                  <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Side({ testid, label, cards, was, cents, steady, reserveWas, reserveCaption, open, listId, spoken, onToggle, tileRef, onOverflow }: {
  testid: string; label: ReactNode; cards: readonly BoxCard[]; was: number | null | undefined; cents: TradePrices["cents"];
  /** Composing: the four rows are drawn filled or empty, so picking a card moves nothing below the box (addendum B1). */
  steady: boolean;
  reserveWas: boolean; reserveCaption: boolean;
  /** The +N tile's list press: open, what its name says, and its ref (focus goes back to it). */
  open: boolean; listId: string; spoken: string | PersonParts; onToggle: () => void; tileRef: RefObject<HTMLButtonElement | null>; onOverflow: (has: boolean) => void;
}) {
  // A taken-out card is drawn but no longer counts.
  const s = sideSum(cards.filter((c) => c.change !== "removed"), cents);
  const slot = (
    // An empty side draws the card's own place, dashed, filling the row the card would.
    <span aria-hidden className={`flex ${CARD_W} items-center justify-center [aspect-ratio:63/88] [border-radius:4.5%/3.2%] [border:1.5px_dashed_var(--border-dashed)] bg-[color:color-mix(in_oklab,var(--accent)_4%,transparent)]`}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--fg-faint)" strokeWidth="1.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
    </span>
  );
  return (
    <div data-testid={testid} className={CELL}>
      <span className={LABEL}>{label}</span>
      {cards.length ? <CardRow cards={cards} reserve={reserveCaption} open={open} listId={listId} spoken={spoken} onToggle={onToggle} tileRef={tileRef} onOverflow={onOverflow} /> : slot}
      {s.n > 0 || steady ? (
        <div className="mt-[2px] flex flex-col gap-[3px]">
          <span className={`flex items-baseline gap-[8px] ${steady ? "h-[22px]" : ""}`}>
            <span data-testid="trade-total" className={`text-[17px] font-semibold tabular-nums ${s.n ? "text-[color:var(--fg)]" : "text-[color:var(--fg-faint)]"}`}>{s.n === 0 ? formatCents(0) : s.priced ? formatCents(s.cents) : priceCopy.strip.box.unpriced}</span>
            <span className={`${NOTE} text-[color:var(--fg-faint)]`}>{t.cards(s.n)}</span>
          </span>
          {s.priced > 0 && s.priced < s.n ? <span className={`${NOTE} text-[color:var(--fg-faint)]`}>{priceCopy.strip.pricedClause(s.priced, s.n)}</span> : steady ? <span aria-hidden className="block h-[16.5px]" /> : null}
          {was != null ? <span data-testid="trade-was" className={`${NOTE} text-[color:var(--fg-muted)]`}>{t.was(formatCents(was))}</span> : reserveWas ? <span aria-hidden className="block h-[16.5px]" /> : null}
        </div>
      ) : null}
    </div>
  );
}

/** The store line, once under both sides: the store, the market note beside a figure, when it was read, and behind. */
function provenance(prices: TradePrices, anyPriced: boolean): string[] | null {
  if (!prices.dated) return null;
  const info = STORE_INFO[prices.store];
  return [
    anyPriced ? storeCopy.provenance(info) : storeCopy.provenanceUnpriced(info),
    ...(anyPriced && info.figure === "market" ? [storeCopy.marketNote] : []),
    priceCopy.strip.lastChecked(prices.dated.when),
    ...(prices.dated.behind ? [priceCopy.strip.behind] : []),
  ];
}

function band(state: BoxState, status: TradeStatus | undefined, friend: ThirdPartyName) {
  switch (state) {
    case "draft": return t.band.draft(friend);
    case "askBack": return t.band.askBack(friend);
    case "theirs": return t.band.theirs(friend);
    case "yours": case "revise": return t.band.yours;
    case "counterDraft": return t.band.counterDraft;
    case "theirCounter": return t.band.theirCounter(friend);
    case "accepted": case "themMarked": case "youMarked": return t.band.accepted;
    case "traded": return t.band.traded;
    case "look": case "lookYours": return t.band.look;
    // An ended trade's band is the Trades row's kicker for its end (no band of its own on the boards).
    case "ended": return status === "declined" ? t.row.kind.declined : status === "expired" ? t.row.kind.expired : status === "rescinded" ? t.row.kind.rescinded : t.row.kind.withdrawn;
  }
}

export function TradeBox(props: TradeBoxProps) {
  const { friend, state, fromThem, fromYou, prices, daysLeft, was, busy } = props;
  const liveThem = fromThem.filter((c) => c.change !== "removed");
  const liveYou = fromYou.filter((c) => c.change !== "removed");
  const both = liveThem.length > 0 && liveYou.length > 0;
  // Composing, the box keeps one height (addendum B1 to B5): a counter also holds its caption row and `was $N` line (Q4).
  const steady = COMPOSING.has(state);
  const reserveCaption = state === "askBack" || state === "counterDraft" || state === "revise";
  const reserveWas = state === "counterDraft" || state === "revise";
  const held = busy !== null;
  // One list open at a time (C5): it follows a press of the +N tile, and closes with its side's last card or on Send.
  const [open, setOpen] = useState<"them" | "you" | null>(null);
  const listId = useId();
  const panel = useRef<HTMLElement>(null);
  const themTile = useRef<HTMLButtonElement>(null);
  const youTile = useRef<HTMLButtonElement>(null);
  const sideCards = { them: fromThem, you: fromYou };
  // Each side says whether it draws a +N tile. The list stands for that tile, so it closes with the tile or with its side's last card.
  const [tiled, setTiled] = useState({ them: false, you: false });
  const setThemTiled = useCallback((has: boolean) => setTiled((t0) => (t0.them === has ? t0 : { ...t0, them: has })), []);
  const setYouTiled = useCallback((has: boolean) => setTiled((t0) => (t0.you === has ? t0 : { ...t0, you: has })), []);
  const listOpen = open && sideCards[open].length > 0 && tiled[open] ? open : null;
  if (open && !listOpen) setOpen(null);
  // Settled, one side's cards at a time. It opens on the side to act on: the one with a card that is gone, the reader's own
  // once agreed (the cards to pull), else what the friend gives.
  const tabsId = useId();
  const tabBar = useRef<HTMLDivElement>(null);
  const panelTop = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<Which | null>(null);
  const shown: Which = picked ?? (fromYou.some((c) => c.gone) ? "you" : fromThem.some((c) => c.gone) ? "them" : yoursFirst(state) ? "you" : "them");
  const showSide = (side: Which) => { setPicked(side); requestAnimationFrame(() => startUnder(panelTop.current, tabBar.current)); };
  const sides = useRef<HTMLDivElement>(null);
  const listWas = useRef<"them" | "you" | null>(null);
  const closedByPress = useRef(false);
  useEffect(() => {
    // The list went away without a press of its own (the tile left, or its side emptied): focus lands on the sides, never on the page.
    if (listWas.current && !listOpen && !closedByPress.current) sides.current?.focus({ preventScroll: true });
    if (!listOpen) closedByPress.current = false;
    listWas.current = listOpen;
  }, [listOpen]);
  const restSide = listOpen ? (listOpen === "them" ? "you" as const : "them" as const) : null;
  const listHead = (side: "them" | "you") => <PersonText text={side === "them" ? t.listHead.them(fromThem.length, friend) : t.listHead.you(fromYou.length)} />;
  const toggleList = (side: "them" | "you") => {
    const next = open === side ? null : side;
    if (!next) closedByPress.current = true;
    setOpen(next);
    if (next) requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
    else requestAnimationFrame(() => (side === "them" ? themTile : youTile).current?.focus({ preventScroll: true }));
  };
  // The band's end says the days only where nothing below says them: Yes and No carry them, as every ask does.
  const aside = state === "yours" ? t.daysLeft(daysLeft) : null;
  const goneCard = [...fromThem, ...fromYou].find((c) => c.gone);
  const agreed = fromYou.find((c) => c.agreed);
  const counterPress = (
    <button type="button" data-testid="trade-counter" {...heldMark(held)} onClick={() => { if (!held) props.onCounter?.(); }}
      {...personAttrs({ "aria-label": t.counterAria(friend) }, "inline-flex h-[36px] flex-none cursor-pointer items-center justify-center whitespace-nowrap rounded-[8px] bg-transparent px-[16px] font-sans text-[13px] font-medium text-[color:var(--accent-text)] [border:1px_solid_color-mix(in_oklab,var(--accent)_55%,transparent)] disabled:cursor-default")}>
      {t.counter}
    </button>
  );
  const answer = (yesWaits: boolean) => (
    <AnswerPresses friend={friend} card="" daysLeft={daysLeft} busy={busy === "yes" || busy === "no" ? busy : null} locked={held}
      onAnswer={(a, from) => props.onAnswer?.(a, from)} size="row" roomy extra={counterPress} yesWaits={yesWaits}
      labels={{ yes: t.yesAria(friend), no: t.noAria(friend) }} />
  );
  let foot: ReactNode = null;
  switch (state) {
    case "draft":
    case "askBack":
    case "counterDraft":
    case "revise": {
      // No dead press: Send appears once each side has a card; until then the line says what it waits on.
      const sendWord = state === "counterDraft" ? t.sendCounter : state === "askBack" ? t.sendAskBack : t.send;
      const line = !both ? t.needsBoth(friend)
        : state === "askBack" ? t.askBackFoot(friend, shortName(agreed?.name ?? liveYou[0]?.name ?? ""))
        : state === "counterDraft" ? t.counterFoot(friend)
        : t.answerBy(friend, daysLeft);
      foot = (
        <div className={PRESS_ROW}>
          {both ? (
            <PrimaryButton data-testid="trade-send" {...heldMark(held)} {...waiting(busy === "send")} onClick={() => { if (held) return; closedByPress.current = true; setOpen(null); props.onSend?.(); }} className={`${ACTION_SIZE} font-medium`}>
              <SteadyLabel hold={[sendWord, t.sending]}>{busy === "send" ? t.sending : sendWord}</SteadyLabel>
            </PrimaryButton>
          ) : null}
          {state === "counterDraft" ? (
            <button type="button" data-testid="trade-keep" {...heldMark(held)} onClick={() => { if (!held) props.onKeepTheirs?.(); }} className={`${LINK} text-[color:var(--fg-muted)]`}>{t.keepTheirs}</button>
          ) : null}
          <p data-testid="trade-foot-line" className={LINE}><PersonText text={line} /></p>
        </div>
      );
      break;
    }
    case "theirs":
    case "theirCounter":
      foot = (
        <div className={PRESS_ROW}>
          {answer(false)}
          {state === "theirCounter" && was ? <p data-testid="trade-replaces" className={`${LINE} basis-full`}>{t.replacesYours(was.day)}</p> : null}
        </div>
      );
      break;
    case "yours":
      foot = (
        <div className={PRESS_ROW}>
          <GhostButton data-testid="trade-withdraw" {...heldMark(held)} {...waiting(busy === "withdraw")} onClick={() => { if (!held) props.onWithdraw?.(); }} className={`${ACTION_SIZE} font-medium`}><SteadyLabel hold={[t.withdraw, t.withdrawing]}>{busy === "withdraw" ? t.withdrawing : t.withdraw}</SteadyLabel></GhostButton>
          <p className={LINE}><PersonText text={t.waiting(friend)} /></p>
        </div>
      );
      break;
    case "accepted":
    case "themMarked":
      // Mark traded and Rescind trade side by side at every width; the line goes under them.
      foot = (
        <div className="flex flex-col gap-[8px]">
          <div className="flex flex-nowrap items-center gap-[10px]">
            <PrimaryButton data-testid="trade-mark" {...heldMark(held)} {...waiting(busy === "mark")} onClick={() => { if (!held) props.onMark?.(); }} className={`${ACTION_SIZE} font-medium`}><SteadyLabel hold={[t.markTraded, t.marking]}>{busy === "mark" ? t.marking : t.markTraded}</SteadyLabel></PrimaryButton>
            <GhostButton data-testid="trade-rescind" {...heldMark(held)} {...waiting(busy === "rescind")} onClick={() => { if (!held) props.onRescind?.(); }} className={`${ACTION_SIZE} font-medium`}><SteadyLabel hold={[t.rescind, t.rescinding]}>{busy === "rescind" ? t.rescinding : t.rescind}</SteadyLabel></GhostButton>
          </div>
          <p className={LINE}><PersonText text={state === "accepted" ? t.acceptedFoot : t.themMarked(friend)} /></p>
        </div>
      );
      break;
    case "youMarked":
      // D4: not confirmed, Update collection above the line; confirmed, the line alone. Rescind stays until both have marked (ruling 1).
      foot = (
        <div className="flex flex-col gap-[8px]">
          <div className="flex flex-nowrap items-center gap-[10px]">
            {!props.confirmed && props.onUpdate ? <PrimaryButton data-testid="trade-update" {...heldMark(held)} onClick={() => { if (!held) props.onUpdate?.(); }} className={`${ACTION_SIZE} font-medium`}>{t.confirm.update}</PrimaryButton> : null}
            <GhostButton data-testid="trade-rescind" {...heldMark(held)} {...waiting(busy === "rescind")} onClick={() => { if (!held) props.onRescind?.(); }} className={`${ACTION_SIZE} font-medium`}><SteadyLabel hold={[t.rescind, t.rescinding]}>{busy === "rescind" ? t.rescinding : t.rescind}</SteadyLabel></GhostButton>
          </div>
          <p className={LINE}><PersonText text={t.youMarked(friend, Boolean(props.confirmed))} /></p>
        </div>
      );
      break;
    case "traded":
      foot = (
        <div className={PRESS_ROW}>
          <p className={`${LINE} py-[8px] !text-[color:var(--fg-body)]`}>{t.tradedFoot(props.tradedDay ?? "", Boolean(props.confirmed))}</p>
          {!props.confirmed && props.onUpdate ? <button type="button" data-testid="trade-update" onClick={props.onUpdate} className={`${LINK} text-[color:var(--accent-text)] md:ml-auto`}>{t.confirm.update}</button> : null}
          {props.onNewTrade ? <button type="button" data-testid="trade-new" onClick={props.onNewTrade} className={`${LINK} text-[color:var(--accent-text)] ${props.confirmed || !props.onUpdate ? "md:ml-auto" : ""}`}>{t.newTrade}</button> : null}
        </div>
      );
      break;
    case "look":
      // Their offer with a card gone: Yes is drawn but held; No and Counter in the same row.
      foot = (
        <div className="flex flex-col gap-[8px]">
          <LookLine><PersonText text={(goneCard?.another ? t.printing.lookLine : t.lookLine)(shortName(goneCard?.name ?? ""), friend)} /></LookLine>
          {answer(true)}
        </div>
      );
      break;
    case "lookYours":
      foot = (
        <div className="flex flex-col gap-[6px]">
          <LookLine>{(goneCard?.another ? t.printing.lookLineYours : t.lookLineYours)(shortName(goneCard?.name ?? ""))}</LookLine>
          <div className={PRESS_ROW}>
            <PrimaryButton data-testid="trade-counter" {...heldMark(held)} onClick={() => { if (!held) props.onCounter?.(); }} className={`${ACTION_SIZE} font-medium`}>{t.counter}</PrimaryButton>
            <GhostButton data-testid="trade-withdraw" {...heldMark(held)} {...waiting(busy === "withdraw")} onClick={() => { if (!held) props.onWithdraw?.(); }} className={`${ACTION_SIZE} font-medium`}><SteadyLabel hold={[t.withdraw, t.withdrawing]}>{busy === "withdraw" ? t.withdrawing : t.withdraw}</SteadyLabel></GhostButton>
            <span className="font-mono text-[11px] text-[color:var(--fg-muted)]">{t.daysLeft(daysLeft)}</span>
          </div>
        </div>
      );
      break;
    case "ended":
      // No ended band on the boards: the traded foot's shape, its line Nothing else changes.
      foot = (
        <div className={PRESS_ROW}>
          <p className={`${LINE} py-[8px]`}>{t.row.nothingElse}</p>
          {props.onNewTrade ? <button type="button" data-testid="trade-new" onClick={props.onNewTrade} className={`${LINK} text-[color:var(--accent-text)] md:ml-auto`}>{t.newTrade}</button> : null}
        </div>
      );
      break;
  }
  const anyPriced = [...liveThem, ...liveYou].some((c) => centsOf(c, prices.cents) !== null);
  const anyCard = liveThem.length + liveYou.length > 0;
  // With no card on either side the line is the store's own (`provenance`, not "for these"): there is nothing to be unpriced.
  const store = anyCard || steady ? provenance(prices, anyCard ? anyPriced : true) : null;
  const received = state === "theirs" || state === "theirCounter";
  const wash = state === "traded" ? "bg-[color:color-mix(in_oklab,var(--success)_6%,var(--surface-inset))]" : "";
  return (
    // Both sides as one set, theirs first: a card opened from either pages through the whole trade, the +N tile's cards too.
    <CardSet cards={[...fromThem, ...fromYou]}>
    <DeckBox className={`!mt-0 md:!mt-0 ${steady ? "" : "flex grow flex-col !overflow-clip"} ${wash}`} data-testid="trade-box" data-trade-state={state}>
      <DeckBoxBand title={<PersonText text={band(state, props.status, friend)} />}
        aside={aside ? <span className="min-w-0 truncate font-mono text-[11px] font-normal text-[color:var(--fg-muted)]">{aside}</span> : undefined} />
      {steady ? (
      <div ref={sides} tabIndex={-1} data-testid="trade-sides" className="grid grid-cols-2 outline-none">
        <Side testid="trade-side-them" label={<PersonText text={t.side.them(friend)} />} cards={fromThem} was={was?.them} cents={prices.cents} steady={steady} reserveWas={reserveWas} reserveCaption={reserveCaption}
          open={listOpen === "them"} listId={listId} spoken={t.showAll.them(fromThem.length, friend)} onToggle={() => toggleList("them")} tileRef={themTile} onOverflow={setThemTiled} />
        <Side testid="trade-side-you" label={t.side.you} cards={fromYou} was={was?.you} cents={prices.cents} steady={steady} reserveWas={reserveWas} reserveCaption={reserveCaption}
          open={listOpen === "you"} listId={listId} spoken={t.showAll.you(fromYou.length)} onToggle={() => toggleList("you")} tileRef={youTile} onOverflow={setYouTiled} />
      </div>
      ) : (
        <>
          <SideTabs value={shown} onChange={showSide} idOf={(x) => `${tabsId}-${x}`} panelId={`${tabsId}-cards`} bar={tabBar} tabs={[
            { side: "them", label: <PersonText text={t.side.them(friend)} />, cards: fromThem, was: was?.them, cents: prices.cents },
            { side: "you", label: t.side.you, cards: fromYou, was: was?.you, cents: prices.cents },
          ]} />
          <div ref={panelTop}><SideCards key={shown} side={shown} id={`${tabsId}-cards`} labelledBy={`${tabsId}-${shown}`} cards={sideCards[shown]} cents={prices.cents} /></div>
        </>
      )}
      {/* Composing: the pressed side's list, then the other's, so one press shows the whole trade. */}
      {steady && listOpen ? (
        <SideList id={listId} panel={panel} cards={sideCards[listOpen]} cents={prices.cents} onClose={() => toggleList(listOpen)}
          head={listHead(listOpen)} onRemove={props.onRemove ? (id) => props.onRemove?.(listOpen, id) : undefined} onPrint={props.onPrint ? (id) => props.onPrint?.(listOpen, id) : undefined} />
      ) : null}
      {steady && restSide && sideCards[restSide].length ? (
        <SideList cards={sideCards[restSide]} cents={prices.cents}
          head={listHead(restSide)} onRemove={props.onRemove ? (id) => props.onRemove?.(restSide, id) : undefined} onPrint={props.onPrint ? (id) => props.onPrint?.(restSide, id) : undefined} />
      ) : null}
      {state === "askBack" && agreed ? (
        <p className="m-0 px-[14px] pb-[8px] text-[12.5px] leading-[1.5] text-[color:var(--fg-body)] md:px-[16px]">
          <PersonText text={t.askBackWhy(friend, shortName(agreed.name))} />
        </p>
      ) : null}
      {store || steady ? (
        // `--fg-faint`, not the board's `--fg-locked`: locked measures near 3.3:1 on the themes' grounds, and this line
        // names the store the totals are from, so it has to be read (the upgrade line's own call).
        <p data-testid="trade-store" className={`${NOTE} px-[14px] pb-[12px] text-[color:var(--fg-faint)] md:px-[16px] ${steady ? "min-h-[33px] md:min-h-[16.5px] box-content" : ""}`}>
          {store ? <CopyLines lines={store} sep=" · " /> : null}
        </p>
      ) : null}
      {/* Settled, the presses stay on the sheet's floor however long the trade is. */}
      {foot ? <DeckBoxFoot className={`${received ? "!py-[10px]" : ""} ${steady ? "" : "sticky bottom-0 z-[5] mt-auto rounded-b-[inherit] bg-[color:var(--surface-inset)]"}`}>{foot}</DeckBoxFoot> : null}
    </DeckBox>
    </CardSet>
  );
}
