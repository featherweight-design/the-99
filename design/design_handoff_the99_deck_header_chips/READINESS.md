# Readiness Review — Deck header chips

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-21
**Related ticket(s):** none named in the handoff (brief: Hugh, 2026-12-21; rulings R1, R2)
**Plan PR target:** TBD (`docs/superpowers/plans/`)

## Summary

The handoff is buildable on main as drawn. `proposal.diff` applies cleanly to main 96bd1b3c (`git apply --check`
passes), every file, component, helper and prop it names exists, it needs no server, schema or copy work, and both
phone and desktop are drawn for every surface at 360, 390, 768 and 1300. The diff is the UI reference only. It leaves
out work that the handoff's own text asks for (E1 to E3 on the Main board, C4) and that the tests and probes need: the
loading skeleton, deleting the now-orphaned header marks and their copy keys, retargeting the F18 probe and two test
files, and a press-registry row. The T2 landing helper the diff uses also has a scroll gate that fits an arrival better
than a press. None of these needs Design. Each has a drawn pattern or a stated call to settle it, so the plan PR records
them as decisions (below) and UI work can start.

## Per-dimension findings

### 🗺️ Scope clarity

- [✅] The boundary is explicit: C1 to C4 (R1), T1 to T4 and N1 (R2), and a "Not changing" list (the ⋯ menu rows, the
  /decks tiles, desktop Notices, the Analysis tab, copy).
- [✅] The brief keeps "How it was built" out of the row.
- [🟡] The open engineering items sit on the Main board (E1 re-measure F18, E2 delete the marks and maybe their keys, E3
  skeleton follows) and not in README. The plan should treat the board's E1 to E3 as in scope (clarifications 1 to 4).

### 🎭 State coverage

- [✅] Phone and desktop are drawn for the fullest state (status, range bracket, Not legal, hidden, public link) and
  the everyday state (single bracket, unread data notices), at 360, 390, 768 and 1300, with before and after.
- [✅] Notices sheet N1: the drawn states are rows plus Re-analyze foot (`hc-n-after-390.png`) and the floor after
  Re-analyze clears every row (`hc-n-empty-390.png`, a rough mock, shipped copy `copy.sheet.empty`). Re-analyze's
  `failed` line stays inside `Foot`, which now rides `ModalChrome`'s `foot` slot, so error placement (W1, in the sheet)
  is unchanged.
- [🟡] Loading: C4 and E3 say the deck page skeleton must follow, but no skeleton is drawn and the diff does not touch
  `src/components/decks/deck-open-loading.tsx` (clarification 1).
