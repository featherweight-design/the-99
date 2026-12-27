// Decks builder copy — transcribed verbatim from
// design/design_handoff_the99_richness/The 99 - Surfaces v2.dc.html §Decks.
// The mock's instance is Korvold; the templates below reproduce it exactly
// when passed "Korvold".
//
// The exported *text* is untouched by this pass — "plain text is sacred"
// (mock, Decks deltas). The export dialog's own chrome does draw copy from
// here: see `overCopy.exportNote` and `exportLinkOutCopy`.

// The one number this file does not own: the deck-name limit is the action's
// rule, and a copy of it here would keep naming the old one after a change.
import { DECK_NAME_MAX } from "../decks/deck-name";
import { bodyWords } from "./number-words";
import { SEARCH_FAILED, SEARCH_RETRY } from "./game-seats";

/** The mock names the commander in the short register ("Korvold"), not the full
 *  "Korvold, Fae-Cursed King" shown in the builder header. Everything up to the
 *  first comma. */
export function shortCommanderName(name: string): string {
  return name.split(",")[0].trim();
}

// Add panel overhaul (#158) — transcribed from
// design/design_handoff_the99_add_panel/add-panel · copy strings.ts.
// Functions for interpolated strings, no JSX. Counts arrive as raw numbers and
// are branched on for singular/plural below; they are simply never
// locale-formatted. Voice is Kitchen Table — utility copy stays
// straight, and the two expressive moments are marked below.
// The handoff's own `resultCount` sets the singular/plural pattern for this
// block; the count strings below follow it. Applied by eng where the handoff
// pluralised unconditionally — flagged to Design for ratification, since a
// deck of one card reads "1 cards" otherwise.
const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

