// The copy of collection editing (collection screens plan).
// This PR carries the head's entry and the Add cards sheet; later PRs add their own blocks.
// Strings are the handoff's `collection-edit · copy strings.ts`, adopted as drawn. Counts are
// pinned to en-US like the place head, so a server render and a browser agree.

import type { CopyPart } from "./wishlist";
import { collectionFilterCopy, type FilterPanelCopy } from "./collection";

const n = (x: number) => x.toLocaleString("en-US");
const decks = (x: number) => (x === 1 ? "a deck" : `${n(x)} decks`);
export const cards = (x: number) => (x === 1 ? "1 card" : `${n(x)} cards`);
export const rows = (x: number) => (x === 1 ? "1 row" : `${n(x)} rows`);
const copies = (x: number) => (x === 1 ? "1 copy" : `${n(x)} copies`);
// Sync's token figures are the tokens a pick changes by count, whichever way (an add, a removal or a precon
// restoration), so they read neutrally: never "records", "unrecorded" or "its N tokens".
const tokensChange = (x: number) => (x === 1 ? "1 token changes" : `${n(x)} tokens change`);
const tokenChanges = (x: number) => (x === 1 ? "1 token change" : `${n(x)} token changes`);
/** Decimal megabytes (how the models' 3.2 and 14.8 are quoted) to one decimal, a trailing .0 dropped: 7.2, 18. */
const mb = (bytes: number) => String(Math.round(bytes / 1e5) / 10);
/** `3 copies`, `3 copies and 2 tokens` or `2 tokens`; the receipt counts cards as `3 cards and 2 tokens` (task 8.12, G6). */
const withTokens = (copyCount: number, tokensAdded: number, unit: "copy" | "card" = "copy") =>
  tokensAdded === 0 ? copies(copyCount)
    : copyCount === 0 ? tokens(tokensAdded)
    : `${unit === "card" ? cards(copyCount) : copies(copyCount)} and ${tokens(tokensAdded)}`;
/** The receipt's count: cards as `3 cards` (or copies), with the tokens added when there are any. */
const addedCount = (copyCount: number, tokensAdded: number) => (tokensAdded > 0 ? withTokens(copyCount, tokensAdded, "card") : copies(copyCount));
/** `Discard 3 cards?` counts cards and, when the list holds tokens, tokens as well. */
const discardCount = (cardCount: number, tokensAdded: number) =>
  tokensAdded > 0 ? withTokens(cardCount, tokensAdded, "card") : cards(cardCount);
/** `1 token is` / `4 tokens are`. */
const tokensAre = (x: number) => `${tokens(x)} ${x === 1 ? "is" : "are"}`;
const copiesOf = (x: number) => (x === 1 ? "1 copy" : `${n(x)} copies`);
const tokens = (x: number) => (x === 1 ? "1 token" : `${n(x)} tokens`);

