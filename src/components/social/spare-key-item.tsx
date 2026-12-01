"use client";
// The spare marks a Shopping key draws, and the page's spares context they read: the glyph, its mark, the key's item and the
// context with its hook. Pure: no action, no read, no per-user import. `spare-markers.tsx` (the provider that fills the
// context) and `friend-spares.tsx` re-export these, so every old import path keeps working.

import { createContext, useContext, type ReactNode } from "react";
import type { FriendSpare } from "../../lib/social/spares";
import type { AskStateLine } from "../../lib/social/spare-requests";
import type { TradeMarkLine } from "../../lib/social/trade-reads";
import { spareCopy } from "../../lib/copy/social";
import type { RequestsCtx } from "./friend-spares";
import type { SpareCard } from "./spare-markers";
import type { MarkKeyEntry } from "../decks/mark-key";

/**
 * An ask the asker still holds open: the stored open ask, whatever G3 derives of it at read (it still blocks the card).
 * The same states as `isOpenAskerState`, spelled out: a public page draws this file, and the public-reads guard keeps
 * `src/lib/social/` off the public surface.
 */
export const isOpen = (a: AskStateLine) => a.state === "open" || a.state === "unavailable" || a.state === "unneeded";

/** The spare glyph's mark on the row and in the key (call 4): requested while an ask is open, accepted after a yes. */
export type SpareMark = "requested" | "accepted" | null;

/** A live trade carrying this card to the reader (Shopping marks addendum, C1), as the asks route serves it. */
export type { TradeMarkLine };

/** Why the row draws its mark, for the key's words and the press's name (C2: accepted, then a trade, then an ask). */
export type MarkWhy = "accepted" | "offered" | "requested" | null;

export function markWhy(asks: readonly AskStateLine[], trades: readonly TradeMarkLine[] = []): MarkWhy {
  if (trades.some((t) => t.state === "accepted") || asks.some((a) => a.state === "yes")) return "accepted";
  if (trades.some((t) => t.state === "open")) return "offered";
  if (asks.some(isOpen)) return "requested";
  return null;
}

/** The glyph's mark: the two shipped marks, no new one (C1). A yes anywhere wins over anything still waiting (C2). */
export function cardMark(asks: readonly AskStateLine[], trades: readonly TradeMarkLine[] = []): SpareMark {
  const why = markWhy(asks, trades);
  return why === "accepted" ? "accepted" : why ? "requested" : null;
}

/**
 * The two-people glyph with its mark (`.sg`, `.sg.asked`, `.sg.yes`): fact ink plain, an accent dot at its top right
 * once requested, success ink with a ticked dot at its foot once accepted. The dot's ring is the row's own ground, and
 * the tick is drawn in the ground's ink (`--bg`, the board's fixed dark ink in the dark theme) rather than a hex.
 */
export function MarkedSpareGlyph({ mark, size, testId }: { mark: SpareMark; size: number; testId?: string }) {
  return (
    <span
      data-testid={testId}
      data-mark={mark ?? "spare"}
      className={`relative inline-flex ${mark === "accepted" ? "text-[color:var(--success)]" : "text-[color:var(--fact)]"}`}
    >
      <SpareGlyph size={size} />
      {mark === "requested" ? (
        <span
          aria-hidden="true"
          className="absolute right-[-3px] top-[-2px] size-[7px] rounded-full bg-[color:var(--accent)] shadow-[0_0_0_1.5px_var(--row-bg,var(--bg))]"
        />
      ) : null}
      {mark === "accepted" ? (
        <>
          <span
            aria-hidden="true"
            className="absolute bottom-[-1px] right-[-4px] size-[8px] rounded-full bg-[color:var(--success)] shadow-[0_0_0_1.5px_var(--row-bg,var(--bg))]"
          />
          <span
            aria-hidden="true"
            className="absolute bottom-[2px] right-[-1.5px] z-[1] h-[2px] w-[3.5px] -rotate-45 [border-bottom:1.3px_solid_var(--bg)] [border-left:1.3px_solid_var(--bg)]"
          />
        </>
      ) : null}
    </span>
  );
}

/** The two-people glyph the spare marker and count chip draw (R3 `.spm`, `.sp2`). */
export function SpareGlyph({ size, stroke = 1.8 }: { size: number; stroke?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round">
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
      <circle cx="16.5" cy="9.5" r="2.6" />
      <path d="M15.5 14.2c2.6-.3 4.6 1.3 5.1 4.3" />
    </svg>
  );
}

/** The count chip (`.sp2`): the glyph and a figure in fact ink on a fact tint. Friend rows on the modal and /friends draw it. */
export function SpareChip({ gap = 6, children }: { gap?: 4 | 6; children: ReactNode }) {
  return (
    <span className={`inline-flex h-[22px] flex-none items-center ${gap === 4 ? "gap-[4px]" : "gap-[6px]"} rounded-[4px] px-[7px] font-mono text-[11.5px] text-[color:var(--fact)] bg-[color-mix(in_oklab,var(--fact)_14%,transparent)]`}>
      <SpareGlyph size={13} />
      {children}
    </span>
  );
}