export const addPanelCopy = {
  /** The search footer's note, desktop only. */
  singletonNote: "Commander is singleton: a card already in the deck can’t be re-added except basic lands.",
  // ── Tabs (replaces the Suggestions | Search tab bar) ──────────────────
  tabs: {
    deck: "Your deck",
    // Round 0's word for the second tab. No count: the tab carries a verdict rather than a
    // number of things, and a figure beside it would be read as one of the counts inside.
    analysis: "Analysis",
    deckAria: (cardCount: number) => `Your deck, ${plural(cardCount, "card", "cards")}`,
    analysisAria: "Analysis of this deck",
    /** Tool discovery B2: the Tuning hub's tab (the handoff's `tuningTabCopy`). Here, not in `tuningHubCopy`, so the deck
     *  page's loading skeleton, which Home's shell carries, names the tab without shipping the hub's copy. */
    tuning: "Tuning",
    tuningAria: "Tuning, tools for this deck",
    // No `panelAria`: each tabpanel is named by its tab through
    // aria-labelledby, which wins over aria-label, so a panel-side name would
    // never reach a screen reader.
  },

  // ── Consider toolbar ──────────────────────────────────────────────────
  consider: {
    // Replaces the old "Based on your collection and EDHREC data…" sub-caption.
    // Provenance for the collection; the EDHREC claim now sits on the shelf
    // that actually uses it.
    provenance: (cardCount: number) => `${plural(cardCount, "card", "cards")} you already own`,
    // Used only once the unowned append has put something on the shelves, so
    // the line above never over-claims. Deliberately not the app's `N to buy`
    // (builder-spine.tsx, deck-card.tsx): there it counts cards in this deck
    // you do not own, here it would count suggestions you have not added.
    provenanceWithUnowned: (owned: number, unowned: number) =>
      `${owned} owned · ${unowned} you don’t own`,

    sortLabel: "Sort",
    sortGaps: "Coverage gaps first",
    sortEdhrec: "EDHREC first",
    sortCheapest: "Cheapest to cast",
    sortAria: "Sort suggestions",

    showAll: (cardCount: number) => `Show all ${cardCount}`,
    showAllAria: (role: string, cardCount: number) =>
      `Show all ${cardCount} ${role} ${cardCount === 1 ? "suggestion" : "suggestions"}`,
    collapse: "Show fewer",
    // The key row above the shelves (deck details refresh, PR 1; copy-reviewed).
    keyAdd: "Add puts the card in the deck. Add · to buy also puts it on Shopping.",
    keyFolded: "Folded shelves stay folded on this deck.",
  },

  // ── Coverage strip — the cell is the link (#184) ──────────────────────
  // The separate anchor beneath the cell is gone: a short cell IS the control
  // and this label is a caption inside it. Ten targets become six.
  strip: {
    cellLink: "consider →",
    /** The role cell's recommended target; `~` marks an advisory one. */
    rec: (target: number, advisory: boolean) => (advisory ? `rec ~${target}` : `rec ${target}`),
    // A cell AT or OVER its target with cards opens the cards it counts (small items 11, item 1). Copy-reviewed.
    cardsLink: "cards →",
    cardsAria: (role: string, have: number, target: number) => `${role}, ${have} of ${target}. See the cards we count.`,
    // The whole cell is the control, so its accessible name carries the
    // figures a sighted user reads off the cell face. Two sentences, no dash —
    // the no-em-dash rule covers aria as much as visible copy.
    // A null `have` is the in-flight cell, whose face draws a dash for the
    // numerator. Announcing "0 of 10" there would be the zero-for-no-data the
    // dash exists to avoid, said in the one channel nobody can see it in.
    cellLinkAria: (role: string, have: number | null, target: number) =>
      have === null
        ? `${role}, count not yet known, target ${target}. See ${role.toLowerCase()} cards to consider.`
        : `${role}, ${have} of ${target}. See ${role.toLowerCase()} cards to consider.`,
    // N1 (discovery R3): a short cell with no shelf, on a deck at its body size, offers Suggested changes in the
    // slot the dash held. Never drawn in flight, so `have` is always known.
    suggestLink: "suggest swaps →",
    suggestLinkShort: "suggest →",
    suggestAria: (role: string, have: number, target: number) => `${role}, ${have} of ${target}. Open Suggested changes.`,
    // A cell with no shelf to send anyone to is a figure and not a control.
    // Two cases reach it: the role has met its target, and the role is short
    // but Consider drew it no shelf because nothing owned fills it.
    cellStaticAria: (role: string, have: number | null, target: number) =>
      have === null
        ? `${role}, count not yet known, target ${target}`
        : `${role}, ${have} of ${target}`,
    // One disclosure for the strip instead of five per-cell buttons.
    rationaleToggle: "Why these numbers?",
    rationaleToggleAria: "Show why each role has the target it has",
    rationaleClose: "Hide",
    // The Why tiles' four bodies (R3-MixWhy): one tile per role, Removal and Wipes sharing the third as drawn.
    // The tile's name, target and "you have" figure are composed from the deck's own mix and counts, so a tile can
    // never quote a target the cell above it disagrees with.
    rationaleTiles: {
      ramp: "You want your commander out a turn early, every game.",
      draw: "A four-player table runs you out of cards before it runs you out of life.",
      removalWipes: "Three opponents means three threats you didn’t plan for.",
      land: "Advisory: a cheap curve wants fewer, a heavy one wants more.",
    },
    /** The tile's count line; `have` is one figure, or two joined with " · " for the shared Removal and Wipes tile. */
    tileHave: (have: string) => `you have ${have}`,
    /** The cell foot of a role over its target (R3-Mix); Land keeps `was N` when a draft moved it. */
    cellOver: (over: number) => `${over} over`,
  },

  // ── Shelf headers ─────────────────────────────────────────────────────
  // The header quotes the same numbers as the coverage cell above it.
  shelf: {
    coverage: (have: number, target: number) => `you have ${have} of ${target}`,
    count: (cardCount: number) => `${cardCount} to consider`,
    // Small items 11, item 2 (copy-reviewed): a role over its target says by how many; at target keeps `coverage`.
    coverageOver: (have: number, over: number) => `you have ${have} · ${over} over`,
    // The press on a met or over shelf's head, opening the role's cards. Its accessible name keeps the visible text.
    yours: (have: number) => `your ${have} →`,
    yoursAria: (have: number, role: string) => `your ${have} → ${role} cards`,
    // The "Threats & synergy" shelf has no target — decision 7.
    noTarget: "no target · this is the deck’s plan",
    labels: {
      ramp: "Ramp",
      draw: "Draw",
      removal: "Removal",
      wipes: "Wipes",
      land: "Land",
      // Replaces role "other". The `role` value on the payload is unchanged.
      other: "Threats & synergy",
      // The EDHREC-sourced shelf, when suggestions are not coverage-driven.
      edhrec: (commanderShortName: string) =>
        `Top picks for ${commanderShortName}`,
      // New cards for your decks (design round 2026-12-17): the first shelf for 30 days after a set comes out. DRAFT.
      newIn: (setName: string) => `New in ${setName}`,
    },
    // Its clause: where the cards come from, and that the shelf leaves on its own. DRAFT for `/copy-review`.
    newInClause: (commanderShortName: string, days: number) => (days === 1
      ? `EDHREC picks for ${commanderShortName} · here 1 more day`
      : `EDHREC picks for ${commanderShortName} · here ${days} more days`),
    // The New in shelf's foot (handoff C2): Suggested changes with the new-set chip already applied. Nothing is spent
    // until Suggest changes, so the cost is the run's own words (`landing.ts` `suggestedV2`). DRAFT for `/copy-review`.
    askNewSet: "Ask Suggested changes about these",
    askNewSetCost: "1–2 credits",
  },

  // ── Suggestion tile ───────────────────────────────────────────────────
  tile: {
    // Two adds, one geometry. The owned/unowned difference lives in these
    // words and nowhere in the button's weight: two hairline pills separated
    // by border alpha is a distinction that survives a design review and
    // disappears in a panel of fourteen tiles being skimmed. R3.1 §4.
    add: "Add",
    addAria: (name: string) => `Add ${name} to the deck`,
    addUnowned: "Add · to buy",
    // Names the Shopping list rather than trailing off in "to buy": the visible
    // label can lean on the status vocabulary around it for that noun, and a
    // screen reader has none of it. No em dash either — this surface's copy
    // bans one, and Design's draft used one to join the clauses.
    addUnownedAria: (name: string) =>
      `Add ${name} to the deck, and to your shopping list, because you don’t own it`,
    inDeck: "✓ In deck",
    inDeckAria: (name: string) => `${name} is already in this deck`,
    // Honest omissions — never a 0% bar, never a blank plate.
    noArt: "no art on file",
    noInclusion: "no EDHREC figure",
    // Non-degraded, role-sourced picks (no EDHREC percentage for this card).
    fillsRole: (role: string) => `fills a ${role} slot`,
    inclusion: (percent: string) => `${percent}%`,
    inclusionAria: (percent: string, commanderShortName: string) =>
      `in ${percent}% of ${commanderShortName} decks on EDHREC`,
    // Both figures name their baseline on screen. Without the label a bare
    // `10%` reads as a share of something on this page rather than an EDHREC
    // inclusion rate.
    evidenceLabel: "edhrec",
    lift: (liftPoints: string) => `+${liftPoints} pts vs. all decks`,
  },

  // ── Unowned suggestions ───────────────────────────────────────────────
  // getDeckSuggestions appends up to six unowned EDHREC staples, which used
  // to say so only by the absence of an aria-hidden dot. There is no tile note
  // to go with these: it would restate the tag and the shelf heading in a noun
  // this app does not have. Ownership already has three independent carriers —
  // the tag word, its aria, and the trailing shelf's own heading.
  unowned: {
    tag: "buy",
    tagAria: (name: string) => `${name} is not in your collection`,
    // The All row's `$` tooltip (Hugh, 2026-10-16): the price the glyph stands in for, or the state alone without one.
    glyphTip: (figure: string | null) => (figure ? `${figure} · needs buying` : "Needs buying"),
    // The trailing shelf's coverage clause. The heading above it is the
    // existing shelf.labels.edhrec, so no new role or taxonomy is introduced.
    shelfCoverage: "not in your collection",
  },

  // The decklist's own empty line, distinct from Shopping's empty state: this
  // one says the deck holds nothing at all, not that nothing is left to buy.
  emptyList: "No cards in this deck.",

  // ── Consider, empty (expressive moment — zero suggestions is a win) ────
  considerEmpty: {
    heading: "We’re out of ideas, and that’s a compliment",
    body: (commanderShortName: string) =>
      `Every card in your collection that fits ${commanderShortName} is already in this deck.`,
    // The second sentence this body used to carry ("Add more to the pile and
    // we'll have more to say") was the CTA rendered directly beneath it, said
    // twice — and a second joke under a heading that already made one.
    cta: "Add to your collection",
  },

  // ── Degraded (straight — a service outage is not a place to be charming) ──
  degraded: {
    heading: "EDHREC isn’t answering right now.",
    body: (commanderShortName: string) =>
      `These are ranked by what your deck is short of, not by what other ${commanderShortName} decks run. The percentages are missing until it answers.`,
    retry: "Try again",
  },

  // ── Quick add (retrieval) ─────────────────────────────────────────────
  quickAdd: {
    // The identity rides in the field rather than under it. The bar used to
    // carry a standing `{identity} only` line while idle — a note that said the
    // same thing on every visit, in a slot the eye had to learn to ignore. It
    // is the field's own constraint, so it is written where the player is about
    // to type, and the count below repeats it only while a search is landing
    // and the placeholder is gone.
    placeholder: (identity: string) => `Add a card by name · ${identity} only`,
    fieldAria: (identity: string) => `Add a card to this deck by name, ${identity} only`,
    keyboardHint: "↑↓ to move · ↵ to add · Esc to dismiss",
    // The hint once a row's name opens its card details (small items 2, item 6b): the part that names the other
    // cell is the one drawn stronger, and it swaps with the active cell. Drawn `move · cell · enter · dismiss`.
    keyboardHintMove: "↑↓ to move",
    keyboardHintDetails: "→ details",
    keyboardHintBackToAdd: "← back to Add",
    keyboardHintAdd: "↵ to add",
    keyboardHintOpensDetails: "↵ opens details",
    keyboardHintDismiss: "Esc to dismiss",

    resultsAria: "Card search results",
    resultCountWithIdentity: (matchCount: number, identity: string) =>
      `${matchCount === 1 ? "1 match" : `${matchCount} matches`} · ${identity} only`,

    rowAdd: "Add",
    rowAddActive: "↵ add",
    rowInDeck: "✓ In deck",
    // Banned in deck search R1: the Add slot of a card not legal in Commander, beside the app's not-legal mark. The
    // deck's own Not legal tag word; the spoken form is `deckNoticesCopy.card.spoken`.
    rowNotLegal: "Not legal",
    rowOwned: (ownedCount: number) => `×${ownedCount} owned`,
    // The phone row's short form, used ONLY on a row that also carries a combo partner: that
    // line holds the type, the count and the partner at 390px, and the word is what gives.
    // Ruled by Hugh 2026-09-22 (quick-add combo row, option E). Every other row keeps `rowOwned`.
    rowOwnedShort: (ownedCount: number) => `×${ownedCount}`,
    rowNotOwned: "not owned",
    // `availability` is one of the availabilityCopy.marker.*Aria strings, or
    // null. It is prose, not the visual label: the eye reads "none free — in
    // Atraxa", the ear hears "no free copies; this one is on your Atraxa list"
    // — the same reason the diamond glyph is aria-hidden. A free card passes
    // nothing and produces the exact shipped string.
    rowAria: (
      name: string,
      typeLine: string,
      owned: boolean,
      availability?: string | null,
    ) =>
      `${name}, ${typeLine}, ${owned ? "owned" : "not owned"}` +
      (availability ? `, ${availability}` : ""),

    // A row found by the name printed on a Secret Lair card is titled with the card's
    // oracle name, which is not what the player typed. Prefixed rather than bare: the
    // meta line already holds a type line, and a second name with no gloss reads as one.
    rowFlavorNamePrefix: "printed as ",

    ownedToggle: "Owned only",
    ownedToggleAria: "Show only cards you own",
    ownedFilterOffNote: (resultCount: number) =>
      resultCount === 1
        ? "filter off · 1 result you don’t own"
        : `filter off · ${resultCount} results you don’t own`,

    clear: "Clear search",

    // A search that was rejected or timed out (small items 2, item 8), said in the deck toast with its retry:
    // the seat picker's failed search, split. Never the no-results state, which is a claim about the collection.
    searchFailed: SEARCH_FAILED,
    searchRetry: SEARCH_RETRY,
  },

  // ── Quick add, no results ─────────────────────────────────────────────
  quickAddEmpty: {
    heading: "Nothing in the pile by that name",
    body: (query: string, commanderShortName: string) =>
      `No card you own matches “${query}” in ${commanderShortName}’s colors.`,
    dropFilter: "Search all cards instead",
    // The dock's bridge (add a card from anywhere, Dock K2, K-D1): above dropFilter, only while Owned only is on. It
    // opens the shell's Add cards sheet with the dock's query typed in.
    addToCollection: "Add a card to your collection",
    // Shown when the owned filter is already off — then it really is a miss.
    bodyAllCards: (query: string, identity: string) =>
      `No ${identity} card matches “${query}”.`,
    // The miss is the card's legality, not the colours or the filter (a Green card banned in Commander read "No Green
    // card matches"). Takes the place of either body above. With Owned only on, the filter's escape stays for a card in
    // the commander's colours, which is listed, held, once the filter is off (banned in deck search R1, S6).
    notLegal: (cardName: string) => `${cardName} isn’t legal in Commander.`,
  },

  // ── Empty builder ─────────────────────────────────────────────────────
  // Replaces the builder's earlier empty-state strings, which were deleted
  // rather than kept alongside — two copies of the same three strings is the
  // duplicate-surface defect this overhaul exists to stop shipping.
  //
  // 1. `cta: "Open suggestions"` is DELETED. Its only job was opening the
  //    bottom sheet. In the finished shape the Consider tab sits 40px above the
  //    mark with its count on it and the quick-add bar is focusable at the
  //    bottom of the same screen — two live entrances, no button. Both landed
  //    with the shell rewiring, which is what made deleting the string safe:
  //    without them a mobile empty deck would have had no way to add a first
  //    card. builder-empty-entrance.test.tsx pins both entrances.
  // 2. `captionFor` / `captionForMobile` COLLAPSE INTO ONE. The split existed
  //    only because the two widths pointed at different constructs ("on the
  //    right" vs "one tap away"); they now point at the same two. This also
  //    closes the "flagged for Design ratification" note on captionForMobile —
  //    by deletion rather than ratification.
  // 3. `roleHint` is promoted to both widths — mobile spent that vertical
  //    budget on the CTA, and it is the only line telling a first-time builder
  //    what to fill first.
  //
  // "A king with no army." and "eats everything anyway" are locked and
  // verbatim. Only the middle clause changed, and that was direction rather
  // than flavour.
  builderEmpty: {
    heading: "A king with no army.",
    caption: (commander: string) =>
      `Ninety-nine slots, zero filled. Type a name below, or take the ones we’ve already picked out. ${commander} eats everything anyway.`,
    roleHint: "Try filling your ramp, draw, removal, and wipe slots first.",
  },

  // ── Decklist row — remove, at both widths (#179) ──────────────────────
  row: {
    remove: "✕",
    // Addendum C5 / C-N4. Visual only: the name's own button already speaks the
    // card and the ✕'s aria carries the same count in prose, so a screen reader
    // that also read this glyph would say the number twice.
    quantity: (copyCount: number) => `×${copyCount}`,
    // A read-only row (a precon's) has no ✕ to speak the count, so it says it here instead.
    quantitySpoken: (copyCount: number) => (copyCount === 1 ? "1 copy" : `${copyCount} copies`),
    removeAria: (name: string) => `Remove ${name}`,
    // A stack of basics decrements rather than unmounting, so the phone label
    // says which of the two is about to happen.
    removeCopyAria: (name: string, quantity: number) =>
      `Remove one copy of ${name}, ${quantity} in deck`,
  },

  // ── Basic lands stepper (handoff `design_handoff_the99_basic_lands_stepper`, R2) ──
  // On a basic land's row and tile, `− count +` takes the ✕'s place. At 1 the − slot is the ✕
  // above (`removeAria`). Each label names the card and the count the press leaves.
  basicStepper: {
    fewerAria: (name: string, after: number) => `One fewer ${name}, ${after} in deck`,
    moreAria: (name: string, after: number) => `One more ${name}, ${after} in deck`,
    countAria: (name: string) => `${name} copies in deck`,
    // Visual only: the shipped recount description carries the committed figure for a reader.
    from: (previousCount: number) => `from ${previousCount}`,
    // Spoken once per settled save, never per press.
    settled: (name: string, copyCount: number) => `${name}, ${copyCount} in deck.`,
    // The server returned a refusal before any write.
    refused: "We couldn’t change that. The deck is unchanged.",
    // The save threw, so it may have landed: the row re-reads the deck rather than reverting.
    unconfirmed: "We couldn’t confirm that saved. Reload to see what the deck has now.",
  },

  // ── Undo (#185) ───────────────────────────────────────────────────────
  // The removed row is replaced in place by this one. No toast, no timer —
  // see decision 5 in design/design_handoff_the99_add_panel/ADDENDUM-README.md.
  undo: {
    removed: (name: string) => `${name} removed`,
    action: "Undo",
    actionAria: (name: string) => `Undo removing ${name}`,
    // Read on the builder's existing live region, after the removal itself.
    announceRemoved: (name: string, built: number, bodySize: number) =>
      `${name} removed · ${builtFragment(built, bodySize)} · undo available`,
    // The ⋮ Send to Maybeboard's slot (Maybeboard addendum-move N3): the same receipt, saying where the card went.
    announceSent: (name: string, built: number, bodySize: number) =>
      `${name} on the Maybeboard · ${builtFragment(built, bodySize)} · undo available`,
    sentActionAria: (name: string) => `Undo sending ${name} to the Maybeboard`,
    announceUndone: (name: string, built: number, bodySize: number) =>
      `${name} back in the deck · ${builtFragment(built, bodySize)}`,
    // The undo row is the only thing standing between a mis-tap and a lost
    // card, so a failed undo says so where the row is, not in a banner.
    failed: "Couldn’t put that back. Try adding it again.",
  },

  // ── Live region ───────────────────────────────────────────────────────
  // Announces an add, which is otherwise silent: the three numbers it moves —
  // the tile's button, the tab count, a role cell — are all ordinary text
  // elsewhere in the tree. There is no `results` member: the quick-add bar's
  // visible match count is already a `role="status"`, so a second region
  // saying the same thing would double-announce every keystroke.
  announce: {
    added: (
      name: string,
      built: number,
      role: string,
      have: number,
      target: number,
      bodySize: number,
    ) =>
      `${name} added · ${builtFragment(built, bodySize)} · ${role} ${have} of ${target}`,
    addedNoRole: (name: string, built: number, bodySize: number) =>
      `${name} added · ${builtFragment(built, bodySize)}`,
  },

  // ── /decks/new — the Create button becomes the route's dock (#177) ─────
  // No new string: `Create deck →` keeps its label and its aria. The summary
  // line above it is new, because a docked button covers the selection it is
  // about to act on.
  createPicker: {
    dockSummary: (commander: string, identity: string) =>
      `${commander} · ${identity}`,
    /** Under Create deck while it is dim (Hugh, 2026-12-26): what it is waiting for. The phone's dock says it on its summary line. */
    needsCommander: "Pick a commander first.",
    needsName: "Name the deck first.",

    // EXTRACTED 2026-09-19. These shipped inline in `create-picker.tsx`, which
    // Design flagged while drawing the `new-deck` About entry: that entry's
    // figure mounts the picker, so a rename in the component would have moved
    // the page silently and the copy pass would never have seen these strings.
    //
    // The two titles are one control at two widths, not two strings with the
    // same job: the phone names the ACT because the page arrives with no
    // context around it, and desktop names the destination because the rail
    // beside it already says where you are.
    titlePhone: "Pick a commander",
    titleDesktop: "New deck",
    /** The desktop sub beside Help me choose's door (READINESS-audit F9); `subAlone` where no door is drawn. */
    sub: "Pick a commander from your collection, or let us help.",
    subAlone: "Choose a commander from your collection.",
    // With the precon door (handoff design_handoff_the99_precons, N1/N2).
    subDoors: "Pick a commander from your collection, start from a precon, or let us help.",
    subPrecon: "Pick a commander from your collection, or start from a precon.",
    searchPlaceholder: "Search commanders…",
    /** The search field's label for assistive tech; the placeholder is not a name. */
    searchAria: "Search commanders",
    /** The phone's sub under the title; desktop has the `sub*` lines above. */
    subPhone: "From your collection.",
    /** A row's meta line: its colors, then how many cards the player owns in them. */
    rowMeta: (colorIdentity: string, poolCount: number) => `${colorIdentity} · ${poolCount.toLocaleString("en-US")} cards`,
    resultCount: (resultCount: number) => `${resultCount} result${resultCount !== 1 ? "s" : ""}`,
    noOwned: "No owned commanders found. Add cards to your collection first.",
    noMatch: (query: string) => `No commanders match “${query}”.`,
    noneSelected: "No commander selected.",
    namePlaceholder: "Deck name…",
    selectedLabel: "Selected",
    submit: "Create deck →",
    submitPending: "Creating…",
    failed: "We couldn’t confirm that deck was created. Check your decks before you try again.",
    /** The phone build sheet's ✕ (design_handoff_the99_new_deck_build_choice N3). */
    buildSheetClose: "Close",
  },
} as const;

