# Readiness Review — Commander page refresh

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-19
**Related ticket(s):** handoff PR (this one)
**Plan PR target:** TBD

## Summary

The handoff can be built. R2 is approved (Hugh, 2026-12-19). It gives which round wins (R2 over R1, C1–C4 replacing H1–H3 and D1), a call for every section (K1–K6, P1, C1–C4), the answered questions (Q1, Q2), the locked departures from H6, a copy table and a surfaces list. Every file it names exists at HEAD `f797a90d`. Since the render base `86d3a40`, none of the handoff's surfaces changed except one unrelated copy addition in `recommendations.ts`, and `proposal.diff` still applies cleanly (`git apply --check`). Phone (390) and desktop (1300) are drawn for the whole page, the synergy rows, the sort menu and New deck's picks.

What is left is engineering detail, and a shipped pattern or repo rule settles each item:
- the spoken marker labels still name a deck (C1);
- the Why box can unmount and take the pool foot with it;
- the sort is lost between 640 and 767px in the sketch;
- the new zero facet is not skipped by the arrow keys;
- the underline link's hit area breaks F4;
- `SelectedPick`'s type does not fit `drawsMarker`;
- an availability read failure would blank the picks;
- four restyled presses have no registry rows.

None of these needs Design. No migration is needed. Next step: a plan PR that records the clarifications below as decisions.

## Per-dimension findings

### 🗺️ Scope clarity

- [✅] The boundary is clear. The README's "Surfaces" list names every file (README.md:74-79), and each call says what is unchanged: the score, bar and legend (K2); chips and rows (K4); the picks line (C3); Start a deck → and the three build options (C4).
- [✅] The non-goals are stated: no deck names on this page, no second-copy price (README.md:60-62), and no price on held Role coverage cards (Q1).
- [✅] The open questions are logged and answered (Q1, Q2, README.md:56-58).
- [✅] The render sketch is labelled for what it is: "close to buildable", with no tests, and `loadSelectedPicks` does not yet load availability (README.md:18).

### 🎭 State coverage

- [✅] Phone and desktop are drawn for the whole page (`c2-full-390`, `c2-full-1300`), the synergy rows (`c2-picks-*`), New deck (`c2-new-*`) and the open sort menu (`c1-sort-*`, which R2 leaves standing).
- [✅] The ranked, best-fit and hidden forms of the Fit aside reuse `HeroRankClause` (src/components/commanders/detail.tsx:78-80), which already decides all three (K2).
- [🟡] **Why has nothing to say, but the pool does.** `WhySection` returns null when the prose, the standing and the weakest-role sentences are all absent (src/components/commanders/why-section.tsx:86). K3 moves the pool into that box's foot, so in this case the pool line would disappear. The sketch has the same gap: its foot sits after the same early return (proposal.diff:653-697). Not drawn. See clarification 2.
- [🟡] **Synergy outage.** The degraded line, *Synergy receipts hidden…* (detail.tsx:518-532), has no drawn place inside the new boxes. K1 says every section is a deck box. See clarification 3.
- [🟡] **Facet chosen at zero.** K5 says a chosen segment is never disabled. The default facet is creature when there are any, otherwise All (synergy-panel.tsx:72), so the default never lands on zero. The sketch applies the rule (`disabled={s.disabled && !chosen}`, proposal.diff:744). No extra state is needed.
- [✅] Loading and signed-out do not apply: the page is server-rendered for a signed-in reader. The role-coverage retry (`retryCoverageFigures`) is shipped, and its look is unchanged.
- [🟡] **Narrow phones.** At 390 the 88px slot on every phone row already truncates a long name ("Lathril, Blade of the El…", `c2-full-390`). At 320 the name gets about 70px less. The name's ellipsis is shipped (synergy-row.tsx:248, 332), and nothing wraps, which is all C2 asks. The plan's probe should look at 320 (clarification 9).

### 🔌 Data contract

