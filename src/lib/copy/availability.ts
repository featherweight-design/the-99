// src/lib/copy/availability.ts — card availability block (#43).
// Shape follows src/lib/copy/decks-builder.ts: flat const object, functions for
// interpolated strings, no JSX. Counts are taken as raw numbers and both
// interpolated and branched on for singular/plural here; what this module does
// NOT do is locale-format them, unlike issue-inspector.ts's toLocaleString
// calls. Every count it renders is a deck or card tally in the low hundreds, so
// there is no separator to get wrong. Voice: Kitchen Table — utility copy stays
// straight; the two expressive moments are marked.
//
// VOCABULARY IS LOAD-BEARING. "free" and "in use" are the two nouns. If the
// product ever prefers "available", it is a swap of `free` → `available` in
// EVERY string below at once — never on one surface. "Deck tax" is banned
// (collides with commander tax). Nothing here may assert where a physical card
// is: we describe LISTS, never boxes, binders or sleeves.
//
// EVERY STATE THAT NAMES A DECK SHIPS A SIBLING THAT DOESN'T (R5 §8). Three
// states name a deck — hard, hard-multi and over — and a degraded read can
// strip the name from any of them, so the count-only variant is part of the
// state rather than a fallback bolted on later. Both siblings take the same
// `CountOnly` suffix, so the next state's author copies a pattern instead of
// inventing one. Silence is the default for a FREE card, never for a degraded
// one.
//
// SELF-EXCLUSION (addendum 2 / R3). On a deck's own decklist the marker scores
// against every deck EXCEPT that one — both severities, no special case. A deck
// holding a card is not competition for itself, and "none free — in Atraxa"
// rendered inside Atraxa names the deck the player is already inside. The soft
// copy already said "other brews" for this reason. Two consequences:
//   • inside a committed deck the HARD state is unreachable — a second committed
//     claim on one copy is over-commitment, so it presents as `overAlsoIn`.
//   • /collection and the commander surfaces have no current deck, so no
//     exclusion applies there; they compute against everything, as in #43.

// §3's over-committed line: the to-do card's spoken-for-twice row (deck messages A6).
const spokenForTwice = (n: number) =>
  n === 1
    ? "1 card here is spoken for twice"
    : `${n} cards here are spoken for twice`;

/**
 * `short N`, the figure always drawn (Hugh, 2026-09-28). `bareOne` is the deck page's own list alone:
 * a card there is nearly always one copy short, and `short` says it. Everywhere else the reader is
 * looking across decks or at candidates, and how many copies to find is what they need.
 */
function shortWord(shortBy: number, bareOne = false): string {
  return bareOne && shortBy === 1 ? "short" : `short ${shortBy}`;
}