// ── Over the ninety-nine (#280) ─────────────────────────────────────────
// Transcribed from design/design_handoff_the99_amendments/over-99 · copy
// strings.ts. Over is a working state, so the copy never apologises and never
// warns — it states the arithmetic and names the way out.
export const overCopy = {
  figure: {
    // The denominator is the deck's body, never its total: a deck is 100 cards
    // including its commanders, so a single reads 99 and a pair reads 98. What
    // it must never become is the count of cards the deck happens to hold.
    // Callers pass both figures pre-formatted.
    denominator: (bodySize: number) => ` / ${bodySize}`,
    // A second figure, not a recolour — a lone amber 104 beside a 99 asks the
    // player to do the subtraction.
    delta: (overCountText: string) => `+${overCountText}`,
  },

  // The to-do card's over row (deck messages A4), which the spine's trim line became. Words, not
  // digits, because the row's `+N` mark and the header's figure already print the number.
  //
  // ONE body at both widths. The drawn version carried a third clause
  // ("Building long and trimming back is a normal way to get there") that said
  // nothing about this deck, and the phone dropped it — so the phone's line was
  // already the whole message.
  trim: {
    // The deck's own body in words, so a pair reads "ninety-eight" (copy-review row 15). A title,
    // so no period.
    title: (overCountWord: string, bodySize: number) => `${overCountWord} over the ${bodyWords(bodySize)}`,
    // Words in both halves, for the same reason the lead spells its number.
    // "Five over the ninety-nine. Cut 5 and it is legal." changed register
    // mid-paragraph, and the singular already spelled itself, so the sentence
    // disagreed with itself at every count but one.
    body: (words: string) => `Cut ${words.toLowerCase()} and it is legal.`,
    // Spelled out to nineteen, then digits. Deliberately small: past twenty
    // the player has pasted something wholesale and "Thirty-eight" is more
    // precious than useful.
    words: [
      "Zero",
      "One",
      "Two",
      "Three",
      "Four",
      "Five",
      "Six",
      "Seven",
      "Eight",
      "Nine",
      "Ten",
      "Eleven",
      "Twelve",
      "Thirteen",
      "Fourteen",
      "Fifteen",
      "Sixteen",
      "Seventeen",
      "Eighteen",
      "Nineteen",
    ],
  },

  // Stating a fact where the list leaves the app. Not a warning, not a blocker
  // — the player is very likely exporting it in order to cut somewhere else.
  // `total` is the whole list, commander included — the same figure the preview
  // header prints — while `n` is measured off the ninety-nine. Both are true of
  // the same list: a Commander deck holds a hundred cards.
  exportNote: (totalText: string, overCountText: string) =>
    overCountText === "1"
      ? `This list is ${totalText} cards. One over what a Commander deck can hold.`
      : `This list is ${totalText} cards. ${overCountText} over what a Commander deck can hold.`,

  aria: {
    // Replaces `${built} of ${bodySize} cards built` on the progressbar when
    // over. aria-valuemax moves to Math.max(bodySize, built) in the same edit:
    // a valuenow of 104 against a max of 99 is an invalid range and some
    // readers clamp it to 100%, which is the one reading this amendment exists
    // to stop.
    //
    // `bodySize` rather than a literal 99 because a Partner deck's body is 98,
    // and a reader hearing "over the 99" beside a visible `/ 98` is being told
    // the deck is one card further from legal than it is.
    progress: (built: string, overCountText: string, bodySize: number) =>
      overCountText === "1"
        ? `${built} cards, 1 over the ${bodySize}`
        : `${built} cards, ${overCountText} over the ${bodySize}`,
  },
} as const;

