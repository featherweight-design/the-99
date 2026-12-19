# Review changes refresh · R1 (approved 2026-12-19)

Hugh's pre-launch plan, part B (2026-12-19): the review changes page (`/decks/[id]/changes`, `review-changes.tsx` and
`commit-sheet.tsx`) was last drawn on Oct 10, before auto-fill. A new deck now comes out of the create at 99 auto cards,
so **Commit as v1** is the most common way onto the page, and a top-off adds more auto cards. Paired with the top-off
refresh round (same Zimone "Prime Time" fixture; its role groups read back here through R4). Approved by Hugh
2026-12-19 8:33 AM CT ("This all LGTM"), Q1 and Q2 at the recommendations.

Canvas: https://claude.ai/artifact/QqpGCEbmpA3kRutArFci33

## How to read the boards
Every frame is the shipped component (client-rendered over the shipped CSS in the live shell). BEFORE is main 86d3a404;
AFTER is main with `scratch-gen/proposal.diff` applied, so anything not named is exactly as shipped. Each moment is
drawn at 1300 and 390. `Main.dc.html` holds the calls and questions, `Phone.dc.html` the phone frames, `Small.dc.html`
the 2-in/2-out case. Open a `.dc.html` from disk (it loads `support.js`); `python3 scratch-gen/gen.py .` regenerates them.

**Fixture caveat:** the rig fed `auto: true` to the rows, so the BEFORE desktop frames draw an `auto` tag on review rows.
On main `loadDraftRows` hard-codes `auto: false`, so today's page draws none. The AFTER frames are the approved target:
R2 needs the real flag on the rows (see Data).

## The calls
- **R1 A first commit shows what it costs.** Today a brew's draft state is empty by design (`readDraft` returns `bare`
  without a version), so the v1 sheet says "99 cards · 0 to buy · 0 released" and draws no money block. R1 prices the
  whole list for v1: the sheet's shipped To buy block (count, total, `buyBreakdown`) and, in place of the back link,
  **See them in Shopping →** (`/decks/{id}?panel=shopping`), drawn at BOTH widths (the back link is desktop-only today).
  A first commit still draws no rows, chips or columns: the page stays the commit surface.
- **R2 The commit says it keeps the auto cards.** A commit retires `auto` (`versions.ts`) and nothing said so.
  `commit.lede` gains "It keeps all N auto cards." after its head sentence (all 99 on v1; absent at 0). The Coming in
  note leads with the count: "14 auto · 10 free · 4 to buy". The per-row `auto` tag draws as on the deck page.
- **R3 One count of what to buy.** A copy another deck holds is a buy (held-copy rule H1), so the Coming in note counts
  `claimed` with `unowned`: "10 free · 4 to buy" (was "10 free · 2 sleeved · 2 to buy" under a "4 to buy" chip). The
  "can be pulled" chip, the held rows' "in {deck}" and Pull it are unchanged. The sheet's breakdown says
  "2 in other decks" for "2 still sleeved elsewhere".
- **R4 Rows group the way you read the deck.** Suggested changes' own Group · By type | By role switch
  (`SegmentedSwitch kind="radio"`, `DECK_GROUPING_LABELS`, `suggestedChangesV2Copy.results.group`) on the shared
  `DECK_GROUPING_KEY` via `useStoredView` + `isRunGrouping` (a stored By tag reads as By type). Desktop: right of the
  chips on their row. Phone: its own row, left-aligned, above the In/Out tabs. Both columns group by `groupByRole`
  when By role is chosen (labels Ramp, Draw, Removal, Wipes, Land, Threats & synergy).
- **R5 A nought is never drawn** in either footer (`review.footer`, `commit.footer`): "99 cards · 4 to buy".
- **R6 Unchanged:** heading and lede, the what-changed strip, chips, phone In/Out tabs, the rows (Pull it, Put back,
  source picker), the note field and both sheet buttons, Discard.

## Answered questions
- **Q1** v1's money block links to Shopping rather than listing the buys on this page (yes).
- **Q2** no By tag here, matching Suggested changes (yes).

## Data
- **R1:** the changes route prices a brew's list as a draft against an empty version: every deck card an add, through
  the same bucketing, availability and prices `readDraft` already runs for a versioned draft, with `state.version`
  still null. Only this route asks for it (an option on `loadDraftRows`); the deck page's draft reads stay as they are.
  `admitsReview` must keep refusing a brew without `?commit=1` even though its priced state now has adds.
- **R2:** `readSnapshot` reads `deck_cards.auto`; rows carry it (in rows only: an out row's card is gone from
  `deck_cards`, so it is false). The v1 auto count is the same read.
- No schema change, no migration.

## Source
`scratch-gen/proposal.diff` against main 86d3a404: a reference for the build, not code to apply blindly (the brew pricing
was faked in the rig through `state`; the column hide for a brew rides on `firstCommit`). Render recipe: `scratch-gen/HOW.md`.
