"use client";
// The Maybeboard's cards, read on the server and handed to the box several layers down (the way `DeckTokensProvider`
// hands the tokens), plus the box's presses. A page that is not the reader's deck passes nothing, and the box draws
// nothing.
//
// No Maybeboard move leaves a toast (play test 2026-12-04); each answers where it happened:
// - the box's ✕ and Add to deck leave a spent slot in the card's place, the deck list's own in-place undo, and they are
//   optimistic: the slot is drawn at the press, the action runs behind it, and a refusal takes the slot back and says why;
// - the search cell, card details and a Tuning line show their state in place, and a second press is their undo. They are
//   optimistic too: `holds` answers the ANTICIPATED state from the press (`anticipated`), the action runs behind it, and a
//   refusal takes it back and says why. No press waits on another card's, and no press dims: a light action shows success.
// The server actions revalidate the deck, so the cards arrive again as props: the only state kept here is the slots, the
// anticipated states and the refusal line.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  const [refusal, setRefusal] = useState<{ key: number; message: string } | null>(null);
  // The box's spent slots, keyed by card: drawn at the press, kept in the card's place after the revalidate drops it from
  // `cards`, and cleared by Undo or by the next visit, as the deck list's spent slots are.
  const [spent, setSpent] = useState<ReadonlyMap<string, MaybeSpent>>(() => new Map());
  // Each slot's move, so an Undo pressed before the action answers waits for the move's own undo token.
  const moves = useRef(new Map<string, Promise<Move | null>>());
  // The state a press anticipates, by card, with the state the deck held at the press: `holds` reads `to` while the deck still
  // says `from`, and the deck's own answer once `cards` has changed (or the press was refused, or four seconds passed).
  const [anticipated, setAnticipated] = useState<ReadonlyMap<string, { to: boolean; from: boolean }>>(() => new Map());
  // Presses on one card run in order, so a quick second press cannot overtake the first; other cards never wait.
  const lanes = useRef(new Map<string, Promise<unknown>>());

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

  // The fallback that drops an answered press's anticipated state; a newer press on the card cancels the older one's.
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const forget = useCallback((oracleId: string) => {
    setAnticipated((m) => {
      if (!m.has(oracleId)) return m;
      const n = new Map(m);
      n.delete(oracleId);
      return n;
    });
  }, []);

  // A press with no slot: `holds` flips to `to` at once, the action runs behind it, a refusal flips it back.
  const heldRef = useRef<(oracleId: string) => boolean>(() => false);
  const heldNow = useCallback((oracleId: string) => heldRef.current(oracleId), []);
  const press = useCallback((card: Named, to: boolean, move: () => Promise<MaybeActionResult>) => {
    // A press from elsewhere (search cell, details, Tuning) answers for this card now: a stale slot would draw it as spent.
    moves.current.delete(card.oracleId);
    clearSlot(card.oracleId);
    clearTimeout(timers.current.get(card.oracleId));
    setAnticipated((m) => new Map(m).set(card.oracleId, { to, from: heldNow(card.oracleId) }));
    const lane = lanes.current;
    const prior = lane.get(card.oracleId) ?? Promise.resolve();
    const next: Promise<unknown> = prior.then(async () => {
      const r = await run(move, "maybe.move");
      if (!r) forget(card.oracleId);
      // Answered but the deck never showed it: do not leave a state the page does not hold.
      else {
        clearTimeout(timers.current.get(card.oracleId));
        timers.current.set(card.oracleId, setTimeout(() => forget(card.oracleId), 10_000));
      }
    }).finally(() => {
      if (lane.get(card.oracleId) === next) lane.delete(card.oracleId);
    });
    lane.set(card.oracleId, next);
  }, [run, clearSlot, forget, heldNow]);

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
    // The card is drawn back in this slot at once; the slot goes only when `cards` holds the card again (`held` and the box read it as the card),
    // so the grid never has a frame with neither the slot nor the card.
    setSpent((m) => {
      const sp = m.get(oracleId);
      return sp ? new Map(m).set(oracleId, { ...sp, restored: true }) : m;
    });
    // Normally `cards` brings the card back within a render; if it never does (another tab removed it), the slot goes rather than draw a ghost.
    setTimeout(() => setSpent((m) => {
      if (!m.get(oracleId)?.restored) return m;
      const n = new Map(m);
      n.delete(oracleId);
      return n;
    }), 4000);
    return true;
  }, [deckId, run, clearSlot]);

  const add = useCallback((card: MaybeCard) => spend(card, "added", () => promoteMaybeCard(deckId, card.oracleId)), [spend, deckId]);
  const remove = useCallback((card: MaybeCard) => spend(card, "removed", () => unparkCard(deckId, card.oracleId)), [spend, deckId]);
  const unpark = useCallback((card: Named) => press(card, false, () => unparkCard(deckId, card.oracleId)), [press, deckId]);
  const restore = useCallback((card: Named) => press(card, false, () => promoteMaybeCard(deckId, card.oracleId)), [press, deckId]);
  const park = useCallback(
    (card: Named, source: "search" | "details" | "list") => press(card, true, () => parkCard(deckId, card.oracleId, source)),
    [press, deckId],
  );
  // A deck card's ⋮ Send to Maybeboard: the row's own spent slot is the answer, so this hands the row the answer to
  // await, and keeps the move so the slot's Undo reverses the whole of it (out of the box, back in the 99).
  const out = useCallback((card: Named, source: "list") => {
    moves.current.delete(card.oracleId);
    setAnticipated((m) => new Map(m).set(card.oracleId, { to: true, from: heldNow(card.oracleId) }));
    const p = run(() => sendCardOut(deckId, card.oracleId, source), "maybe.move").then((r) => {
      if (!r) forget(card.oracleId);
      return r;
    });
    moves.current.set(card.oracleId, p);
    return p.then((r) => r !== null);
  }, [run, forget, heldNow, deckId]);
  const send = useCallback(
    (card: Named, side: "add" | "cut") =>
      press(card, true, () => (side === "add" ? parkCard(deckId, card.oracleId, "suggested") : sendCardOut(deckId, card.oracleId, "suggested"))),
    [press, deckId],
  );
  const held = useMemo(() => new Set(cards.map((x) => x.oracleId).filter((id) => !spent.get(id) || spent.get(id)?.restored)), [cards, spent]);
  useEffect(() => {
    heldRef.current = (id) => held.has(id);
  }, [held]);
  const holds = useCallback((oracleId: string) => {
    const a = anticipated.get(oracleId);
    return a && held.has(oracleId) === a.from ? a.to : held.has(oracleId);
  }, [anticipated, held]);
  const value = useMemo(
    () => ({ deckId, cards, spent, add, remove, unpark, restore, undo, park, out, send, holds }),
    [deckId, cards, spent, add, remove, unpark, restore, undo, park, out, send, holds],
  );
  return (
    <DeckMaybeCtx.Provider value={value}>
      {children}
      {refusal ? <DeckRefusalToast key={refusal.key} kind="maybe-refused" title={refusal.message} onDone={() => setRefusal(null)} /> : null}
    </DeckMaybeCtx.Provider>
  );
}
