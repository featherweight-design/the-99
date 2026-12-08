# Filter chassis and life tracker: waiting only, dims kept

Canvas: https://claude.ai/artifact/LqAwLZjjjatN8CT1VfFiP6. Boards: **Main** (the narrowed rule, what the diff changes, a finding), **Chassis** (a filter value waiting while Collection's rows arrive, 1300 and 390, six themes) and **Tracker** (the result's Undo while the result saves). Open any `.dc.html` from disk.

Every proposed frame is rendered from main's own components (base 2f62ebf6) with `scratch-gen/proposal.diff` applied, beside main as it ships. Fixtures only set data; the waiting frames hold the real request (`/api/collection-fields`, `saveTableResultAction`).

## Why

The pending pattern (`design_handoff_the99_pending_pattern/`) said no control is drawn below full opacity, and its README wrongly said the filter chassis already followed it (a dead pip and a zero-count option dim to 0.42). Round 1 of this handoff drew every chassis and tracker dim as the dashed K5 outline. Hugh rejected it: a dimmed filter value or tracker control reads as "off" more plainly than a dashed outline, and the outline only earns its place on a CTA. Approved R2, 2026-12-08.

## The narrowed rule

- **W: Waiting never dims.** A control waiting on an answer keeps its look at full opacity, takes `aria-busy` (+ `aria-disabled`, never native `disabled`) and draws the busy edge. Unchanged (K1).
- **U: Unavailable splits by kind.** A button or CTA that can't be pressed takes the dashed outline and `--fg-muted` ink (K5, `ui/button.tsx` `UNAVAILABLE_*`, shipped in #3791). A filter value (colour pip, panel option, sheet chip; C9) and a life tracker control (C13) keep their shipped dim: 0.42 on the chassis, 35–60% in the tracker. A dashed edge there would also read as the app's "add here" mark (the Who's playing guest row).
- **Superseded the same day** (`design_handoff_the99_unavailable_look/` R1 and R2): unavailable controls all dim, buttons and checkboxes included, and to **one value, 0.5**. The chassis's 0.42 (dead pip, zero-count option, out chip, degraded availability group) and the tracker's 35–60% move to 0.5; so do the chassis's greyed inks (panel Clear, Clear all filters, Any / Exactly, a disabled panel trigger), which keep their rest look at 0.5. See `SURFACES.md` here and `docs/agents/pending-pattern.md`.
- `AGENTS.md` and `docs/agents/pending-pattern.md` say this now; both are committed in this PR.

## F5: a filter value pressed while Collection's rows are still arriving

- The value lights at the press (Instant, as shipped). While the rows it reaches are still loading (withheld rows resolving through `useCollectionFields`, about one round trip), that one value draws the busy edge until they land. The list keeps its drawn rows at full ink, `aria-busy` (K7).
- **Pip** (`ui/colour-pips.tsx`): a `data-busy-edge` span under the pip, `inset-x-[3px]`, `-bottom-[4px]` on the wide form and `-bottom-[6px]` in the phone sheet, clear of the ring. Under the pip, not along the whole colour well, so it names the hue pressed (Q1, kept as drawn).
- **Panel option** (`ui/filter-panel.tsx`): `BusyEdge` along the row's foot (`relative` host).
- **Sheet chip** (`ui/set-list-sheet.tsx` `SheetChip`): `aria-busy`; the global strip draws the edge.
- Everything stays pressable; a press the cache answers at once draws nothing. A dead pip or zero-count option never waits.
- Plumbing: `collection/browser.tsx` holds the pressed value as `"dim:code"` (`pressedValueOf(prev, next)`), cleared when `complete`, and passes `filterBusy` → `FilterBar` / `CollectionFilterSheet` `busy` → `busyIn(dim)` → `ColourControl`, `ColourPips`, `FilterPanel`, `SetListSheet`, `SheetChip`.
- Commanders has the same wait (`discovery-view`) and mounts the same pips; it can take the same `busy` prop. The diff wires Collection only.

## T6: the result's "Undo the last change"

`tracker/result.tsx` `UndoRow`, while the result saves or the Undo is out: full opacity (was `opacity-60`), `aria-busy`, and a `BusyEdge` child along its foot. Every other tracker state is unavailable and dims (0.5, after the one-dim ruling).

## T6b: "Log this game" while the result saves

`tracker/result.tsx`'s game-log link (its `copy.log`, "Log this game") is the same wait: while the result saves it was a span at `opacity-60`. It keeps its look at full opacity, takes `aria-busy` + `aria-disabled`, and draws a `BusyEdge` child along its foot (`relative` host). Drawn on the Tracker board (one and two seats, 390 and 1300). Added in the PR #3801 amend.

## Found along the way

The global `button[aria-busy=true]` strip is a background. A control ringed with an inset `box-shadow` (the result row) paints the ring over it, so at 1.5px it disappears. Such a control draws `BusyEdge` as a child instead; `pending-pattern.md` now says so.

## Proposal diff (`scratch-gen/proposal.diff`, regenerated on main 664aa5fc)

- `collection/browser.tsx`, `collection/filter-bar.tsx`, `collection/filter-sheet.tsx`, `commanders/rack/colour-control.tsx`: the `busy` plumbing above.
- `ui/colour-pips.tsx`, `ui/filter-panel.tsx`, `ui/set-list-sheet.tsx`: F5. Dims unchanged.
- `tracker/result.tsx`: T6 and T6b.
- `collection/filter-bar.tsx` keeps main's new `menu` prop beside `busy`.
- `ui/colour-pips.test.tsx`, `ui/filter-panel.test.tsx`: a waiting pip / option test each.
- `AGENTS.md`, `docs/agents/pending-pattern.md`: committed with #3795, so no longer in the diff (src only).

## Copy

No new strings.
