# Readiness Review — Empty states with a graphic

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-21
**Related ticket(s):** none named (Hugh, 2026-12-20 request; rounds R1–R5, approved 2026-12-21 01:15Z)
**Plan PR target:** TBD (`docs/superpowers/plans/`)

## Summary

The handoff is buildable as drawn. Scope, the mark family, every surface and the decision log are locked, and
`proposal.diff` (27 files) applies cleanly to this checkout (`git apply --check`, base `edead354`). Every file it
touches exists, every token it reads is declared in all four themes of `src/app/globals.css`, and the change is purely
presentational: no data, press, route or schema change. What is left is engineering housekeeping the plan PR records:
the new test file the README promises is not in the diff, one older design table quotes the Shopping string being
replaced (a `check:copy-drift` hit), and a handful of surfaces that reuse existing marks have no approved-build render in
`art/`. None needs Design.

## Per-dimension findings

### 🗺️ Scope clarity

- [✅] Boundary is explicit: every text-only empty state that fills a tab, page or panel gets a mark; lines inside a box
  or menu stay text. The marks table names each mark and every surface it draws on.
- [✅] Non-goals listed (states that already draw a graphic, the 8 keep-as-text lines on the Audit board, no motion, no
  press, no data change). Open questions: none ("Tentative: none").

### 🎭 State coverage

- [✅] Phone (390) and desktop (1300) renders of the approved build for Shopping (`e4-u-*`), Cart, Combos, Friends,
  History, Help me choose (view + desktop-only side column), Lore, Matchups, Pods (`e5-pods-*`), Sets, Shelf, Tuning,
  Unfiled, Upgrade. `PanelMark` (64/80) and `PageMark` (64/100) encode the phone/desktop sizes in one component.
- [🟡] Surfaces that reuse an existing mark have only Today renders in `art/` (`e2-base-*`), though `specs_e.json` shot
  them: Proxies (both states, `NinetyNineFan`), Decks › Stats Last played (`recency`, small fan), friend's Decks and
  friend's Wishlist (`GhostCards`, now on phones too). Also not rendered: the set page's not-indexed and unknown-code
  states (`SetGemMark` via `PageMark`), and Decks filtered to nothing (`DiamondRule`), which the README itself flags as a
  one-line addition. Each follows a drawn pattern exactly; see clarifications.
- [🟡] The filled-deck Shopping variant (win heading) moves into the new frame and changes from an 18px `<p>` to a 20px
  `<h2>` beside the mark; only the unfilled variant is rendered (`e4-u-*`).
- [✅] Loading/error/signed-out: not applicable; each mark sits in an existing empty branch whose conditions are
  unchanged.

### 🔌 Data contract

- [✅] No data change. Every state is an existing branch reached from existing props (`filled`, `shown.length === 0`,
  `hasDecks`, `column`, etc.); the diff only adds a mark inside it.
- [✅] One new copy key, `recommendationsCopy.shopping.emptyUncoveredBody`, in `src/lib/copy/recommendations.ts`; the
  heading `emptyUncovered` changes to "Nothing to buy." Existing tests read the key, not the literal
  (`decklist.test.tsx:671`, `:1955`), so they stay green.

### 🧱 Codebase fit

- [✅] Tokens: `--elevated`, `--border-strong`, `--fg-faint`, `--accent`, `--bg`, plus `--accent-text`,
  `--border-dashed`, `--surface`, `--surface-rail`, `--fg`, `--fg-body`, `--fg-muted`, `--border` are all declared in every
  theme. `color-mix(in srgb, var(--accent) 12%, var(--bg))` is the fill `decks/notes/notes-mark.tsx` already uses. No hex
  colours in the diff.
- [✅] Reuses `ZeroState` (gains an optional `mark`, default diamond rule kept), `DiamondRule`, `EmptyState*`, and the
  Notes mark's family. Games' private `CardFanMark` moves to `decks/ninety-nine-fan.tsx` (no visual change); the
  unrelated `collection/card-fan-mark.tsx` is untouched.