- [✅] Signed-out or other viewers: the spines render only inside `BuilderShell` (owner's deck page). `BracketChip`'s
  other mounts (tile, Rule Zero, suggestions, home resume) keep `press=false` by default, so they are untouched.

### 🔌 Data contract

- [✅] No backend change. Every input already reaches the spines: `bracket.permits/answered` (`verdictHead(...).split`
  for F18), `notice`, `onOpenBracket`, `onOpenNotices`, `status`. `friendHide` and `publicLink` stay props because the ⋯
  menu still reads them (`spine-desktop.tsx` ~756, `spine-mobile.tsx` ~710), so removing the marks leaves no unused
  prop.
- [✅] `landOnTabPanel` and `panel-analysis` exist (`reveal-tab.ts:41`, already imported in `builder-shell.tsx:87`).

### 🧱 Codebase fit

- [✅] There are no new tokens, fonts or sizes. `›` follows the repo's existing `aria-hidden` chevron spans. The
  `--sheet-min` custom property is local to `ModalChrome`. The body is `flex-1 min-h-0 overflow-y-auto` and the foot is
  `flex-none` (`receipt-modal.tsx` ~564 to 567), so `fitMin` does what N1 says: the body takes the extra height and the
  foot stays at the bottom. This also fixes the complaint, which was the `--surface-rail` foot over empty sheet ground.
- [✅] The desktop `@max-[880px]` queries resolve to the existing `@container` on the spine root
  (`spine-desktop.tsx:222`). The new chips-row `@container` scopes F18 to the row, as on the phone.
- [🟡] The diff orphans `HiddenFromFriendsMark` and `PublicLinkMark` and their copy keys (`socialCopy.hideDeck.mark`,
  `publicDeckCopy.menu.mark`), and leaves `public-link-mark.tsx`'s comment stale (clarification 2).
- [🟡] The `HeaderNoticeTag` comment about P39 opaque grounds ("the chips row sits on the art band") goes stale once C4
  moves the row off the art (clarification 6).

### ♿ Cross-cutting

- [✅] Accessibility: `›` is `aria-hidden`. Both presses keep their existing `aria-label`s (`deckAnalysisCopy.chip.open`,
  the notice tag's `aria`), their 44px hit areas, and focus rings on the drawn plate. `landOnTabPanel` moves focus to
  the panel and honours reduced motion.
- [🟡] Press rule: T2 changes the bracket chip's press (it now lands, not just switches), and `press-registry.md` has no
  row for the header bracket chip or the notice tag (clarification 5).
- [🟡] T2 helper fit: `landOnTabPanel` returns early when `window.scrollY > 4` (it is the `?tab=analysis` arrival
  helper, and `builder-shell.tsx:737` says presses land through `landOnTabSwitch` or `revealTabPanel`). A phone reader
  who has nudged the page even a few px would see no landing. It also already wraps itself in `requestAnimationFrame`,
  so the diff's outer rAF makes it two frames (clarification 3).
- [✅] Performance: CSS-only yield (duplicate chip, one hidden by container query). This is the pattern the phone
  already ships.
- [✅] Analytics: none expected, and none is changed. The bracket press is not captured today.

### ⏰ Drift from reality

- [✅] `proposal.diff` applies cleanly to main 96bd1b3c (the handoff's stated base). The `receipt-modal.tsx` hunk
  lands with an offset (actual line ~327).
- [✅] Every named file exists: `spine-desktop`, `spine-mobile`, `bracket-chip`, `notice-tag`, `notices-body`,
  `receipt-modal`, `builder-shell`, `reveal-tab`, and the skeleton at `src/app/decks/[id]/loading.tsx` →
  `src/components/decks/deck-open-loading.tsx`.
- [🟡] Tests and probes that assert the old layout will fail as the diff stands (clarification 4):
  `src/components/decks/hidden-from-friends-mark.test.tsx` (the mark component and "draws the mark in the chips row",
  both spines); `src/components/decks/spine-mobile.test.tsx` ~396 (chips row inside `[data-wash-label]`);
  `scripts/probe-notices-sheet.mjs:48` (`F18_AT = 344`, "as spine-mobile.tsx ships it", and a phone-only one-line
  check).

### 📝 Decision log

- [✅] Hugh's R1 and R2 rulings are dated and quoted, and R2 is approved with "proceed with implementation". C1 to C4,
  T1 to T4 and N1 are each stated as calls.
- [🟡] The 372px F18 figure is marked as computed ("re-measure with `probe:notices-sheet`", E1), so it is tentative
  until measured (clarification 4).

## Gaps requiring a Design round-trip (Orange/Red only)

None.

## Eng-side clarifications (Yellow only)

- **1. Skeleton follows (C4, E3).** `deck-open-loading.tsx`:
  - Phone: move `PhoneLabel`'s `data-spine-chips` row (~172) out of the art block, into the under-band column before
    the bar (~288), matching `spine-mobile`'s new order (flip strip, chips, bar).
  - Desktop: give `FactsHeader`'s band (~277) the T1 geometry, which is `paddingTop: 24` and the `@max-[880px]` column
    classes on the row, the label column and the action row's `justify-start`.
  - Pattern: the loaded spines after the diff. Desktop's chips row stays status-only (bracket and notice arrive with the
    page).
- **2. Delete the worded marks (E2).**
  - Remove `HiddenFromFriendsMark` and `PublicLinkMark`, and keep `HiddenFromFriendsGlyph` and `PublicLinkGlyph` for the
    tile and the /decks key.
  - Remove `socialCopy.hideDeck.mark` and `publicDeckCopy.menu.mark`: after the deletion nothing reads them. The tile
    uses `.key`. Re-run the copy drift and copy-sheet round-trip checks.
  - Update `social.ts:163`'s "the header's mark" comment.
- **3. T2 landing.** Use a press variant rather than the arrival helper as it is.
  - The variant lands down from the header whatever small scroll the reader has made, and moves focus to the panel
    (F4).
  - Options: add a `press` option to `landOnTabPanel` that skips the `scrollY > 4` gate, or call it without the outer
    rAF.
  - Desktop, where the tab row is already on screen, must not move (F1 of `revealTabPanel`).
  - Pattern: R2 T2 ("as `?tab=analysis` links already do").
- **4. Tests and probe.**
  - `hidden-from-friends-mark.test.tsx`: assert no hidden or public mark in `[data-spine-chips]` on either spine, and
    keep the ⋯ menu cases.
  - `spine-mobile.test.tsx`: assert the chips row sits under the band, after the meta row's block and before the bar.
  - `probe-notices-sheet.mjs`: `F18_AT` → the `bracket-chip.tsx` value, re-measured with the `›` (E1). If the measured
    widest row is not 372, ship the measured figure. Run its one-line check at desktop 1024+ too (C3), and at 768 expect
    two lines.
- **5. Press registry.** Add a row for the deck header bracket chip (Instant, client-only: tab switch plus landing, no
  server call, so no 2 s probe applies). Cite it in the UI PR. The notice tag press is unchanged.
- **6. Stale comment.** Notice tag's phone opaque grounds: keep them (C2 says "same plates, inks"), and reword the P39
  comment now that the row is off the art.

## Decisions inherited

- C1: the header row is status, bracket, notice only, on desktop and phone. The ⋯ menu and the /decks tile keep the
  hidden and public states.
- C2: `›` on presses only (bracket when `onOpen`, notice always), never on the status pill (T4).
- C3: F18 in `bracket-chip.tsx`, applied on desktop through `@container`. Full state is one line from 1024 and two at
  768.
- C4: phone chips row under the art band, above the progress bar, at every moment. The band stays 288.
- T1: under 880px of header row, the actions take their own left-aligned line. `min-h-[288px]` plus 24px top padding.
  1024 and up unchanged.
- T2 and T3: bracket → Analysis tab, landed. Notice → Notices, unchanged.
- N1: phone Notices sheet `fit` + `fitMin={360}` (never past 52px from the top), with Re-analyze in `ModalChrome`'s
  `foot`. Desktop unchanged, and the empty state keeps `copy.sheet.empty`.
- No new copy strings, no server work.
