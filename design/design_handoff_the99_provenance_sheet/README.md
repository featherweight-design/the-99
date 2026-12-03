# How we make these decisions (8.5 sheet)

Design canvas: https://claude.ai/artifact/CcVwiwkdQQfU8vttrTKxFC (boards in this folder; images are the canvas's `/_blob` assets).
Approved by Hugh 2026-12-03 (R1). Every frame is the shipped Analysis tab and `ModalChrome` rendered from main, with
`scratch-gen/provenance-panel.diff` and the copy keys in `scratch-gen/copy-and-harness.diff` applied. The other hunks in that
file (`use-deck-profile.ts`, `synopsis-state.ts`, `use-opening-gate.ts`, `(globalThis as any).__X`) are render hooks for the
mocks and must not ship.

Out of scope: the Overview and bracket modals, the Analysis tab layout, any new data or numbers.

## Decisions

| # | Decision |
|---|---|
| D1 | **The lead becomes the outline.** `provenance.lead` splits: "Four things decide a bracket." is the sheet's head (display face, 15px, `--fg`). Its next three sentences, unchanged, are the intros of three groups: the published list (Game changers), the three we work out (Mass land denial, Extra turns, Two-card infinites), and Tutors. The last sentence ("Here is where each answer comes from, and what it might miss.") is cut: the D3 kickers say it on every row. |
| D2 | **Each input is a box** (radius 10, `--border`, `--surface`). Head line: the finding's own `FindingMark`, the label (13px semibold `--fg`), `MethodTags` right-aligned. |
| D3 | **FROM and MIGHT MISS kickers** over each sentence: mono 9.5px uppercase, 0.14em tracking, `--fg-faint` (ModalChrome's eyebrow style). |
| D4 | **The exact count looks different.** A worked-out row's misses sit in a dashed well inside its box (`--border-dashed`, `--surface-sunken`, radius 7, 8px inset). Game changers has no well: a `--border-strong` edge, and a foot row (border-top `--border`, mono 10.5px `--fg-faint`) with "Rules as published, checked {date}." left and the Wizards link right (wraps under it on phone). |
| D5 | **Figures in mono ink.** Inside the sentences, "22 of 24", "56 cards", "all 22 cards", "415 cards" and "exact" are Plex Mono 11.5px medium `--fg`. No word changes. No color, check or warning mark (mana-balance no-verdicts rule). Build: mark the figure spans in the copy (template parts), not a regex over prose. |
| D6 | **Links stay and leave the app.** Wizards of the Coast in Game changers' foot; Commander Spellbook after the Two-card infinites FROM sentence. Nothing else in the sheet opens anything. |
| D7 | **Closing line as a footer band**: `detection.why` in a `--surface-sunken` band with a `--border` top, at the end of the scrolling body (not pinned). |
| D8 | **Taller sheet accepted.** Desktop at 1000px tall now scrolls inside the 85dvh cap; phone body grows from about 850 to 1300px. |
| D9 | **Unchanged:** ModalChrome (title, close, no mark, no aside), width 560, the phone bottom sheet and drag, both opener tones, local state that never reopens itself, every row sentence. |

## States

| # | State | Board |
|---|---|---|
| S1 | Desktop, at rest (opened from the findings head row) | Sheet, row 1 |
| S2 | Desktop, scrolled to the foot | Sheet, row 2 |
| S3 | Phone, at rest | Sheet, row 1 |
| S4 | Phone, scrolled to the foot | Sheet, row 2 |
| S5 | One row with FROM and MIGHT MISS (Mass land denial) | Sheet, row 3 |
| S6 | Opened from the empty state's accent opener: same body | not drawn |
| S7 | A row whose `misses` is null (the land-denial guard): no well, as today | not drawn |

## Copy for /copy-review (DRAFT)
- `provenance.leadHead`, `leadExact`, `leadWorked`, `leadTutors`: the shipped lead's first three sentences and its tutors sentence, split, wording unchanged.
- New: `provenance.fromKicker` "From", `provenance.missesKicker` "Might miss".
- Cut: the lead's last sentence.
