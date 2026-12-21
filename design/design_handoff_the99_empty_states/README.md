# Empty states with a graphic (R1–R5, 2026-12-20)

Hugh, 2026-12-20, from a phone screenshot of Your deck › Shopping showing only the mono line "No cards to buy.": "We
should always have empty states that are visually appealing/representative versus just simple text." He asked for the
Shopping state and an audit of the app. Every text-only empty state that fills a tab, page or panel now draws a mark;
lines inside a box or a menu stay text.

Canvas: https://claude.ai/artifact/Tb9BMDyBhvAaPTbPoZxj3n. Boards: Main (Shopping R1), Audit (the sweep), Decks and
play R2 / Collection R2 / Friends and lore R2 (first marks, superseded), Mark options R3 (three ideas per mark), Picks in
place R4 (the approved marks rendered in place), Pods options R5 (Pods' own mark, rendered in place). Renders are from
main f0ac418 (Today) and the build branch (R4/R5) through the scratch rig, at 390 and 1300. `art/` holds them: `e2-base-*`
and `es-base-*` are Today, `e4-*` and `e5-*` are the approved build.

## The family
One family with the Notes mark (`decks/notes/notes-mark.tsx`): a raised, outlined back piece (`--elevated` fill,
`--border-strong` 1.5px), an accent front piece (`--accent` 12% over `--bg`, `--accent` 1.5px stroke), `--fg-faint`
rules for text. Tokens only, so every theme redraws them. 120 x 100 grid scaled to `size`. All `aria-hidden`: the
heading beside a mark says the same thing in words. No card imagery (Hugh R3: the R2 marks leaned on cards), and where a
mark is accent it is accent across the whole piece, never half of it (Hugh R4 on Combos and Sets).

- `PanelMark` (64 phone / 80 from md) sits left of the words inside a section's dashed box.
- `PageMark` (64 / 100) sits above the heading of a page-sized empty state.

## The marks and where they draw (locked)
| Mark | Drawing | Surfaces |
| --- | --- | --- |
| `ShoppingMark` (R3 1B) | Receipt with a total line, stamped with an accent check | Your deck › Shopping (Notes-style frame, 64/100); Cart page with no deck missing a card (`PageMark`) |
| `RunsMark` (2A) | Hourglass, accent sand | Tuning history, Precon upgrade history, Help me choose history (page and desktop side column, fixed 64 there) |
| `MatchupsMark` (3A) | Crossed swords, yours in accent | Game matchups with no opponents |
| `ComboLoopMark` (R4 4A) | Infinity loop all in accent, a piece at each end, no shadow | Collection › Combos (muted line becomes the dashed box) |
| `UploadMark` (5A) | Collection box, accent arrow rising out | Collection › History (`ZeroState` gains optional `mark`, default stays the diamond rule) |
| `PeopleMark` (6A) | Two speech bubbles, accent one with a plus | Friends list |
| `PodMark` (R5 A) | Accent table from above, four chairs in `--fg-faint` 2px so they read | Pods |
| `LoreMark` (7A) | Open book, accent ribbon | Lore before the first post |
| `ShelfMark` (8A) | Shelf of deck boxes, dashed accent gap | A shelf with no decks; Unfiled (`PageMark`) |
| `SetGemMark` (R4 9A) | Cut gem all in accent, brightest top facet, spark | Collection › Sets (both empty states), set page not indexed, unknown set code |
| `NinetyNineFan` (existing Games mark, moved to `decks/ninety-nine-fan.tsx`) | The 99 fan | Proxies (nothing to print, no decks); Decks › Stats Last played with no games (small variant) |
| `GhostCards` (existing Wishlist mark) | Dashed ghost cards | Friend's Decks, friend's Wishlist (now on phones too) |
| `DiamondRule` (existing filtered mark) | — | Decks filtered to nothing; set page's three filtered-to-nothing states (not rendered: one-line addition) |

## Copy
Shopping (unfilled deck): heading "Nothing to buy." (was "No cards to buy.") plus a new body "Every card in this deck is
already in your collection. Add one you don’t own and it shows up here with its price." (`recommendations.ts`
`emptyUncoveredBody`). The filled-deck words are unchanged. No other copy changes.

## Non-goals
No change to states that already draw a graphic (Collection empty, Commanders/Discover no cards, Decks with no decks,
Consider, Games tab, Notes, Requests and trades, friend Spares, Wishlist, What's new quiet, Cart by friend, brackets, the
builder's swept list, filtered states on Commanders and Collection). The 8 keep-as-text lines on the Audit board stay
text. No motion, no press, no data change.

## Decision log
- R1 Shopping (card + tag) approved 2026-12-20 23:26Z ("Shopping LGTM, let's draw the rest").
- R2 drew 17 audited states with card-based marks; Hugh: too simple/derivative, too card-based; asked for 3 options each.
- R3 picks: 1B 2A 3A 5A 6A 7A 8A; 4 and 9 none (accent on half reads awkwardly). R4: 4A without the shadow, 9A.
- R5: Pods gets its own mark (Friends keeps bubbles); A chosen with the seat contrast raised (chairs in `--fg-faint`).
- Approved for build 2026-12-21 01:15Z ("This all LGTM. Please proceed with implementation").
Locked: everything above. Tentative: none.

## Build
`proposal.diff` against main is the build (27 files). New: `ui/empty-marks.tsx` (marks + `PanelMark`/`PageMark`),
`decks/shopping-mark.tsx`, `decks/ninety-nine-fan.tsx` (Games' `CardFanMark` moved, no visual change). Tests: a new
`ui/empty-marks.test.tsx` (decorative, token-only, sizes); existing tests read copy and test ids, which stay.
Rig: `scratch-gen/` (`entry-e.tsx` renders 19 empty states with stubbed actions; `specs_e.json` the 37 shots;
`thr.tsx` fixture flags `allOwned`/`filled`/`short`; `shot.mjs` adds `span` clips) on the held-copy-ui scratch-gen
build/css/page/stubs; board generators `gen.py`, `gen_r2.py`, `board.py`, `r4.py`, `podsboard.py` with the option SVGs
in `marks.py`, `marks4.py`, `pods.py`.
