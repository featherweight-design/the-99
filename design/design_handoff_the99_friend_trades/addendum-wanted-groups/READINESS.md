# Readiness Review: Filter the trade picker by wishlist group (friend trades addendum)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-22 (a cold read by a separate agent; code and frames read, nothing run)
**Related ticket(s):** friend trades handoff; follows `addendum-picker-search`, `addendum-wanted`, `addendum-spares-by-deck`
**Plan PR target:** none: one build PR

## Summary

Buildable as drawn, with no migration and no new query: `loadTradeSheet` gets what G2 needs by swapping two calls for shipped
ones. No privacy leak found. Yellow because `scratch-gen/proposal.diff` is a sketch: it changes the shared `FilterPanel` for every
caller, lets Clear close the popover against G9, can order decks differently from the Spares tab, and leaves tests to update. The
build takes the ten items below; none needs Design.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ Bounded to the picker inside `TradeSheet`. The Spares tab, the box, tiles and Send are untouched.
- 🟡 The sketch's edits to `src/components/ui/filter-panel.tsx` reach every `FilterPanel` mount (item 1).

### 🎭 State coverage
- ✅ Rest, open, one group, two groups with a hidden pick, your side and scrolled are drawn at 390 and 1300. No new wait or refusal.
- 🟡 Undrawn: no match (item 6), long deck names (item 5), a failed deck read (item 4), a group whose cards are all promised (item 7).

### 🔌 Data contract
- ✅ Both ways into the sheet can feed G2: `FriendSparesTab` already passes `withDecks` lines; `loadTradeSheet` uses `withDeckNeed` today, so has no decks, and changes.
- ✅ Friend's side: the payload newly carries `wish`, `deckNames` and `decks`, all the reader's own, as the Spares page already sends.
- ✅ Your side: `loadOwnSparesFor` still does not ask for `wishLines`, so `yours` carries only `onWishlist`.
- 🟡 Group order can differ from the Spares tab's (item 3).

### 🧱 Codebase fit
- ✅ Reuses `FilterPanel`, `FilterChipPill`, `boxSpares`, `PanelEmpty`, `GhostButton`. No new token.
- 🟡 `Wanted 2` is composed in the component (item 8).

### ♿ Cross-cutting
- ✅ The phone panel's handle moves only that sheet; its Escape stops at the panel. The result line is a live status.
- 🟡 Two new presses remove themselves and drop focus (item 6). Press-registry rows are owed (item 10).

### ⏰ Drift from reality
- ✅ Every reused copy key, component and loader exists as named; `tradeCopy.pick.onTheirList` is new.
- 🟡 Tests and one code comment describe the old reads (item 9).

### 📝 Decision log
- ✅ G1 to G10 are recorded and locked.

## Eng-side clarifications

1. The `FilterPanel` changes are opt-in, by a prop only the picker passes. Every other mount places and dismisses as shipped.
2. Clear keeps the popover open too (G9): the grace after a pick covers both.
3. One deck order: the read's (`loadDecksNeeding`), which the Spares tab's boxes follow. No second sort in the client.
4. Failed deck read (G8): `Added to your wishlist` then holds every wishlist card, as the Spares tab's rule does.
5. A long `For {deck}` chip cuts with an ellipsis at the sheet's width, its × still visible and its full name spoken.
6. `Keep only search` draws only with a group on, clears that side's groups and keeps the query. It and a chip's × leave on their
   press, so focus moves to the Wanted trigger without scrolling.
7. Counts are cards, fully promised ones included, since they stay listed as locked tiles.
8. The panel's copy, with the `Wanted {n}` trigger, lives in `src/lib/copy/`. `cartPanel` and `sparesSearchCopy.wanted` do not change.
9. `trade-reads.test.ts` moves to `loadDecksNeeding`; a test pins `wishLines` to the friend's spares only; the comment in `spares.ts`
   is updated; `withDeckNeed` goes if nothing uses it.
10. No `portalSheet`: that sheet mounts under the trade dialog. Press-registry rows for the filter, its chips and `Keep only search`.

## Decisions inherited

- G1 to G10. In particular G3: the friend's decks, and how a card came to be on their wishlist, are never shown or sent.
- Picker search S4 to S8; Spares by deck D2 to D4; Wanted C1 to C6 (tile chips and the key stay while a group is on).