/** Spelled out to nineteen, digits past it — see `overCopy.trim.words`. */
export function overWord(n: number): string {
  return overCopy.trim.words[n] ?? String(n);
}

/** The count fragment every live region uses to say where the deck stands.
 *  Past the body size it borrows the progressbar's phrasing rather than saying
 *  "104 of 99", which is a range a screen reader cannot make sense of — the
 *  same reading the amber bar exists to stop, in the one place the bar is not.
 *
 *  `bodySize` is the deck's body, so a Partner deck reads "of 98" and crosses
 *  over at 98 — the same figure the visible denominator prints. */
export function builtFragment(built: number, bodySize: number): string {
  if (built <= bodySize) return `${built} of ${bodySize}`;
  return overCopy.aria.progress(
    String(built),
    String(built - bodySize),
    bodySize,
  );
}

/** Export dialog, Shopping tab, and the price strip under the Shopping filter.
 *  "these" is the list rendered above the link on both surfaces, so it never
 *  reads as an offer to buy the whole deck — and since both surfaces now render
 *  the same list, one string across both is right rather than duplicated. */
/**
 * The export dialog's two tabs. Here rather than as literals in the dialog
 * because a second reader appeared — the /about figure documenting this
 * control — and two literals in two files is how a figure goes stale on a
 * rename while every test passes.
 */