- [✅] The capacity chip on the synergy rows and the role chips reads data already on the page. `SynergyCard.availability` and `RoleCard.availability` feed `drawsMarker` and `AvailabilityMarker nameless` today (synergy-row.tsx:64-92; coverage-chip.tsx:176-178, 253-255).
- [✅] The pool foot reads `c.colorPoolSize` (detail.tsx:452, 684) and `colorLabel(c.colorIdentity)` (detail.tsx:635; src/lib/decks/format.ts:62). `colorLabel` returns "Colorless" for an empty identity, so a colourless commander gets a foot too. Its wording goes to copy-review.
- [✅] The Role coverage count is the sum of the four group counts (`roleCounts`), which is the figure drawn ("18 owned" = 8+5+4+1, `c2-full-1300`). A card in two roles counts in each, as the group heads already count it. The plan records this.
- [✅] The synergy count is `synergyCards.length`, which equals the All facet's count ("18 cards" and "All 18", `c2-full-1300`).
- [🟡] **C4 loader.** `SelectedPick` has no availability field yet (src/lib/decks/selected-picks.ts:8). `loadSelectedPicks` gets `loadAvailability(userId, { oracleIds: ownedIds })` (src/lib/decks/availability-query.ts:366). It takes no `excludeDeckId`, because the new deck does not exist yet, so the reading is from no deck's point of view, which is the right one for the chip.
  - The page catches the whole loader and returns `[]` on failure (src/app/decks/new/page.tsx:85), so a failed availability read would hide every pick. See clarification 6.
- [🟡] **Type fit.** The handoff types the field `AvailabilitySummary | null` (README.md:53). `drawsMarker` takes `availability: Availability | null` (src/lib/cards/availability.ts:240-246), and a summary's `claims` are narrower than `Availability`'s, so the sketch's call (proposal.diff:716) should not typecheck. `availabilityState` reads only `owned`, `free` and `soft` (availability.ts:280-282). See clarification 6.

### 🧱 Codebase fit

- [✅] The components it uses all exist as named:
  - `DeckBox`, `DeckBoxBand` (with `aside`) and `DeckBoxFoot` (src/components/decks/deck-box.tsx:16-107);
  - `OrderMenu` with its `pill` mode for a surface with no filter chassis (src/components/decks/deck-sort-menu.tsx:74-110);
  - `IdentityPips` (src/components/commanders/commander-art.tsx:19);
  - `AvailabilityMarker` `nameless` / `spoken` (src/components/ui/availability-marker.tsx:380-390);
  - `drawsMarker`;
  - `DecklistGroupHeader` (src/components/decks/decklist-group-header.tsx:65).
- [✅] It uses existing tokens only (`--accent-text`, `--surface-rail`, `--border`, `--fg-faint`, `--warning`). P1 replaces the hand-drawn circles (detail.tsx:611-624) with the shared pips.
- [🟡] **Breakpoint.** K2 and K4 are written against `md:` (768px), but this page switches from phone to desktop at `sm:` (640px) and mounts both variants (`sm:hidden` detail.tsx:290, 412; `hidden sm:grid` detail.tsx:555) through a `width` prop. In the sketch, the desktop variant hides its sort behind `hidden md:block`, and the phone copy renders only when `!isDesktop` (proposal.diff:166, 170). Between 640 and 767px no sort is drawn at all. See clarification 4.
- [🟡] **The sort menu's sub-lines go.** `CoverageSortMenu` (src/components/commanders/coverage-sort.tsx:66-75) words each option with a sub-line that changes with `showFigures`. `OrderMenu` has no sub-line. It has `hintOf` beside the checked row only. K4 locks `OrderMenu` "the same as Decks › Stats and Consider", and `c1-sort-390` draws the menu without sub-lines. So the sub-lines are dropped as drawn, and `coverage-sort.tsx` keeps only `sortRoleCards` and the labels (clarification 5).
- [🟡] **Zero facet keyboard.** `onSegmentKeys` already takes an `isDisabled` predicate that skips segments that cannot take focus (src/components/ui/segment-keys.ts:14-15). `SegmentedSwitch` does not pass one (src/components/ui/segmented-switch.tsx:119), and the sketch does not add it. Without it, the arrows select a disabled facet and try to focus it. See clarification 7.
- [🟡] **Unavailable look.** pending-pattern.md:10 says "coloured ink to bone first", then 0.5. The sketch adds only `disabled:opacity-50` (proposal.diff:747). A facet segment's ink is the switch's neutral `--fg` family and its count is `--fg-faint`, so no ink change is due. The plan states this, and the PR checks it against the `UNAVAILABLE_*` set (src/components/ui/button.tsx:34-46).
- [✅] Every copy key it adds or changes is in the handoff's table and goes to `src/lib/copy/commanders.ts` / `recommendations.ts`. `recommendationsCopy.coverage.showAll` already exists (recommendations.ts:73).

