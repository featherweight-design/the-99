# Readiness Review: Copy editor addendum, All lines

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-22 (cold read by a fresh subagent; code at origin/main 5ce7180d)
**Related ticket(s):** none
**Plan PR target:** the build PR records the clarifications below

## Summary

The list can be built as drawn. The rows, the edits, the line editor, the tray and submit all exist, and no endpoint or schema is needed. It is Yellow because the area list is not written down here, and because today's chrome would break the drawn behavior in four places: the mouse guard, the bar's Escape handling, the phone bar's width and the editor's position. Each has a shipped pattern to follow.

## Per-dimension findings

### 🗺️ Scope clarity

- ✅ Same admins, same staging gate, page targeting unchanged. The non-goal is stated.
- 🟡 It reverses locked point 2 of the parent README ("no hidden-string list"). Item 1.

### 🎭 State coverage

- ✅ Bar, areas, area, search, edit, edited and no match are drawn at 390 and 1300. No loading or error state is needed: the button appears only once the rows are ready.
- 🟡 The phone bar with a modal up and unsent edits is not drawn, and does not fit. Item 2.
- 🟡 `Show 60 more`, the variation a row shows, and 768 to 883px are not drawn. Items 4, 6 and 7.

### 🔌 Data contract

- ✅ `GET /api/copy-edit/rows` returns all that the list draws. Leaving out read-only rows hides only card names.
- 🟡 The full area list is missing. Item 5. Fill-in labels need a change to `variationLabel`. Item 7. A long audit can pass the 100-edit cap. Item 8.

### 🧱 Codebase fit

- ✅ `SearchField`, `SheetGrabber`, `useSheetDrag`, the tray's panel look and `Editor` are reused. No new color.
- 🟡 `chromeEvents.onMouseDown` would keep a press from focusing the search field. Item 3. The drawn heights match no existing one. Item 9.

### ♿ Cross-cutting

- 🟡 Escape, Alt+Arrow and focus after each step. Item 3. The phone keyboard over the list. Item 9.
- ✅ No server write, no telemetry, and the code stays in the lazy overlay chunk.

### ⏰ Drift from reality

- ✅ Drawn the same day, from the real rows and the current bar, editor and tray.
- 🟡 `docs/agents/copy-editor.md` says hidden text is out of the UI. Item 10.

### 📝 Decision log

- ✅ Nine locked decisions, with the approval quoted and dated. Nothing tentative.

## Eng-side clarifications

1. **Superseded rule:** the parent README points here at locked point 2.
2. **Phone bar:** the hint follows the device, not the last press. While a modal is up, the word `staging` goes as well as the hint; the amber dot stays.
3. **Input, Escape and focus:** the search field takes pointer focus. The list counts as a surface that has the keys, and yields while the line editor is open. No `aria-modal` (`useModalUp` would read it). Focus goes to the panel on open and after an area opens or closes, and to the pressed row after the editor closes. The list and the tray are never open together.
4. **Editor position:** beside the list from 900px, over it below that.
5. **Areas:** `AREAS` in `src/lib/copy-editor/lines.ts` is the ordered list, and its test fails on a copy file it does not name.
6. **Search and paging:** filtering is deferred. Counts show all matches. A new search or area starts at 60 again.
7. **Variations:** a row shows an edited variation first, then the one that matches the search, then the first whole line with words. `N edited` counts lines. Inside a fill-in: `In {h1} when n is 1`, and `In {h1} otherwise`.
8. **Large audits:** the caps and the tray's refusal stay.
9. **Height:** Hugh's sheet rule wins over the art (`docs/agents/sheet-height.md`, S2): 640px on desktop where the art has 720, and 52px below the top on a phone where the art has 85%. It follows the keyboard (`useVisualViewportFrame`).
10. **Docs and proof:** press registry rows, `copy-editor.md`, and the probe opens the list, searches with a real click, edits a line and steps out with Escape.

## Decisions inherited

The nine decisions in this folder's README; admins on staging only; one set of edits, one tray, one pull request; the copy sheet's rules as the only rule set; phone and desktop in the same PR.