export const availabilityCopy = {
  // ── The marker itself ─────────────────────────────────────────────────
  // Four states. `free` renders NOTHING — there is no string for it, on
  // purpose, so a future edit cannot accidentally give silence a label.
  marker: {
    // soft: free > 0, soft > 0
    soft: (softQty: number) =>
      softQty === 1 ? "1 in a draft" : `${softQty} in a draft`,
    softAria: (softQty: number) =>
      softQty === 1
        ? "1 copy is on a draft"
        : `${softQty} copies are on drafts`,

    // hard: free = 0. Names the claiming deck ONLY when there is exactly one.
    // "none" rather than "0": every neighbouring number on these surfaces is a
    // quantity you can act on (`54 owned · 8 to buy`, `×3`), and a leading 0
    // beside them reads as one more tally rather than as an absence.
    hard: "none free",
    hardIn: (deckName: string) => `none free, in ${deckName}`,
    hardMulti: (deckCount: number) =>
      deckCount === 1 ? "none free, in 1 deck" : `none free, across ${deckCount} decks`,
    hardAria: (deckName: string) =>
      `no free copies; this one is in your ${deckName} deck`,
    hardMultiAria: (deckCount: number) =>
      deckCount === 1
        ? "no free copies; they are on 1 of your decks"
        : `no free copies; they are on ${deckCount} of your decks`,
    hardAriaCountOnly: "no free copies",

    // over: free < 0. Never names decks — it is a count problem, not a location.
    // One deck CAN be the whole demand: "any number" cards (Relentless Rats,
    // Nazgûl) let a single list claim nine copies of something you own four of.
    // "also in" throughout, matching overAlsoIn below: one grammar for the
    // over clause, whether the second claimant is named or counted.
    //
    // The count is always drawn (Hugh, 2026-09-28), which reverses 2026-09-26's "only above one"
    // everywhere but the deck page's own list: see `shortWord`. The aria strings below keep the
    // count whatever the label does.
    over: (shortBy: number, bareOne = false) => shortWord(shortBy, bareOne),
    overWithDemand: (shortBy: number, deckCount: number, bareOne = false) =>
      deckCount === 1
        ? `${shortWord(shortBy, bareOne)}, also in 1 deck`
        : `${shortWord(shortBy, bareOne)}, also in ${deckCount} decks`,
    overAria: (shortBy: number, deckCount: number) =>
      deckCount === 1
        ? `1 of your decks includes this card and you own ${shortBy} too few`
        : `${deckCount} of your decks include this card and you own ${shortBy} too few`,
    overAriaCountOnly: (shortBy: number) =>
      `you own ${shortBy} too few for the decks that include it`,

    // On a deck's OWN list the current deck is excluded from the marker, so
    // "also in N decks" would count the deck the player is standing in. Name the
    // other claimant instead. Decklist-of-the-holder only.
    overAlsoIn: (shortBy: number, otherDeck: string, bareOne = false) =>
      `${shortWord(shortBy, bareOne)}, also in ${otherDeck}`,
    overAlsoInAria: (otherDeck: string) =>
      `your ${otherDeck} deck also includes this card and you don’t own enough for both`,

    // Tile caption line (sits under the type line, not on the art).
    tileInUse: (deckName: string) => `in use: ${deckName}`,
    tileOver: (deckCount: number) =>
      deckCount === 1 ? "also in 1 deck" : `also in ${deckCount} decks`,
  },

  // ── Surface 1 · commanders list ───────────────────────────────────────
  ranking: {
    // The control's own label, segments and aria live in `lanes.ts` under
    // `commandersCopy.availability`, which is what `availability-control.tsx`
    // renders. A second set here said "Score against · Everything I own ·
    // What’s free" and reached no screen, so it read as the shipped name for a
    // control that has never carried it. Removed with the rename rather than
    // left to contradict it.
    //
    // Only those five. `freeNoteLong`, `subtitleAll` and `subtitleFree` below
    // are dead too — the two-lane split retired the subtitle they fed — but
    // they do not NAME this control, so they belong to the dead-key cleanup
    // this change deliberately leaves alone rather than to the rename.
    //
    // Shown only in the `free` state, under the control.
    freeNote:
      "Cards sleeved into a committed deck don’t count toward these scores.",
    // The long form's second sentence repeats the first's subject and verb, so
    // the contrast lands on the one word that changed. The drawn version
    // ("Unfinished brews still do.") made the reader go back for its subject.
    freeNoteLong:
      "Cards sleeved into a committed deck don’t count toward these scores. Cards in a draft still do.",
    subtitleAll: "ranked by fit",
    subtitleFree: "ranked by what’s free",
    // Announced on the list’s existing live region when the toggle flips.
    //
    // Names the mode with the words the control itself uses, which it did not:
    // it said "what’s free" and "everything you own" while the segments on
    // screen read `Free cards only` and `All my cards`, so a screen-reader user
    // was given a second name for one control. "Ranked from" rather than
    // "Re-ranked", because free mode also decides which commanders the list
    // holds, and the count beside it is what moved.
    announce: (mode: "all" | "free", commanderCount: number) =>
      `${
        mode === "free" ? "Ranked from free cards only" : "Ranked from all my cards"
      } · ${commanderCount === 1 ? "1 commander" : `${commanderCount} commanders`}`,
  },

  // ── The receipt line (surfaces 1 and 2) ───────────────────────────────
  // OPEN ITEM 7: the line ALWAYS renders; only the second clause is
  // conditional. Row height never changes between players.
  receipt: {
    fit: (cardCount: number) =>
      cardCount === 1 ? "1 of your cards fits" : `${cardCount} of your cards fit`,
    fitFree: (cardCount: number) =>
      cardCount === 1 ? "1 of your cards is free" : `${cardCount} of your cards are free`,
    // Appended when inUse > 0. Callers join with ' · '.
    inUse: (cardCount: number) => `${cardCount} already in use`,
    inUseShort: (cardCount: number) => `${cardCount} in use`,
    wantedByDraft: (cardCount: number) =>
      cardCount === 1 ? "1 wanted by a draft" : `${cardCount} wanted by a draft`,
    // Score delta, `free` ranking only, only where the score moved.
    delta: (drop: number) => `↓${drop}`,
    deltaFrom: (drop: number, was: number) => `↓${drop} from ${was}`,
    deltaAria: (drop: number, was: number) =>
      `${drop} points lower than its score against everything you own, ${was}`,
    altScore: (score: number) => `${score} scoring what’s free`,
  },

  // ── Surface 2 · commander detail disclosure ───────────────────────────
  detail: {
    disclosureAria: (cardCount: number) =>
      cardCount === 1 ? "Show which 1 card is in use" : `Show which ${cardCount} cards are in use`,
    disclosureCollapseAria: "Show all matching cards again",
    hint: "Tap to see which, and where they went.",
    // Expressive-adjacent, but this is the sentence that must not overclaim.
    // It describes LISTS. Never "in a box", "on a shelf", "sleeved up right now".
    expandedFor: (cardCount: number) =>
      cardCount === 1
        ? "This one is sleeved into a deck you’ve committed. You can still build with it. You’d be taking it out of something."
        : `These ${cardCount} are sleeved into decks you’ve committed. You can still build with them. You’d be taking them out of something.`,
    sectionInUse: (cardCount: number) => `In use: ${cardCount}`,
    sectionFree: (cardCount: number) => `Free to build with: ${cardCount}`,
    filteredHeading: (cardCount: number) => `Showing the ${cardCount} in use`,
    showAll: (cardCount: number) => `show all ${cardCount}`,
    listHeading: "Cards you own that fit",
    announceExpanded: (cardCount: number) =>
      cardCount === 1
        ? "Showing the 1 card already in use"
        : `Showing the ${cardCount} cards already in use`,
    announceCollapsed: (cardCount: number) =>
      cardCount === 1 ? "Showing the 1 matching card" : `Showing all ${cardCount} matching cards`,
  },

  // ── Surface 4 · the over-committed row ────────────────────────────────
  // The to-do card's spoken-for-twice row (deck messages A6), the band it was. Renders ONLY when
  // count > 0. Not an error: no dismiss, no retry. Straight, and the fact alone: it used to close on
  // a shrug ("Nothing’s broken here…"), which H21 cut, because the facts stand on their own.
  deckSummary: {
    heading: spokenForTwice,
    /** One card, named when a claiming deck is (copy-review row 16). */
    headingOne: (cardName: string) => `${cardName} is spoken for twice`,
    // The title names the card, so the body opens on `It` (row 17). The reassurance tail is gone
    // (H21, Hugh's walk 2026-10-02): refresh.ts's voice rule forbids explaining that a state is fine.
    bodyOne: (deckCount: number, ownedQty: number) =>
      `It’s on ${deckCount === 1 ? "1 committed deck" : `${deckCount} committed decks`} and you own ${ownedQty === 1 ? "one" : ownedQty}.`,
    // Row 18: the title already says how many, and "Both" would be false at three.
    bodyManyShort: "Each is on more committed decks than you have copies.",
    /** The row's press: the visible verb, and its full name (row 8). */
    press: "Shopping",
    pressAria: (cardCount: number) => (cardCount === 1 ? "See it in Shopping" : "See them in Shopping"),
    /** Held copies P1 (R2): the rest of the spoken-for cards, under the one pull row. Never "1 more cards". */
    headingMore: (cardCount: number) =>
      cardCount === 1 ? "1 more card is spoken for twice" : `${cardCount} more cards are spoken for twice`,
    /** Held copies P1–P3 (R2): the one deck holding 3 or more of this list's spoken-for cards, and its Pull these. */
    heldIn: {
      title: (cardCount: number, deck: string) => `${cardCount} cards are in ${deck}`,
      /** `buy`: what second copies of those cards would cost, already formatted. */
      body: (buy: string) => `Pull them, or buy copies for ${buy}.`,
      press: "Pull these",
      pressAria: (cardCount: number, deck: string) =>
        cardCount === 1 ? `Pull 1 card from ${deck}` : `Pull ${cardCount} cards from ${deck}`,
      /** The press threw (a network or database failure): nothing moved, and the row stays. */
      failed: "We couldn’t pull those. Nothing moved.",
      /** The receipt counts only what moved (P2). */
      toast: (cardCount: number, deck: string) =>
        cardCount === 1 ? `1 pulled from ${deck}` : `${cardCount} pulled from ${deck}`,
      undo: "Undo",
      /** Spoken while the Undo waits (the button keeps its word and draws the busy edge). */
      undoing: "Undoing…",
      undone: (cardCount: number, deck: string) => `${cardCount} back in ${deck}`,
      /** The Undo refused because that deck moved on since (its draft committed, or a pulled card's row edited). */
      undoRefused: (deck: string) => `Couldn’t undo: ${deck} has changed since the pull. Nothing changed.`,
    },
  },

  // The quick-add row's accessible name lives on the shipped signature in
  // decks-builder.ts, not here — one rowAria, extended in place, so the two
  // cannot drift. `rowOwned` there is UNCHANGED; the marker rides it, joined
  // with ' · ' by the caller, rather than claiming a column of its own.

  // ── Degraded availability read ──────────────────────────────────
  // /commanders only: reuses the shipped DegradedBanner (amber left border,
  // "Retry now"). The builder surfaces fail QUIET — no banner, no message, the
  // marker is simply absent, which is the same thing a player with no
  // commitments sees. A banner is owed only where the failure changes what a
  // control means.
  degraded: {
    heading: "We can’t see your decks right now",
    body: "Ranking and Fit are unaffected. We just can’t tell which cards are already in a deck, so Free cards only is unavailable until this comes back.",
    retry: "Retry now",
    segmentDisabledAria:
      "Free cards only is unavailable. We can’t read your decks right now",
    // Both reads down: ONE banner, two sentences, one Retry. Never two banners.
    bodyWithSynergy:
      "Synergy data and deck contents are both unavailable. Ranking continues on your cards and the roles they fill, and Free cards only is unavailable until they come back.",
    // The same state when only SOME commanders lost their synergy data: the rest
    // are scored whole, so the sentence must not say the whole ranking fell back.
    bodyWithSomeSynergy:
      "Synergy data is unavailable for some commanders, and deck contents are unavailable. Those commanders are ranked on your cards and the roles they fill, and Free cards only is unavailable until deck contents come back.",
    // /collection has no ranking to mislead, so it fails QUIET — markers absent,
    // Availability trigger disabled with this reason. No banner there.
    collectionFilterDisabledAria:
      "Filtering by availability is unavailable. We can’t read your decks right now",
  },

  // ── /collection (addendum 2) ──────────────────────────────────
  // COUNT-ONLY on both views. Neither the fixed row grid nor the tile caption
  // has room for a proper noun, so collection reuses marker.soft / marker.hard
  // (never marker.hardIn or hardMulti) and the deck name appears in card detail
  // only. Do not "restore" the deck name here without widening a shipped grid.
  collection: {
    // Filter menu. Nothing defaults on; zero-count options render aria-disabled
    // rather than being removed — a menu that changes length between players is
    // worse than one with dim rows.
    filterLabel: "Availability",
    filterFree: "Free",
    filterSoft: "Wanted by a draft",
    filterHard: "In use",
    filterOver: "Over-committed",
    filterOptionAria: (label: string, cardCount: number) =>
      `${label}, ${cardCount === 1 ? "1 card" : `${cardCount} cards`}`,
    filterEmptyOptionAria: (label: string) => `${label}, no cards`,
    // Chips reuse the shipped chip row; glyph is the chip's leading dot.
    chipRemoveAria: (label: string) => `Remove filter: ${label.toLowerCase()}`,
    // Row label extends the shipped one — clause lands LAST, after set/rarity.
    // A free card passes no `availability` and produces today's string
    // byte-for-byte. Note this signature takes it fifth, after `setAndRarity`;
    // the quick-add rowAria in decks-builder.ts takes it fourth. The clause
    // lands last in both, which is the part that has to match.
    rowAria: (
      name: string,
      typeLine: string,
      copyCount: number,
      setAndRarity: string,
      availability?: string | null,
      /**
       * The card's standing bracket facts, already joined. Placed straight after the
       * NAME rather than at the end, because it describes the card and everything
       * following it describes this player's copies — and the drawn glyph is
       * aria-hidden precisely so this clause can sit where the reading order wants it.
       */
      facts?: string | null,
      /**
       * Combo awareness state 1, and it lands LAST for the same reason the availability
       * clause does: it is about this player's copies — two halves owned and unassembled —
       * rather than about the card.
       *
       * It is also the only voicing. The drawn clause REPLACES the visible type line, and its
       * glyph is aria-hidden, so a row without this would lose the sentence entirely while
       * still reading the type line this clause is standing in for.
       */
      combo?: string | null,
    ) =>
      `${name}${facts ? `, ${facts}` : ""}, ${typeLine}, ` +
      `${copyCount === 1 ? "1 copy" : `${copyCount} copies`}, ${setAndRarity}` +
      (availability ? `, ${availability}` : "") +
      (combo ? `, ${combo}` : ""),
    // Heads the allocation receipt. Describes a list, never a location. Deck
    // names are NOT in this block's copy: the marker inside it is `nameless` and
    // the naming happens in the claim rows below, so there is no deck-name
    // interpolation to look for in these keys.
    detailHeading: "In your collection",
    // The named deck is a link here, and only here. Its visible text is a bare
    // proper noun that truncates, so the link's own name has to say what it
    // opens.
    detailDeckLinkAria: (deckName: string) => `Open the ${deckName} deck`,
    // The allocation receipt (#353). The old block gave a total and a state and
    // nothing between them: "×17 · 1 in a brew" left a reader to guess whether
    // the other sixteen were spoken for. These keys are one sentence in three
    // parts — the total above, where the copies went, and what that leaves —
    // and the parts have to add up on screen, so every count below comes
    // straight from the query rather than being derived here.
    //
    // COMMITTED DECKS HOLD, DRAFTS WANT. That is the whole model in two
    // verbs, and it is the same distinction `receipt.wantedByDraft` draws. A
    // committed deck has the card; a draft has asked for it and holds
    // nothing yet. Do not level these to one verb: the difference between them
    // is exactly what `free` counts.
    detailClaimsHeading: "In your decks",
    detailClaimHolds: (copyCount: number) => `holds ${copyCount}`,
    detailClaimWants: (copyCount: number) => `wants ${copyCount}`,
    // A COMMITTED deck whose draft has the card and whose sleeved version does not
    // (`loadDraftWants`). Not `in a draft`, which this file and About already spend on an
    // uncommitted deck; `in the draft` is swap tools' word for a committed deck's draft. No
    // count: the row holds nothing and no figure in the block counts its ask.
    detailClaimInDraft: "in the draft",
    // ALLOCATION IS A THIRD AXIS AND TAKES A THIRD PAIR — the card assignments
    // handoff's vocabulary ruling 4, verbatim: keying `holds` / `wants` on who
    // got the copy would make `wants 1` mean "committed but lost the copy" on one
    // row and "not committed at all" on the next. These two words are the ones
    // `/decks/[id]/changes` already draws for this question, borrowed rather than
    // re-coined so one axis has one vocabulary.
    //
    // Drawn only while the card is contested: with copies enough for everyone,
    // `gets it` on every row is a word per row saying nothing.
    detailClaimGets: "gets it",
    detailClaimBuys: "buys it",
    // A deck the player picked to get a copy (several picks): it replaces `gets it`, since a pick
    // always gets one, and names the authorship the word `gets` cannot.
    detailClaimYourPick: "your pick",
    // The folded case: some of the ask covered, the rest bought. A bare `gets it`
    // would claim the whole ask was covered, and `buys it` that none of it was.
    detailClaimGetsPartial: (allocated: number, wanted: number) =>
      `gets ${allocated} of ${wanted}`,
    // Reads under the deck rows and must reconcile with the ×N above it:
    // `inUse + free === owned` off-decklist, which is the only place this
    // renders. Both halves always print, zeroes included — the line is an
    // accounting, and a dropped term makes the reader do the subtraction.
    detailSplit: (inUse: number, free: number) => `${inUse} in use · ${free} free`,
    // Over-committed: the split above would have to print a negative, so the
    // arithmetic is stated as the comparison it actually is.
    //
    // `by finished lists` was cut on 2026-09-16. It qualified the figure against
    // the brews in the rows above, and `detailDraftsUncounted` now says exactly
    // that one line below in a sentence, so the qualifier restated the next
    // line. With no brew in the list there is nothing for it to disambiguate.
    detailSplitOver: (wanted: number, owned: number) =>
      `${wanted} wanted · you own ${owned}`,
    // THE NOTES DO NO ARITHMETIC (#355). The split line above them already
    // accounts for every copy, and the note's job is the consequence. The soft
    // note used to read "A copy is free — the other is on a list you haven't
    // finished", which asserts a collection of exactly two and was drawn under a
    // ×17. Nothing here may imply a count the block has not printed.
    detailHardNote:
      "You can still build with it. You’d be taking it out of something.",
    // Count-aware because the number of
    // brewing claimants is the one figure this sentence turns on, and a single
    // form has to lie about one of the two cases.
    //
    // Scoped to the lists that WANT it, not to the rows above. The soft state is
    // `free > 0 && soft > 0`, which permits a committed deck holding copies at the
    // same time, so the design's "none of those lists is finished" would read as
    // a claim about every row on screen and contradict the ones marked `holds`.
    // `wants` is the same verb `detailClaimWants` prints, so the sentence points
    // at its rows rather than describing them.
    //
    // Both branches close on "gets it", singular. `draftCount` counts LISTS, not
    // copies, so "gets them" would imply a number of copies the block has not
    // printed — the same rule the note's own header states.
    detailSoftNote: (draftCount: number) =>
      draftCount === 1
        ? "Nothing to sort out yet. The deck that wants it is still a draft. Whichever you sleeve first gets it."
        : "Nothing to sort out yet. The decks that want it are still drafts. Whichever you sleeve first gets it.",
    // Why the shortfall above is smaller than the rows suggest. `short N` counts
    // committed decks only, deliberately — nothing is sleeved in a brew, so no copy
    // has gone anywhere — and a reader looking at five lists wanting one card has
    // no way to tell that from a miscount. This says which lists were left out and
    // why, and prints no figure of its own beyond the count of them.
    //
    // Drawn only where a committed deck is already involved. In the soft state
    // every claimant is a brew and `detailSoftNote` is the whole story, so this
    // would repeat it.
    detailDraftsUncounted: (draftCount: number) =>
      draftCount === 1
        ? "The draft isn’t counted: nothing is sleeved in it yet."
        : `The ${draftCount} drafts aren’t counted: nothing is sleeved in them yet.`,
  },

  // ── Deck detail roll-up (addendum 2) ─────────────────────────────
  // The over-committed half is the to-do card's spoken-for-twice row (`deckSummary`). The counts
  // are disjoint: a card is either over-committed or softly claimed, never both. The soft count is
  // pre-99 only; at 99 and above the deck's own claims go hard and any real conflict has already
  // promoted itself. The soft half is a segment of the to-do card's foot, absent at zero.
  deckRollup: {
    // The to-do card's foot segment (deck messages A6 soft, copy-review row 26). Out of the red
    // row's company, so it needs no "more".
    softFoot: (cardCount: number) => (cardCount === 1 ? "1 in another draft too" : `${cardCount} in other drafts too`),
    // What the segment opens: the pass sheet's other-drafts form (deck messages PR 3, `Pass Sheet.dc.html`).
    // The eyebrow is also the way back from a card stacked on it (`← In other drafts too`); the body is
    // the sheet's sentence, under its `{n} cards` title.
    sheetEyebrow: "In other drafts too",
    sheetCloseAria: "Close In other drafts too",
    softBody:
      "Nothing to sort out yet. None of those is past a draft either. Whichever you sleeve first gets them.",
  },
} as const;