/**
 * The deck header's own two controls. Both were literals in their components —
 * `Export` in `spine-desktop.tsx`, `Card details` in `full-card-trigger.tsx` —
 * until the About page needed to draw the header and would otherwise have
 * retyped them. Same split the collection's search placeholder needed.
 */
export const deckHeaderCopy = {
  /** The identity tail after a commander line: a no-break space, a dot, the color label. */
  identityTail: (label: string) => `\u00a0· ${label}`,
  export: "Export",
  cardDetails: "Card details",
} as const;

/** Whether the player holds a card, said to assistive tech wherever a row draws only a dot or a mark. */
export const ownedStateCopy = { owned: "Owned", notOwned: "Not owned" } as const;

/** The deck's role strip: what its header calls the mix the deck is measured against. */
export const roleStripCopy = {
  mixLabel: "Recommended mix",
  /** Where the figures come from (`mixSourceLine`): EDHREC only when they were measured there. */
  sourceMeasured: "EDHREC averages",
  sourceStarting: "A common starting point",
} as const;

/** The guided first run (A17): the to-do card's head on a first run. The deck page's guided banner retired
 *  into the card, and this is the one string of it still drawn: no `0/99`, no commander line. */
export const guidedBannerCopy = { head: "Step 3 of 3 · Build your first deck" } as const;

