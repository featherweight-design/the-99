"use client";
// The Maybeboard's presses as a context value, and the hook that reads it. Split from the provider so a component drawn on
// a public page (the landing demo's Suggested changes) can read the handle without importing the server actions the provider
// calls: with no provider above it the hook returns null and the Send cells draw nothing.

import { createContext, useContext } from "react";
import type { MaybeCard } from "../../lib/decks/maybe-read";

export type DeckMaybeValue = {
  deckId: string;
  cards: readonly MaybeCard[];
  /** The oracle id whose press is in flight. */
  pressing: string | null;
  /** Add to deck: the card moves into the 99. */
  add: (card: { oracleId: string; name: string }) => void;
  /** The row's ✕: the card leaves the box. */
  remove: (card: { oracleId: string; name: string }) => void;
  /** Send a card that is not in the deck to the box (the quick-add row's cell), with the deck receipt. */
  park: (card: { oracleId: string; name: string }, source: "search" | "details") => void;
  /** A Suggested changes line's press: an addition goes to the box, never the deck; a cut leaves the 99 for it. One receipt. */
  send: (card: { oracleId: string; name: string }, side: "add" | "cut") => void;
  /** Whether the box already holds this card. */
  holds: (oracleId: string) => boolean;
} | null;

export const DeckMaybeCtx = createContext<DeckMaybeValue>(null);

export function useDeckMaybe(): DeckMaybeValue {
  return useContext(DeckMaybeCtx);
}