### ♿ Cross-cutting

- [🟡] **C1 versus the spoken label.** The drawn marker is `nameless`, but the row's accessible name still names the deck. `coverage-chip.tsx:112` calls `markerAria(card.availability)` without `nameless`, and so does `synergy-row.tsx:175`, so a screen reader hears "…in Elves". The locked decision says "No row on this page names a deck" (README.md:43, 61). See clarification 1.
- [🟡] **Focus ring on the underline link.** K2's class puts `min-h-[44px]` on the ringed element (README.md:27). F4 says a hit area past the drawn shape is a pseudo-element, "not padding, min-height or negative margins on the ringed element" (docs/agents/focus-rule.md:15-18), and the small text button ring hugs the words (focus-rule.md:30). The one shipped use of that class has the same breach (src/components/collection/review-parts.tsx:118). See clarification 8.
- [🟡] **Press registry.** None of the page's presses has a row: Sort, the facet strip, *Show all N*, *What these mean* and the synergy +. Their look changes here, and AGENTS.md requires every UI PR that changes a press to cite its row. All are client-only and Instant, like rows 83-84 (docs/agents/press-registry.md:83-84). See clarification 9.
- [✅] Performance: one extra `loadAvailability` per New deck load, narrowed to the owned pick ids (a handful). Nothing changes on the commander page's reads.
- [✅] Analytics: none asked for, and none needed. No deck name or third-party name is newly drawn.

### ⏰ Drift from reality

- [✅] The frames were rendered from `86d3a40`. HEAD is `f797a90d`, 9 commits later.
  - In the touched area those commits changed only `pending.ts`, `retry-submit.tsx`, `full-card-trigger.tsx` and `rack/select.tsx`, none of which the handoff draws, plus a held-copies copy addition in `recommendations.ts:274-277`.
  - `proposal.diff` applies cleanly at HEAD.
- [✅] The held-copies rule this departs from is current (docs/agents/held-copies.md:41-53, ruled 2026-12-19), and the README cites H6 and H8 correctly.
- [✅] Every route, component and copy key the handoff names exists as named.

### 📝 Decision log

- [✅] The approved and locked items are marked: the Calls (approved), the Questions (answered) and the Decisions (locked), each with Hugh's date and words (README.md:20-62).
- [✅] The H6 exception is recorded with its reason and scope, and the build PR owes the matching line in `docs/agents/held-copies.md` (README.md:61).
- [✅] It is clear which round wins: R2 over R1, with the replaced IDs listed (README.md:13).

## Gaps requiring a Design round-trip (Orange/Red only)

None.

## Eng-side clarifications (Yellow only)

