/**
 * src/lib/copy/top-off.ts — #360, folding #359 and #361.
 *
 * ADDS and REPLACES inside synergyCopy.lastSlots. The heading is untouched;
 * three strings are deleted with the controls they named (see the REPLACES
 * block at the foot of this file). recommendations.ts loses its six
 * fill.provenance* sentences to the ledger, and fill.fillingRows moves here as
 * commit.inFlight.
 *
 * Every count in here carries its denominator in the same string. No
 * percentage is used for a count; the inclusion figure is a percentage because
 * it is a percentage of decks, and it is the shipped synergy row's own atom.
 */

import { synergyCopy } from "./synergy-discovery";
import { ordinal } from "./deck-analysis";
// TYPE-ONLY, so this copy module still imports no runtime code but the noun table's
// completeness is the type system's claim rather than a comment's.
import type { CompositionTargets } from "../profile/types";

// Counts arrive already stringified from the callers, so the singular test is
// against "1" rather than a number. Applied by eng where the handoff pluralised
// unconditionally, and flagged to Design for ratification — the same call, and
// the same helper shape, as `plural` in decks-builder.ts. A deck one card short
// of full otherwise reads "Add 1 cards" and "1 slots stay open".
const plural = (countText: string, one: string, many: string) =>
  `${countText} ${countText === '1' ? one : many}`;

