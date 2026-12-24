# Readiness Review: Suggested changes, the phone bar and Game Changer marks

**Verdict:** 🟢 Green
**Audited:** 2026-12-23, main 39abe76a
**Inherits:** `design_handoff_the99_suggested_changes_v2/` (results bar, confirm sheet), `design_handoff_the99_keep_bracket_warning/` (the warning), `design_handoff_the99_card_mark/` (the bolt and its key)

- **Scope:** one results view and its confirm sheet. No new route, migration or switch. Phone and desktop in one PR.
- **States:** drawn: nothing picked, uneven picks, bracket held, bracket moved, applied, a second set after applying, and the confirm with and without the warning.
- **Data:** the mark reads the catalog's own `game_changer` flag with the run's lines.

## Engineering clarifications
1. The confirm's other cases follow the same two lines: an addition that raises the bracket, no single cause, a kept range, and an aim the picks miss ("Apply, stay at bracket 2").
2. Precon Upgrade shares the bar and keeps its two-row phone form, because its sentence carries the credit note.
3. Apply pressed before the set's bracket has been read: the confirm opens and its Apply waits with the busy edge, so no set goes in ahead of its warning. A failed read lets it go.
4. The canvas draws "{5}" in a citation chip as text. Drawing it as a symbol ships separately.
