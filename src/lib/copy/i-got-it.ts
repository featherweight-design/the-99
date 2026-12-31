// The copy of I got it (collection home sub-project 4); its switch, SHOPPING_MARK_BOUGHT_ENABLED, and its parent's,
// COLLECTION_EDIT_ENABLED, are retired. From the handoff's `i-got-it · copy strings.ts`, adopted as drawn: the row,
// the key, the confirm, the held slot, the receipt, History's deck line and the details link.
// Counts are pinned to en-US like collection-edit.ts, so a server render and a browser agree.

import { allDecksCartCopy } from "./all-decks-cart";

const n = (x: number) => x.toLocaleString("en-US");
const copies = (x: number) => (x === 1 ? "1 copy" : `${n(x)} copies`);

export const gotItCopy = {
  row: {
    /** The buy tag's accessible name (audit errata 1); the tag's shipped sentence becomes its description. */
    tagAria: (card: string) => `Bought ${card}? Add it to your collection`,
    /** Spoken on the tag while the write is in flight; nothing is drawn in its place (got-it pending G2). */
    pending: "Adding to your collection.",
    /**
     * A refusal that came after the confirm closed, drawn under the row once it is back in place (error placement W3,
     * got-it pending G4). The row names the card, so the line does not.
     */
    refused: (answer: "stale" | "failed") =>
      answer === "stale" ? "This changed while it was open. Nothing was added." : "We couldn’t confirm that was added. Check your collection before you try again.",
    /** The key item after a drawn `buy` plate. */
    keyBuy: "press to add",
    /** The stand-in item of the Shopping key (R2 review: shorter). */
    keySwap: "cheaper stand-ins",
    /** The Shopping key's group name (keys addendum K3), and the all-decks cart's (K7). */
    keyRegionAria: "Shopping marks",
    /** Card details opened from a Shopping row: on the In your collection label line, in Edit copies' slot. */
    detailsLink: "Bought this card?",
  },
  confirm: {
    /** The card's name follows on its own line. */
    title: "Bought this card?",
    printing: "Printing",
    printingCount: (printingCount: number) => (printingCount === 1 ? "the only printing" : `${n(printingCount)} printings`),
    finish: "Finish",
    finishes: { nonfoil: "Nonfoil", foil: "Foil", etched: "Etched" },
    foilOnly: "This printing only comes foil.",
    etchedOnly: "This printing only comes etched.",
    howMany: "How many",
    fewer: "One fewer",
    more: "One more",
    need: (copyCount: number) => `The deck needs ${n(copyCount)}`,
    spare: (spareCount: number) => (spareCount === 1 ? "1 spare" : `${n(spareCount)} spares`),
    add: (copyCount: number) => `Add ${copies(copyCount)}`,
    choosePrinting: "Choose a printing",
    /** Read to a screen reader only, while the row draws its tiles' shapes. */
    loadingPrintings: "Loading the printings",
    cancel: "Cancel",
    close: "Close",
    staleTitle: "This changed while it was open.",
    staleBody: (need: number) => `A copy was added somewhere else, so the deck needs ${n(need)} now. Nothing was added yet.`,
    staleBodyDone: "A copy was added somewhere else, so the deck needs no more. Add anyway if this is a spare.",
    failedTitle: "We couldn’t confirm that was added.",
    failedBody: "Check your collection before you try again.",
    /** The printings never loaded, so no add was tried. */
    loadFailedTitle: "We couldn’t load your printings.",
    loadFailedBody: "Nothing was added. Close this and try again.",
  },
  slot: {
    /** The spent-slot shape a row that left keeps until the list is next read (call 8). */
    held: (card: string) => `${card} · in your collection`,
  },
  receipt: {
    added: (card: string, copyCount: number) => `${card} added · ×${n(copyCount)}`,
    /** (new, 8.14, for /copy-review) The confirm's own answer once Add lands: it stays in the modal, under the card. */
    inCollection: (card: string) => `${card} is in your collection`,
    /** (new, 8.14) The answer's detail line: the printing, the finish and how many, in one. */
    addedDetail: (printing: string, finish: string, copyCount: number) => `${printing} · ${finish} · ×${n(copyCount)}`,
    detail: (printing: string, finish: string) => `${printing} · ${finish}`,
    claimed: (deck: string, need: number) =>
      `${deck} is older and was short too, so the copy went there. This deck still needs ${n(need)}.`,
    claimedMany: (decks: number, need: number) =>
      `${n(decks)} older decks were short too, so the copies went there first. This deck still needs ${n(need)}.`,
    partial: (need: number) => `The deck still needs ${n(need)}.`,
    /**
     * Where an added copy goes (collection edit on). Placeholders pending /copy-review, from
     * the handoff's `added-copy · copy strings.ts`. `claimed` / `claimedMany` are unchanged.
     */
    self: "It goes to this deck.",
    softSelf: (others: string[]) => (others.length === 0
      ? "It’s free, so this deck can use it."
      : `It’s free, so this deck can use it. So can ${others.length < 2 ? others.join("") : `${others.slice(0, -1).join(", ")}${others.length > 2 ? "," : ""} and ${others[others.length - 1]}`}, which ${others.length === 1 ? "needs" : "need"} one too.`),
    nobody: "No deck needs this copy, so it’s free.",
    change: "Change",
    changeAria: (card: string) => `Change where ${card} goes`,
    changeTitle: "Where this copy goes",
    /** Read to a screen reader only, while the chooser draws its decks' shapes. */
    loadingDecks: "Loading your decks",
    tryAgain: "Try again",
    changeSub: (card: string) => `${card} · added just now`,
    /** The same sub from card details, where nothing was just added: what the reader owns (Move a copy, #2980). */
    changeSubOwned: (card: string, owned: number) => `${card} · ×${n(owned)} in your collection`,
    done: "Done",
    history: "History",
    undo: "Undo",
    undoAria: (card: string) => `Undo adding ${card}`,
    checking: "Checking decks…",
    undoing: "Undoing…",
    /**
     * Every done undo: true whatever the list then shows (the row may come back, or the deck may
     * still be covered by copies added since). The handoff's `undone` form ("back on the list") is
     * not built: deciding it needed the refreshed list, which #1403 settled against. It names
     * only the copies this write added: a spoken-for row's card was already held, and still is.
     */
    undoneElsewhere: (card: string, copyCount: number) => `Undone. ${card} ×${n(copyCount)} removed from your collection.`,
    undoFailed: "Couldn’t undo that.",
    undoFailedBody: "What you added is still in your collection. You can revert it from History.",
    openHistory: "Open History",
  },
  /**
   * History's deck line under a `From Shopping` entry (§D). The deck name is a link, read at render
   * from the entry's source, so it is split around the name; the tag's own word is
   * `collectionEditCopy.history.kinds.shopping`.
   */
  history: {
    fromDeck: (deck: string) => ({ pre: "From", link: deck, post: "’s Shopping list" }),
    fromDeleted: "From the Shopping list of a deck you’ve since deleted",
    /** A purchase from the all-decks cart names the cart by its page title, never one deck. */
    fromCart: { pre: "From", link: allDecksCartCopy.title, post: "" },
    /**
     * The decks a cart purchase was bought for, as a second sentence under the cart line. `named` are the
     * first living decks (links), `more` the living decks past them, `gone` those since deleted. Items are
     * joined like `nameList`: commas, then "and" before the last.
     */
    boughtFor: {
      lead: "Bought for",
      more: (moreCount: number) => `${moreCount} more`,
      gone: (deckCount: number) => (deckCount === 1 ? "a deck you’ve since deleted" : `${deckCount} decks you’ve since deleted`),
    },
    /**
     * Under an add or an upload entry (and, in its detail, under a row): the decks the copies went to, kept at
     * arrival. `soft` leads when only brews read the copy. The names, `more` and `gone` are `boughtFor`'s.
     */
    wentTo: { lead: "Went to", leadSoft: "Wanted by" },
  },
  /** ShortDeckWarning's `undo` verb; everything else is collection-edit.ts's shortWarning. */
  shortWarning: {
    titleUndo: (deckCount: number) => `Undoing leaves ${deckCount === 1 ? "a deck" : `${n(deckCount)} decks`} short`,
    confirmUndo: "Undo anyway",
  },
} as const;
