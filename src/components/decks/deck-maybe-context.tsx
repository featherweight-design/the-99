"use client";
// The Maybeboard's cards, read on the server and handed to the box several layers down (the way `DeckTokensProvider`
// hands the tokens), plus the box's presses. A page that is not the reader's deck passes nothing, and the box draws
// nothing.
//
// No Maybeboard move leaves a toast (play test 2026-12-04); each answers where it happened:
// - the box's ✕ and Add to deck leave a spent slot in the card's place, the deck list's own in-place undo, and they are
//   optimistic: the slot is drawn at the press, the action runs behind it, and a refusal takes the slot back and says why;
// - the search cell, card details and a Tuning line show their state in place, and a second press is their undo.
// The server actions revalidate the deck, so the cards arrive again as props: the only state kept here is the slots, the
// row whose press is in flight and the refusal line.

import { useCallback, useMemo, useRef, useState } from "react";
import { maybeCopy } from "../../lib/copy/maybe";
import type { MaybeCard } from "../../lib/decks/maybe-read";
import { captureClientError } from "../../lib/sentry/capture-client";
import { parkCard, promoteMaybeCard, sendCardOut, undoMaybeMove, unparkCard, type MaybeActionResult } from "../../app/decks/maybe-actions";
import { DeckRefusalToast } from "./token-refusal-toast";
import { DeckMaybeCtx, type MaybeSpent } from "./deck-maybe-handle";

type Move = Extract<MaybeActionResult, { ok: true }>;
type Named = { oracleId: string; name: string };

const c = maybeCopy;

/** A failed or absent box read (`cards` null) draws the page bare: no box, and `MaybeBox` finds no context. */
export function DeckMaybeProvider({ deckId, cards, children }: { deckId: string; cards: readonly MaybeCard[] | null; children: React.ReactNode }) {
  if (!cards) return <>{children}</>;
  return <MaybeScope deckId={deckId} cards={cards}>{children}</MaybeScope>;
}

function MaybeScope({ deckId, cards, children }: { deckId: string; cards: readonly MaybeCard[]; children: React.ReactNode }) {
  const [pressing, setPressing] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<{ key: number; message: string } | null>(null);
  // The box's spent slots, keyed by card: drawn at the press, kept in the card's place after the revalidate drops it from
  // `cards`, and cleared by Undo or by the next visit, as the deck list's spent slots are.
  const [spent, setSpent] = useState<ReadonlyMap<string, MaybeSpent>>(() => new Map());
  // Each slot's move, so an Undo pressed before the action answers waits for the move's own undo token.
  const moves = useRef(new Map<string, Promise<Move | null>>());
  // A press with no slot is one at a time per deck: the ref answers before the state has rendered.
  const busy = useRef(false);

  const clearSlot = useCallback((oracleId: string) => {
    setSpent((m) => {
      if (!m.has(oracleId)) return m;
      const n = new Map(m);
      n.delete(oracleId);
      return n;
    });
  }, []);

  // One server action, with its refusal said. Null is a refusal or a lost answer; nothing moved.
  const run = useCallback(async (move: () => Promise<MaybeActionResult>, where: string): Promise<Move | null> => {
    setRefusal(null);
    try {
      const r = await move();
      if (!r.ok) {
        setRefusal({ key: Date.now(), message: r.message });
        return null;
      }
      return r;
    } catch (e) {
      captureClientError(where, e);
      setRefusal({ key: Date.now(), message: c.error.fallback });
      return null;
    }
  }, []);

  const press = useCallback(async (card: Named, move: () => Promise<MaybeActionResult>) => {
    if (busy.current) return;
    busy.current = true;
    setPressing(card.oracleId);
    // A press from elsewhere (search cell, details, Tuning) answers for this card now: a stale slot would draw it as spent.
    moves.current.delete(card.oracleId);
    clearSlot(card.oracleId);
    try {
      await run(move, "maybe.move");
    } finally {
      busy.current = false;
      setPressing(null);
    }
  }, [run, clearSlot]);

  // The box's two presses: the slot first, then the action behind it. A refusal takes the slot back.
  const spend = useCallback((card: MaybeCard, kind: MaybeSpent["kind"], move: () => Promise<MaybeActionResult>) => {
    setSpent((m) => {
      // Where the card sits in the drawn list: slots whose cards the revalidate already dropped still take a place.
      let at = Math.max(cards.findIndex((x) => x.oracleId === card.oracleId), 0);
      const gone = [...m.values()].filter((x) => !cards.some((y) => y.oracleId === x.card.oracleId)).sort((a, b) => a.at - b.at);
      for (const x of gone) if (x.at <= at) at++;
      return new Map(m).set(card.oracleId, { kind, card, at });
    });
    const p = run(move, "maybe.move").then((r) => {
      if (!r) clearSlot(card.oracleId);
      return r;
    });
    moves.current.set(card.oracleId, p);
  }, [cards, run, clearSlot]);

  const undo = useCallback(async (oracleId: string) => {
    const done = await moves.current.get(oracleId);
    // A refusal already took the slot back. A move with no token had nothing to reverse (the card was not on the box):
    // the slot clears and the box shows whatever the deck now holds.
    if (!done) return false;
    if (!done.undo) {
      moves.current.delete(oracleId);
      clearSlot(oracleId);
      return true;
    }
    const token = done.undo;
    const r = await run(() => undoMaybeMove(deckId, token), "maybe.undo");
    if (!r) return false;
    moves.current.delete(oracleId);
    clearSlot(oracleId);
    return true;
  }, [deckId, run, clearSlot]);

  const add = useCallback((card: MaybeCard) => spend(card, "added", () => promoteMaybeCard(deckId, card.oracleId)), [spend, deckId]);
  const remove = useCallback((card: MaybeCard) => spend(card, "removed", () => unparkCard(deckId, card.oracleId)), [spend, deckId]);
  const unpark = useCallback((card: Named) => void press(card, () => unparkCard(deckId, card.oracleId)), [press, deckId]);
  const restore = useCallback((card: Named) => void press(card, () => promoteMaybeCard(deckId, card.oracleId)), [press, deckId]);
  const park = useCallback(
    (card: Named, source: "search" | "details") => void press(card, () => parkCard(deckId, card.oracleId, source)),
    [press, deckId],
  );
  const send = useCallback(
    (card: Named, side: "add" | "cut") =>
      void press(card, () => (side === "add" ? parkCard(deckId, card.oracleId, "suggested") : sendCardOut(deckId, card.oracleId, "suggested"))),
    [press, deckId],
  );
  const held = useMemo(() => new Set(cards.map((x) => x.oracleId).filter((id) => !spent.has(id))), [cards, spent]);
  const holds = useCallback((oracleId: string) => held.has(oracleId), [held]);
  const value = useMemo(
    () => ({ deckId, cards, spent, pressing, add, remove, unpark, restore, undo, park, send, holds }),
    [deckId, cards, spent, pressing, add, remove, unpark, restore, undo, park, send, holds],
  );
  return (
    <DeckMaybeCtx.Provider value={value}>
      {children}
      {refusal ? <DeckRefusalToast key={refusal.key} kind="maybe-refused" title={refusal.message} onDone={() => setRefusal(null)} /> : null}
    </DeckMaybeCtx.Provider>
  );
}