export const topOffCopy = {
  // ── The strip, closed ─────────────────────────────────────────────────
  strip: {
    /** The door. A verb that opens something, not a verb that does something —
     *  the whole of #360 scope 1 is in the difference. `Choose` also names the
     *  player as the one choosing, which the two shipped CTAs did not. */
    open: (slotCountText: string) => `Choose the last ${slotCountText}`,
    openAria: (slotCountText: string) =>
      `Choose the cards for the last ${plural(slotCountText, 'slot', 'slots')}`,
    close: 'Close the list',
    /** ENG-ADDED. The canvas truncates the label to one word at 390px, where
     *  the strip head has a single line to give. A visual truncation, not a
     *  second control: strip.close is still the spoken name. */
    closeShort: 'Close',
    /** The to-do card row's press (handoff `deck_messages`); `openAria` is its spoken name and
     *  `open(n)` the row's title. */
    openShort: 'Choose',

    /** The row's body: the pool, and how many of it the player can sleeve. It states the SEEDED
     *  figure (owned candidates with a free copy, clamped to the open slots), never the owned one,
     *  and it names the pool rather than promising ticks: the seed asks the real fill, which can
     *  spend slots on cards the player does not own. A seed of zero is two opposite facts, owned
     *  none or every copy sleeved elsewhere, and the caller picks between them on the OWNED count. */
    rowBody: (candidateCountText: string, seededCountText: string) =>
      `${plural(candidateCountText, 'candidate', 'candidates')} ranked by synergy. ${seededCountText} you can sleeve.`,
    /** Top-off refresh T4: the roles the deck is short of that the list has a card for, most short first, then the
     *  seeded figure. Today's `rowBody` when nothing is short. */
    rowBodyShort: (roles: readonly string[], seededCountText: string) => {
      const list = roles.length <= 2 ? roles.join(' and ') : `${roles.slice(0, -1).join(', ')} and ${roles[roles.length - 1]}`;
      return `Short on ${list}. ${seededCountText} from your collection fit.`;
    },
    rowBodyNoneOwned: (candidateCountText: string) =>
      `${plural(candidateCountText, 'candidate', 'candidates')} ranked by synergy. You own none of them.`,
    rowBodyNoneFree: (candidateCountText: string) =>
      `${plural(candidateCountText, 'candidate', 'candidates')} ranked by synergy. Every copy you own is in another deck.`,

    /** The ran-out row's press. Its name carries the why, so the body does not have to. */
    exhaustedPress: 'Consider',
    exhaustedPressAria: 'Find cards to buy in Consider',

    /** The pool is empty because every ranked card ARGUES AGAINST itself.
     *
     *  `synergyCopy.lastSlots.exhaustedBody` says there was nothing left that
     *  EDHREC ranks for this commander. That is one reason
     *  a pool can be empty, and since the negative tail is cut it is no longer
     *  the only one: a deck holding every positively-ranked card leaves a
     *  ranking that is entirely negative, which is reachable late in a build and
     *  not rare. Printing `nothing EDHREC ranks` there is false — EDHREC ranked
     *  them, and what it said was that they belong in this deck less than in
     *  decks generally.
     *
     *  No figure, and no offer to show them: the rows are cut because the
     *  evidence is against them, and a control that reinstated them would spend
     *  a decision on the cards with the weakest case in the list. */
    exhaustedAllNegative:
      'Everything left that EDHREC ranks for this commander is played less here than in decks generally, so there is nothing worth suggesting.',
  },

  // ── The list, open ────────────────────────────────────────────────────
  list: {
    /** Accessible name for the checkbox group. Carries both counts, because a
     *  reader cannot see the head. */
    groupAria: (candidateCountText: string, slotCountText: string) =>
      `${plural(candidateCountText, 'candidate', 'candidates')} for the last ${plural(slotCountText, 'slot', 'slots')}`,

    head: (tickedCountText: string, slotCountText: string, candidateCountText: string, untouchedCountText: string) =>
      `${tickedCountText} of ${plural(slotCountText, 'slot', 'slots')} selected · ${plural(candidateCountText, 'candidate', 'candidates')}, ${untouchedCountText} untouched`,
    headMobile: (tickedCountText: string, slotCountText: string) => `${tickedCountText} of ${slotCountText} selected`,

    clearTicks: 'Clear all selections',

    /** Column headers. The two figures sit under them at both widths on
     *  desktop; at phone they are labelled by the aria name instead. */
    colCard: 'Card',
    /** ENG-ADDED. The canvas draws this header over the cost track, but the
     *  handoff's own copy file omitted the key; the word is Design's. */
    colCost: 'Cost',
    colSynergy: 'Synergy',
    colDecks: 'Decks',
    ordering: 'ranked · synergy, then inclusion, then name',
    /** Top-off refresh T2: the order line once the list is grouped. */
    orderingGrouped: 'grouped by what the deck is short of · ranked by synergy in each',
    /** Top-off refresh T1: the Maybeboard group's clause, where a role group states its coverage. */
    maybeClause: 'your shortlist for this deck',

    /** The cap. Says what to do rather than only what is forbidden, and is the
     *  aria-describedby target of every inert tick box, so a reader who tabs
     *  into one hears why.
     *
     *  The count is deliberately absent, against the file's own
     *  denominator-in-every-string rule. It led this line as "31 of 31 slots
     *  ticked", which is `head` word for word at desktop and `headMobile` word
     *  for word in the bar directly under it, so the one thing the line was for
     *  arrived third, behind a figure already on screen twice. */
    cap: 'Deselect one to swap another in',

    /** The row's accessible name. All four visual atoms are aria-hidden, so
     *  this is the only place the marks are spoken. */
    rowAria: (
      name: string,
      ownership: string,
      synergyPointsText: string,
      inclusionPercentText: string,
    ) => `${name}. ${ownership} Synergy plus ${synergyPointsText} points. In ${inclusionPercentText} of decks.`,
    /** Three ownership clauses for the above, matching the three occupancies of
     *  the availability slot. The price is spoken; the collapsed-glyph problem
     *  does not exist here because the tag never collapses on this surface. */
    ownedClause: (copyCountText: string) => `×${copyCountText} in your collection.`,
    /** Own it, every copy sleeved elsewhere — the marker's count-only state.
     *  Spoken as a fact, never as a warning: it does not gate the tick. */
    committedClause: (copyCountText: string) => `×${copyCountText} in your collection, none free.`,
    /** The price is dropped rather than placeholdered when the feed has never
     *  stocked the card or the read failed. src/lib/copy/price.ts owns that
     *  rule: silence is the state, and there is no string for "—" or "$0.00".
     *  Design's wording is untouched; only the figure leaves. */
    unownedClause: (price: string | null) =>
      price === null ? 'Not in your collection.' : `Not in your collection, ${price}.`,

    /** The cost is spoken from CostPips' own sr-only alternative — the SHIPPED
     *  string, reused, and read before the ownership clause. It is never
     *  capped: the +N pip truncates the drawing, not the sentence, and a reader
     *  who cannot see the track is the one reader for whom truncation is not a
     *  density trade. No string is added here; manaCopy.costAria is the source. */

    /** A tick that stops being legal while the list is open. It unticks
     *  itself, keeps its slot, and says which rule caught it. */
    illegalInDeck: 'already in the deck',
    illegalColour: 'not in these colors',
    illegalUntickable: 'can’t be selected',

    /** A decline. Lifted from the tuning card's dismissed row, deliberately:
     *  same act, same shape, same words, and no question asked. */
    declined: 'not this one',
    restore: 'Show it again',
    restoreAria: (name: string) => `Put ${name} back on the list`,
    /** Ratified by Design in the R1 addendum, verbatim: the trigger it names is
     *  now drawn, and the string it was invented as is the one that ships. */
    declineAria: (name: string) => `Set ${name} aside`,

    /** The visible face of that trigger. A word rather than a glyph, because a
     *  bare × one column from the deck row's own remove × reads as the same
     *  destructive act at 13px, and this one removes nothing. */
    decline: 'Set aside',

    /** The way back out of every decline at once. No server call and no new
     *  action: it empties the declined set. A restored row returns unticked,
     *  which is the honest state — the tick was dropped when it was declined.
     *
     *  The control renders from one decline, so both strings carry a singular
     *  form: 'all 1' is not English, and 'Show it again' is already the declined
     *  row's own label a few rows down. */
    restoreAll: (declinedCountText: string) =>
      declinedCountText === '1' ? 'Show the one again' : `Show all ${declinedCountText} again`,
    restoreAllAria: (declinedCountText: string) =>
      declinedCountText === '1'
        ? 'Put the declined candidate back on the list'
        : `Put all ${plural(declinedCountText, 'declined candidate', 'declined candidates')} back on the list`,
  },

  // ── The bulk pair ─────────────────────────────────────────────────────
  //
  // Transcribed verbatim from `design_handoff_the99_bulk_controls/bulk-controls - copy
  // strings.ts` (§5.1 / §5.2). Two controls that SELECT and never commit — nothing is added
  // to the deck until `Add N cards`, exactly as for a hand-made selection.
  //
  // The rules this block is written to, all inherited rather than invented:
  //   · every count carries its denominator or its noun in the same string;
  //   · a missing price drops the FIGURE and keeps the COUNT (`src/lib/copy/price.ts`);
  //   · a nil concession is a sentence, never an empty slot;
  //   · nothing is claimed from absent data — an unmeasurable mix says so;
  //   · the accessible name carries the concession, because a sibling note is read after the
  //     choice on a linear pass.
  bulk: {
    /**
     * The pool is named; the concession is not — the note does that, so the two notes can be
     * compared as a column.
     *
     * THE COUNTS ARE NOT ALWAYS THE SAME, and the handoff's own comment said they were:
     * "both labels state the same count — the open slots — because both fills take every one
     * of them". True wherever the collection holds at least as many candidates as the deck
     * has slots, which is b1's own figures, and false exactly where it does not — four
     * sleevable candidates for twelve slots cannot take twelve, and `Select 12 from my
     * collection` would promise eight cards that do not exist. Each control takes the number of
     * rows its own press ticks, from its plan: a figure counted from the list read `Select 6
     * from my collection` over a press that ticked nothing (2026-09-28). Errata 4 on the handoff.
     */
    collection: (cardCountText: string) => `Select ${cardCountText} from my collection`,
    best: (cardCountText: string) => `Select the ${cardCountText} this deck needs`,

    /** Label AND concession. The visible note is `aria-hidden`, so this is the only place the
     *  figure is spoken, and it is spoken before the press. */
    collectionAria: (cardCountText: string, concession: string) =>
      `Select ${cardCountText} cards from your collection: ${concession}`,
    bestAria: (cardCountText: string, concession: string) =>
      `Select the ${cardCountText} cards this deck needs: ${concession}`,

    /** Nil, and still a sentence. The player came to find out whether the cheap option costs
     *  anything; 'no' is the answer, not the absence of one. */
    gapNone: 'matches every recommendation',
    gapOne: (cardCountText: string, type: string) => `${cardCountText} ${type} short of recommendations`,
    gapTwo: (cardCountText: string, type: string, otherCardCountText: string, other: string) =>
      `${cardCountText} ${type} and ${otherCardCountText} ${other} short of recommendations`,
    /** Three or more axes. A line naming five types is a table with no headings, and the worst
     *  gap is what decides whether the concession is acceptable. */
    gapMany: (typeList: string, worst: string, worstType: string) =>
      `short on ${typeList} types · ${worstType} worst at ${worst}`,
    /** `SkeletonFit.basis === 'none'`, or no composition at all. '0 short' would be the
     *  strongest possible claim made from no data. */
    gapUnmeasured: 'no recommendation for this commander',

    /** b3: the two pools produced the same rows, so the buy control is absent and this clause
     *  says why. Appended to whichever gap string applies. */
    andNothingToBuy: (gapText: string) => `${gapText} · nothing to buy`,

    /** Identical in shape to the shipped `commit.toBuy`, deliberately: the bar restates this
     *  pair of figures against the selected set a moment later, and two spellings of one fact
     *  would read as two facts. */
    buy: (cardCountText: string, money: string | null) =>
      money === null ? `${cardCountText} to buy` : `${cardCountText} to buy · ${money}`,

    /** b11. While a hand-made selection fills the slots, replacing it is the whole of what a
     *  press does, and that outranks the figure. Both notes take it. */
    replaces: (selected: string) => `replaces your ${selected} selections`,
    replacesOne: 'replaces your 1 selection',
  },

  // ── The commit row ────────────────────────────────────────────────────
  commit: {
    /** States what it will place. At zero it loses the count rather than
     *  printing 'Add 0 cards', and goes disabled with no error. */
    add: (tickedCountText: string) => `Add ${plural(tickedCountText, 'card', 'cards')}`,
    addEmpty: 'Add cards',
    addAria: (tickedCountText: string, total: string, bodySize: number) =>
      `Add ${plural(tickedCountText, 'card', 'cards')} to the deck, ${total} of ${bodySize}`,
    cancel: 'Cancel',

    /** The consequence, before the tap. */
    consequence: (total: string, bodySize: number) => `${total} of ${bodySize} when added`,
    /** The money, said once, in --warning, beside the count it belongs to.
     *  This is the only figure on the surface that is about spending.
     *
     *  The figure leaves when nothing in the pass has a price, for the same
     *  reason it leaves the ownership clause: a total of zero priced copies is
     *  not a total of $0.00. The count still stands, because how many there are
     *  to buy is known either way. */
    toBuy: (cardCountText: string, money: string | null) =>
      money === null ? `${cardCountText} to buy` : `${cardCountText} to buy · ${money}`,
    /** Printed when the selection leaves slots open. Not a warning and not a
     *  nudge — an assurance that stopping short is a choice with a way back. */
    slotsStayOpen: (slotCountText: string) =>
      slotCountText === '1'
        ? '1 slot stays open: you can come back to it'
        : `${slotCountText} slots stay open: you can come back to them`,

    /** Zero ticks, and the zero-owned case, which is the same state. */
    nothingTicked: 'nothing selected: the list arrives with what you own already selected',
    nothingTickedUnowned: (candidateNoun: string) =>
      `nothing selected: you own none of these ${candidateNoun}, so every card you select is one to buy`,
    /** Zero ticks because every candidate was declined. The other two variants
     *  both explain a list that is there to be ticked; this one is the only
     *  state where the rows are gone, so it names the way back instead. */
    nothingTickedAllDeclined: (candidateNoun: string) =>
      `you’ve set all ${candidateNoun} aside: show any of them again to pick it up`,

    /** ADOPTED from recommendationsCopy.fill.fillingRows, which this key
     *  replaces: a 27-row write is exactly what that sentence was written for,
     *  and a second in-flight vocabulary for the same act would be two voices.
     *  The one edit is the plural helper, so a single-card pass no longer
     *  reads 'Sleeving 1 cards…'. The old key had no other reader and is gone. */
    inFlight: (tickedCountText: string) => `Sleeving ${plural(tickedCountText, 'card', 'cards')}…`,
    /** UNCHANGED — synergyCopy.lastSlots.topUpFailed, referenced rather than
     *  transcribed so the two can never drift apart. */
    refused: synergyCopy.lastSlots.topUpFailed,
    /** The plate's eyebrow, naming the state the sentence beside it explains. */
    refusedLabel: 'refused',
  },

  // ── The provenance ledger (#359, in full) ─────────────────────────────
  //
  // R2. The container is the SHIPPED fill provenance strip; it now holds ONE
  // LINE PER PASS, oldest first, never reordered. The seed is a line in it.
  //
  // No string carries a timestamp or an age. R1's 'just now' is gone with the
  // single clause: a pass is reversible at any age, so a time word would invite
  // the player to work out whether the undo has expired. It has not, ever.
  //
  // Every line states a COUNT OF CARDS, never a percentage and never a bare
  // number: 'the seed' and '2nd top-off' are labels, '68 cards' is the figure.
  ledger: {
    header: (total: string) =>
      total === '1'
        ? 'Where this 1 card came from'
        : `Where these ${total} cards came from`,
    headerMeta: (passes: string, buy: string) =>
      `${passes} passes · ${buy} to buy`,
    /** One pass, so 'passes' would be wrong and the count is not worth saying. */
    headerMetaOne: (buy: string) => `one pass · ${buy} to buy`,

    /** Pass labels. R1b (Hugh, 2026-12-20): the create writes two passes, and neither is the player's choice, so
     *  each is named for what it is. The player's own top-offs number among themselves, and the number is STABLE:
     *  it never renumbers when a pass is undone, so '3rd top-off' can exist with no '1st top-off' above it. An
     *  ordinal WORD, not a bare numeral after the noun: 'top-off 1' read as a count of one (Hugh, 2026-09-28). */
    seedLabel: 'foundation',
    /** The create's second pass (top_off #1, the synergy residual): placed by the app, never chosen. */
    bestFitsLabel: 'best fits',
    /** A guided build's swaps, one line after the create's passes. */
    guidedLabel: 'guided',
    // The app's one ordinal formatter (`deck-analysis.ts`), not a second one to drift from it.
    passLabel: (passNumberText: string) => `${ordinal(Number(passNumberText))} top-off`,

    /** The figure every line leads with (R2, Hugh 2026-12-20): the cards still here, summing to the header. It
     *  counts down as cards leave; at zero the line says what the pass placed and that none is still here. */
    lead: (here: string) => (here === '1' ? '1 card' : `${here} cards`),
    leadNone: (placed: string) => `${placed} placed, none still here`,

    /** The seed's clause, after the colon that follows the two figures. */
    seedLine: (buy: string) => `the roles and the mana base, from your cards first, ${buy} to buy.`,
    seedLineNoBuy: 'the roles and the mana base, from your cards first.',
    bestFitsLine: (buy: string) => `what EDHREC decks for this commander play most, ${buy} to buy.`,
    bestFitsLineNoBuy: 'what EDHREC decks for this commander play most.',
    /** The guided build's line: what it swapped in, toward the strategy picked on its sheet. */
    guidedLine: (strategy: string, buy: string) => `swapped in by the guided build, toward ${strategy}. ${buy} to buy.`,
    guidedLineNoBuy: (strategy: string) => `swapped in by the guided build, toward ${strategy}.`,
    /** The seed NAMES its reversal rather than growing a button for it: that
     *  control is a rule and a row away in the toolbar, and duplicating it here
     *  would put two destructive controls in one box.
     *
     *  It is named by the label it actually wears there. This said "the sweep
     *  reverses it", and "sweep" is an internal word that appears nowhere on
     *  the surface, so the one row that cannot be undone from here pointed at a
     *  control the reader could not go and find. */
    seedReversal: 'Clear all auto reverses it',

    passLine: (slotCountText: string, buy: string) =>
      `you chose them from the last ${slotCountText}, ${buy} to buy.`,
    passLineNoBuy: (slotCountText: string) => `you chose them from the last ${slotCountText}.`,
    /** A pass is a SET OF ROWS, not a transaction. While cards are left, its one figure counts down as
     *  they leave (R2, Hugh 2026-12-20). With none left, the quiet line names how it ended: 'now yours' is
     *  an endorsement (the keep control cleared the auto flag), 'undone' a reversal. 'now yours' rather than
     *  'kept': 'kept' is the CONTROL's word and stays its own. */
    /** A pass with nothing still here, which keeps a quiet line: undone from its own control, or
     *  every card kept. */
    passUndone: 'undone',
    passAllKept: (cardCountText: string) => `all ${cardCountText} now yours`,
    /** A deck that predates the ledger. NO seed line is synthesised: keeping has
     *  already eaten some of its auto rows, and decks.filled stays true forever,
     *  so a count inferred from either would be a lie in a table whose whole job
     *  is provenance. This line enumerates nothing, so it carries neither
     *  'Show these' nor an undo, and it goes for good when the first pass lands. */
    legacy:
      'This deck was built before we started keeping this record. ' +
      'Anything we place from here on is listed below.',

    /** #359's 'before deciding'. Opens the pass sheet (deck messages PR 3): the pass's live cards as
     *  the list's own rows. It hides nothing in the list, so the word is 'show', not 'only'. */
    mark: (cardCountText: string) => `Show these ${cardCountText}`,
    /** ENG-ADDED, mirroring Design's own `undoOne` one line down: the same
     *  demonstrative has to agree at a count of one, and the toggle beside the
     *  undo would otherwise read 'Show these 1'. */
    markOne: 'Show this 1',
    markAria: (cardCountText: string, pass: string) => `Show the ${plural(cardCountText, 'card', 'cards')} from ${pass}`,

    /** The pass sheet (deck messages PR 3, copy-review rows 28 to 30). Its eyebrow: the line's label
     *  capitalized as a head (Foundation, Best fits, Guided, `1st top-off`). */
    sheetLabel: (pass: { kind: 'seed' | 'guided' | 'top_off'; number: number; origin?: 'create' | 'player' | null }) =>
      pass.kind === 'seed' ? 'Foundation' : pass.kind === 'guided' ? 'Guided' : pass.origin === 'create' ? 'Best fits' : `${ordinal(pass.number)} top-off`,
    sheetTitle: (cardCount: number) => (cardCount === 1 ? '1 card' : `${cardCount} cards`),
    sheetDone: 'Done',
    sheetCloseAria: (label: string) => `Close ${label}`,

    /** 'these' because the line is the antecedent; the aria name says which
     *  pass, because three ledger lines mean three of these buttons. */
    undo: (cardCountText: string) => `Undo these ${cardCountText}`,
    undoOne: 'Undo this 1',
    undoAria: (cardCountText: string, pass: string) =>
      `Undo the ${plural(cardCountText, 'card', 'cards')} from ${pass}, and put back what they cost`,
    undoInFlight: (cardCountText: string) => `Putting ${cardCountText} back…`,
    undoFailed: 'We couldn’t put those back. The deck is unchanged.',
  },

  // ── The bottom slot, at 390px ─────────────────────────────────────────
  //
  // The commit bar takes the quick-add dock's slot; the dock collapses to this
  // one line rather than vanishing, so the affordance is accounted for. It is
  // a statement about what will happen, not an instruction: the player did not
  // ask for quick-add to go away, so it does not read as their doing.
  dock: {
    /** Currently rendered nowhere. The R1 addendum gave the bar's one status
     *  line a priority order and put this last, behind two rungs that between
     *  them cover every state, so it yields always rather than sometimes. Kept
     *  because the fact it states is still true and the slot is still its own;
     *  `retiredAnnounce` carries the same fact to a screen reader on open. */
    retired: 'Quick-add is back when you close the list',
    retiredAnnounce: 'Quick-add hidden while the list is open.',
  },

  // ── Announcements ─────────────────────────────────────────────────────
  //
  // One per settle, on the existing region. Ticking is DEBOUNCED: thirty-one
  // fast taps is one announcement, which is the shipped rule from the
  // selection surface.
  announce: {
    opened: (candidateCountText: string, slotCountText: string, tickedCountText: string) =>
      `${plural(candidateCountText, 'candidate', 'candidates')} for ${plural(slotCountText, 'slot', 'slots')}. ${tickedCountText} already selected.`,
    ticked: (tickedCountText: string, slotCountText: string, buyCountText: string) =>
      `${tickedCountText} of ${slotCountText} selected, ${buyCountText} to buy.`,
    tickedNoBuy: (tickedCountText: string, slotCountText: string) => `${tickedCountText} of ${slotCountText} selected.`,
    capped: (selectedCountText: string) => `${selectedCountText} of ${plural(selectedCountText, 'slot', 'slots')} selected.`,
    added: (added: string, total: string, buy: string, bodySize: number) =>
      `${plural(added, 'card', 'cards')} added. ${total} of ${bodySize}, ${buy} to buy.`,
    addedNoBuy: (added: string, total: string, bodySize: number) =>
      `${plural(added, 'card', 'cards')} added. ${total} of ${bodySize}.`,
    declined: (name: string, tickedCountText: string, slotCountText: string) =>
      `${name} set aside. ${tickedCountText} of ${slotCountText} selected.`,
    /** The bulk restore. It states the tick count after the restore as well as
     *  the number of rows returned, because a restored row comes back unticked
     *  and a reader who is told only 'back on the list' would expect otherwise. */
    restoredAll: (declinedCountText: string, tickedCountText: string, slotCountText: string) =>
      `${plural(declinedCountText, 'candidate', 'candidates')} back on the list. ${tickedCountText} of ${slotCountText} selected.`,
    undone: (added: string, total: string, bodySize: number) =>
      `${plural(added, 'card', 'cards')} put back. ${total} of ${bodySize}.`,
  },
} as const;