/** The export dialog's own words; the tab and link-out strings are the siblings below. */
export const exportDialogCopy = {
  title: "Export deck",
  sub: "Plain text · Moxfield · Archidekt ready",
  closeAria: "Close export dialog",
  downloadShort: ".txt",
  download: "Download .txt",
  copy: "Copy to clipboard",
  copied: "Copied ✓",
  /** The live region's line after a copy. */
  copiedAnnounce: (lineCount: number) => `Copied · ${lineCount} ${lineCount === 1 ? "line" : "lines"}`,
  copyFailed: "Couldn’t copy. Select the text and copy it yourself.",
  /** The preview's first line, a comment in the file the player will get. */
  previewHeader: (deckName: string, totalCards: number) => `// ${deckName} — ${totalCards} cards`,
} as const;

export const exportLinkOutCopy = {
  shopping: "Buy these at Mana Pool",
} as const;

/** Deck rename. */
export const renameCopy = {
  // Named, not bare: the deck header is reachable from list contexts, so a
  // screen-reader user tabbing to this needs to know which deck it renames.
  triggerAria: (name: string) => `Rename deck: ${name}`,
  fieldAria: "Deck name",
  save: "Save",
  saving: "Saving…",
  retry: "Retry",
  cancel: "Cancel",
  errorLength: `A deck name is 1–${DECK_NAME_MAX} characters.`,
  errorControl: "That name can’t contain control characters.",
  errorFailed: "We couldn’t confirm that saved. Reload to see what the deck has now.",
} as const;

