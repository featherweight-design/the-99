# Readiness Review — Sample hand with land odds

**Verdict:** 🟡 Yellow (no Design round-trip; build clarifications below)
**Audited:** 2026-12-18 (cold read, fresh subagent, per fwd readiness-review)
**Related ticket(s):** Handoff PR #3925; MDFC backs #3899 (Q1 revisit)
**Plan PR target:** the build PR records each clarification as a decision (branch `feat/sample-hand`)

## Summary

Buildable on current main (1355a818): every surface is drawn at phone and desktop, rulings R1–R4 are dated and numbered,
no data work, every named file and export exists, and `proposal.diff` applies cleanly. Remaining items are engineering:
two bugs in the reference diff (a second header press with Stats open does not re-deal; the under-7 box is never landed
on), a likely `imageUri` type mismatch, undrawn edges that follow drawn patterns (empty library, mulligan cap, loading
skeleton, phone row with the first-commit offer), focus after the action row swaps, and guards/tests/registry rows.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ Boundary and non-goals stated (not a playtest sandbox; no verdict H3; hands not remembered Q2; no data H9; Stats segment unchanged E4).
- 🟡 Only the owner's builder (`/decks/[id]`) gets the box and button; friend decks, public links and precons don't. Record as a non-goal.
- 🟡 "Released gradually" names no switch.

### 🎭 State coverage
- ✅ Box: rest, draws, free mulligan, pick, kept 6, under 7, at 390/768/1300. Door, header button tiers, Moment all drawn.
- ✅ Loading/error/signed-out don't apply (client-only, signed-in page); the door inherits Mana Balance's states.
- 🟡 Empty library (Draw unavailable) and the mulligan cap aren't drawn: unavailable controls need a reason line (pending-pattern).
- 🟡 Phone action row with the first-commit offer not measured with a fifth control (`flex-nowrap`). Escalate only if it overflows at 320/360/390.
- 🟡 `deck-open-loading.tsx` mirrors the header action row; add a placeholder so the row doesn't shift.

### 🔌 Data contract
- ✅ Reads `Decklist`'s `cards` (no commanders, no Maybeboard, draft included), as H2. Land = `isLandFace`. Odds verified 76/94/84/70% at 39/99.
- 🟡 `DeckDetailCard.imageUri` is optional; `HandCard.imageUri` must accept that.
- 🟡 Door figure (Mana Balance's saved read) can differ from the box (draft list) during an unsaved land edit. Accepted.

### 🧱 Codebase fit
- ✅ Tokens, DeckBox parts, button classes, TILE_ART_RATIO, useCardDetailIfAny, useMomentAnchor, entryLabelShort/entryAria all exist.
- ✅ Container tiers expressible (Tailwind 4.3.3; header already `@container`, `@min-[1200px]` used by deck-header-art).
- 🟡 Tailwind `@max-[N]` is `< N`: tiers recorded in that form; re-measure on current main (header gained PublicLinkMark).
- 🟡 Scroll margins 128/60px: confirm against the pinned tab bar.

### ♿ Cross-cutting
- ✅ Glyph-only buttons keep their label as the accessible name; Update keeps entryAria; Moment wires aria-describedby; landing focuses the box.
- 🟡 Under-7 box lacks `data-stats-card="hand"` (no landing). Focus drops when Mulligan ⇄ Put on the bottom swap. Draw tiles don't name their turn. Door name includes "›"; odds rows read twice.
- 🟡 Images: add `decoding="async"`.
- 🟡 Analytics: decide a closed-set tool event or autocapture only.

### ⏰ Drift from reality
- ✅ All named files exist; diff applies cleanly.
- 🟡 Registry comment in the diff still says "Stats segment" (superseded R2 D1).
- 🟡 Re-deal bug: `onStatsFocused` clears `statsFocus`, so `n` restarts at 1 and a second press with Stats open doesn't deal (E3).

### 📝 Decision log
- ✅ R1–R4 dated; calls numbered; superseded D1 marked; Q1–Q4 answered.
- 🟡 Diff-only behaviour without a ruling: mulligan cap 6, picking past N replaces the oldest pick, New hand/Mulligan hidden while picking.

## Gaps requiring a Design round-trip
None (unless the phone first-commit row overflows; see clarification 6).

## Eng-side clarifications (decisions for the build)
1. Release: ships ungated. "Gradually" means each tier 1 feature merges on its own; Moment `tool: null`.
2. Moments: M17 after mana-balance; comment "on the deck header's Sample hand button"; registry test (order, size 15 → 16); "fifteen" → "sixteen" in registry header and docs/agents/moments.md.
3. press-registry.md rows, all Instant, client-only, cited by component tests: New hand, Mulligan, Draw, hand card pick/unpick, Put on the bottom, header Sample hand (phone + desktop), Mana Balance door.
4. Re-deal: a monotonic counter in the shell that `clearStatsFocus` doesn't reset.
5. Under-7 box gets `data-stats-card="hand"`, the scroll margin and a group name.
6. Measure the phone row with the first-commit offer at 320/360/390; escalate only on overflow.
7. Loading skeleton gains a Sample hand placeholder in both action rows, same tiers.
8. Empty library: Draw disabled + undimmed reason line. Mulligan cap kept at 6 (the hand would be 1 card) with a reason line.
9. Focus: Mulligan → Put on the bottom moves focus to Put on the bottom; back → Mulligan. Draw tiles named "{card}, Turn N".
10. `HandCard.imageUri?: string | null`; `pnpm typecheck`.
11. Tiers in `<` form, re-measured on current main, pinned by a class-level test.
12. Scroll margins confirmed against the pinned bar in the build.
13. Door figure from Mana Balance's read accepted.
14. Analytics: autocapture only for R1 (no new event); revisit with usage.
15. Tests: hand-odds (39/99 → 76/94/84/70; under 7 → null), the deal/mulligan/bottom reducer, the component's presses.
16. Non-goal: friend deck, public link and precon views.
17. `decoding="async"` on hand and draw images.

## Decisions inherited
H1–H9, Q1–Q4, D2, E3–E5, F1–F4 and the phone button, as written in README.md. Hugh R4: "This LGTM." Repo rules: mobile +
desktop parity in one PR, design-review before opening, feature-acceptance per PR, never import from `design/`, press rows
cited, unavailable = native disabled at 0.5, focus rings only on `:focus-visible`.
