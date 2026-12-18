# Readiness Review: New cards for your decks

**Verdict:** 🟡 Yellow (ready, with eng-side clarifications; no Design round-trip)
**Audited:** 2026-12-18 (cold read, fresh subagent, per fwd `readiness-review`)
**Related ticket(s):** design PR #3924 (approved R4; rounds R1 to R4 in one handoff)
**Plan PR target:** build PRs on `feat/new-cards-decks*`

## Summary

Buildable as drawn on main (1355a818). Every component, helper and prop the diff uses exists under that name:
`WishlistBoxBand`, `DeckBox`/`DeckBoxFoot`, `SetListSheet`, `FilterPanel` (`selectionMode`, `widthPx`,
`desktopRowMinPx`, `footerStatus`, `searchable`), `formatTag`, `HubRequest` `tool: "suggested"`, `noticedChips`,
`FeedView.rollup`, `catalogBranch` and `edhrec_cache`. Fits need no new table. What is left is engineering: keeping the
data fresh inside the 30-day window, partner decks, a per-request cost on Home, giving the Suggested changes run real
evidence for cards after its cutoff, and a few diff shortcuts the build must not copy.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ Four surfaces. Later rounds win (R4 > R3 > R2 > R1). Push and set-cell markers are out (Q1, Q4).
- 🟡 Main N4 and Set.dc.html draw R1's `For your decks` toggle. S1 replaces it, so those frames are superseded and not built.

### 🎭 State coverage
- ✅ Drawn, at 390 and 1300:
  - Home: no fit (shipped), one deck, two decks, and the lead story.
  - Set page: one deck, From Home, with Missing, a caption-only box, a deck at zero dimmed, and 24 decks (row, panel, search).
  - Consider: the New in shelf.
  - Suggested changes: the chip with fits, and the `· the set` chip.
- 🟡 The C2 shelf foot is drawn at 390 and in a desktop close-up. The desktop shelf follows `DeckBoxFoot`.
- 🟡 States not drawn, each settled by a drawn pattern:
  - The fits read fails, or the deck has no cached page: the shipped row, or a zero row.
  - The URL names an unknown deck: drop it on parse.
  - Every box is emptied by other filters: the shipped empty state.
- ✅ No signed-out state: both routes require a user. No loading state: fits are read on the server, and filters are URL state.

### 🔌 Data contract
- ✅ Fits come from cached data. `parseEdhrecPayload` merges every cardlist, `newcards` included, but drops `tag`.
  - Read the names in SQL from cached rows only: never a live fetch per deck.
  - Colour identity is the union of the commander's and the partner's.
- 🟡 Cost. About 25 decks means about 30 cached pages, around 3 MB of jsonb detoasted per read. Not measured yet.
  - Home's feed is uncached per request, so read fits only when a `new-set` item is in the window, with the shipped row as the fallback.
  - The set page caches its fits apart from the grid.
- 🟡 Freshness. Cached pages have a 30-day TTL, and the index refreshes cached rows `RELEASE_DELAY_DAYS = 14` after a release. So for most decks `newcards` arrives around day 14 or 15. F1's "nothing until EDHREC lists it" covers this in behaviour.
- 🟡 Partner decks. Pair-support rows carry no tags, so take the union of the two single pages.
- ✅ The window is derivable: `sets.released_at` plus `catalog_first_seen` (kind `set`), with `catalogBranch`'s filters.
- ✅ A deck with no cached page breaks nothing. It gets no Home fits and no shelf, `· the set` on the chip, and only its in-deck cards on the set page.
- 🟡 The C1 source. New cards rank low, so the current suggestion caps drop them. `loadDeckSuggestions` needs its own `newcards ∩ window set` pass.
- 🟡 G1/G2. Cards after the cutoff are not in the v2 evidence pack. The pack must carry the set's candidate cards whenever the chip is in the request.
- 🟡 C2. `HubRequest` needs a field that pre-applies the chip.

### 🧱 Codebase fit
- ✅ Reuses Wishlist's box, Collection's Set row and list panel, the combo row's two presses, and `DeckBoxFoot`. Theme tokens only.
- 🟡 Diff shortcuts the build must not copy:
  - Copy literals in `DECK_LIST_COPY` belong in the copy file.
  - `1–2 credits` comes from the shipped cost wording.
  - `Open deck` needs `openDeckAria`.
  - Fold state is kept the way Wishlist keeps it.
  - Remove the unused `Section.aside`.
- 🟡 `for=decks` (`*`) resolves to deck ids once, so chips, boxes and the filter agree.
- 🟡 S1's row count (fits plus in-deck) differs from the band count (fits only), as drawn. Pin the difference in a test.

### ♿ Cross-cutting
- ✅ The list panel brings its own live region. Rows are 44px. Zero rows are dimmed at 0.5.
- 🟡 Press classes (rows in `press-registry.md`):
  - Instant: Deck toggle and chip ×, box fold, the Decks row, and Ask Suggested changes (a client view switch; Suggest changes keeps its Heavy row).
  - Navigation: Cards for your decks, See the set, Open deck.
- ✅ The chip sentence joins the request through `playerText`. No identity field is added.

### ⏰ Drift from reality
- ✅ Every file named exists. `builder-shell.tsx` moved about 42 lines since the render base, with nothing renamed.
- ✅ Render hooks to strip: `__NEWDAYS`, `__SHEET`, `__DECKLIST`. `__NEWDAYS` becomes the window's end minus today.
- 🟡 `noticedChips` says "up to four chips". The New chip must keep the four-chip cap; update the doc and its test.

### 📝 Decision log
- ✅ Final calls are coded (F, H, S, C, G), traced to their rounds, with answered questions. Copy is DRAFT for `/copy-review`.
- 🟡 There is no rule for two sets inside the window (see item 6).

## Eng-side clarifications (Yellow)
1. **Fits read.** SQL over cached `edhrec_cache` rows only.
   - Home runs it only when a new-set item is in the window, and uses the `newcards` order.
   - The set page reads every list, cached apart from the grid.
   - Measure on staging.
2. **Freshness.** Accept the day-14 index refresh, or add a backend refetch at release. The shipped row shows until fits exist.
3. **Partner decks.** Take the union of the two single pages.
4. **Consider.** A dedicated `newcards ∩ window set` pass in `loadDeckSuggestions`, deduped out of the other shelves.
5. **Suggested changes.** The evidence pack carries the new set's candidates when the chip is in the request. `HubRequest` gains a pre-apply field.
6. **Two sets in the window.** One Home row each, as shipped. Consider and the chip use the newest set with fits for the deck, else the newest set.
7. **Diff shortcuts.** Resolve `*`, drop unknown ids, move the copy literals, add `openDeckAria`, store fold state like Wishlist.
8. **Superseded frames.** The R1 toggle is not built.

## Decisions inherited
- No new table and nothing stored per player (F2).
- A card fits when it is on the commander's EDHREC page, in the deck's colours, and not in the deck. In the window, the `newcards` order applies (F1).
- The window is 30 days. No push. No deck marker on set cells. The one-deck Home press goes to the filtered set page.
- `deck=id,id` and `for=decks` live in the URL. Deck ▾ is ordered picked, then most cards, then A to Z, with search past 8 decks. The phone gets one row that opens `SetListSheet`.
- Results use Wishlist's box with the `ALREADY IN THE DECK · N` caption.
- Every deck gets the New in chip for 30 days. It costs 1–2 credits, spent only at Suggest changes.