/** The sheet a role count opens (small items 11, item 1): the cards the strip counts in that role. */
export const roleCardsCopy = {
  eyebrow: (role: string, target: number) => `${role} · rec ${target}`,
  title: (cardCount: number) => (cardCount === 1 ? "1 card" : `${cardCount} cards`),
  // Copy-reviewed: the title carries the count, so the lead does not say it again. A card that does two jobs is in
  // both lists, so the lists can sum past the deck.
  lead: (role: string) => `What we count as ${role.toLowerCase()}, A to Z. A card that does two jobs is in both lists.`,
  closeAria: (role: string) => `Close ${role} cards`,
} as const;

/** The new-deck screen drawn from a commander (create-pre-filled). */
export const createPreFilledCopy = {
  backAria: "Back to commander picker",
  back: (name: string) => `‹ Commanders · ${name}`,
  title: "New deck",
  subPhone: "Commander selected",
  sub: "Name your deck.",
  legal: "Legal · validated",
  colorIdentity: "Color identity",
  deckName: "Deck name",
  namePlaceholder: "My awesome deck",
  creating: "Creating…",
  /** Under the dim press while the name is empty (Hugh, 2026-12-26). */
  needsName: "Name the deck first.",
  changeCommander: "Change commander",
  note: "Cards outside your commander’s color identity won’t be suggested.",
  notePair: "Cards outside your commanders’ color identity won’t be suggested.",
} as const;
