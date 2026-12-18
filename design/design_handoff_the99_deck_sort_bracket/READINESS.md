# Readiness Review — Sort decks by bracket (R2)

**Verdict:** 🟡 Yellow (eng-side clarifications G1–G9, no Design round)
**Audited:** 2026-12-18 (cold read, subagent)
**Related ticket(s):** handoff PR (this PR)
**Plan PR target:** none; the build PR records G1–G9 as decisions

Hugh approved R2 on 2026-12-18 (both directions, Highest first by default,
phone and desktop together). The one new row is drawn at 390 and 1300 in both directions, closed and open, and every
call (B1–B8) is specific enough to build. Nothing below needs a design decision. G1 and G2 change what B8 says, so the
build follows these notes over B8's wording.

## Dimensions
- **Surfaces and states.** Phone 390: menu open Highest first and Lowest first, grid. Desktop 1300: grid and menu in both
  directions. Not drawn: the labelled trigger between 1000 and 1299 (G4), the precon/spares/cart/wishlist/lineup menus at
  the new width (G3). Folder shelves, Arrange seeding and flip fallback are written up under "Not drawn" and follow existing behaviour.
- **Data.** No new read and no migration. `/decks` already passes `includeBracket: true`, and each `DeckListItem` carries
  `bracket: TileBracket | null` (`tileBracket`, which returns null for ranges outside `REACHABLE`: `1,2`, `2`, `3`, `4,5`, `5`).
  `TileBracket` (`permits: Bracket[]`, `answered`) can be assigned to the diff's `SortableDeck.bracket`.
- **Ordering rule.** The diff's `bracketKey` keys an answered deck at its answer, an open range at its low end plus 1, and
  unread decks at 99. Lowest first puts `[4,5]` open after answered 4; Highest first reverses the groups and the open
  offset, but not the inner order. That matches B3–B5, and the 1300 frame confirms it (Unlimited, High-Power or Unlimited,
  High-Power …, Exhibition, then unread decks).
- **URL / storage / parse.** `isDeckSort` and `deckSortFromParams` accept by `Object.hasOwn(DECK_SORT_LABELS, …)`, so
  adding `bracket` and `bracketAsc` to the labels record is enough. `?sort=bracket`/`bracketAsc` and the
  `the99:decks:sort` store (`useStoredView`) then round-trip, and `filter.ts` (`parseDeckSort`, `serializeDeckSort`) and
  `flip.ts` (`isDeckSort` over the stored raw) accept both values. `DECK_SORT_LABELS` is the only exhaustive
  `Record<DeckSort, …>`. The name clash in `cart-sort.ts`/`sort-memory.ts` is a different `DeckSort` type and is not affected.
- **Server path.** See G1.
- **Accessibility.** See G5.
- **Tests.** See G6.

## Gaps for engineering
- **G1 · No server sort change is needed; drop B8's re-sort.** `src/app/decks/page.tsx` always calls
  `listDecksWithStats(userId, DEFAULT_DECK_SORT, …)` inside `cachePageForUser`, whose key does not include the sort. The
  client then re-sorts with `sortDecks(decks, sort)` (`decks-view.tsx`). No caller passes `bracket`, and `read.ts`'s `order`
  already falls through to last played for any value it does not name. Leave `listDecksWithStats` alone, keep the page on the
  default sort (a bracket order must never reach the cache key), and change the comment on `sortDecks`: the bracket orders
  have no SQL twin, so "mirrors the ORDER BY exactly" no longer holds for them. Also update the stale "three deck orders"
  header in `sort.ts`.
- **G2 · OrderMenu's width is not "other callers unaffected".** The diff changes `w-[186px]` to `w-[208px]` for every
  `OrderMenu`: spares-chassis, consider-toolbar, lineup/deck-table-card, cart-chassis, precon-list-view and wishlist-view.
  Several of these anchor the menu through `pill.menu`, which can be left-anchored at 320–390. Either add an optional width
  prop and widen only `DeckSortMenu`, or keep the global change and re-shoot those six menus at 320/390. Recommendation:
  the prop.
- **G3 · New OrderMenu props.** `rowLabels`, `rowOf`, `hintOf` and `reverse` are optional with identity defaults, so the
  other callers' behaviour and roving focus are unchanged. `selectedIndex` and `aria-checked` read `rowOf(sort)`, so the
  menu opens on the Bracket row for either direction. Keep it that way, and pin it in a test.
- **G4 · Desktop trigger length between 1000 and 1299px.** `Sort · Bracket · Highest first` is the longest trigger the
  chassis has drawn, and only 1300 is drawn. Measure the toolbar row at 1000 (it holds search, Status, Deck state, colour
  pips, Played and Sort) for wrap (decision 18). If it wraps, ask design before shortening.
- **G5 · Accessibility of the hint and the flip.** (a) The checked row's accessible name becomes the concatenated text
  "Bracket" + "Highest first". Put a separator between them (a visually hidden ", " or `aria-label` on the row) so it reads
  "Bracket, Highest first". (b) Pressing the already-checked `menuitemradio` changes the value, which assistive tech does
  not announce in advance. Collection's Sort says the result with `onAnnounce("Sorted by …")`. Do the same through the
  view's `say` live region on a pick or a flip, as well as the trigger's new name when focus returns. Focus ring and
  pointer rules are unchanged (the row is an existing control class).
- **G6 · Tests that pin the old set.** `sort.test.ts` pins `DECK_SORT_ORDER` (`["lastPlayed","name","newest","custom"]`)
  and `DECK_SORT_LABELS` (`toEqual`). `deck-sort-menu.test.tsx` pins four tabindexes in "keeps exactly one option
  tabbable", and the option texts plus `options()[3]` as Custom in "lists Custom after Newest" (Custom is now index 4). Add
  cases for `sortDecks` `bracket`/`bracketAsc` (open range placement, unread last in both, inner order not flipped,
  `parse`/`serialize`/`isDeckSort` for both values) and for the menu (Bracket checked for both values, re-press flips,
  another row resets).
- **G7 · Flip strip fallback.** `FlipDeck` has no bracket, so with no trail a stored `bracket` order reads as last played
  (B "Not drawn" accepts this). Pass `sortDecks` rows with `bracket` undefined, so no cast is needed.
- **G8 · Press registry.** No row covers the `/decks` Sort menu itself (row 79 is the lineup deck table). Add a row for the
  Decks Sort pick and the Bracket flip: Instant, client-only, no request, nothing to refuse. Cite it in the UI PR.
- **G9 · Copy review.** "Bracket", "Highest first" and "Lowest first", and the two labels `Bracket · Highest first` and
  `Bracket · Lowest first`. Take the direction words from `collectionPriceCopy.direction` or a shared copy leaf rather than
  inlining them in `deck-sort-menu.tsx`, so `check:copy-drift` and the copy sheet can see them.

## Checks
- Frames are rendered from main ea1d35e6 with `scratch-gen/proposal.diff` applied. The 390 menu and the 1300 grid were
  inspected: the hint and check fit at 208px, and the Highest first order matches B3–B5.
- Read-only review. No tests, typecheck or installs were run.
