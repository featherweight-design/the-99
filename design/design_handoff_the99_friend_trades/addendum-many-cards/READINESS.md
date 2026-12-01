# READINESS: many cards on one side of the trade box (addendum)

**Verdict: Green.** Approved 2026-12-01 (R1). No new data: the box already has every card, its name, type line, art and price. The
UI reuses shipped parts (the box's `Card`, its labels and figures, the house Show all / Show fewer disclosure).

For the plan:
- C0: `trade-tab.tsx` `Card`: `flex-none` on the `li`, so a card never shrinks. This alone ends the specks.
- `CardRow` (C2, C3): drop the sideways scroller, its fade mask and scroll-into-view; measure slots with the existing
  `ResizeObserver` (`floor((width + gap) / (card + gap))`), draw `slots - 1` cards plus the +N tile when the side has more. Sort
  newest pick first; in counter and look states, marked cards first.
- The list (C4, C5): one open side per box (`"them" | "you" | null`), rendered between the cells grid and the store line; × calls the
  same remove the picker's In the trade press does. Focus moves to the list's first row on open and back to the tile on close.
- Steady height (C6): unchanged while closed; keep the caption reserve (`reserveCaption`) on the row.
- Copy: six new strings, README § Copy.