// ── REPLACES — edits inside synergyCopy.lastSlots ───────────────────────────
//
// 1. lastSlots.fillOwned / .fillOwnedAria — DELETED with control A.
//    'Fill {n} from my collection' named a one-tap commit. There is no such
//    control; its behaviour survives as the list's PRESELECTION, which is why
//    strip.doorNote states the same number in the same place.
//
// 2. lastSlots.topUp / .topUpAria — DELETED with control B (#361).
//    'Top up with cards to buy' named the same act as A with the ownership
//    filter lifted. Ticking an unowned row is that act now, and it needs no
//    name because the row's own buy tag already says what it is.
//
// 3. lastSlots.fillFailed — DELETED. Two refusal strings for two controls
//    collapse to one: commit.refused, which is .topUpFailed unchanged. A
//    mixed commit could not have chosen between them anyway.
//
// 4. lastSlots.ownedNote — REPLACED by strip.doorNote. It existed to explain
//    why the number on A's face was smaller than the gap. There is no number
//    on a face now, and the sentence's new job is to state the default and
//    promise that nothing has happened yet.
//
// 5. lastSlots.short — KEPT VERBATIM, and NARROWED. It now prints in exactly
//    one state: the candidate list is empty (STATES §13). It must never print
//    when a player simply left rows unticked — 'your collection ran out' would
//    be false, and blaming the collection for the player's own restraint is
//    the worst sentence this surface could say. The stopping-short case is
//    strip.captionMobile + strip.doorNoteAgain, which are neutral.
//
// 6. lastSlots.caption / .captionMobile — REPLACED, gaining the candidate
//    count. Same shape, one more figure, still one line at 390px.
//
// 7. lastSlots.filledAnnounce / .shortAnnounce / .boughtAnnounce — REPLACED by
//    announce.added / .addedNoBuy. Three announcements existed because two
//    controls could settle three ways. One commit settles two ways: with money
//    or without.
//
// 8. recommendationsCopy.fill.provenance / .provenanceMobile /
//    .provenanceAllOwned / .provenanceShort / .provenanceFull /
//    .provenanceFullAllOwned — DELETED. All six stated one deck-wide total for
//    the whole fill, which is the thing the ledger stops doing. The full-fill
//    pair was added to stop a 99/99 deck reading "The other 0 are yours"; the
//    ledger cannot say that at all, because it counts each pass and never hands
//    back a remainder. `provenanceShort`'s wording survives twice over: as ledger.seedLine
//    (the seed is a line in the ledger, and its sentence is the one the strip
//    already said) and, as the exhausted-list sentence in STATES §13, where
//    the shipped key is synergyCopy.lastSlots.short rather than this one.
//
// R1 strings that did not survive R2:
//   provenance.clause / .clauseNoBuy / .undo / .undoAria — the single
//   last-batch clause. It answered the reload with client memory, which is to
//   say it did not, and it could not say 'independently of the seed' or 'which
//   cards came from which pass'. The ledger says all three.
//
// UNTOUCHED, and reused verbatim:
//   recommendationsCopy.fill.provenanceShort ... the exhausted-list sentence
//   autoCopy.clearAll ........ the sweep, unmoved
//     .swept / .sweptUndo
//   autoCopy.keptNote was retired: the toolbar no longer prints the deck's kept total.
//   autoCopy.keep / .keepAll / .keptAnnounce ... the graduation acts, unmoved.
//     R3 makes them load-bearing for this surface — keeping is how a player
//     protects a card from a pass undo — without changing a word of them.
//   addPanelCopy.tile.* and every buy tag ...... the row's atoms
//   manaCopy.costAria .......................... the cost, spoken uncapped
//   the count-only availability strings ........ the marker in the slot
//
// The to-do card (deck messages PR 1b) retired the strip's head and door: lastSlots.heading, lastSlots.short,
// strip.heading, the captions and every door note are DELETED. The row says the same facts as
// strip.open (title), strip.rowBody (body) and, for an empty pool, lastSlots.exhaustedTitle and
// lastSlots.exhaustedBody, which keeps lastSlots.short's clause verbatim. The notes above that name
// those keys describe R2 and R3.

/**
 * `CompositionTargets`' ten keys, pluralised for a count — the nouns the gap strings take.
 *
 * Keyed on `CompositionTargets` rather than on `string`, so the claim above is the TYPE's and
 * not just this comment's: adding an axis to the composition fails to compile here until it
 * has a noun, which is the one place a missing one would show up as a sentence with a hole in
 * it rather than as an error.
 *
 * `basic` and `nonbasic` are WITHIN land in `fit.ts`, so a note must never print `land`
 * beside either or it double-counts in front of the player. Nothing here enforces that;
 * `planFill` excludes all three land axes from its type shortfalls, which is where the rule
 * is kept.
 */
export const MIX_TYPE_NOUN: Record<keyof CompositionTargets, [one: string, many: string]> = {
  land: ['land', 'lands'],
  basic: ['basic', 'basics'],
  nonbasic: ['nonbasic land', 'nonbasic lands'],
  creature: ['creature', 'creatures'],
  instant: ['instant', 'instants'],
  sorcery: ['sorcery', 'sorceries'],
  artifact: ['artifact', 'artifacts'],
  enchantment: ['enchantment', 'enchantments'],
  planeswalker: ['planeswalker', 'planeswalkers'],
  battle: ['battle', 'battles'],
};
