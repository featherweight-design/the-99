"use client";
// Per-deck card tags' context: the handle the rows, the Tags step, the By tag groups and the grouping switch read. Apart
// from the provider (`deck-card-tags-context.tsx`), which imports the server actions, so a surface that draws a deck row
// without a deck page (the public deck link, a friend's deck) pulls in no action module (`public-reads`), as
// `deck-maybe-handle.ts` is apart from `deck-maybe-context.tsx`.

import { createContext, useContext } from "react";

/** A refused tick or Add, drawn under its row (W1) or under New tag… (W2) while the card's step is open. */
export type TagRefusal = { tag: string; where: "row" | "new"; message: string; words: string };

export type DeckCardTagsHandle = {
  /** The card's tags as drawn now: the Tags row's hint and the step's ticks. */
  tagsOf: (oracleId: string) => readonly string[];
  /** The card's tags as the By tag groups draw them: held while a step is open. */
  groupTagsOf: (oracleId: string) => readonly string[];
  /** Every tag in the deck, A to Z, with how many cards carry it (drawn now). */
  all: readonly { tag: string; n: number }[];
  /** As `all`, held with the groups. */
  groupAll: readonly { tag: string; n: number }[];
  /** The reader's tags from their other decks this deck does not use yet (X1), most decks first. */
  elsewhere: readonly { tag: string; decks: number }[];
  /** A tick: the tag on or off this card. */
  toggle: (oracleId: string, tag: string, on: boolean) => void;
  /** New tag…'s Add, or a tick under From your other decks: an existing spelling is reused case-blind (T4, X2). */
  create: (oracleId: string, raw: string, where: TagRefusal["where"]) => void;
  /** A tag group's ⋮ Rename tag: Save. Merges into an existing tag case-blind. */
  rename: (from: string, to: string) => void;
  /** A tag group's ⋮ Delete tag: off every card, with the receipt's Undo. */
  remove: (tag: string) => void;
  refusalOf: (oracleId: string) => TagRefusal | null;
  /** The card's Tags step is open now: its refusals draw in the step, else under the card's row. */
  stepOpen: (oracleId: string) => boolean;
  /** A card's Tags step opened or closed: the groups hold while any step is open. */
  hold: (oracleId: string) => void;
  release: (oracleId: string) => void;
};

export const Ctx = createContext<DeckCardTagsHandle | null>(null);
export const useDeckCardTags = () => useContext(Ctx);