export type Ctx = {
  /** The cards with a spare, and their friends: the cards on the list NOW only. */
  byCard: ReadonlyMap<string, FriendSpare[]>;
  /** Every card's spares read this visit, a card that left the list included (the cart keeps a line bought this
   *  visit as a held slot, and By friend draws it under the friends it sat under). */
  seen: ReadonlyMap<string, FriendSpare[]>;
  /** The card whose spares-only modal is open (outside a deck page: the cart), or null. */
  opened: SpareCard | null;
  open: (card: SpareCard) => void;
  close: () => void;
  newestAsOf: Date | null;
  requests: RequestsCtx | null;
  /** The cards whose spares read has landed this visit: a card here with no row has no spare now, unless it is in `failed`. */
  loaded: ReadonlySet<string>;
  /** The landed cards whose newest read failed: their spares are not known, so nothing may say they have none. */
  failed: ReadonlySet<string>;
  /** Read every asked card's spares again (the cart's Try again, v2 addendum R2 B2): the failed cards are reading again
   *  until it lands. */
  retry: () => void;
};

export const SparesContext = createContext<Ctx | null>(null);

/** Null outside the provider: the switch is off, and no row reserves the column. */
export function usePageSpares(): Ctx | null {
  return useContext(SparesContext);
}

/**
 * The key's item, drawn only while a spare is (S2: none in S1): among `among` when given, the cards a view draws. Then
 * `requested` and `accepted`, each only while a row draws that mark (E1: after the spare item, in the shipped order).
 */
export function SpareKeyItem({ className, among, reading = false }: {
  className: string;
  among?: ReadonlySet<string>;
  /** The all-decks cart while friends' spares are read: the plain item draws before any spare has landed. */
  reading?: boolean;
}) {
  const ctx = usePageSpares();
  if (!ctx) return null;
  const drawn = [...ctx.byCard.keys()].filter((id) => !among || among.has(id));
  if (drawn.length === 0 && !reading) return null;
  const marks = new Set(ctx.requests ? drawn.map((id) => cardMark(ctx.requests!.asksFor(id), ctx.requests!.tradesFor?.(id))) : []);
  return (
    <>
      <span className={className} data-testid="spare-key">
        <span className="flex w-[18px] justify-center">
          <MarkedSpareGlyph mark={null} size={16} />
        </span>
        {spareCopy.key}
      </span>
      {marks.has("requested") ? (
        <span className={className} data-testid="spare-key-requested">
          <span className="flex w-[18px] justify-center">
            <MarkedSpareGlyph mark="requested" size={16} />
          </span>
          {spareCopy.request.keyRequested}
        </span>
      ) : null}
      {marks.has("accepted") ? (
        <span className={className} data-testid="spare-key-accepted">
          <span className="flex w-[18px] justify-center">
            <MarkedSpareGlyph mark="accepted" size={16} />
          </span>
          {spareCopy.request.keyAccepted}
        </span>
      ) : null}
    </>
  );
}

/**
 * The same three items as `MarkKey` entries (keys addendum K1, K7): the spare glyph while a drawn card has a spare (or
 * while spares are read), then `requested` and `accepted`, each while a card draws it.
 */
export function useSpareKeyEntries({ among, reading = false, trades = true }: {
  among?: ReadonlySet<string>;
  reading?: boolean;
  /** False where the rows draw asks alone (the Wishlist press): the key then counts no trade, so it names only marks a row draws. */
  trades?: boolean;
}): MarkKeyEntry[] {
  const ctx = usePageSpares();
  if (!ctx) return [];
  const drawn = [...ctx.byCard.keys()].filter((id) => !among || among.has(id));
  if (drawn.length === 0 && !reading) return [];
  const whys = new Set(ctx.requests ? drawn.map((id) => markWhy(ctx.requests!.asksFor(id), trades ? ctx.requests!.tradesFor?.(id) : undefined)) : []);
  const sample = (mark: SpareMark) => (
    <span className="flex w-[18px] justify-center"><MarkedSpareGlyph mark={mark} size={16} /></span>
  );
  const entries: MarkKeyEntry[] = [{ id: "spare", testId: "spare-key", sample: sample(null), word: spareCopy.key }];
  // C3 (R2): one dot item, whether the row waits on an ask or a trade.
  if (whys.has("requested") || whys.has("offered")) entries.push({ id: "spare-requested", testId: "spare-key-requested", sample: sample("requested"), word: spareCopy.request.keyRequested });
  if (whys.has("accepted")) entries.push({ id: "spare-accepted", testId: "spare-key-accepted", sample: sample("accepted"), word: spareCopy.request.keyAccepted });
  return entries;
}

/** The wishlist bookmark: the Spares tab's Wanted row, its key and Wishlist chip, and the Friends list's you want chip. */
export function WishGlyph({ size }: { size: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" className="shrink-0">
      <path d="M6.5 3.5h11v17l-5.5-4-5.5 4z" />
    </svg>
  );
}

/** Friend trades: SpareChip's twin for the other direction, a friend's spares the reader wants, in accent on an accent tint. */
export function WantChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-[22px] flex-none items-center gap-[4px] rounded-[4px] px-[7px] font-mono text-[11.5px] text-[color:var(--accent-text)] bg-[color-mix(in_oklab,var(--accent)_14%,transparent)]">
      <WishGlyph size={11} />
      {children}
    </span>
  );
}