export const collectionEditCopy = {
  /** Every toast's close control (aria-label; #3570). */
  toast: { dismiss: "Dismiss" },
  head: {
    /** The head's Replace slot, now that the file may be added instead of replacing (copy-review call). */
    upload: "Upload a file",
    /** The head's door to the upload flow, one name on desktop (the head) and on the phone (the Add cards sheet's first row). */
    update: "Update collection",
    historyTab: "History",
    add: "Add cards",
    /** The phone strip's trailing slot, where the longer label does not fit beside the tabs (Hugh, 2026-11-24). */
    addShort: "Add +",
  },
  empty: {
    uploadTitle: "Upload a file",
    uploadSub: "A CSV from ManaBox, Moxfield, Archidekt, or Deckbox",
    addTitle: "Add cards",
    addSub: "Search by name and add them one by one",
  },
  // The "ways" group (no-collection entry S1, S13, S15): one quiet group under the upload, on first run's step 1 and
  // on the empty Collection. Strings are the handoff's `ways` block. The phone
  // draws each row's label alone; the desktop columns carry a sub-line, the full form on step 1 and the short form
  // in the empty Collection's narrower column.
  ways: {
    kicker: "No file? Start another way",
    precons: "Precons I own",
    preconsSub: "Pick the decks you own and add them as your collection.",
    preconsSubShort: "Pick the decks you own.",
    /** Public landing PR 7b, step 1 only: the first-timer lead over the rows (bold opening, then the rest). */
    lead: { b: "No collection app?", rest: " Pick the precons you own, then add the rest: scan them with your phone’s camera, or search for them by name." },
    /** Step 1's Scan row, out of Add cards by hand and into its own (landing README call 6). */
    scan: "Scan your cards",
    scanSub: "With your phone’s camera",
    importDeck: "Import a deck",
    importDeckSub: "Paste a list you play.",
    importDeckSubShort: "Paste a list you play.",
    /** Step 1's third row: Add cards by hand, out of the button row and into the group. */
    addByHand: "Add cards by hand",
    /** The empty Collection's third row: the empty state's own word (`empty.addTitle`). */
    addCards: "Add cards",
    addSub: "Search by name and add them one by one.",
    addSubShort: "Search by name, one by one.",
    /** The empty Collection's body with the group under it (S13): its second clause names the group. */
    emptyBody: "A pile of possibilities waiting for a commander. Bring a file over, or start another way.",
  },
  // §A, the Replace review (the choice step and the Add review come with the next PR). Strings are
  // the handoff's; lines marked (new) have no key there and go to /copy-review.
  upload: {
    // The choice (§A1). Strings are the handoff's; the lines marked (new) have no key there and go to
    // /copy-review.
    step: (stepNumber: number, stepTotal: number) => `STEP ${stepNumber} OF ${stepTotal}`,
    choiceTitle: "Replace your collection or add to it?",
    choiceLede: "Nothing changes until you confirm on the next screen.",
    replaceTitle: "Replace my collection",
    replaceBody: "Your collection becomes exactly this file. Anything not in it leaves.",
    addTitle: "Add these cards",
    addBody: "The file’s quantities are added to yours. Nothing is removed, and your art picks stay.",
    after: (from: number, to: number) => `${n(from)} → ${cards(to)}`,
    overwriteCount: (changeCount: number, since: string) =>
      `${n(changeCount)} ${changeCount === 1 ? "change" : "changes"} you made in the app since your ${since} upload will be overwritten.`,
    choiceOverwriteUnknown: (last: string) =>
      `Changes you made in the app may be overwritten. Your last upload was ${last}, further back than the 90 days of history we keep, so we can’t count them.`,
    /** (new) Never uploaded, so every change made in the app is still on record. */
    choiceOverwriteNoUpload: (changeCount: number) => `${n(changeCount)} ${changeCount === 1 ? "change" : "changes"} you made in the app will be overwritten.`,
    /**
     * S14 (no-collection entry, behind its switch): the never-uploaded warning for a collection built in the app,
     * in place of the count above when the Replace would take any copy. Names where the copies came from.
     */
    replaceBuilt: (cardCount: number, precons: number, byHand: boolean) => {
      const from = [precons > 0 ? (precons === 1 ? "1 precon" : `${n(precons)} precons`) : null, byHand ? "by hand" : null]
        .filter(Boolean)
        .join(" and ");
      return `${cards(cardCount)} you added ${precons > 0 ? "from " : ""}${from} ${cardCount === 1 ? "isn’t" : "aren’t"} in this file and would leave. Revert can bring them back.`;
    },
    overlapNote: (ownedPercent: number) => `You already own ${ownedPercent}% of these cards. Adding the file raises those counts.`,
    /** Before anything is picked, and while the file is read or can't be. */
    nextNone: "Next: a review before anything changes.",
    continueNone: "Review →",
    continueReplace: "Review the replace →",
    continueAdd: "Review the add →",
    /** (new) The desktop foot's lead-in. */
    nextReplace: "Next: a review of every card this replace moves.",
    /** The phone's scrolling body of a step, named so a keyboard reader can scroll it (it holds no control on a short step). */
    stepBody: "This step",
    nextAdd: "Next: a review of every card this add raises.",
    cancel: "Cancel",
    // Collection Sync, the choice step (plan `2026-10-15-collection-sync.md` PR 2). The handoff's
    // `collection-sync · copy strings.ts`, `choice` and `stale`, adopted as drawn for /copy-review.
    /** The step's title, at both widths, when the Sync card is drawn (README G10). */
    choiceTitleSync: "What’s this file for?",
    syncTitle: "Sync my collection",
    syncBody: "Takes what changed in the file and keeps what you changed in the app. Where you both changed a card, you choose.",
    syncKeeps: (cardCount: number, since: string) => `Keeps the ${cards(cardCount)} you changed in the app since your ${since} upload.`,
    syncKeepsNone: (since: string) => `You haven’t changed anything in the app since your ${since} upload, so this does what Replace does.`,
    /** (reworded, for /copy-review) `t`: the tokens the pick changes by count, either way. */
    syncTokensOnly: (tokenCount: number) => `Your cards stay as they are. ${tokensChange(tokenCount)}.`,
    /**
     * (new, for /copy-review) Nothing would change, on the choice's Sync card and as the review's nothing-to-sync
     * state. It claims nothing about what the file holds: no planned write can also mean Sync keeps an app change
     * the file disagrees with (a card deleted in the app that the base and the file both hold).
     */
    syncNoChange: "Nothing in this file changes your collection.",
    /**
     * (new, for /copy-review) On the Replace and Add cards, unavailable, for a file with no matched card: one of
     * tokens alone, which only a Sync can take (its tokens).
     */
    choiceNoCards: "Only tokens in this file matched. Replace and Add need at least one card.",
    /**
     * (new, for /copy-review) No unreverted Replace or full Sync to compare against, or its file is too old to
     * read. No date: the ledger-base wording this replaced named the newest upload.
     */
    syncUnavailableNoRecord: "Sync compares against your last Replace, or a Sync of everything, and there isn’t one it can read. Replace or Add will work.",
    syncUnavailableNoUpload: "Sync compares a file with your last upload, and your collection was built in the app without one. Replace or Add will work.",
    continueSync: "Review the sync →",
    nextSync: "Next: what this sync takes from the file, what it keeps, and anything it needs you to decide.",
    /** (reworded, for /copy-review) */
    nextSyncTokens: "Next: the tokens this sync changes. Your cards don’t move.",
    /** (reworded, for /copy-review) `t` is the tokens this pick changes by count. */
    nextSyncAdds: (cardCount: number, tokenCount: number) => `Next: the ${cards(cardCount)} this sync takes${tokenCount ? `, and ${tokenChanges(tokenCount)}` : ""}. Nothing leaves.`,
    staleOlderTitle: (since: string) => `This file looks older than your ${since} upload.`,
    staleOlderBody: (cardCount: number) =>
      `It’s missing ${cards(cardCount)} that upload added, which usually means an earlier export. If it’s older, taking everything from it would undo them.`,
    staleSameTitle: (since: string) => `This file looks no newer than your ${since} upload.`,
    /** (reworded, for /copy-review) `t` is the tokens the plain Sync changes by count; the second sentence goes at 0. */
    staleSameBody: (tokenCount: number) => `Its cards match that upload exactly.${tokenCount ? ` Syncing it changes ${tokenCount === 1 ? "1 token" : `${n(tokenCount)} tokens`}.` : ""}`,
    staleQuestion: "What should Sync take from this file?",
    staleAddsTitle: "Only what it adds",
    /** `c` counts raises as well as new holdings, so it reads as the review's own `going up or new`. */
    // `t` in these three is the tokens that pick changes by count, from its own dry run; with none, the clause
    // goes. All three (reworded, for /copy-review).
    staleAddsBody: (cardCount: number, tokenCount: number) =>
      `${cards(cardCount)} going up or new${tokenCount ? `, and ${tokenChanges(tokenCount)}` : ""}. Nothing leaves or goes down.`,
    staleTokensTitle: "Only its tokens",
    staleTokensBody: (tokenCount: number) => `${tokenCount ? tokensChange(tokenCount) : "No tokens change"}. Your cards stay as they are.`,
    staleAllTitle: "Everything, removals too",
    staleAllBody: (up: number, leaving: number, down: number, tokenCount: number) =>
      `${n(up)} going up or new, ${n(leaving)} leaving, ${n(down)} going down${tokenCount ? `, and ${tokenChanges(tokenCount)}` : ""}.`,
    /** (new) The comparison could not be read. */
    /** (new) A confirm failed and so did the read that would say whether it landed. */
    unconfirmed: "We couldn’t confirm whether that went through. Check your collection, then try again if it didn’t.",
    prepareFailed: "We couldn’t read how this file compares to your collection. Nothing was changed.",
    /** (new) The upload entry's note once the file can be added instead: the count sits between the two. */
    entryNote: { before: "An uploaded file can replace your current ", after: " or be added to them. You’ll see every match before anything changes." },
    reviewAdd: "Review before you add",
    listAdded: (cardCount: number) => `What gets added · ${n(cardCount)}`,
    /** (new) The Add review's matched banner: the number, then its label. */
    addedFigure: (copies: number) => `+${n(copies)}`,
    addedLabel: (copies: number, cards: number) => `${copies === 1 ? "copy" : "copies"} across ${n(cards)} ${cards === 1 ? "card" : "cards"}`,
    allOwned: "You already own every card in this file.",
    allOwnedBody: (up: number) =>
      `Adding it raises them: ${n(up)} ${up === 1 ? "card goes" : "cards go"} up, none are new. If this is a fresh export of your whole collection, Replace is the one you want.`,
    switchToReplace: "Switch to Replace",
    barAdd: (add: number, skip: number, have: number) =>
      `Adding ${add === 1 ? "1 copy" : `${n(add)} copies`} and skipping ${skip === 1 ? "1 row" : `${n(skip)} rows`}. Your ${cards(have)} ${have === 1 ? "stays" : "stay"}.`,
    confirmAdd: (add: number) => `Add ${add === 1 ? "1 copy" : `${n(add)} copies`}`,
    pendingAdd: "Adding…",
    tiles: { unchanged: "unchanged", up: "going up or new", down: "going down", leaving: "leaving" },
    edited: "edited",
    overwriteBanner: (changeCount: number, since: string) =>
      `This overwrites ${n(changeCount)} ${changeCount === 1 ? "change" : "changes"} you made in the app since your ${since} upload.`,
    /** (new) History does not reach the last upload, so no number is quoted. */
    overwriteUnknown: (last: string) =>
      `This may overwrite changes you made in the app. Your last upload was ${last}, further back than the 90 days of history we keep, so we can’t count them.`,
    /** (new) Never uploaded, so every change made in the app is still on record. */
    overwriteNoUpload: (changeCount: number) => `This overwrites ${n(changeCount)} ${changeCount === 1 ? "change" : "changes"} you made in the app.`,
    decksShortHeading: (deckCount: number) => `Decks that will read short · ${n(deckCount)}`,
    listLeaving: (cardCount: number) => `Leaving your collection · ${n(cardCount)}`,
    listDown: (cardCount: number) => `Going down · ${n(cardCount)}`,
    listUp: (cardCount: number) => `Going up or new · ${n(cardCount)}`,
    showAll: (cardCount: number) => `Show all ${n(cardCount)}`,
    /** (new) A list longer than the 500 rows the preview ships. */
    capNote: (shown: number, total: number) => `Showing the first ${n(shown)} of ${n(total)}.`,
    /** (new) The new-holding stand-in for a ×0 before figure. */
    newBadge: "new",
    /** (new) Reading how the file compares. */
    preparing: "Comparing with your collection…",
    barReplace: (from: number, to: number, short: number) =>
      `Replaces your ${cards(from)} with ${n(to)}.${short ? ` ${n(short)} ${short === 1 ? "deck" : "decks"} will read short.` : ""}`,
    confirmReplace: "Replace collection",
    pendingReplace: "Replacing…",
    failedTitle: "We couldn’t import that",
    failedBody: "Your collection is unchanged, and this review is still here.",
    retry: "Try again",
    // Collection Sync, the review and the confirm (plan `2026-10-15-collection-sync.md` PR 3). The handoff's
    // `collection-sync · copy strings.ts`, `review` and `bar`, adopted as drawn for /copy-review; lines marked
    // (new) have no key there.
    syncReview: {
      title: "Review before you sync",
      /** The A5 failure's title on a Sync (copy-review ruling on G6); the body is the shipped `failedBody`. */
      failedTitleSync: "We couldn’t sync that",
      /** (new) The matched banner's label on a Sync, as the Review board draws it. */
      matchedLabel: "matched to the Oracle database: ready to sync",
      tiles: { decide: "to decide", file: "from the file", kept: "kept from The 99", nothing: "nothing to do" },
      /** (reworded, for /copy-review) `t` is the tokens this pick changes by count, either way: never "records". */
      tokensLine: (tokenCount: number) => `${tokensChange(tokenCount)} to match the file, as an upload sets them. Tokens you marked by hand stay.`,
      /** The file's own token read, on desktop: how many tokens and copies it holds. */
      tokensFigure: (tokenCount: number, copyCount: number) => `${tokenCount === 1 ? "1 token" : `${n(tokenCount)} tokens`} · ${copies(copyCount)}`,
      /** The issues panel's third line on a Sync (README G4). */
      emblemsSkipped: (rowCount: number) => `emblem ${rowCount === 1 ? "row" : "rows"} skipped`,
      listKept: (cardCount: number) => `Kept from The 99 · ${n(cardCount)}`,
      listDecide: (cardCount: number) => `To decide · ${n(cardCount)}`,
      decideLede: (since: string) => `You and the file both changed these since your ${since} upload. Pick which count to keep.`,
      decideLeft: (cardCount: number) => (cardCount === 0 ? "All answered." : `${n(cardCount)} left.`),
      colAt: (since: string) => `AT ${since.toUpperCase()}`,
      colApp: "IN THE APP",
      colFile: "IN THE FILE",
      pickApp: "App",
      pickFile: "File",
      // The printing is named too: conflicts are per printing and finish, and two holdings of one card would
      // otherwise sound the same.
      rowAria: (card: string, printing: string, since: string, baselineQuantityText: string, appQuantityText: string, fileQuantityText: string) =>
        `${card}, printing ${printing}, at ${since} ${baselineQuantityText}, app ${appQuantityText}, file ${fileQuantityText}`,
      rowPrinting: (set: string, number: string, finish: string) => `${set} ${number}, ${finish}`,
      rowWas: (since: string, baselineQuantityText: string) => `at ${since} ${baselineQuantityText}`,
      bulkApp: (cardCount: number) => `Keep the app’s for all ${n(cardCount)}`,
      bulkFile: (cardCount: number) => `Take the file’s for all ${n(cardCount)}`,
      bulkDoneApp: (cardCount: number) => `Kept the app’s count for all ${n(cardCount)}. You can still change any one.`,
      bulkDoneFile: (cardCount: number) => `Took the file’s count for all ${n(cardCount)}. You can still change any one.`,
      bulkCapNote: (shown: number, total: number) => `Showing the first ${n(shown)} of ${n(total)}. The buttons above apply to all ${n(total)}.`,
      overwrite: (cardCount: number, since: string) =>
        `Taking the file’s count overwrites ${cards(cardCount)} you changed in the app since your ${since} upload.`,
      /** The review's head under a stale pick (E5). */
      /** (reworded, for /copy-review) `t` is the tokens this pick changes by count, from its own read. */
      pickedAdds: (since: string, cardCount: number, tokenCount: number) =>
        `This file looks older than your ${since} upload, so this sync takes only what it adds: ${cards(cardCount)}${tokenCount ? `, and ${tokenChanges(tokenCount)}` : ""}.`,
      pickedTokens: (since: string) => `This file looks no newer than your ${since} upload, so this sync takes only its tokens.`,
      /** (new) An older-looking file synced for its tokens alone: the handoff draws only the no-newer form. */
      pickedOlderTokens: (since: string) => `This file looks older than your ${since} upload, so this sync takes only its tokens.`,
      change: "Change",
      bar: {
        sync: (take: number, keep: number, t: number, decided: number, short: number) =>
          [
            `Taking ${cards(take)} from the file and keeping ${n(keep)} of yours${t ? `, with ${tokenChanges(t)}` : ""}.`,
            decided ? `You decided ${n(decided)}.` : "",
            short ? `${short === 1 ? "1 deck" : `${n(short)} decks`} will read short.` : "",
          ].filter(Boolean).join(" "),
        noneKept: (take: number, tokenCount: number) => `Taking ${cards(take)} from the file${tokenCount ? `, with ${tokenChanges(tokenCount)}` : ""}. Nothing of yours to keep.`,
        /** (reworded, for /copy-review) The kept clause goes at 0: there is nothing of yours it could name. */
        tokensOnly: (keep: number, tokenCount: number, decided = 0) =>
          `Your cards stay as they are${keep ? `, including the ${n(keep)} you changed` : ""}. ${tokensChange(tokenCount)}.` +
          (decided ? ` You decided ${n(decided)}.` : ""),
        /** (new, for /copy-review) No card moves and no token COUNT changes, yet the write still records the file's
         * tokens (a read marker, a printing, an ownership source): the plain confirm, never `Sync 0 token changes`. */
        tokensRecorded: (keep: number, decided = 0) =>
          `Your cards stay as they are${keep ? `, including the ${n(keep)} you changed` : ""}. The file’s tokens are recorded, and no count changes.` +
          (decided ? ` You decided ${n(decided)}.` : ""),
        undecided: (cardCount: number) => `${cards(cardCount)} still to decide.`,
        confirm: "Sync collection",
        confirmTokens: (tokenCount: number) => `Sync ${tokenCount === 1 ? "1 token change" : `${n(tokenCount)} token changes`}`,
        pending: "Syncing…",
        back: "Back to Collection",
      },
    },
  },
  // §E, the short-deck warning. Replace and Revert are drawn so far; Save and Remove join with the
  // PRs that draw them. Every string is a placeholder for /copy-review.
  shortWarning: {
    titleReplace: (deckCount: number) => `Replacing leaves ${decks(deckCount)} short`,
    titleRevert: (deckCount: number) => `Reverting leaves ${decks(deckCount)} short`,
    /** (new) The warning's confirm when it is a revert's. */
    confirmRevert: "Revert anyway",
    // Edit copies (§C/§D): the handoff's strings for a save and a removal.
    titleRemove: (card: string, deckCount: number) => `Removing ${card} leaves ${decks(deckCount)} short`,
    titleSave: (deckCount: number) => `Saving leaves ${decks(deckCount)} short`,
    confirmRemove: "Remove anyway",
    confirmSave: "Save anyway",
    /** (new) The body for one card, as the R2 D2 specimen draws it. */
    bodyCard: (card: string) =>
      `Nothing about these decks changes. Each will show ${card} as short and put it on its shopping list.`,
    body: "Nothing about these decks changes. Each will show what it’s short of and put it on its shopping list.",
    figureOne: (cardCount: number) => `short ${n(cardCount)}`,
    figureMany: (cardCount: number) => (cardCount === 1 ? "1 card short" : `${n(cardCount)} cards short`),
    more: (deckCount: number) => `and ${n(deckCount)} more ${deckCount === 1 ? "deck" : "decks"}`,
    namedCount: 3,
    cancel: "Cancel",
    confirmReplace: "Replace anyway",
    /** Collection Sync's title and confirm (handoff `collection-sync · copy strings.ts`, `shortWarning`). */
    titleSync: (deckCount: number) => `Syncing leaves ${decks(deckCount)} short`,
    confirmSync: "Sync anyway",
    checking: "Checking decks…",
    saving: "Saving…",
    changed:
      "This changed while you were deciding. Your collection was edited somewhere else, so here’s the answer as of now. Nothing was saved.",
    newTag: "new",
    /**
     * The facts beside a short deck and the reason line (removal chooser R2, #2983): nothing links out of the warning (#2982), so the row
     * says what a tap would have told. DRAFT for /copy-review: the handoff's strings.
     */
    facts: {
      line: (listed: number, date: string) => `lists ${listed} · committed it ${date}`,
      lineUndated: (listed: number) => `lists ${listed}`,
      /** Two or more copies are left, so there is no chooser: who keeps them, and where to give one to the short deck instead. */
      reasonLeft: (keepers: string, left: number, short: string, card: string) =>
        `${keepers} committed it first, so they keep the ${left} copies left. To give one to ${short} instead, tap Change under In your decks on ${card} afterwards.`,
      /** I got it's Undo: the short deck committed the card after the keeper. */
      reasonUndo: (short: string, card: string, keeper: string) =>
        `${short} goes short because it committed ${card} after ${keeper}. To change that, tap Change under In your decks on ${card} afterwards.`,
    },
    /**
     * The removal chooser (#2983, handoff `addendum-removal-chooser`, R1/R2): shown only when exactly one copy is left and
     * two or more committed decks list the card. The player marks the decks that go SHORT; the one unmarked deck keeps the copy
     * (its reservation). DRAFT for /copy-review: the handoff's strings.
     */
    chooser: {
      body: (card: string, deckCount: number, shortCount: number) =>
        shortCount === 1
          ? `${deckCount} decks list ${card} and 1 copy will be left. Pick the one that goes short. Its list stays the same, and ${card} goes on its shopping list.`
          : `${deckCount} decks list ${card} and 1 copy will be left. Pick the ${shortCount} that go short. Their lists stay the same, and ${card} goes on their shopping lists.`,
      heading: (shortCount: number) => (shortCount === 1 ? "Which deck goes short" : `Which ${shortCount} decks go short`),
      tally: (picked: number, shortCount: number) => `${picked} of ${shortCount} picked`,
      rowSub: (listed: number, date: string) => `lists ${listed} · committed it ${date}`,
      rowSubUndated: (listed: number) => `lists ${listed}`,
      keeperRefused: "That deck can’t hold the copy any more. Nothing was saved.",
      short: "short 1",
      keeps: "keeps it",
      footerDefault: (short: string, keepers: string, count: number) => `${short} ${count === 1 ? "goes" : "go"} short because ${keepers} committed it first. Pick another deck to change that.`,
      footerPicked: (short: string, keepers: string) => `You picked ${short} to go short. ${keepers} keeps its copy.`,
      footerMore: (moreCount: number) => `Pick ${moreCount} more to go short.`,
      refusal: (shortCount: number) => `${shortCount} decks are already going short. Unselect one first.`,
      back: "Back to first committed",
      groupAria: (card: string) => `Decks that go short on ${card}`,
    },
    catalogFailure: (names: string[]) =>
      `${names.join(", ")} ${names.length === 1 ? "has" : "have"} been removed from the card catalog since this file was read. Nothing was changed.`,
  },
  // §F, the revert confirmation (F4 to F7). The handoff's strings; (new) lines go to /copy-review.
  revert: {
    title: (kind: string) => `Revert “${kind}”?`,
    /** A Sync's revert is titled by what it was, not by its file (collection sync call 7). */
    titleSync: "Revert this sync?",
    /**
     * A Sync's revert, under the lede: token writes are not in the ledger, so a revert leaves them
     * (G3). Drawn only when the Sync changed any.
     */
    syncTokensStay: (tokenCount: number) => `The ${tokenChanges(tokenCount)} it made ${tokenCount === 1 ? "stays" : "stay"}.`,
    // Direction-neutral: a revert can move copies either way, so the lede names what moved without
    // claiming a direction. The Then and Now rows say what changes.
    lede: (when: string, copyCount: number) => `From ${when}. Reverting this changes ${copyCount === 1 ? "1 copy" : `${n(copyCount)} copies`}.`,
    differs: "Some of these cards have changed since, so this can’t undo all of it.",
    then: "Then",
    now: "Now",
    confirm: "Revert",
    confirmPartial: "Revert what’s left",
    nothingLeft: "Nothing left to revert. Every card this changed is already back where it was.",
    /** (new) The lede for a finish or set correction: it moves copies between printings, it does not add or remove any. */
    ledeMoved: (when: string, quantity: number, from: string, to: string) => `From ${when}. Reverting this moves ${copiesOf(quantity)} back, ${from} to ${to}.`,
    /** (new) The reason beside a row whose copies stay the same but whose printing or condition is restored. */
    reasonDetails: "Printing or condition",
    /** (new) The lede when the revert moves no copies and only restores printings or conditions. */
    ledeDetails: (when: string, cardCount: number) => `From ${when}. Reverting this restores the printing or condition of ${cardCount === 1 ? "1 card" : `${n(cardCount)} cards`}.`,
    /** (new) The reason beside a row whose count moved since the original. */
    reasonSince: "Changed since",
    /** (new) The reason beside a row the revert has nothing to do on. */
    reasonBack: "Already back",
    /** (new) Reading what the revert would do. */
    reading: "Checking what this would change…",
    catalogTitle: "We couldn’t revert this",
    catalogBody: (names: string[]) =>
      `${names.join(", ")} ${names.length === 1 ? "has" : "have"} been removed from the card catalog since. A revert can’t put back a card that no longer exists. Nothing was changed.`,
    /** (new) The change is already undone, or has aged out. */
    gone: "That change has already been reverted or has aged out of history. Nothing was changed.",
    close: "Close",
  },
  // §F, the history list. The handoff's strings; lines marked (new) have no key there and go to
  // /copy-review. Dates and times are the reader's wall clock, spelled by the caller (`history-view.ts`).
  history: {
    heading: "Changes to your collection",
    lede: "Every upload and edit from the last 90 days is listed here. Reverting a change affects history for today.",
    kinds: {
      uploadReplace: "Replace upload",
      uploadAdd: "Add upload",
      uploadSync: "Sync upload",
      add: "Added in the app",
      edit: "Edited in details",
      /** A finish or set correction: the card keeps its date and its copies, and only the printing moved. */
      finishChanged: "Finish changed",
      trade: "Trade",
      setChanged: "Set changed",
      /** A card marked bought from a deck's Shopping list (I got it); its deck line is in i-got-it.ts. */
      shopping: "From Shopping",
      /** An import's `I own these cards` add (no-collection entry, handoff `own.historyKind`). */
      deckAdd: "Deck add",
      remove: "Removed",
      revert: "Revert",
    },
    /** (new) A multi-card add, edit or removal, titled by its first card. */
    andMore: (first: string, moreCount: number) => `${first} and ${n(moreCount)} more`,
    /** (new) An entry's title when the ledger holds no filename or card name for it. */
    untitled: "Untitled change",
    /** A confirmed trade (trade confirm): the ledger names no friend, so the title says what it was. */
    trade: "Trade",
    addedFromPrecon: (name: string) => `Added from ${name}`,
    /** An import's own-these-cards add, titled by the deck it made (handoff: `titled by the deck`). */
    addedFromDeck: (deckName: string) => `Added from ${deckName}`,
    /**
     * An opened Sync's lead line, above its groups (Y2): what it kept and what the player decided are
     * not rows of the entry, since the Sync never wrote them, so a revert cannot touch them either.
     */
    syncNote: (kept: number, decided: number, t: number) =>
      [kept ? `Kept the ${cards(kept)} you’d changed in the app.` : "", decided ? `You decided ${n(decided)}.` : "", t ? `Changed ${tokens(t)}.` : ""]
        .filter(Boolean).join(" "),
    /** A finish or set correction states what moved, never a zero: "2 copies, nonfoil to foil". */
    moved: (quantity: number, from: string, to: string) => `${copiesOf(quantity)}, ${from} to ${to}`,
    figures: (up: number, down: number, cards: number) =>
      // An entry with no rows (a Replace that matched, a revert that found nothing left) has no figure to
      // draw: "0 copies across 0 cards" read as data. A change that moved no copies but touched cards (a
      // printing or condition swap) still states its zero.
      cards === 0
        ? "Nothing moved"
        : (up || down ? [up ? `+${n(up)}` : "", down ? `−${n(down)}` : ""].filter(Boolean).join(" · ") : "0") +
          ` ${up + down === 1 ? "copy of" : "copies across"} ${n(cards)} ${cards === 1 ? "card" : "cards"}`,
    /** (new) An opened entry that recorded no rows: a Replace that matched the collection exactly. */
    noRows: "This change didn’t move anything. Your collection already matched.",
    /** (new) An opened revert that recorded no rows: what it undid had already changed. */
    noRowsRevert: "There was nothing left to undo.",
    reverted: "Reverted",
    /** Reads after `reverted` and a separator: "Reverted · by the revert today at 9:30 AM"; `when` is a `whenPhrase`, which carries its own "at". */
    revertedBy: (when: string) => `by the revert ${when}`,
    undid: (title: string) => `Reverted “${title}”`,
    /** (new) A revert whose own entry is not on this page, so it cannot be titled. */
    undidOlder: "Reverted an earlier change",
    undidAged: (date: string) => `Reverted a change from before ${date}`,
    agedNote: "That change has aged out of history.",
    today: (date: string) => `Today · ${date}`,
    yesterday: (date: string) => `Yesterday · ${date}`,
    /** The two to six days before today: "Monday · Nov 16". */
    weekday: (day: string, date: string) => `${day} · ${date}`,
    /** An entry's time slot under an hour old. */
    justNow: "Just now",
    minAgo: (minutes: number) => `${minutes} min ago`,
    /** The same moments inside a sentence ("by the revert today at 9:30 AM", "From yesterday at 3:15 PM"). */
    justNowLower: "just now",
    todayAt: (clock: string) => `today at ${clock}`,
    yesterdayAt: (clock: string) => `yesterday at ${clock}`,
    dateAt: (date: string, clock: string) => `${date} at ${clock}`,
    /** `details` is (new): a row whose printing or condition changed with its copies unchanged. */
    groups: { left: "Left", down: "Went down", up: "Went up", new: "New", details: "Details" },
    /** (new) The delta slot of a row whose copies did not move. */
    rowDetails: "details changed",
    /** The delta slot of a finish or set correction's row: the copies stayed, only the printing moved. */
    rowFinishChanged: "finish changed",
    rowSetChanged: "set changed",
    /** The printing a corrected row was before, under its new one: "was foil". */
    rowWas: (printing: string) => `was ${printing}`,
    showMore: (moreCount: number, of: number) => `Show ${n(moreCount)} more of ${n(of)}`,
    /** (new) The pager for entries past the first page. */
    olderEntries: "Show older changes",
    /** (new) Opening an entry, or paging, failed. */
    loadFailed: "We couldn’t load that. Nothing was changed.",
    loadRetry: "Try again",
    loading: "Loading…",
    /** `date` only when the player has a change past the 90 days: with nothing aged out, there is nothing to explain. */
    foot: (date: string | null) =>
      date === null
        ? "History keeps 90 days."
        : `History keeps 90 days. Changes from before ${date} have aged out, but your cards haven’t. They’re all still in your collection.`,
    emptyTitle: "Nothing’s changed yet",
    emptyBody: (ship: string) =>
      `Uploads and edits since ${ship} show up here, ready to revert. Your collection from before that has no history to show.`,
    revert: "Revert",
    reverting: "Reverting…",
    /** (new) The expanded row's per-row quantity change. */
    rowDelta: (deltaCount: number) => (deltaCount > 0 ? `+${n(deltaCount)}` : `−${n(-deltaCount)}`),
  },
  add: {
    title: "Add cards",
    closeAria: "Close",
    // Short enough to show whole beside the Scan press at 360px; the field's name keeps the full sentence.
    searchPlaceholder: "Search any card",
    searchAria: "Search any card by name",
    resultsAria: "Cards matching your search",
    emptyBody:
      "Search through every card. Pick one and it goes on the list below. Set its printing, foil, and how many, then keep going.",
    emptyNote: "Nothing is saved until you press Save.",
    nothingYet: "Nothing on the list yet",
    uploadLead: "Have a file?",
    uploadInstead: "Upload it instead",
    /** No-collection entry S18: the way into Precons I own, in the empty state at both widths. */
    preconLead: "Own precon boxes?",
    preconPress: "Pick them",
    noResultsTitle: (searchText: string) => `No card is named “${searchText}”`,
    noResultsBody: "Check the spelling, or try part of the name.",
    searchFailed: "We couldn’t search just now. Check your connection and try again.",
    resultAdd: "↵ add",
    listHeading: (cardCount: number) => `On the list · ${n(cardCount)}`,
    newestFirst: "newest first",
    choosePrinting: "Choose a printing",
    needsPrinting: (card: string) => `Choose ${card}’s printing first`,
    printingChipAria: (card: string, printing: string) => `${card}, printing ${printing}. Change it.`,
    foil: "Foil",
    etched: "Etched",
    noFoil: "no foil printing",
    /** (scan finish F3) The question Foil asks on a line of two or more copies; `finish` is the chip's own word, lower-cased. */
    howManyFoil: (finish: string) => `How many are ${finish}?`,
    fewer: "Fewer",
    more: "More",
    countAria: (card: string) => `How many ${card}`,
    removeLineAria: (card: string) => `Take ${card} off the list`,
    owned: (have: number, after: number) => `you own ×${n(have)} → ×${n(after)}`,
    ownedElsewhere: (have: number) => `you own ×${n(have)} in other printings`,
    newToYou: "new to you",
    combined: (card: string, copyCount: number) => `${card} was already on the list · now ×${n(copyCount)}`,
    summary: (lines: number, copyCount: number, tokensAdded = 0) =>
      `${n(lines)} ${lines === 1 ? "line" : "lines"} · ${withTokens(copyCount, tokensAdded)}`,
    save: (copyCount: number, tokensAdded = 0) => `Save ${withTokens(copyCount, tokensAdded)}`,
    saving: "Saving…",
    retry: "Try again",
    discardTitle: (cardCount: number, tokensAdded = 0) =>
      `Discard ${discardCount(cardCount, tokensAdded)}?`,
    discardBody: "They’re not saved yet. Close now and the list is gone.",
    discard: "Discard",
    keep: "Keep adding",
    /** The list over the scanner's camera (scanner release): its heading. */
    review: "Review",
    /** The shelf's ✕, for a screen reader. */
    reviewClose: "Back to scanning",
    /** After a line's price when it holds more than one copy: "$4.99 each". The space is part of it. */
    each: " each",
    /** Clear, on the shelf: takes every line off the list, asked first. */
    clear: {
      press: "Clear",
      title: (copyCount: number) => `Clear ${copiesOf(copyCount)}?`,
      body: "They’re not saved yet.",
      /** Said to a screen reader once the list is empty. */
      done: "The list is empty.",
    },
    savedTitle: (copyCount: number, tokensAdded = 0) => `${addedCount(copyCount, tokensAdded)} added`,
    savedBodyTokens: (tokensAdded: number) => `${tokensAre(tokensAdded)} in your collection now.`,
    savedBody: (cardCount: number) => `${n(cardCount)} ${cardCount === 1 ? "card is" : "cards are"} in your collection now.`,
    countsAfter: (from: number, to: number) => `${n(from)} → ${cards(to)}`,
    addMore: "Add more",
    done: "Done",
    /** (new) The saved state's link to the entry it just wrote (B8). */
    seeInHistory: "See it in History",
    failed: "We couldn’t confirm those were added. Check your collection before you try again.",
    printingsFailed: "We couldn’t load that card’s printings. Try picking it again.",
    announceChoose: (card: string, printingCount: number) => `${card}: choose a printing. ${n(printingCount)} printings.`,
    announceAdded: (card: string) => `${card} added to the list`,
    announceSaved: (copyCount: number, tokensAdded = 0) => `${addedCount(copyCount, tokensAdded)} added to your collection`,
    /** The required printing step (B4a/B4m). */
    choose: {
      intro: (printingCount: number) => `Which printing are you adding? ${n(printingCount)} printings.`,
      regionLabel: "Printings",
      searchPlaceholder: "Set, code, or number",
      searchAria: "Search this card’s printings by set, code, or number",
      emptyBody: (setSearch: string, card: string) => `No printing of ${card} comes from a set matching “${setSearch}”.`,
      tileOwned: (copyCount: number) => `you own ×${n(copyCount)}`,
      /** The scanner's short list leads; this press adds every other printing after it (new, for /copy-review). */
      showAll: "Show all printings",
    },
  },
  // Edit copies and removal (§C/§D, R2 canvas): the handoff's strings. Lines marked (new) have no
  // key there and go to /copy-review.
  copies: {
    edit: "Edit copies",
    addToCollection: "Add to collection",
    none: "none",
    sheetTitle: "Edit copies",
    sheetSub: (card: string, copyCount: number, printingCount: number) =>
      `${card} · you own ×${n(copyCount)} in ${n(printingCount)} ${printingCount === 1 ? "printing" : "printings"}`,
    /** (new) The sub line for a card the player does not own yet. */
    sheetSubNone: (card: string) => `${card} · you own none`,
    addPrinting: "Add another printing",
    newPrinting: "New printing",
    newPrintingFirst: "Choose the new printing first",
    fixIntro: (printingCount: number) => `Which printing is this copy? ${n(printingCount)} printings.`,
    was: (from: string) => `was ${from}`,
    goesWith: (copyCount: number) => (copyCount === 1 ? "your 1 copy goes with it" : `your ${n(copyCount)} copies go with it`),
    printingChanged: (printingCount: number) => (printingCount === 1 ? "1 printing changed" : `${n(printingCount)} printings changed`),
    lastCopy: (card: string) => `That’s your last copy. Saving takes ${card} out of your collection.`,
    save: "Save",
    saving: "Saving…",
    retry: "Try again",
    saved: (card: string, copyCount: number) => `Saved. ${card} ×${n(copyCount)}.`,
    undo: "Undo",
    failed: "We couldn’t confirm that saved. Check your collection before you try again.",
    /** (new) A holding with no catalog printing behind it (a bare Name,Qty import). */
    noPrinting: "No printing recorded",
    /** (new) Reading the card's holdings, and the read failing. */
    loading: "Reading your copies…",
    loadFailed: "We couldn’t read your copies just now. Check your connection and try again.",
    /** (new) The collection moved while the sheet was open. */
    stale: "This card’s copies changed somewhere else, so the list is as it is now. Nothing was saved. Make your change again.",
    /** (new) The sheet's own discard question (B6), worded for changes rather than a list. */
    discardTitle: "Discard these changes?",
    discardBody: "They’re not saved yet. Close now and your copies stay as they were.",
    discard: "Discard",
    keep: "Keep editing",
    /** (new) Two lines would fold into more copies than one holding can hold. */
    tooMany: "That would be more copies than one printing can hold, so these two stay separate.",
    /** (new) An Undo went through but the list could not be refreshed. */
    undoneStale: "Undone. The list may show the old count until you refresh the page.",
    /** (new) The entry's time, as the revert confirmation spells it for the toast's Undo. */
    undoWhen: "today",
  },
  remove: {
    action: "Remove from collection",
    leaves: (card: string) => `${card} leaves your collection.`,
    confirm: (copyCount: number) => `Remove ${copies(copyCount)}`,
    /** Keeps what the confirm names: `Remove 1 copy` pairs with `Keep it`. */
    keep: (copyCount: number) => (copyCount === 1 ? "Keep it" : "Keep them"),
    toast: (card: string, copyCount: number) => `${card} removed · ${copies(copyCount)}`,
    undo: "Undo",
  },
  /**
   * Card scanning (plan `2026-10-16-card-scan.md`, handoff `card-scan · copy strings.ts`, /copy-review 2026-10-16).
   * The handoff's `index` block (D1–D5, a 27MB download and offline use) is gone: the server finds the card, so
   * scanning needs a connection and there is nothing to download. The list, the printing step, the combined notice
   * and the receipt are `add`'s.
   */
  scan: {
    press: "Scan",
    close: "Close the scanner",
    /** (new, for /copy-review) The server has no scan index yet (its 503 `no-index`): scanning cannot check a card. */
    notReady: "Scanning isn’t ready yet. Add cards by name for now.",
    /** A lookup that failed: a ToastFrame, and the viewfinder keeps scanning. */
    lookupFailed: "Couldn’t check that card. Hold it up again.",
    /** The detector or embedder would not load, or kept failing: nothing is being read. */
    noStart: "The scanner couldn’t start. Close it and try again.",
    /** No connection: scanning needs one now, and search still works once it is back. */
    offlineTitle: "You’re offline",
    offlineBody: "Scanning needs a connection to check each card. Search works again once you’re back online.",
    /**
     * (new, /copy-review 2026-11-14: all KEEP, verbatim from the loading addendum's strings file) The panel while the
     * scanner's two models download and warm up (`design_handoff_the99_card_scan/addendum-loading`). `firstLine` is
     * not drawn where the page has no Cache Storage, since every open there downloads again (READINESS item 10).
     */
    loading: {
      /** Loading L1: a model file downloading. */
      title: "Getting the scanner ready",
      /** Loading L1 and L2: under the bar. */
      firstLine: "This download occurs the first time you use the scanner on a device. After that it opens without the download.",
      /** Loading L1 and L2: the figure under the bar, in bytes; the done figure bold. */
      size: (done: number, total: number): CopyPart[] => [{ text: mb(done), strong: true }, { text: ` of ${mb(total)} MB` }],
      /** Loading L2: every model byte in; the runtime and warm-up finishing. */
      almost: "Almost ready",
      /** Loading L4: a cached open not ready after 400ms. The heading L4's bar is labelled by. */
      reopen: "Starting the scanner",
      /** The L1/L2 bar's accessible name. */
      barLabel: "Scanner download",
    },
    camera: {
      blockedTitle: "The camera is blocked",
      blockedBody: "Your browser isn’t letting The 99 use the camera. Allow it in your browser’s settings for this site, then press Scan again.",
      photosLine: "Or choose photos you’ve already taken, one card in each.",
      choosePhotos: "Choose photos",
      noWebcamTitle: "No camera we can use",
      noWebcamBody: "This computer has no webcam or your browser is blocking it for this site. Uploading photos works as well, one card per photo.",
      webcam: "Webcam",
      stop: "Stop",
    },
    mode: {
      label: "Printing",
      /** (renamed, for /copy-review) Hugh, 2026-10-16: Fast is Auto. */
      fast: "Auto",
      normal: "Normal",
      /** (reworded, for /copy-review) Auto adds with no press (Hugh, 2026-10-16), at the matched printing (#2146). */
      fastLine: "each card goes on the list as soon as it’s recognized, at the printing we matched. Cards can be changed before adding them to your collection.",
      /** (reworded, for /copy-review) Normal picks the printing in the camera (Hugh, 2026-10-16). */
      normalLine: "you choose each card’s printing here, as you scan it.",
    },
    view: {
      looking: "Show a card to the camera",
      unsure: "Hold it still",
      /** A card is seen but fills too little of the picture to match: said in place of `unsure`. */
      closer: "Move closer",
      unsureBody: "A card is identified once it stays the same for a moment.",
      add: "Add to the list",
      held: "Held",
      notSure: "Not sure. Which is it?",
      sleeves: "Sleeves and glare make this harder. Tilt the card away from the light.",
      noneOfThese: "None of these",
      /** (new, token scan pick, for /copy-review) The token pick's heading: a scanned token never adds by itself. */
      whichToken: "Which token is it?",
      /** (new, token scan pick, for /copy-review) Turns this read down; the camera reads on. */
      skip: "Skip",
      /** (new, for /copy-review) Normal's printing step: the card read is not the one in hand. */
      notThis: "Not this card",
      /** (new, for /copy-review) Normal's printing step: takes the printing selected (the best scored one, at first). */
      addPrinting: "Add this printing",
      /** (new, for /copy-review) Normal's printing step while the card's printings load. */
      loadingPrintings: "Loading its printings…",
      /** (new, for /copy-review) Auto: a card just added that never left the frame; a second copy needs it out first. */
      takeOut: "To add another copy, take this one out of the frame first.",
      darkTorch: "It’s dark, so cards may read slowly. Turn on your light in the top right.",
      darkNoTorch: "It’s dark, so cards may read slowly. Move closer to better lighting.",
      light: "Light",
      /** (new, for /copy-review) Auto: a card shown as added came back off the list, its printings unread (Hugh, 2026-10-16). */
      removed: (name: string) => `${name} came off the list: we couldn’t load its printings. Show it again to retry.`,
      next: "Next card.",
      /** The tray's count, the figure bold as drawn. */
      onList: (cardCount: number): CopyPart[] => [{ text: n(cardCount), strong: true }, { text: " on the list" }],
      emptyList: "Nothing on the list yet",
      review: (cardCount: number) => `Review ${n(cardCount)}`,
      /** Review with nothing on the list: held, so it names no count. */
      reviewEmpty: "Review",
    },
    again: {
      stillOn: (copyCount: number) => `✓ On the list · ×${n(copyCount)}`,
      addAnother: "Add another copy",
      already: (copyCount: number) => `×${n(copyCount)} on the list already`,
      addSecond: "Add a second copy",
    },
    fix: {
      question: "Which card was it? These are the closest to your scan.",
      /** The fix region's and the tiles' name, for a screen reader. */
      regionLabel: "Which card was it?",
      yourScan: "Your scan",
      onList: "On the list",
      search: "Search for it instead",
    },
    photos: {
      read: (photoCount: number) => (photoCount === 1 ? "1 photo read" : `${n(photoCount)} photos read`),
      sure: "Sure",
      notSure: "Not sure",
      pick: "Pick below",
      photoOf: (photoNumber: number, photoTotal: number) => `photo ${photoNumber} of ${photoTotal}`,
      addSure: (cardCount: number) => (cardCount === 1 ? "Add the sure one" : `Add the ${n(cardCount)} sure ones`),
      more: "Choose more photos",
      /** The photo's own thumbnail, beside what it was read as. */
      yourPhoto: "Your photo",
      /** A photo that gave no card: none found in it, a file the browser can't open, or a lookup that never answered. */
      noCard: "No card found in this photo",
      /** A lookup that never answered, said once in a ToastFrame. The row reads as no card. */
      lookupFailed: "Couldn’t check that photo. Choose it again.",
    },
  },
} as const;

/**
 * (scan finish F3) The words of the `◆ Foil ▾` count dropdown: Sort ▾'s own block, with the trigger, the sheet's
 * title and the rows' names put to the question. `finish` is the chip's own word (`add.foil`, `add.etched`).
 */
export function finishCountCopy(finish: string): FilterPanelCopy {
  const ask = collectionEditCopy.add.howManyFoil(finish.toLowerCase());
  return {
    ...collectionFilterCopy.sort,
    triggerLabel: `\u25c6 ${finish}`,
    triggerOne: undefined,
    triggerOnePrefix: undefined,
    triggerAriaCollapsed: `${finish}: ${ask}`,
    triggerAriaWithSelection: () => `${finish}: ${ask}`,
    panelAriaLabel: ask,
    sheetTitle: ask,
    groupDefault: ask,
    groupSelected: () => ask,
    optionAria: (count: string) => `${count} ${finish.toLowerCase()}`,
  };
}
