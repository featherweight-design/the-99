# Readiness Review — Banned cards get the red ! (R1 + R2)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-18
**Related ticket(s):** handoff PR #3923; tester bug fix #3917
**Plan PR target:** TBD (`docs/superpowers/plans/`)

## Summary

The handoff can be built on main as it stands today (origin/main 1355a818, three commits past the 5dc7ad04 base). None of
the three commits touches a file in `proposal.diff`. Every component and helper the diff names still exists:
`NoticeMark` in `components/decks/notice-tag.tsx`, `FactTooltip` with its `sentence` prop, and `cardSheetCopy`. The
source of truth is real and needs no schema change: `cards.commander_legal` (`src/db/schema.ts:61`, `boolean notNull`).
Only card details reads it today (`fitsGate` in `src/lib/collection/card-detail.ts`, both branches of
`loadCardDetail`). The two other places that read it are not mark sources: the deck notices read it per deck, and the
deck import's detailed matcher reads it to check commander picks. Every other surface needs a read added. Each is one
column on a `cards` select that is already there; no surface needs a new query. Two of the README's claims are wrong,
which is why this is Yellow and not Green:

1. Several "via deck rows" or "same tile" surfaces do not share the component that was drawn. They are the Maybeboard,
   Proposed cuts, the public deck link, the card view of a friend's deck, the friend Wishlist, the trade picker and the
   trade box.
2. "The tooltip opens on tap as `CardFactMark`'s does today" is false. Fact marks have no tooltip on touch.

The handoff's own rules settle both: C1 says "! right after the name", and C5 makes card details the place the words
are written. So neither needs Design. Next step: a plan PR that records the clarifications below as decisions, with
backend reads first (they need no verdict) and then the UI.

## Per-dimension findings

### 🗺️ Scope clarity

- ✅ The boundary is clear: one mark, one rule (C1). Out of scope: addability, tradability, banned vs not legal, the deck
  header tag and the Notices sheet.
- ✅ The inventory table lists every surface with drawn / via / not drawn, and suggestions are an explicit non-goal (C6).
- 🟡 L2 says "every surface that shows a card", but the inventory leaves out surfaces that draw cards through the same
  components or show card names. The open precon's list (readOnly `DecklistRow` and `ReadOnlyCardTile`) would draw the
  mark only if the precon payload carried the flag; the inventory does not list it. Also missing: the Collection
  history list, the arrivals strip, Trades rows and feed lines, and a banned commander's Shopping row. The plan should
  decide each one (clarification 9).

### 🎭 State coverage

- ✅ Phone 390 and desktop 1300 are drawn for every R1/R2 board (card details modal and sheet, Collection rows, grid and
  key, deck rows, tiles and key, Wishlist, set page, friend Spares).
- ✅ Absent or failed read draws nothing: `fitsGate` swallows a failure to `{}`, and the diff tests
  `commanderLegal === false`. That matches the bracket facts' "absent is silence" rule.
- ✅ The dimmed set cell (C3, mark at full strength) and the tile's fold arithmetic (B3) are drawn.
- 🟡 Shopping rows, cart lines, Versions rows, the proxies list and the import, upload and scan review lines are not
  drawn. C1 settles where the mark goes on all of them, since each is a name-led row. Shopping rows are `DecklistRow` and
  get the mark free. The rest are their own components (see the table).
- 🟡 The Maybeboard, Proposed cuts, the public deck link, a friend's deck in card view, the friend Wishlist, the trade
  picker and the trade box are marked "via" a drawn surface, but they draw their own rows and tiles (see Drift). C1
  places the mark on each.

### 🔌 Data contract

`commander_legal` is one non-null boolean on `cards`, so every surface can reach it with one more column. Read today,
surface by surface:

| Surface | Loader / payload | Read today? | What to add |
| --- | --- | --- | --- |
| Card details | `loadCardDetail` → `fitsGate` (`src/lib/collection/card-detail.ts:189`) → `BrowseCard.commanderLegal` | yes | nothing; the diff reads `card.commanderLegal === false && !isToken` |
| Collection rows and tiles | `collectionRowsQuery` (`src/lib/collection/browse-rows-query.ts`) → `aggregateCollection` / `toListCards` (`browse.ts`) → `encodeCollection` (`list-wire.ts`) → `loadCollectionPayload` cache (`payload.ts`); fields route `loadBrowseCardsFor` (`browse-read.ts`) | no | select `cards.commanderLegal`, add it to `RawCollectionRow`, set a sparse `notLegal: true` in `aggregateCollection`, and add `notLegal` to `BrowseListCard`; then choose a kept column or `COLLECTION_DRAW_KEYS` (clarification 3) |
| Your deck rows, tiles, key; Shopping view | `deckDetailReads` cards select (`src/lib/decks/read.ts:357`) → `getDeckDetail` mapping (`read.ts:~583`) → `DeckDetailCard` (`src/lib/decks/grouping.ts:15`) | no | `commanderLegal: cards.commanderLegal` in the cards select; optional `notLegal?: true` on `DeckDetailCard`, set when false |
| Maybeboard | `loadMaybeCards` (`src/lib/decks/maybe-read.ts`) → `MaybeCard` | no | add `cards.commanderLegal` to its meta select, `notLegal` on `MaybeCard`. `parkFor` (`maybe.ts`) does not check legality, so an illegal card can be parked |
| Proposed cuts | `src/lib/decks/cuts-read.ts:~236` → `CutItem` (`src/lib/tuning/cuts-state.ts`) | no | select `cards.commanderLegal` beside `cutName`; `cutNotLegal?` on `CutItem` |
| Friend's deck | `loadFriendDeck` (`src/lib/social/decks.ts:137`) over `getDeckDetail`, cut by `friendCard()` and the commander map, both spelled out field by field | no, but inherits once `getDeckDetail` has it | add `notLegal` to the `FriendDeckCard` Pick and to `friendCard()`; it is not spread through |
| Public deck link | `/d/[token]` exists; `loadPublicDeck` (`src/lib/social/public-deck.ts`) over `getDeckDetail`, cut by `publicCard()` (`:122`) | no, but inherits | add `notLegal` to the `PublicDeckCard` Pick and to `publicCard()` |
| Wishlist (yours) | `loadWishlistTiles` (`src/lib/wishlist/wishlist.ts:101`) → `WishlistViewTile` (`components/wishlist/wishlist-view.tsx:36`) → `WishlistTileCard` | no | `cards.commanderLegal` in the faces select; `notLegal` on both tile types |
| Set page cells | `catalogFor` (`src/lib/sets/read.ts:98`) → `SetPrinting` / `Cell` (`src/lib/sets/completion.ts`) → `loadSetGrid` (`cacheForUser`, JSON) | no | `cards.commanderLegal` in `catalogFor` (grid only); `notLegal?` on `SetPrinting` |
| Friend Spares tile, trade picker (both sides) | `loadFriendSpareList` (`src/lib/social/spares.ts:739`) → `FriendSpareLine` (`:537`); the trade picker gets the same lines through `loadTradeSheet` / `loadOwnSparesFor` (`src/lib/social/trade-reads.ts:611`) | no | `cards.commanderLegal` in the info select; `notLegal` on `FriendSpareLine` |
| Friend Wishlist | `friendWishlistQuery` / `loadFriendWishlist` (`src/lib/social/wishlist.ts`) → `FriendWishlistLine` | no | `fc.commander_legal` in the SQL and on the line |
| Trade box | `tradeViewCardsQuery` (`src/lib/social/trade-reads.ts:175`) → `TradeCard` (`:40`) | no | `cc.commander_legal` in the SQL and on `TradeCard` |
| Shopping rows | `DeckDetailCard` (same as the deck); commander Shopping rows come from `DeckCommander` (`read.ts` commanders select) | no | covered by the deck read; a banned commander needs the column on the commanders select too (clarification 9) |
| Cart lines | `loadCart` (`src/lib/decks/cart-read.ts:50`) → `CartLine` (`src/lib/decks/cart.ts:43`) | no | `cards.commanderLegal` in the card select; `notLegal` on `CartLine` |
| Versions changes rows | `loadVersionDiff` (`src/lib/decks/versions.ts:590`) → `VersionDiffBase` (`src/lib/decks/version-rows.ts`) | no | column in its card select; field on `VersionDiffBase` |
| Proxies list | `loadProxyList` (`src/lib/decks/proxy-list.ts:52`) → `ProxyRow` | no | column and field |
| Collection import / upload review | `PreviewListRow` (`src/lib/collection/upload-preview.ts:18`) built in `src/app/collection/actions.ts` | no; the deck import's `detailed` matcher (`src/lib/collection/import.ts:72`) reads it, the collection upload does not | column and field on `PreviewListRow` |
| Scan review lines | `PhotoRow` guesses from the client-side scan index (`components/collection/scan/photo-reader.ts`), with no server card read | no | needs a legality bit in the scan index or a server lookup on match: the one surface that is not a one-column add (clarification 8) |
| Suggestions (C6) | see below | yes, filtered | nothing |

