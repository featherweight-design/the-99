# Deck header chips — design handoff (approved R2, 2026-12-21)

Boards: the `*.dc.html` files here (art in `art/`); review canvas https://claude.ai/artifact/6bMoH1gZYCDPVFoHjCse2N
(R2, Main = R1 calls + phone, Desktop = R1 desktop). Every frame is the shipped deck page (`BuilderShell`) from main
96bd1b3c with `proposal.diff` applied, rendered on fixtures (Prime Time, Zimone, All-Questioning; bracket 4–5 range;
Primeval Titan as the not-legal notice). `proposal.diff` is the reference for the UI; it carries no server work.

Brief (Hugh, 2026-12-21): the deck header's chips row (status, bracket, Hidden from friends, Public link, notice) is
too much. In a full state it covers the commander art, and it is not clear which chips are pressable. The guided
"How it was built" entry already lives in the deck ⋯ menu and stays out of this row.

## Hugh's rulings
- R1 2026-12-21: show what each press opens; fix 768, where Update / Export / … stacked awkwardly.
- R2 2026-12-21 (7:31 AM MT): LGTM, with one change: the phone Notices sheet had a large empty ground under its foot
  in a different colour from Re-analyze. Remove it, but keep a minimum height so the sheet does not shrink to a sliver
  after Re-analyze. Then (7:43 AM MT): "proceed with implementation".

## The calls
- C1 The row holds status + bracket + notice only (the /decks tile footer's three). The worded `Hidden from friends`
  and `Public link` marks leave the header, desktop and phone: the deck ⋯ menu already states both (On / selected),
  and the /decks tile keeps its glyphs.
- C2 A press ends in `›` (the credit chip's pattern): `BracketChip` gains a `press` prop, drawn when it opens
  something (`SpineBracketChip` passes `press={Boolean(onOpen)}`); `HeaderNoticeTag` always draws it. The status pill
  is not a press and draws none.
- C3 F18 yield (a bracket range drops its name beside a notice) moves to `bracket-chip.tsx` (`F18_FACED`,
  `F18_MARKS`, at 372px) and also applies to the desktop row through `@container`. Full state: one line from 1024,
  two at 768.
- C4 Phone: the chips row moves out of the art band to under it, above the progress bar (tile footer order; where
  renaming already put it). The deck page's loading skeleton must follow, so nothing jumps on arrival.

## R2
- T1 Under 880px (desktop spine `@container`), the actions (Update / Export / …) take their own line below the title
  instead of standing beside it; the header keeps `min-h-[288px]` and gains 24px top padding. 1024 and up unchanged.
- T2 The bracket press lands on the Analysis tab: `setView("analysis")`, then `landOnTabPanel("panel-analysis")`
  (`reveal-tab.ts`) on the next frame, so on a phone the tab scrolls into view rather than changing offscreen.
- T3 The notice press opens Notices, unchanged.
- T4 The status pill is not a press (no `›`).
- N1 Phone Notices sheet: `ModalChrome` `fit` (sizes to its rows, as the combos close sheet) plus a new `fitMin`
  (px floor, phone only, never past 52px from the top; set via `--sheet-min`). Notices passes `fitMin={360}`, and its
  Re-analyze foot moves into `ModalChrome`'s `foot` prop so it stays pinned at the sheet's bottom while the body takes
  any extra height. Art: `hc-n-after-390.png`; `hc-n-empty-390.png` is a rough mock of the floor once Re-analyze
  clears every row (its line is not the shipped copy; keep `copy.sheet.empty`). Desktop unchanged.

## Not changing
- The ⋯ menu's Hidden from friends / Share a link rows, the /decks tiles, desktop Notices, the Analysis tab.
- Copy: no new strings.
