"use client";

// FIND A DECK'S MAYBEBOARD PRESS (Maybeboard addendum-fits, M1 to M6): send the card to a candidate deck's Maybeboard,
// or take it back off, from a read row or the free list. One state per deck feeds both surfaces: the server's
// `FitDeck.onMaybe` (the card is on that deck's Maybeboard as last read, M5), overlaid by this visit's presses.
//
// Instant (`docs/agents/press-registry.md`, the Maybeboard's other presses): lit within the frame of the press, the
// action behind it. A refusal rolls back and its words show on the row (W3), never a toast. The Maybeboard claims no
// copy, so a press is not a copy write: it never re-reads the list or the copies line, and never holds the list's claim.
import { useCallback, useEffect, useRef, useState } from "react";

import { parkCard, unparkCard } from "../../app/decks/maybe-actions";
import { maybeCopy } from "../../lib/copy/maybe";
import type { FitDeck } from "../../lib/swaps/fits";
import { captureClientError } from "../../lib/sentry/capture-client";
import { captureEngagement } from "../../lib/analytics/posthog";

/** This visit's presses, by deck: true sent, false taken back off. Kept by the caller when it outlives the view. */
export type FitsMaybeOverlay = Record<string, boolean>;

/** Where the press was made: the refusal shows on that row alone. */
export type FitsMaybeWhere = "read" | "list";
export type FitsMaybeRefusal = { deckId: string; where: FitsMaybeWhere; message: string } | null;

/** What the caller keeps when the state must outlive the component (Find a deck's view, across a card opened over it). */
export type FitsMaybeStore = {
  overlay: FitsMaybeOverlay;
  setOverlay: (update: (o: FitsMaybeOverlay) => FitsMaybeOverlay) => void;
  refused: FitsMaybeRefusal;
  setRefused: (r: FitsMaybeRefusal) => void;
};

// One move per deck at a time: a second press lights at once (Instant) and its move runs after the first answers, so
// the two never race on the server. Kept outside the component, so a view that unmounts (a card opened over it) and
// comes back still chains onto a move that is out.
const moves = new Map<string, Promise<void>>();

export function useFitsMaybe({
  oracleId, decks, store,
}: {
  oracleId: string;
  /** The candidate decks as last read (`FitsRead.fits`, and the read's own panel): any `onMaybe` starts its press lit. */
  decks: readonly FitDeck[];
  store?: FitsMaybeStore;
}) {
  const [ownOverlay, setOwnOverlay] = useState<FitsMaybeOverlay>({});
  const [ownRefused, setOwnRefused] = useState<FitsMaybeRefusal>(null);
  const overlay = store?.overlay ?? ownOverlay;
  const setOverlay = store?.setOverlay ?? setOwnOverlay;
  const refused = store ? store.refused : ownRefused;
  const setRefused = store?.setRefused ?? setOwnRefused;

  // A newer read is the truth: once the decks' Maybeboard state as read changes, this visit's presses give way to it,
  // except a move still out. Not on the first draw: a view's restored overlay is newer than its restored read.
  const readKey = decks.map((d) => `${d.id}:${d.onMaybe === true ? 1 : 0}`).join(",");
  const firstKey = useRef(readKey);
  useEffect(() => {
    if (readKey === firstKey.current) return;
    firstKey.current = readKey;
    setOverlay((o) => Object.fromEntries(Object.entries(o).filter(([deckId]) => moves.has(`${oracleId}:${deckId}`))));
    // `setOverlay` may be rebuilt each render; the overlay gives way only when the read changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readKey, oracleId]);

  // The first read naming the deck decides: callers pass the newer read first (the list, then the read's panel).
  const base = (deckId: string) => decks.find((d) => d.id === deckId)?.onMaybe === true;
  const on = (deckId: string) => overlay[deckId] ?? base(deckId);

  const toggle = useCallback((deckId: string, sent: boolean, where: FitsMaybeWhere) => {
    const key = `${oracleId}:${deckId}`;
    const next = !sent;
    setRefused(null);
    setOverlay((o) => ({ ...o, [deckId]: next }));
    const rollBack = (message: string) => {
      setOverlay((o) => ({ ...o, [deckId]: sent }));
      setRefused({ deckId, where, message });
    };
    const run = async () => {
      try {
        const r = next ? await parkCard(deckId, oracleId, "fits") : await unparkCard(deckId, oracleId);
        if (!r.ok) rollBack(r.message);
        else captureEngagement("feature_used", { feature: "maybeboard" });
      } catch (e) {
        captureClientError("cards.fits-maybe", e);
        rollBack(maybeCopy.error.fallback);
      }
    };
    // The server call leaves at the press when nothing is pending; a second press waits for the first.
    const pending = moves.get(key);
    const chained = pending ? pending.then(run) : run();
    moves.set(key, chained);
    void chained.finally(() => { if (moves.get(key) === chained) moves.delete(key); });
    return chained;
  }, [oracleId, setOverlay, setRefused]);

  return {
    /** Whether the card is on this deck's Maybeboard, as the reader sees it now. */
    on,
    /** The press: sends the card, or takes it back off when it is on. */
    press: (deckId: string, where: FitsMaybeWhere) => toggle(deckId, on(deckId), where),
    refused,
    /** Another press on the view clears a Maybeboard refusal, as a Maybeboard press clears theirs: one line at a time. */
    clearRefused: () => { if (refused) setRefused(null); },
  };
}
