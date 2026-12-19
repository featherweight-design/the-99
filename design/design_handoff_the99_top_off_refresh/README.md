# Top-off refresh ("Choose the last N") — design handoff (approved R2, 2026-12-19)

Boards: the `*.dc.html` files here (art in `art/`); review canvas https://claude.ai/artifact/QWWqNkRnDr3nWvJu2uCCUm
(R2, Main, Phone, Held). Every frame is the shipped deck page from main 3eca708 with `proposal.diff` applied, rendered on
a fixture deck (Zimone, 96 of 99 after three removal cuts; 262 candidates, real Simic cards in EDHREC's order with real
Scryfall prices; synergy and inclusion figures made up). The diff is a reference for the build and applies cleanly on
main 56cd8f8b; it carries no render hooks.

Brief (Hugh, 2026-12-19): revisit the top-off now that most decks auto-fill. The list was drawn in September for the
"last 31" after a create; today it mostly opens for 1 to 5 slots after a cut, and showed the whole EDHREC pool
(about 262 rows) in one synergy list that ignored the deck's role gaps and the Maybeboard.

## Hugh's rulings
- 2026-12-19: on the findings, chose "Refresh the list in place" (decision card), not a new surface.
- R1 2026-12-19: "This all looks good"; asked for a more current, conforming container than the drop-down above the deck
  list, and not its own tab.
- R2 2026-12-19: "This all LGTM", approved for handoff and build. Q1 to Q3 below take their recommendations.

## The list (R1, stands)
- T1 **Maybeboard leads.** Cards on this deck's Maybeboard that are legal and not in the deck form the first group:
  `Maybeboard · 3 to consider · your shortlist for this deck`.
- T2 **Grouped by what the deck is short of, in Consider's words and order** (`orderShelves`, `addPanelCopy.shelf`):
  roles short of target first, most short first (`Removal · you have 6 of 8`, warning ink), then Threats & synergy, then
  roles at or over target. EDHREC ranking holds inside a group. 6 rows a group (`SHELF_CAP`) and `Show all N ›`.
  A card's role is the server's `primaryRole`, read where the pool is built.
- T3 **The picks lead their group.** Rows the list opens with selected come first in their group (frozen at first
  render with selections); a row selected later stays where it was.
- T4 **The to-do row names the gap:** `Choose the last 3 · Short on removal. 3 from your collection fit.` Only roles the
  list has a candidate for; today's line when nothing is short.
- T5 **A bulk control that equals the current selection is hidden** (b3's own rule extended to the current selection).
- T6 **Held copies follow `docs/agents/held-copies.md`** (H1, H2, H6): a card whose every copy is in another deck draws
  the buy tag at a new copy's price, `◆ none free, in {deck}` by its name (desktop name tail, phone line 2), and counts in
  `N to buy · $X`. `Select the N this deck needs` takes a held copy only at or under `CARD_CAP_CENTS` and only as a buy;
  `Select N from my collection` never takes one. Reuse what main already has (`src/lib/decks/held-copy.ts`, PR #3970/#3973).
- T7 Unchanged: row columns, Set aside / Show it again, the cap line, the record of passes on the deck page.

## The container (R2)
- C1 **The list opens in the shipped sheet**, not inline under the to-do row: `Choose ›` opens `ModalChrome`
  (bottom sheet at 390, `width={900}` modal from md, `cap capEdge`), titled `Choose the last N`, the same container as
  the pass sheet, trade picker and Suggested changes confirm. The deck list never moves; closing returns focus to the row.
- C2 **The commit bar is the sheet's pinned foot at both widths** (`Add 3 cards · Cancel · 99 of 99 when added · 1 to buy
  · $3.59`). The mock draws it `sticky` inside the body; build it with ModalChrome's `foot`.
- C3 **Less plumbing:** the sheet sits over the quick-add dock, so the dock no longer collapses on phones, the page foot
  no longer reserves a fixed bar (`onBarHeight`), and the row no longer toggles to `Close`. The row stays the only door;
  `Top off on Your deck →` (Suggested changes, `openRequest`) opens the same sheet.
- C4 Desktop rows keep their columns at 900; the card column gives.
- Hugh's note on R2 frames: the phone sheet is busy above the first card row (bulk buttons + key box). Tightening that
  in the build is welcome if it follows drawn patterns.

## Open questions (answered by approval, recommendations taken)
- Q1 A Maybeboard card the player adds leaves the Maybeboard (same move as the box's Add to deck).
- Q2 The record of passes wording stays this round (later copy pass).
- Q3 6 rows a group, Consider's cap.

## Non-goals
- No new tab, no new route, no data or migration work.
- Friend decks, public links and precons have no top-off (unchanged).
- Consider, Suggested changes and the quick-add dock are untouched apart from C3.

## Files
- `R2.dc.html` (the container), `Main.dc.html` (calls + desktop), `Phone.dc.html`, `Held.dc.html`; `art/t1-*.webp`.
- `proposal.diff`: reference implementation of T1–T6 and C1–C3 (mock-grade: C2 uses a sticky bar, the press toggle is
  short-circuited with `false`).
- `scratch-gen/`: how the frames were made (`HOW.md`, `entry-t.tsx`, specs, `gen.py`).
