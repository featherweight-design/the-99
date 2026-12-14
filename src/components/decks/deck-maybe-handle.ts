"use client";
// The Maybeboard's presses as a context value, and the hook that reads it. Split from the provider so a component drawn on
// a public page (the landing demo's Suggested changes) can read the handle without importing the server actions the provider
// calls: with no provider above it the hook returns null and the Send cells draw nothing.

import { createContext, useContext } from "react";
import type { MaybeCard } from "../../lib/decks/maybe-read";

/** A card the box's ✕ or Add to deck just moved: its slot shows the in-place undo until Undo or the next visit. `at` is the place the card held. */
export type MaybeSpent = {
  kind: "removed" | "added";
  card: MaybeCard;
  at: number;
  /** Undo answered: the card is drawn back in this very slot, with nothing else moving, until `cards` holds it again. */
  restored?: boolean;
};

export type DeckMaybeValue = {
  deckId: string;
  cards: readonly MaybeCard[];
  /** The box's spent slots, by oracle id: drawn in the card's place at the press, before the server has answered. */
  spent: ReadonlyMap<string, MaybeSpent>;
  /** A spent slot's Undo. It waits for the move's own undo token, so a press before the answer still reverses the move. */
  undo: (oracleId: string) => Promise<boolean>;
  /** The second press of the search cell, card details and a Tuning line: the card leaves the box, no slot. */
  unpark: (card: { oracleId: string; name: string }) => void;
  /** A Tuning cut line's Unsend: the card goes back into the 99, no slot. */
  restore: (card: { oracleId: string; name: string }) => void;
  /** Add to deck: the card moves into the 99 and its slot reads Undo. */
  add: (card: MaybeCard) => void;
  /** The row's ✕: the card leaves the box and its slot reads Undo. */
  remove: (card: MaybeCard) => void;
  /** Send a card that is not in the deck to the box (the quick-add row's cell). The lit cell is the answer. */
  park: (card: { oracleId: string; name: string }, source: "search" | "details" | "list") => void;
  /** A deck card's ⋮ Send to Maybeboard: out of the 99 onto the box. The row's spent slot is the answer; false is a refusal (already said). `undo` reverses it. */
  out: (card: { oracleId: string; name: string }, source: "list") => Promise<boolean>;
  /** A Suggested changes line's press: an addition goes to the box, never the deck; a cut leaves the 99 for it. The line's own Sent + Undo is the answer. */
  send: (card: { oracleId: string; name: string }, side: "add" | "cut") => void;
  /** Whether the box holds this card now, as the press has already drawn it: a pressed card reads its anticipated state until the deck answers. */
  holds: (oracleId: string) => boolean;
} | null;

export const DeckMaybeCtx = createContext<DeckMaybeValue>(null);

export function useDeckMaybe(): DeckMaybeValue {
  return useContext(DeckMaybeCtx);
}
