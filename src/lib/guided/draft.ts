import type { GuidedCut } from "../../db/schema";

/**
 * Guided build v2, phase 2a: a run that DRAFTS the deck rather than swapping cards in a fill (plan "Guided build v2",
 * decision D3). The draft is the whole body the run wants, nonland cards and lands alike; this module decides, without the
 * database, what of it lands on the deck as the deck stands when the run finishes. `applyGuidedDraftIn` (`apply.ts`) writes it.
 *
 * THE RULE: a draft only replaces the app's own cards that nobody has touched since the run started. The run reads the deck
 * when it starts (`StartRow[]`, stored on the run), and the player can go on editing while it runs. At the finish:
 *   - A row is CUTTABLE when it was an app card (auto) at the start, still is, holds the same copies, is not locked and is not
 *     one the player kept (G5). Everything else stays: the player's own cards, cards they kept or locked during the wait, a
 *     stack they changed, and cards they added during the wait.
 *   - A cuttable row the draft does not want, or wants at another count (a basic stack), goes. One it wants at the same count
 *     stays as it is, so an unchanged card keeps its provenance.
 *   - A draft card the player removed during the wait (in the start, gone now) is held back: their removal stands.
 *   - The adds fill the room the staying rows leave, never more. Past it, the draft is trimmed from its end, nonland cards
 *     before lands (so a late hand-add costs a marginal spell, not a source of mana), a stack by copies before the whole row.
 *   - A draft shorter than the room leaves the fill's cards it does not need to replace: never a hole.
 *   - No adds, no cuts: a draft that can place nothing changes nothing (and the run is refunded, `finishGuided`).
 * Each cut is paired with an add (round robin, a re-counted stack with itself) so the guided pass's Undo (`undoFillPass` -> `cutsToRestore`) puts every cut
 * back once its adds come out: Undo these takes the deck back to the fill.
 */

/** One card of a draft: the copies wanted (a basic can stack), whether it is a land, and the run's role and one-line reason. */
/** `buy`: guided v2 drafted it as a card to buy (a new card, or a second copy of one another deck holds). Absent on older drafts. */
/** `by` names a card code added without a model's reason: `topUp`, the free spells that fill a short draft (`topUpFree`). */
export type DraftCard = { oracleId: string; quantity: number; land: boolean; role: string | null; reason: string | null; buy?: boolean; by?: "topUp" };

/** A deck row as the run saw it at its start, or as it stands at the finish. */
export type StartRow = { oracleId: string; quantity: number; auto: boolean };

/** What a draft did to the deck, stored on the run for Ready and the eval: copies added and cut, and the cards it could not place. */
export type DraftApplied = {
  added: number;
  cut: number;
  /** Draft cards left out for room (the player added cards during the wait). */
  trimmed: string[];
  /** Draft cards the player removed during the wait, not put back. */
  heldBack: string[];
};

export type DraftPlan = {
  cuts: GuidedCut[];
  adds: { oracleId: string; quantity: number }[];
  trimmed: string[];
  heldBack: string[];
};

export function planDraftApply(args: {
  start: readonly StartRow[];
  current: readonly StartRow[];
  locked: ReadonlySet<string>;
  kept: ReadonlySet<string>;
  draft: readonly DraftCard[];
  bodySize: number;
}): DraftPlan {
  const start = new Map(args.start.map((r) => [r.oracleId, r]));
  // A card drafted twice is one card: the first entry stands, as `deck_cards` keeps one row per card. A count that is not a whole
  // number of copies a deck can hold is no card at all: it would fail the integer column inside the outcome's transaction.
  const want = new Map<string, DraftCard>();
  for (const c of args.draft) if (Number.isInteger(c.quantity) && c.quantity > 0 && c.quantity <= args.bodySize && !want.has(c.oracleId)) want.set(c.oracleId, c);

  const cuttable = (row: StartRow) => {
    const s = start.get(row.oracleId);
    return !!s && s.auto && row.auto && s.quantity === row.quantity && !args.locked.has(row.oracleId) && !args.kept.has(row.oracleId);
  };
  const cutRows: StartRow[] = [];
  const staying = new Map<string, StartRow>();
  for (const row of args.current) {
    const w = want.get(row.oracleId);
    if (cuttable(row) && (!w || w.quantity !== row.quantity)) cutRows.push(row);
    else staying.set(row.oracleId, row);
  }

  const now = new Set(args.current.map((r) => r.oracleId));
  const heldBack: string[] = [];
  const candidates: DraftCard[] = [];
  for (const c of want.values()) {
    if (staying.has(c.oracleId)) continue;
    // In the start and gone now: the player took it out while the run was out.
    if (start.has(c.oracleId) && !now.has(c.oracleId)) { heldBack.push(c.oracleId); continue; }
    candidates.push(c);
  }

  const room = Math.max(0, args.bodySize - [...staying.values()].reduce((n, r) => n + r.quantity, 0));
  const picked = new Map(candidates.map((c) => [c.oracleId, c.quantity]));
  let over = [...picked.values()].reduce((n, q) => n + q, 0) - room;
  const trimmed: string[] = [];
  const trimFrom = (list: DraftCard[]) => {
    for (let i = list.length - 1; i >= 0 && over > 0; i--) {
      const id = list[i].oracleId;
      const q = picked.get(id) ?? 0;
      const take = Math.min(q, over);
      over -= take;
      if (take === q) { picked.delete(id); trimmed.push(id); } else picked.set(id, q - take);
    }
  };
  if (over > 0) trimFrom(candidates.filter((c) => !c.land));
  if (over > 0) trimFrom(candidates.filter((c) => c.land));

  const adds = candidates.filter((c) => picked.has(c.oracleId)).map((c) => ({ oracleId: c.oracleId, quantity: picked.get(c.oracleId)! }));
  if (adds.length === 0) return { cuts: [], adds: [], trimmed, heldBack };
  const added = new Set(adds.map((a) => a.oracleId));
  // A draft shorter than the room it freed leaves fill cards in place rather than holes: the cuts it does not need to make
  // room for its adds stay, the fill's last ones first. A re-counted stack is always cut, since its new count is an add.
  let short = room - adds.reduce((n, a) => n + a.quantity, 0);
  for (let i = cutRows.length - 1; i >= 0 && short > 0; i--) {
    const r = cutRows[i];
    if (added.has(r.oracleId) || r.quantity > short) continue;
    short -= r.quantity;
    cutRows.splice(i, 1);
  }
  // A stack re-placed at another count is its own add, so its Undo puts the old stack back whatever happens to the others.
  const cuts = cutRows.map((r, i): GuidedCut => ({
    addId: added.has(r.oracleId) ? r.oracleId : adds[i % adds.length].oracleId, cutId: r.oracleId, quantity: r.quantity, auto: r.auto,
  }));
  return { cuts, adds, trimmed, heldBack };
}
