# Equal-width chips in the phone Filters drawer (R1b, 2026-12-04)

Scope (Hugh, 2026-12-04): only the chips in the phone Filters drawers. Quick filters and applied filter chips stay sized to their text.

Canvas: https://claude.ai/artifact/6iKHw8c1LuVAyP9Tiz2bZG (Main, Sheets), approved by Hugh 2026-12-04. The boards are in this
folder too (`Main.dc.html`, `Sheets.dc.html`, `art/`). Every frame is the real app built from main 781da6f with
`scratch-gen/proposal.diff` applied; `scratch-gen/HOW.md` says how to rebuild them.

## Source of truth

- Brief (Hugh, 2026-12-04, design prompt 4): filter chips size to their label, so rows jag and shift as counts change; make them equal width. Phone two-column grid already drawn for the Set page (walkthrough follow-ups 3.6, plan group G-H).
- Scope ruling (Hugh, 2026-12-04, after R1): only the chips in the phone Filters drawers. The quick filters and the applied filter chips stay sized to their text.
- Pattern: `SheetChip fill` in a fixed two-column grid (H8), as Collection's Type group and the Commanders Themes group already ship.

## The rule

- **EW1 Width comes from the drawer.** Every drawer group: `CHIP_GRID` (`grid grid-cols-2 gap-[8px]`) at every phone width, every chip `fill`. A group of one spans the row (`col-span-2`). One-per-line lists fill the column.
- **EW2 Count.** Mono 11, `tabular-nums`, `shrink-0`, pinned right. Zero-count values keep their cell, dimmed (unchanged).
- **EW3 Long labels.** Label `min-w-0 flex-1 truncate`; count and set code never truncate. The accessible name keeps the full label.
- **EW4 Wrap.** Two per row.
- **EW5 Selected.** No width change. On states unchanged per family.
- **EW6 Alignment.** Value chips left-aligned label; two-way choices centered.

## Rows changed

`proposal.diff` is the reference implementation: class changes only, plus the `CHIP_GRID` constant exported from `ui/set-list-sheet.tsx`.

| Row | Where | File |
|---|---|---|
| Type, Availability | Collection sheet | `collection/filter-sheet.tsx` |
| Set list (one per line) | Collection Set, Commanders Printed in, All themes | `ui/set-list-sheet.tsx` |
| Wanted, Type | friend Spares sheet | `social/spares-chassis.tsx` |
| Rarity, Ownership | Set page sheet | `sets/set-grid-view.tsx` |
| Color match pair | sheets: Collection, Commanders, Set page, Spares | `commanders/rack/colour-control.tsx` |
| Theme match pair | Commanders sheet | `commanders/rack/theme-control.tsx` |
| Availability pair | Commanders sheet | `commanders/rack/availability-control.tsx` |
| Status, Deck state, Last played | Decks sheet | `decks/deck-filter-sheet.tsx` |

Unchanged: quick filters and applied chips (Hugh), desktop filter panels, Commanders Themes grid (the source of the rule), Cart sheet (already equal), segmented switches (facets, tuning History, games Result, All/Spare, All/Wanted), desktop rack mini segments, Trades (no filter chips).
