# Shopping key: one key (R1, 2026-12-20)

Your deck › Shopping, the key box at the top of the list (`src/components/decks/decklist.tsx`, Shopping branch;
`src/components/decks/shopping-key.tsx`). The box held two keys stacked 8px apart: the Shopping key (stand-ins, friend
spares, press to add, over $N) and the deck's mark key (the marks the rows draw: combo, proxy, the bracket facts, foil,
not legal). Each was its own grid, so the mark key always started a fresh row: on a phone a lone "Two-card combo" sat
under "over $10" beside two empty cells, and on desktop it took a second line of its own. Reported by Hugh from a
phone screenshot.

Canvas: https://claude.ai/artifact/YWyDX4w8eQ9JSywFz2z24C (board Main). Rendered from main 4374c0c with the Thranduil
fixture (swap tools, I got it, a friend's spare, one card over the limit, a two-card combo among the cards to buy).

## The calls (K1–K5)
- **K1** One key under Shopping: the row marks join the Shopping key's own grid, after its items. `ShoppingKey` takes
  `rowMarks` (the decklist's `markKey`) and draws them in the same `MarkKey`.
- **K2** Order unchanged: stand-ins, friend-spare items, press to add, over $N, then the row marks in their shipped order.
  No new marks, no copy change.
- **K3** Phone keeps its 3 columns (the combo takes the cell beside "over $10"; box 273 → 250px here). From md one
  wrapping line; at 768 five items still wrap once (≈650px of 640), one line from 1024.
- **K4** All is unchanged (one key there). When the Shopping key draws nothing (no swap tools, I got it off, no friend
  spares, or nothing to buy), the mark key draws alone as today (`ShoppingKey`'s `children`). Lock mode never runs
  under Shopping; `rowMarks` is empty if it ever does.
- **K5** Swept all 19 keys on main: every other key box already draws one grid. Consider's two lines under its key are
  sentences, not key items, and stay.

## Decision log
Locked: K1–K5. Tentative: none. Approved R1 by Hugh 2026-12-20 10:12 AM CT ("LGTM", after asking that it hold
everywhere: K5).

## Build
`proposal.diff` (shopping-key.tsx `rowMarks` + `children`; decklist.tsx Shopping branch passes `markKey` and the key
line as fallback). Rig: held-copy-ui scratch-gen (build/css/page/stubs) + `scratch-gen/` here; spec `el` clips to
`[data-keys-head]`, `FIX.combo` / `FIX.spares` drive the combo and the friend-spares route.
