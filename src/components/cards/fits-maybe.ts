"use client";

// FIND A DECK'S MAYBEBOARD PRESS (Maybeboard addendum-fits, M1 to M6): send the card to a candidate deck's Maybeboard,
// or take it back off, from a read row or the free list. One state per deck feeds both surfaces: the server's
// `FitDeck.onMaybe` (the card is on that deck's Maybeboard as last read, M5), overlaid by this visit's presses.
//
// Instant (`docs/agents/press-registry.md`, the Maybeboard's other presses): lit within the frame of the press, the
// action behind it. A refusal rolls back and its words show on the row (W3), never a toast. The Maybeboard claims no
// copy, so a press is not a copy write: it never re-reads the list or the copies line, and never holds the list's claim.
import { useCallback, useRef, useState } from "react";

import { parkCard, unparkCard } from "../../app/decks/maybe-actions";
import { maybeCopy } from "../../lib/copy/maybe";
import type { FitDeck } from "../../lib/swaps/fits";
import { captureClientError } from "../../lib/sentry/capture-client";

/** This visit's presses, by deck: true sent, false taken back off. Kept by the caller when it outlives the view. */
export type FitsMaybeOverlay = Record<string, boolean>;

/** Where the press was made: the refusal shows on that row alone. */
export type FitsMaybeWhere = "read" | "list";
export type FitsMaybeRefusal = { deckId: string; where: FitsMaybeWhere; message: string } | null;

export function useFitsMaybe({
  oracleId, decks, overlay: kept, setOverlay: keep,
}: {
  oracleId: string;
  /** The candidate decks as last read (`FitsRead.fits`): each one's `onMaybe` is where its press starts. */
  decks: readonly FitDeck[];
  /** The overlay, when the caller keeps it (Find a deck's view keeps it across a card opened over it). */
  overlay?: FitsMaybeOverlay;
  setOverlay?: (update: (o: FitsMaybeOverlay) => FitsMaybeOverlay) => void;
}) {
  const [ownOverlay, setOwnOverlay] = useState<FitsMaybeOverlay>({});
  const overlay = kept ?? ownOverlay;
  const setOverlay = keep ?? setOwnOverlay;
  const [refused, setRefused] = useState<FitsMaybeRefusal>(null);
  // One move per deck at a time: a second press on a deck waits for the first to answer, so the two never race.
  const moving = useRef(new Set<string>());

  const base = (deckId: string) => decks.some((d) => d.id === deckId && d.onMaybe === true);
  const on = (deckId: string) => overlay[deckId] ?? base(deckId);

  const toggle = useCallback(async (deckId: string, sent: boolean, where: FitsMaybeWhere) => {
    if (moving.current.has(deckId)) return;
    moving.current.add(deckId);
    const next = !sent;
    setRefused(null);
    setOverlay((o) => ({ ...o, [deckId]: next }));
    const rollBack = (message: string) => {
      setOverlay((o) => ({ ...o, [deckId]: sent }));
      setRefused({ deckId, where, message });
    };
    try {
      const r = next ? await parkCard(deckId, oracleId, "fits") : await unparkCard(deckId, oracleId);
      if (!r.ok) rollBack(r.message);
    } catch (e) {
      captureClientError("cards.fits-maybe", e);
      rollBack(maybeCopy.error.fallback);
    } finally {
      moving.current.delete(deckId);
    }
  }, [oracleId, setOverlay]);

  return {
    /** Whether the card is on this deck's Maybeboard, as the reader sees it now. */
    on,
    /** The press: sends the card, or takes it back off when it is on. */
    press: (deckId: string, where: FitsMaybeWhere) => void toggle(deckId, on(deckId), where),
    refused,
  };
}
