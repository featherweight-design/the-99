# What's what at every seat count: plan

Handoff: `design/design_handoff_the99_life_tracker/addendum-whats-what-seats/` (READINESS Green). Replaces the old call 6 (one label per control, a header, a row of labels).

## PR boundary

One PR. READINESS names one tracker PR, phone and tablet together, and the change is five files:

| File | Change |
| --- | --- |
| `src/components/tracker/whats-what.tsx` | Numbered pins, one list card (title, ✕, one `<ol>` row per pinned control, intro last), callouts for Life, End turn, Your sheet and What's on you where they fit inside your panel. Card forms tried in order (one card with intro in 1, 2 or 3 columns, without intro, two cards, dense rows, flow through free runs, one dense scrolling card). A hidden measure copy holds the parts at a given width. The board re-measures on resize. |
| `src/lib/tracker/guide-place.ts` | Adds `freeRun`. Removes `placeRow`, `rowLabelWidth`, `ROW_GAP`. |
| `src/lib/tracker/guide-place.test.ts` | Drops the row tests, adds `freeRun`. |
| `scripts/probe-tracker-whats-what.mjs` | Reads cards, pins and callouts instead of the header and labels. |
| `docs/superpowers/inventories/life-tracker-whats-what.json` | Contact sheet, 2 to 6 players. |

No new copy. `window.__wwAudit` is gone. `scratch-gen/` is reference only and is never imported.

## Eng clarifications applied

- A scrolling card contains overscroll (`overscroll-behavior: contain`) and never closes the guide.
- First open and partner panels use the same rule with fewer controls.
- Phone landscape takes the nearest drawn board.

## Route x viewport

| Surface | 390px | 1300px | Shares with |
| --- | --- | --- | --- |
| `/play` guide, 2 to 6 players | contact sheet | contact sheet | `whats-what.tsx` (one component) |
