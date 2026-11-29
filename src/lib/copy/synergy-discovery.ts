// src/lib/copy/synergy-discovery.ts — Track 2, stage 1.
// Shape follows src/lib/copy/recommendations.ts and decks-builder.ts: flat const
// object, functions for interpolated strings, no JSX, no number formatting
// (callers pass pre-formatted strings). Voice: Kitchen Table — utility copy
// stays straight; the one expressive moment is marked.
//
// Existing strings this block does NOT touch, and must not duplicate:
//   recommendationsCopy.auto.*                the tag, the sweep, the receipt
//   recommendationsCopy.fill.provenance*      the arrival lines
//   recommendationsCopy.shopping.*            the to-buy list
//   addPanelCopy.tile.*                       the suggestion tile
//   addPanelCopy.shelf.*                      shelf headings and counts
//   detail.tsx  'No synergy data' / 'Synergy data unavailable'  — FitHero's
//               absent-vs-degraded pair, reused as-is on this panel

export const synergyCopy = {
  // ── Surface A · the panel ─────────────────────────────────────────────
  panel: {
    // Replaces the shipped sub-caption 'Top {n} synergy cards for this
    // commander', which described a top-N list the panel no longer is. See
    // REPLACES at the bottom.
    subcaption: (cardCountText: string) =>
      `${cardCountText} cards EDHREC associates with this commander, ranked by synergy`,
    subcaptionMobile: (cardCountText: string) => `${cardCountText} cards, ranked by synergy`,

    // The percentage headline is LOCKED by ruling 1 and keeps its shipped
    // strings ('{n} of top {m}', '{p}% owned'). No key here.

    // Said once, above the column header. Both units named, both null states
    // named, in one line — because two figures in two columns is the one thing
    // a player has to be taught on this panel.
    // The '+pts' token is split out because it renders in the accent colour
    // while the rest of the line stays locked-grey.
    legendToken: '+pts',
    // The key's words (keys addendum, remaining surfaces B): the legend line's clauses as entries.
    keyAria: 'What the figures and dots mean',
    keyPts: 'synergy',
    keyPct: 'of decks',
    keyNone: 'no figure',
    keyOwned: 'owned',
    keyNotOwned: 'not owned',

    // Column header row, desktop only. Three words, so they are strings and not
    // a formatter.
    colCard: 'card',
    colType: 'type',
    colSynergy: 'synergy',
    colDecks: 'decks',
  },

  // ── Surface A · the two figures ───────────────────────────────────────
  figure: {
    // Signed, always — an unsigned synergy reads as a second percentage. The
    // singular is a real case: +1 pt is the Sol Ring shape and the panel prints
    // it more often than it prints +47.
    synergy: (synergyPointsText: string) => `${synergyPointsText === '1' ? '+1 pt' : `+${synergyPointsText} pts`}`,
    // U+2212 minus, not a hyphen: at mono 11.5px a hyphen beside tabular digits
    // reads as a dash, which is this panel's absence glyph.
    synergyNegative: (synergyPointsText: string) => (synergyPointsText === '1' ? '−1 pt' : `−${synergyPointsText} pts`),
    // Absence, never 0 and never +0 (suggest.ts:31-33). Independent of the
    // inclusion figure: one null never suppresses the other.
    synergyNone: '—',
    inclusion: (inclusionPercentText: string) => `${inclusionPercentText}%`,
    // Phone prefixes it, desktop does not — the shipped shopping.rowFigure
    // convention: on a meta line detached from the name, '31%' alone is
    // ambiguous.
    inclusionMobile: (inclusionPercentText: string) => `edhrec ${inclusionPercentText}%`,
    inclusionNone: '—',
    // The row's accessible name carries both figures and the ownership, because
    // all three are aria-hidden visual marks. Four branches, because a null in
    // either figure has to say 'no figure' rather than fall silent.
    rowAria: (
      name: string,
      owned: string,
      synergy: string,
      inclusion: string,
      /** The slot's clause — a claim for an owned row, a price for an unowned
          one, and empty when the slot draws nothing. Lands LAST, so the three
          shipped clauses keep their order and a free owned card produces the
          string this has always produced. */
      slot = '',
    ) =>
      `${name}. ${owned}. Synergy ${synergy}. In ${inclusion} of decks.` +
      (slot ? ` ${slot}.` : ''),
    ariaOwned: 'Owned',
    ariaUnowned: 'Not in your collection',
    ariaSynergyPlus: (synergyPointsText: string) => `plus ${synergyPointsText} points`,
    ariaSynergyMinus: (synergyPointsText: string) => `minus ${synergyPointsText} points`,
    ariaSynergyNone: 'no EDHREC figure',
    ariaInclusionNone: 'an unknown share',

    // ── §4.7 · what the row's own label has to say about the slot ──────────
    //
    // The <li> carries an authored aria-label, which REPLACES everything beneath
    // it — so the slot's buy tag and its price are drawn and never spoken unless
    // they are composed in here. The readiness audit reopened this after the R1
    // handoff answered it with `markerAria` alone, which covers the three marker
    // readings and returns null for an unowned card, the one reading that draws
    // a price.
    //
    // Clauses, not sentences: `rowAria` joins them.
    ariaBuy: (figure: string) => `buy for ${figure}`,
    /** No figure to quote — never stocked, or the feed was silent. The tag draws
        a bare `buy`, and this is that, spoken. */
    ariaBuyNoPrice: 'available to buy',
    /** `BuyTag` draws `sold out` in the figure's slot; the label says the same.
        Distinct from the absent case: this card HAS a price history and no live
        printing, which is a different fact from never having been stocked. */
    ariaSoldOut: 'sold out',
  },

  // ── Surface A · facets ────────────────────────────────────────────────
  facet: {
    creatures: 'Creatures',
    spells: 'Instants & sorceries',
    spellsShort: 'Instants',
    artifacts: 'Artifacts',
    enchantments: 'Enchantments',
    lands: 'Lands',
    all: 'All',
    // The prose noun for the All facet. The pill reads "All", but the
    // disclosure copy puts the label in a sentence — "Show all {n} {facet}" —
    // where "All" would read as "Show all 258 All".
    allPlural: 'cards',
    // A radiogroup, not tabs: it filters one list rather than swapping panels.
    groupAria: 'Filter the synergy list by card type',
    itemAria: (facet: string, cardCountText: string) => `${facet}, ${cardCountText} cards`,
    // Every facet count is post-exclusion, so an empty facet is a real state:
    // a commander whose enchantments are all owned role cards has none left.
    empty: (facet: string) => `No ${facet} cards for this commander`,
  },

  // ── Surface A · disclosure ────────────────────────────────────────────
  // Expansion has no item cap here, unlike the coverage panel — ruling 1
  // requires the full list be reachable, so 'Show all N' is a promise the
  // control can actually keep and the aria label says the same number.
  disclosure: {
    showAll: (cardCountText: string, facet: string) => `Show all ${cardCountText} ${facet}`,
    showAllAria: (cardCountText: string, facet: string) => `Show all ${cardCountText} ${facet} cards`,
    showFewer: 'Show fewer',
    showFewerAria: (facet: string) => `Show fewer ${facet} cards`,
  },

  // ── Surface A · selection into the build ──────────────────────────────
  select: {
    add: 'Add to the deck',
    addAria: (name: string) => `Add ${name} to the deck`,
    remove: 'Remove from the deck',
    removeAria: (name: string) => `Remove ${name} from the deck`,
    // Appended to the picks line (`guidedBuildCopy.commander.picks`) when some of the selection is unowned. Ruling
    // 5 requires buying to be explicit; this is where it is said.
    promiseUnowned: (cardCountText: string) => `${cardCountText} you don’t own yet.`,
    clear: (cardCountText: string) => `Clear selection · ${cardCountText}`,
    clearAria: (cardCountText: string) => `Clear all ${cardCountText} selected cards`,
    // One message per settle, debounced. Twelve fast taps is one announcement.
    announce: (picked: string, total: string) =>
      `${picked} selected. ${total} of 99 when built.`,
  },

  // ── Surface B · the last-31 strip ─────────────────────────────────────
  lastSlots: {
    // The one refusal on this surface. Two controls used to fail two ways and
    // needed two strings; one commit settles one way, so `fillFailed` went with
    // control A and `topOffCopy.commit.refused` points here.
    topUpFailed: 'We couldn’t add those. The deck is unchanged.',

    // §7.6 — the to-do card's ran-out row, drawn when the candidate list is empty and slots
    // remain (top-off STATES §13), and nowhere else. It must never draw because a player left rows
    // unticked: 'your collection ran out' would then be false, and blaming the collection for the
    // player's own restraint is the worst sentence this surface could say. No literal 99: the
    // figure is the shortfall against the deck's own body size.
    exhaustedTitle: (cardCountText: string) => `${cardCountText} short, and your collection ran out`,
    // The all-negative pool (`topOffCopy.strip.exhaustedAllNegative`): the collection did not run out, EDHREC
    // ranked what is left and ranked it against this deck, so the title says only that nothing is left to suggest.
    exhaustedTitleAllNegative: (cardCountText: string) => `${cardCountText} short, and nothing left to suggest`,
    // The clause lifted verbatim from the shipped sentence, which took it from
    // recommendationsCopy.fill.provenanceShort.
    exhaustedBody: 'There was nothing left in it that EDHREC ranks for this commander.',
  },

  // ── Surface B · the Consider shelf ────────────────────────────────────
  shelf: {
    // One new label beside addPanelCopy.shelf.labels. Not 'Threats & synergy'
    // — that is the shipped targetless shelf and this is a different list.
    label: (commander: string) => `Synergy · ${commander}`,
    // The band carries the count itself now (deck details refresh, PR 1; copy-reviewed).
    clause: "ranked by synergy",
    // The tile's lift line loses its ownership gate (see README decision 10)
    // and keeps its shipped string, addPanelCopy.tile.lift. A null synergy
    // drops to a sentence, exactly as noInclusion does:
    noSynergy: 'no synergy figure',
  },
} as const;

/**
 * Signs a synergy figure that has already been scaled to whole points. Both
 * surfaces that print one — the panel row and the Consider tile — go through
 * here, so a figure of 0 reads as '+0 pts' on both rather than '−0 pts' on
 * either.
 */
export function synergySignedDisplay(pts: number): string {
  return pts < 0
    ? synergyCopy.figure.synergyNegative(String(Math.abs(pts)))
    : synergyCopy.figure.synergy(String(pts));
}
