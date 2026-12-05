# Design Property Table: card scan finish (foil picker, F1-F8)

Handoff: `design/design_handoff_the99_card_scan/addendum-finish/` (READINESS Yellow). Built in `add-line.tsx`, `add-cards-sheet.tsx`, `add-lines.ts`, `filter-panel.tsx`.

| Element | Property | Phone: design -> built | Desktop: design -> built | Result |
| --- | --- | --- | --- | --- |
| Line name (foil or etched) | FoilMark after the name (F1) | glint -> `LineGlint` | same | match |
| Same-finish copies | fold into one xN line (F2) | as shipped -> `fold` unchanged | same | match |
| Foil chip, line of 2 or more, unlit | control (F3) | FilterPanel single-choice sheet -> same | popover -> same | match |
| Foil trigger | label | `Foil` + caret -> same | same | match |
| Foil trigger | height | n/a -> 28px compact | 28px -> 28px | match |
| Popover | width | n/a | 180 -> 180 | match |
| Sheet | title | "How many are foil?" -> `add.howManyFoil` | n/a | match (wording via /copy-review) |
| Options | rows | bare counts 1..N -> same | same | match |
| Pick | effect | applies at once -> same | same | match |
| Pick N of N | result | whole line changes, folds into a twin -> `setFinish` fold path | same | match |
| Pick fewer than N | result | that many move to a foil line directly under the source -> same | same | match |
| Foil twin elsewhere on the list | join point | not drawn -> copies join the twin where it sits, pulse + combined notice | same | 🔸 nearest pattern: the shipped fold (survivor pulses and says so); the whole-line fold keeps its move-to-top |
| Split cap | twin near 9999 | not drawn -> moved count clamped to the twin's room, rest stay on the source, full twin is a no-op | same | 🔸 nearest pattern: `MAX_LINE_QUANTITY` clamp in `fold`; no copy is dropped |
| Split line | `scan` frame | not drawn -> source keeps it, moved line has none | same | 🔸 nearest pattern: `fold` keeps scan only when both lines have one |
| Line of x1 | chip | plain toggle (F3) -> same | same | match |
| Focus after a pick | target | not drawn -> the foil line's Foil chip (the source's when the whole line changed) | same | 🔸 nearest pattern: the Add sheet's focus handoff after a fix |
| Escape inside the picker | order | closes the picker first -> same, no discard question | same | 🔸 nearest pattern: Back then Escape over a sheet (`useBackDismiss`) |
| Back (phone) | order | closes the picker first -> same | n/a | 🔸 same |
| No foil printing | chip | inert at 50%, "no foil printing" in title and aria name -> same | same | match |
| Foil-only printing | chip | lit and locked, line draws the glint -> same | same | match |
| Re-chosen printing | finish | kept when the new printing has it (F6) -> `choosePrinting` | same | match |
| Switch back | control | same chip, no Undo row (F7) -> same | same | match |
| `add.afterPrinting` | line | retired (F8) -> removed everywhere | same | match |
| Edit copies | foil control | not in scope -> old all-or-nothing toggle, no glint (orchestrator ruling; `finishCounts` off) | same | 🔸 nearest pattern: shipped edit sheet |
