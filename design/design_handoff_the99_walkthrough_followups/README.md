# Walkthrough follow-ups (14 items)

Design canvas: https://claude.ai/artifact/AAM35f6jXGix8z2GatxXb2 (boards in this folder; images are the canvas's `/_blob` assets).
Approved by Hugh 2026-12-02 after four rounds. Every frame is the shipped components with `scratch-gen/proposal.diff`
applied, rendered with the fixtures in `scratch-gen/`. The diff is a reference, not code to apply blindly: lines that read
`(globalThis as any).__X` are render hooks for the mocks and must not ship.

Where a later round changed an item, the later board wins: R2 (`R2.dc.html`, `R2b.dc.html`) over R1, and R4 (`R3.dc.html`,
the "C ✓" row) over both for 8.4.

## What ships

| # | Where | Change |
|---|---|---|
| 8.1 | Deck page | Deck tabs and the All / Shopping / Stats / Notes row stick under the page head. Phone: the bar slides up out of view on scroll down and returns on the first scroll up (always shown in the top 120px); desktop stays pinned. |
| 8.4 | Shopping › To buy | The middle cell is **Price limit**: the limit is the cell's figure, a pressable box (`$10 ✎`), with `default · 2 cards over` as its note line. Pressed, the `$` field with Save / cancel (and `reset to $10` on a deck with its own figure) replaces the figure in place; the line under the box is gone when the box draws. Phone: To buy is one column (Total, Price limit, Last checked) so the box never grows while editing. Stand-ins icon redrawn centred (R1). |
| 8.9 | Versions | Deck page's list / tile toggle. In and Out are separate bordered boxes with a tinted head in their tone; tiles stack In over Out. The add-a-card bar does not render on Versions. |
| 8.10 | Export | One column; Shopping removed from Export. |
| 8.11 | Change commander | Current modal chrome. "48 of 62 are in its decks" opens a card grid (4 columns phone, 6 desktop), each card opening card details. The grid holds two rows and a peek of the third and scrolls inside itself with a bottom fade. |
| 8.5 | Analysis | Overview / bracket boxes top-align; labels gain contrast. While writing, the box keeps its idle height and the ring + text centre in it. Overview modal: commander art header, and section headings (Primer, Key cards, Weaknesses…) take the deck box's ◆ heading. Bracket modal: "See the combo" is a full-width accent row under the pieces with both cards. |
| 8.6 | Tuning | Counting your cards has its own state; free count and credit offer split; Cut stops at the limit; help text points at the Analysis tab; Suggested changes' needs-a-reading line links to Analysis. Shared `ToolDone` box; Proposed cuts shows it at the foot of the list, under the last row. Other tools unchanged. |
| 3.6 | Collection › Set page | "$X to finish" folds open with motion; unowned cards at .5 opacity; phone chips in an equal two-column grid. |
| 3.7 | Proxies | Line view with card thumbs and a tile view, same toggle as the deck page, remembered. Decks show as chips: Commander first in the accent, up to two deck chips, then "+N" (named on hover). Card details already lists every deck. |
| 3.10 | Add cards review | ✕ becomes a bin; a removed card leaves an Undo row in its place. |
| 8.14 | Buy chip | The answer stays in the modal Add was pressed in, with card art and Done; no vanishing toast. |
| 11.2 | Settings › Spares | Kept-back rows in one compact box; the mark key only when a kept row carries a mark. |
| 11.12 | Credits | "What uses credits?" opens a sheet (landing page's With credits list, then the free list), on the Analysis note and the Credits page head alike. |
| 12.7 | 404 | A fan of three lost-themed cards behind the numeral. |

## Calls made (Hugh, 2026-12-02)
- 8.10: no Shopping in Export. 8.6: Other tools stays as shipped. Suggested changes' Done reuses `ToolDone`.
- 8.4: take C of three (A pill in the label, B "Set limit" in the label row, C the limit as the figure), count on the default line.
- 3.7: chips kept as drawn.

## Copy for /copy-review (DRAFT)
- 8.4 `Price limit`, `none over` / `1 card over` / `N cards over`, aria `Change the price limit, now $10`.
- 8.14 "Sol Ring is in your collection" and its detail line.
- 8.6 "Works from the deck's analysis. Cut the deck to 99, then press Analyze on the Analysis tab."