- ✅ **C6 checks out.** Every suggestion pool filters on `commander_legal`: swaps gather (`src/lib/swaps/gather.ts:119,133,290`); Find a deck / Fits (`swaps/fits-read.ts:54` returns `[]`); tuning owned candidates (`tuning/owned-candidates.ts:96,222`); Suggested changes and Consider (`decks/suggestions-read.ts:81,136`); quick-add `searchCards` (`app/decks/[id]/search-action.ts:128`, plus #3917's `notLegalMatch`); Help me choose (`intake/search.ts:105,224,255`, `intake/pool-list.ts:102`, `guided/run.ts:87`); commanders and discovery (`discovery/candidates.ts:216,559`); precon upgrade adds (`precons/upgrade/load.ts:125,150`). `recs/recommend.ts:234` reads unfiltered on purpose, to count; that is not a shown list.
- 🟡 Non-game cards. `cards` holds Planechase planes, schemes and other non-game objects, which are `commander_legal = false` on Scryfall (`src/lib/cards/game-card.ts`). Imports read them as unresolved, so they should not be held, but the rule should be `!commanderLegal && isGameCard(card)` so a stray one never shows a red ! (clarification 4).
- 🟡 Caches. The Collection list is in the data cache (`payload.ts`, key `browse-8`) and the set grid in `cacheForUser`. Both keys name the deployment, so a deploy picks up the new field, but follow the `browse-N` bump precedent (clarification 3).

### 🧱 Codebase fit

- ✅ No new token. `--danger`, `--fg`, `--bg` and `--surface-inset` are all `NoticeMark`'s own; 13/14px and the 8/10px
  spacing are on the existing scale. One `NotLegalMark` wrapper reuses `NoticeMark` and `FactTooltip`, with nothing new.
- 🟡 Copy. The diff hard-codes "not legal in Commander" in `collection-mark-key.tsx` and `mark-key-entries.tsx`. Both key
  words must come from `src/lib/copy/`, preferably derived from `deckNoticesCopy.sheet.groups.notLegal`
  (`src/lib/copy/notices.ts`) per L1. `cardSheetCopy.notLegal` repeats the same words; make it the same constant.
  Wording itself goes to copy-review, not Design.
- 🟡 Types. The diff fakes a `NoticeSummary` (`{ kind: "notLegalUnread", count: 1, dataUnread: 0 } as any/never`) at
  four sites, and reads `(x as { notLegal?: boolean }).notLegal` everywhere. The build should give each payload a real
  typed `notLegal?: true`, and either export one `NOT_LEGAL_NOTICE` constant or give `NoticeMark` a `kind` prop.
- 🟡 Size. `NoticeMark` is 18px, while `CardFactMark` is one fixed smaller size and the deck tile's fact line is
  `h-[16px] overflow-hidden`. In the diff the mark sits outside that span, and the boards (`b2-dtiles-390`,
  `b2-drows-close`) show the line growing to fit. Keep it outside the clipped span, as drawn.

### ♿ Cross-cutting

- 🟡 Spoken text: not addressed. `NoticeMark` is `aria-hidden`, `FactTooltip` has no `focusLabel`, and on several
  surfaces the mark sits inside an `aria-hidden` box (the Spares chip row, the Collection tile meta). As drawn, a screen
  reader never hears it. Follow the fact-clause pattern: add "not legal in Commander" to each row's or tile's own
  accessible name, right after the card's name, as `rows-view` and `grid-view` already place the fact clause
  (clarification 6).
- 🟡 Touch. The README says the tooltip opens on tap "as `CardFactMark`'s `FactTooltip` does today". It does not:
  `tapOnTouch` is only for the deck row's `+N` and the availability marker; every other mark has no tooltip on touch,
  because the row's tap opens card details. The diff passes no `tapOnTouch`. Keep the shipped rule: no tap tooltip, and
  card details (B1) carries the words (clarification 5).
- ✅ Performance: one boolean column on selects that already exist. On the Collection wire it is sparse, set only when
  true. No new query, round trip or press (README: no new press class).
- ✅ Analytics: none expected, none named.

### ⏰ Drift from reality

- ✅ Base 5dc7ad04 is three commits behind main (#3917, #3918, #3919). None of them touches a diff file; #3919 touches
  `decklist-group.tsx`, the parent of the rows, not the row. Every file the diff edits exists as named, and
  `not-legal-mark.tsx` is new as intended. `/d/[token]` exists on main.
- 🟡 The README's inventory says several surfaces get the mark "via" a drawn component. On main they draw their own:
  - **Maybeboard:** its own rows and tiles in `src/components/decks/maybe-box.tsx`, which draw no fact marks today. It is
    not `decklist-row` or `deck-card-tile`.
  - **Proposed cuts:** `CutRowView` in `src/components/decks/cuts-view.tsx`, not deck rows.
  - **Public deck link:** its own `Row` / `Tile` in `src/components/public/deck-list.tsx`; no mark key and no fact marks
    there.
  - **Friend's deck:** list view is `DecklistGroup readOnly` → `DecklistRow`, so it does inherit. Card view is
    `ReadOnlyCardTile` (`src/components/decks/read-only-card-tile.tsx`), which the diff does not touch. Its key is an
    inline `MarkKey` in `src/components/social/friend-deck-view.tsx:168` (owned / not owned only), not `mark-key-entries`.
  - **Friend Wishlist:** `WishlistTileFace` via `src/components/social/friend-wishlist-have.tsx:83`, not the Spares tile.
    It gets the mark after the name, from the Wishlist tile's diff, not first in a chip row as C4 says.
  - **Trade picker:** its own tiles in `Picker` (`src/components/social/trade-sheet.tsx:296`, tile at `:480`), not `AskTile`.
  - **Trade box:** its own tiles and list rows in `TradeBox` (`src/components/social/trade-tab.tsx:289`, `:112`, `:208`).

  C1 places the mark on each, so none of this needs Design. It does make the build several components wider than the
  diff (clarification 1).
- 🟡 The README calls the tile `friend-spares-tab` `AskTile`. That is correct: `AskTile` is at
  `src/components/social/friend-spares-tab.tsx:285`.

### 📝 Decision log

- ✅ Locked decisions (L1–L4) are attributed to Hugh and dated; R1 calls (B1–B5) and R2 calls (C1–C6) are separate.
  Approval is recorded: "This LGTM, please open a PR", 2026-12-18.
- 🟡 Key order is stated two ways. B4 puts the Collection key entry *after* the four bracket facts, and the diff agrees.
  C2 says the deck key entry goes "before the combo entries", while the diff's deck key puts it *before* the facts. The
  plan picks one order for both keys (clarification 7).

## Eng-side clarifications (Yellow only)

1. **Surfaces with their own components** (Drift list): add `NotLegalMark` right after the name, per C1, in
   `maybe-box.tsx` (row and tile), `cuts-view.tsx` `CutRowView`, `public/deck-list.tsx` `Row` and `Tile`,
   `read-only-card-tile.tsx`, `trade-sheet.tsx` `Picker` tile, and `trade-tab.tsx` `TradeBox` tile and row. The friend
   Wishlist follows `WishlistTileFace`: after the name, not in a chip row. Keys: the friend deck's inline `MarkKey` gains
   the entry when a shown card has it, as C2 does. The public deck page and the Maybeboard have no key, and none is
   added; the tooltip carries the words, as the README rules for the Spares tab.
2. **Payload field:** a typed, sparse `notLegal?: true`, set only when `commander_legal` is false, on each payload in
   the Data contract table. It is not a reuse of `BrowseCard.commanderLegal`, whose `undefined` means "Find a deck door
   closed".
3. **Collection wire:** make `notLegal` a kept column (on every card, absent when false, like `q`), not a
   `COLLECTION_DRAW_KEYS` entry. Reason: the tile's fold count (B3) and a future filter must not wait for the fields
   batch, and the cost is a few bytes for a handful of cards. Bump the cache key `browse-8` → `browse-9`, following the
   precedent in `payload.ts`.
4. **Rule:** `notLegal = !commander_legal && isGameCard`, and never on a token row (B2).
5. **Touch:** no `tapOnTouch` on `NotLegalMark`. The shipped fact-mark rule holds, and card details (B1) is where a
   phone reader sees the words (C5).
6. **Spoken:** add the words to each row's or tile's accessible name after the card's name, following the fact-clause
   placement in `rows-view.tsx` and `grid-view.tsx`. The mark stays `aria-hidden`.
7. **Key order:** one order on both keys. B4's order is recommended: after the bracket facts, before combo.
8. **Scan review lines:** the client scan index has no legality bit. Either carry one in the index or skip the scan
   review in this feature and record that. Upload and import review get the column on `PreviewListRow`.
9. **Unlisted card surfaces** (L2: everywhere). The plan rules on each, in or out:
   - the open precon list: `readOnly` `DecklistRow` / `ReadOnlyCardTile`, so the precon payload needs the field;
   - the Collection history list;
   - the arrivals strip;
   - Trades rows and the feed;
   - a banned commander's Shopping row: `DeckCommander`, whose commanders select lacks the column.

## Decisions inherited

- L1: the deck notices' existing red ! (`NoticeMark`, `--danger`) and their words; invent nothing.
- L2: one rule on every surface that shows a card (Hugh, 2026-12-18).
- L3: deck rows and tiles carry it, as do Wishlist, set pages and a friend's Spares.
- L4: phone and desktop ship together.
- B1: card details writes it out under the type line, at the first snap, in the modal and the sheet alike.
- B2: the source is `cards.commander_legal`; the copy says "not legal", never "banned"; tokens draw nothing.
- B5 and out of scope: nothing about addability or tradability changes; the deck header's tag and the Notices sheet are
  unchanged.
- C1: right after the name, ahead of the bracket marks, never folded into +N; on a tile it takes one mark's room.
- C3: full strength on a dimmed set cell.
- C6: no change on suggestion surfaces (verified above).
- No new press.