- [🟡] The README promises `ui/empty-marks.test.tsx` (decorative, token-only, sizes); it is not in `proposal.diff`.
- [🟡] `check:copy-drift`: `design/design_handoff_the99_amendments/STATES-shopping-availability.md:21` quotes
  "*No cards to buy.*", which the code stops emitting.

### ♿ Cross-cutting

- [✅] Every mark is `aria-hidden` (SVGs also `focusable="false"`); the heading beside each says the same in words.
  Shopping's empty words become an `<h2>`, a heading where a mono line was.
- [✅] No presses, so the press registry, pending pattern and focus rule are untouched. No motion.
- [✅] Performance: inline SVG; `PanelMark`/`PageMark` render the mark twice (phone/desktop span, one hidden by CSS),
  negligible. No analytics expected.

### ⏰ Drift from reality

- [✅] Renders from main f0ac418 and the build branch; `proposal.diff` applies cleanly to current origin/main
  (`edead354`). Every named file exists: `decks/decklist.tsx`, `ui/zero-state.tsx`, `social/pods-pane.tsx`,
  `lib/copy/recommendations.ts`, `decks/notes/notes-mark.tsx`, `decks/games-panel.tsx`, `decks/shelf-empty.tsx`,
  `sets/set-grid-view.tsx`, `sets/set-index-view.tsx`, `app/collection/(list)/sets/[code]/page.tsx`, and the rest.
- [🟡] The diff is a snapshot. If any of its 27 files move before the build lands, re-apply against main rather than
  trust the hunk offsets.

### 📝 Decision log

- [✅] R1–R5 picks recorded with dates and Hugh's words (R3 per-mark picks, R4 4A without shadow and 9A, R5 Pods' own
  mark with chairs in `--fg-faint` at 2px, verified in the diff). "Locked: everything above. Tentative: none."

## Eng-side clarifications (Yellow only)

- Item 1: Add `src/components/ui/empty-marks.test.tsx` as the README describes (each mark `aria-hidden`, reads only
  `var(--…)` tokens, `size` scales the 120×100 grid, `PanelMark` 64/80, `PageMark` 64/100). It also follows the existing
  `card-fan-mark.test.tsx` pattern.
- Item 2: Update the Shopping row in `design/design_handoff_the99_amendments/STATES-shopping-availability.md` to
  "Nothing to buy." (preferred over an allowlist entry, since this is a deliberate approved rename) so
  `check:copy-drift` stays green.
- Item 3: The un-rendered reuse surfaces (Proxies ×2, Stats Last played small fan, friend Decks, friend Wishlist on
  phones, set page not-indexed and unknown-code, Decks filtered to nothing) are built to the diff and the drawn pattern
  they reuse (`NinetyNineFan` as Games, `GhostCards` as Wishlist, `PageMark`+`SetGemMark` as Sets, `DiamondRule` as
  `ZeroState`). The UI PR's design-review and `probe:routes` sheet show each at 390 and 1300.
- Item 4: The filled-deck Shopping win heading takes the new frame (20px `<h2>` beside the mark) as the diff writes it;
  the words are unchanged, and the drawn unfilled variant is the pattern.

## Decisions inherited

- One mark family with the Notes mark: back piece `--elevated` / `--border-strong` 1.5px, front piece `--accent` 12% over
  `--bg` with `--accent` 1.5px stroke, `--fg-faint` rules; 120×100 grid; tokens only; all `aria-hidden`.
- No card imagery in new marks (Hugh R3). Where a mark is accent, it is accent across the whole piece, never half of it
  (Hugh R4). ComboLoop has no shadow (R4 4A).
- Pods has its own `PodMark` (R5 A, chairs `--fg-faint` 2px); Friends keeps `PeopleMark` bubbles.
- Copy: only the Shopping unfilled heading ("Nothing to buy.") and its new body change; no other copy.
- Non-goals stand: states that already draw a graphic and the 8 keep-as-text lines are untouched; no motion, press or
  data change. Phone and desktop ship in the same PR.
