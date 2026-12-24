/**
 * What the trade surfaces keep for the session (`session-reads.ts`): a trade as its sheet last drew it, a friend's spares
 * as the picker last read them, and what a confirm would write. Each is drawn at the press and read again behind it.
 */
import { dropReads } from "../session/session-reads";
import type { TradeListRow, TradeView } from "./trade-reads";
import type { RowState, SheetState } from "./trade-rules";

export const tradeKey = (tradeId: string) => `trade:${tradeId}`;
export const tradeSheetKey = (friendPublicId: string) => `trade-sheet:${friendPublicId}`;
export const confirmKey = (tradeId: string) => `trade-confirm:${tradeId}`;

/** A write moved `tradeId`: its view, its confirm, and every friend's spares and caps (an offer holds spares) are read afresh. */
export function dropTrade(tradeId: string): void {
  dropReads(tradeKey(tradeId));
  dropReads(confirmKey(tradeId));
  dropReads("trade-sheet:");
}

/** An ask or an offer was sent, answered or cleared: Home's kept answers, and every friend's spares it can hold, are read afresh. */
export function dropAsks(): void {
  dropReads("answer:");
  dropReads("trade-sheet:");
}

const SHEET_OF: Record<RowState, readonly SheetState[]> = {
  offer: ["theirs"], offered: ["yours"], countered: ["theirCounter"], look: ["look", "lookYours"],
  accepted: ["accepted"], themMarked: ["themMarked"], youMarked: ["youMarked"], traded: ["traded"],
  declined: ["ended"], withdrawn: ["ended"], rescinded: ["ended"], expired: ["ended"],
};

const sameNames = (names: readonly string[], cards: readonly { name: string }[]) =>
  names.length === cards.length && [...names].sort().join("\n") === cards.map((c) => c.name).sort().join("\n");

/**
 * Whether a kept view is still the trade its row says it is: the same state, the same cards. The row is the newer read, so
 * a friend's counter that arrived since is never answered by drawing the offer it replaced, even for a moment.
 */
export function keptStands(view: TradeView, row: TradeListRow): boolean {
  return SHEET_OF[row.row.state].includes(view.state) && view.confirmed === row.confirmed
    && sameNames(row.theirs, view.cards.theirs) && sameNames(row.yours, view.cards.yours);
}
