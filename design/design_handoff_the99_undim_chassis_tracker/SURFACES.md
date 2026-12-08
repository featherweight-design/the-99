# Surfaces: filter chassis and life tracker (one dim, 0.5)

Added 2026-12-08 with the one-dim ruling (`design_handoff_the99_unavailable_look/` round 2). The waiting changes (F5, T6) are in `scratch-gen/proposal.diff`; the dims below move to 0.5; the ones marked drawn are in `../design_handoff_the99_unavailable_look/scratch-gen/one-dim.diff`, the rest move in the sweep.

## Filter chassis (drawn, one-dim.diff)

- `ui/colour-pips.tsx`: dead pip `opacity-[0.42]` → `opacity-50`.
- `ui/filter-panel.tsx`: zero-count option `opacity-[0.42]` → `opacity-50`; Clear with nothing picked `--border-dashed` ink → `--fg` at 0.5; disabled trigger (`--surface-raised` / `--fg-locked`) → its rest look at 0.5 (field and chip forms).
- `ui/set-list-sheet.tsx`: `SheetChip` out → `opacity-50`.
- `collection/filter-sheet.tsx`: degraded availability group → `opacity-50` (the chips inside still never dim twice). Test: `filter-sheet.test.tsx`.
- `ui/filter-chassis.tsx`: Clear all filters with nothing on (`--fg-locked`) → `--fg`, no underline, 0.5.
- `commanders/rack/colour-control.tsx`: Any / Exactly with no colour lit (`--surface-sunken` / `--fg-locked`) → the segment's rest look at 0.5; the picked mode keeps its border.

## Life tracker (sweep, not drawn: same rule)

- `tracker/spine.tsx`: strip Undo with nothing to undo (35%) → 0.5.
- `tracker/sheet.tsx`: steppers at a floor or ceiling, the quick stepper (40%), Mana Clear all (40%), Undo last change (40%), Concede (40%) → 0.5.
- `tracker/panel.tsx`: a used counter back at 0 (60%) → 0.5.
- `tracker/who-sheet.tsx`: a seat tile that can't be added (line 481) and the guest row at six seated (line 391), both 0.42 → 0.5. **Drawn, one-dim.diff.**
- `tracker/result.tsx`: "Log this game" while the result saves is WAITING, not unavailable: `opacity-60` → full opacity, `aria-busy`, busy edge (T6b). **Drawn, proposal.diff.**

## Other filter values and seat pickers (drawn, one-dim.diff)

- `sets/set-grid-view.tsx`: dead filter value 0.42 + `--fg-locked` → 0.5 + `--fg-muted`.
- `decks/cart/cart-filter-sheet.tsx`: dead filter value 0.42 → 0.5.
- `rule-zero/setup-sheet.tsx`: seat that can't be picked 0.42 → 0.5.

Reason lines beside any of these stay at full ink.