1. **No deck name in the spoken label either.** Both `chipAria` (coverage-chip.tsx:112) and the synergy row's label (synergy-row.tsx:175) call `markerAria(…, { nameless: true })`. They then say *none free* / *short N* through `hardAriaCountOnly` / `overAriaCountOnly`, the same pair `/collection` speaks (availability-marker.tsx:61, 78). This follows the locked "No row on this page names a deck", and it brings the spoken label into line with the drawn chip. Update `coverage-chip.test.tsx`, which pins the named form (line 18).
2. **The pool foot without Why sentences.** When `WhySection` has no sentence, it still draws its box, with the band and the foot line as the only body, rather than returning null. It still returns null only when the pool is unknown as well. This follows K3, where the pool is the Why box's foot, and the `DeckBox` band-plus-one-line pattern.
3. **Synergy outage inside a box.** The degraded line moves into the EDHREC synergy box's body, under the band with no count, in its shipped words and look. This follows K1 (every section is a deck box). The page keeps drawing nothing for a commander EDHREC does not index (detail.tsx:524-527).
4. **Branch on `width`, not on `md:`.** Coverage, the Fit link and the Show-all links decide phone or desktop from the page's `width` prop, which splits at `sm:` (640px). They do not use `md:`. `OrderMenu` anchors right in the desktop variant and left in the phone one (K4). The link's 30px desktop height follows the same branch. This keeps the sort on screen at every width.
5. **`OrderMenu` replaces `CoverageSortMenu`, sub-lines dropped.** This is as drawn (`c1-sort-390`). Use `pill` mode with the labels `COVERAGE_SORT_LABELS`; the menu heading is `explainedCopy.coverageSort.triggerAria`. The live-region announcement (`coverageSort.announce`) stays. `showFigures` no longer reaches the sort. Any copy keys left unused are removed in the same PR, and the wording goes to copy-review.
6. **C4 types and failure.**
   - `SelectedPick.availability` is `AvailabilitySummary | null`. The tile's test is `p.owned && p.availability && availabilityState(p.availability) !== "free"`, which is exactly `drawsMarker`'s rule. Alternatively, widen `drawsMarker`'s generic to `AvailabilitySummary`, which every reader of it can take. Either keeps one definition.
   - `loadAvailability` is caught inside `loadSelectedPicks` and falls back to `null`, which draws no chip. A failed availability read then keeps the picks, the same way a failed owned read degrades (selected-picks.ts:10).
   - A test pins both: a held pick draws *none free*, and a failed availability read still returns the picks.
7. **Disabled facet segments are skipped.** `SegmentedSwitch` passes `(v) => segments.find((s) => s.value === v)?.disabled && v !== value` to `onSegmentKeys`'s `isDisabled`. A test covers an arrow past a zero facet.
8. **Underline link hit area.** *What these mean*, *Show all N* and *Show all N {type}* draw the underlined words with the hit area on a pseudo-element (`TOUCH_HIT_INLINE`, src/components/ui/touch-hit.ts), not `min-h-[44px]` on the ringed element. The ring is on the words, 2px off, radius 3 (focus-rule.md:30). The 44px phone and 30px desktop hit heights K2 asks for are kept. Fixing review-parts.tsx:118 is left to its own PR.
9. **Registry and probe.** Add press-registry rows, all Instant and client-only (no request, nothing to refuse), on the pattern of rows 83-84:
   - Coverage Sort;
   - the synergy facet (including the zero facet as unavailable);
   - Show all / Show fewer (coverage and synergy);
   - What these mean;
   - the synergy + (if it has no row yet).

   The signed-in probe sheet (`pnpm probe:routes`) covers `/commanders/[slug]` and `/decks/new?select=` at 320, 390 and 1300, so it shows the narrow-row truncation and the 640–767px band.

## Decisions inherited

- **No deck names on this page** (C1, C4). This is a deliberate exception to H6 (Hugh, 2026-12-19). H6 still holds on Shopping, in tooltips and on the guided Ready line. The build PR adds this exception to `docs/agents/held-copies.md`.
- **No second-copy price on this page** (C2, Q1). The buy tag is only on unowned cards. Nothing here selects a held copy for the player (H8).
- **One chip per synergy row** in the 88px `AvailabilitySlot`, at every width. The meta line under the name keeps only *+pts · edhrec N%*. Desktop keeps its 150px type and 88px slot columns.
- **The picks line, Start a deck → and the three build options are unchanged** (C3, C4). Every option keeps the picks.
- **K1–K6 and P1 as drawn in R1.** Every section is a `DeckBox`. Rank moves to Fit's aside, and the phone's *RANK 4* kicker stays (Q2). No dashed outline is left on the page. The desktop pips are `IdentityPips` at size 12.
- **A zero facet is native `disabled` at 0.5.** A chosen segment is never disabled.
- **Mobile and desktop parity ship in the same PR**, and the PR passes design-review before `gh pr create`.
