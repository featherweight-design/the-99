"use client";
// The Maybeboard's cards, read on the server and handed to the box several layers down (the way `DeckTokensProvider`
// hands the tokens), plus the box's presses. A page that is not the reader's deck passes nothing, and the box draws
// nothing.
//
// No Maybeboard move leaves a toast (play test 2026-12-04); each answers where it happened:
// - the box's ⋮ Add to deck and Remove from Maybeboard leave a spent slot in the card's place, the deck list's own in-place undo, and they are
//   optimistic: the slot is drawn at the press, the action runs behind it, and a refusal takes the slot back and says why;
// - a deck card's ⋮ Send leaves the deck list's own spent slot ("on the Maybeboard"), and a refusal is the line under the
//   row that came back (`outRefusal`);
// - the search cell, card details and a Tuning line show their state in place, and a second press is their undo. They are
//   optimistic too: `holds` answers the ANTICIPATED state from the press (`anticipated`), the action runs behind it, and a
//   refusal takes it back and says why. No press waits on another card's, and no press dims: a light action shows success.
// The server actions revalidate the deck, so the cards arrive again as props: the only state kept here is the slots, the
// anticipated states and the refusal line.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { maybeCopy } from "../../lib/copy/maybe";
import type { MaybeCard } from "../../lib/decks/maybe-read";
import { captureClientError } from "../../lib/sentry/capture-client";
import { parkCard, parkCards, promoteMaybeCard, sendCardOut, undoMaybeMove, unparkCard, unparkCards, type MaybeActionResult } from "../../app/decks/maybe-actions";
import { DeckRefusalToast } from "./token-refusal-toast";
import { DeckMaybeCtx, type MaybeSpent, type SentAll } from "./deck-maybe-handle";
import { captureEngagement } from "../../lib/analytics/posthog";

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

  // A deck row's refused ⋮ Send, by card: the row draws it as the line under itself once it is back (`out`, below).
  const [outRefusals, setOutRefusals] = useState<ReadonlyMap<string, string>>(() => new Map());
  // The line answers the press that was refused: the card's next press anywhere settles it.
  const clearOutRefusal = useCallback((oracleId: string) => {
    setOutRefusals((m) => {
      if (!m.has(oracleId)) return m;
      const n = new Map(m);
      n.delete(oracleId);
      return n;
    });
  }, []);

  // One server action, with its refusal said. Null is a refusal or a lost answer; nothing moved.
  // `quiet`: the caller draws the refusal itself (a deck row's spent slot, under its Undo), so no toast.
  // `onRefuse` hands a quiet refusal's words to the caller that draws them.
  const run = useCallback(async (
    move: () => Promise<MaybeActionResult>, where: string, quiet = false, onRefuse?: (message: string) => void,
  ): Promise<Move | null> => {
    const refuse = (message: string) => {
      if (quiet) onRefuse?.(message);
      else setRefusal({ key: Date.now(), message });
      return null;
    };
    try {
      const r = await move();
      if (r.ok) captureEngagement("feature_used", { feature: "maybeboard" });
      return r.ok ? r : refuse(r.message);
    } catch (e) {
      captureClientError(where, e);
      return refuse(c.error.fallback);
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
  // `ids` move together: one action, and one refusal for them all. `settled` hears how it went, and takes a refusal's words from the page's toast.
  const pressAll = useCallback((ids: readonly string[], to: boolean, move: () => Promise<MaybeActionResult>, settled?: (result: SentAll) => void) => {
    const lane = lanes.current;
    for (const id of ids) {
      // A press from elsewhere (search cell, details, Tuning) answers for this card now: a stale slot would draw it as spent.
      moves.current.delete(id);
      clearSlot(id);
      clearOutRefusal(id);
      clearTimeout(timers.current.get(id));
    }
    setAnticipated((m) => new Map([...m, ...ids.map((id) => [id, { to, from: heldNow(id) }] as const)]));
    const next: Promise<unknown> = Promise.all(ids.map((id) => lane.get(id))).then(async () => {
      const r = await run(move, "maybe.move", settled !== undefined, (message) => settled?.({ ok: false, message }));
      if (r) settled?.({ ok: true, ids: r.sent ?? ids });
      for (const id of ids) {
        if (!r) forget(id);
        // Answered but the deck never showed it: do not leave a state the page does not hold.
        else {
          clearTimeout(timers.current.get(id));
          timers.current.set(id, setTimeout(() => forget(id), 10_000));
        }
      }
    }).finally(() => {
      for (const id of ids) if (lane.get(id) === next) lane.delete(id);
    });
    for (const id of ids) lane.set(id, next);
  }, [run, clearSlot, clearOutRefusal, forget, heldNow]);
  const press = useCallback((card: Named, to: boolean, move: () => Promise<MaybeActionResult>) => pressAll([card.oracleId], to, move), [pressAll]);

  // The box's two presses: the slot first, then the action behind it. A refusal takes the slot back.
  const spend = useCallback((card: MaybeCard, kind: MaybeSpent["kind"], move: () => Promise<MaybeActionResult>) => {
    clearOutRefusal(card.oracleId);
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
  }, [cards, run, clearSlot, clearOutRefusal]);

  const undo = useCallback(async (oracleId: string, quiet = false, op?: string, onRefuse?: (message: string) => void) => {
    const done = await moves.current.get(oracleId);
    // The deck slot's Undo reverses its own send only: a later box press on the card has replaced the move, and replaying
    // that one would put the card somewhere the slot never said.
    if (done && op !== undefined && done.undo?.op !== op) return false;
    // A refusal already took the slot back. A move with no token had nothing to reverse (the card was not on the box):
    // the slot clears and the box shows whatever the deck now holds.
    if (!done) return false;
    if (!done.undo) {
      moves.current.delete(oracleId);
      clearSlot(oracleId);
      return true;
    }
    const token = done.undo;
    const r = await run(() => undoMaybeMove(deckId, token), "maybe.undo", quiet, onRefuse);
    if (!r) return false;
    moves.current.delete(oracleId);
    // The reversed move's anticipated state is spent too: `holds` reads the deck again.
    clearTimeout(timers.current.get(oracleId));
    forget(oracleId);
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
  }, [deckId, run, clearSlot, forget]);

  const add = useCallback((card: MaybeCard) => spend(card, "added", () => promoteMaybeCard(deckId, card.oracleId)), [spend, deckId]);
  const remove = useCallback((card: MaybeCard) => spend(card, "removed", () => unparkCard(deckId, card.oracleId)), [spend, deckId]);
  const unpark = useCallback((card: Named) => press(card, false, () => unparkCard(deckId, card.oracleId)), [press, deckId]);
  const restore = useCallback((card: Named) => press(card, false, () => promoteMaybeCard(deckId, card.oracleId)), [press, deckId]);
  const park = useCallback(
    (card: Named, source: "search" | "details") => press(card, true, () => parkCard(deckId, card.oracleId, source)),
    [press, deckId],
  );
  // A deck card's ⋮ Send to Maybeboard (addendum-move N3, N8). The row's own spent slot is the answer, so this hands the
  // row a starter for the send whose promise is the answer, and keeps the move so the slot's Undo reverses the whole of
  // it (out of the box, back in the 99). A refusal is not toasted: the row comes back and draws it as the line under itself (W3), read from
  // `outRefusal`, which outlives the row's unmount for the length of the send.
  const out = useCallback((card: Named, source: "list"): (() => Promise<boolean>) => {
    const id = card.oracleId;
    // As `press`: this card's newest move answers for it, so no stale box slot (an earlier Add's "added · Undo") stays drawn.
    moves.current.delete(id);
    clearSlot(id);
    clearTimeout(timers.current.get(id));
    clearOutRefusal(id);
    setAnticipated((m) => new Map(m).set(id, { to: true, from: heldNow(id) }));
    const refuse = (message: string) => {
      forget(id);
      setOutRefusals((m) => new Map(m).set(id, message));
      return null;
    };
    // The box's state lands now; the server call starts when the row calls the starter, inside its own transition, so
    // the row's optimistic removal holds until the revalidated deck arrives.
    return () => {
      const p: Promise<Move | null> = sendCardOut(deckId, id, source).then(
        (r) => {
          if (!r.ok) return refuse(r.message);
          captureEngagement("feature_used", { feature: "maybeboard" });
          // Answered: the anticipated state goes once the deck shows it, or after the same fallback `press` uses.
          clearTimeout(timers.current.get(id));
          timers.current.set(id, setTimeout(() => forget(id), 10_000));
          return r;
        },
        (e: unknown) => {
          captureClientError("maybe.move", e);
          return refuse(c.error.fallback);
        },
      );
      moves.current.set(id, p);
      return p.then((r) => r !== null);
    };
  }, [forget, heldNow, clearSlot, clearOutRefusal, deckId]);
  const outRefusal = useCallback((oracleId: string) => outRefusals.get(oracleId) ?? null, [outRefusals]);
  const send = useCallback(
    (card: Named, side: "add" | "cut") =>
      press(card, true, () => (side === "add" ? parkCard(deckId, card.oracleId, "suggested") : sendCardOut(deckId, card.oracleId, "suggested"))),
    [press, deckId],
  );
  const sendAll = useCallback(
    (ids: readonly string[], to: boolean, settled: (result: SentAll) => void) =>
      // The lib's words for a move that did not go through name one card.
      pressAll(ids, to, () => (to ? parkCards(deckId, [...ids], "suggested") : unparkCards(deckId, [...ids])), (r) => settled(!r.ok && r.message === c.error.fallback ? { ok: false, message: c.error.fallbackMany } : r)),
    [pressAll, deckId],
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
    () => ({ deckId, cards, spent, add, remove, unpark, restore, undo, park, out, outRefusal, clearOutRefusal, send, sendAll, holds }),
    [deckId, cards, spent, add, remove, unpark, restore, undo, park, out, outRefusal, clearOutRefusal, send, sendAll, holds],
  );
  return (
    <DeckMaybeCtx.Provider value={value}>
      {children}
      {refusal ? <DeckRefusalToast key={refusal.key} kind="maybe-refused" title={refusal.message} onDone={() => setRefusal(null)} /> : null}
    </DeckMaybeCtx.Provider>
  );
}
