# Readiness Review — Top-off refresh ("Choose the last N")

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-19
**Related ticket(s):** canvas https://claude.ai/artifact/QWWqNkRnDr3nWvJu2uCCUm (R1 + R2, approved by Hugh 2026-12-19); held-copy PRs #3969 / #3970 / #3973
**Plan PR target:** build branch `feat/top-off-refresh`

## Summary

The handoff is well scoped and fully decided: T1–T7 (the list) and C1–C4 (the container) are locked by Hugh's R2
approval, Q1–Q3 are answered, and the non-goals are stated. Phone (390) and desktop (1300) are drawn for the open, after
bulk-press and held-copy states. `proposal.diff` still applies cleanly to main `56cd8f8b` (`git apply --check` passes).
Every token, component and copy key the diff uses exists today.

Every call can be built on today's code with no schema work. The diff is mock-grade, though, and four of its shortcuts
are real data or plumbing work the plan has to pick up:

1. `role` is never set on a candidate. The synergy read carries no oracle text, so `primaryRole` cannot run on it yet.
2. A held owned candidate is never priced (`assembleTopOffCandidates` prices unowned rows only), so T6's buy tag and
   `N to buy · $X` would read unpriced.
3. The Maybeboard group only regroups cards that are already in the EDHREC pool. A Maybeboard card outside the pool
   never shows.
4. C2's commit bar is drawn `sticky` in the body rather than as ModalChrome's `foot`. The open and close focus and
   reveal logic in the strip still assumes an inline list.

None of these needs a new design: the handoff's own words or drawn patterns settle each one. No Design round-trip is
needed. The plan PR records the clarifications below as decisions, then the UI work starts.

## Per-dimension findings

### 🗺️ Scope clarity

- ✅ The boundary is explicit: refresh the list in place, inside the shipped sheet, with no new tab, no route and no
  data or migration work. Friend decks, public links and precons are excluded. Consider, Suggested changes and the dock
  are untouched apart from C3.
- ✅ The open questions are logged and answered (Q1–Q3, "recommendations taken").
- 🟡 Main.dc.html's T7 (R1) still says "the commit bar and its phone dock" are unchanged. C2/C3 (R2) supersede that.
  The plan treats R2 as winning wherever the two rounds differ.

### 🎭 State coverage

- ✅ Drawn at 390 and 1300 in the R2 sheet: open with the seed's picks, after `Select the 3 this deck needs` /
  `Select 3 from my collection`, a held copy selected (buy tag, deck named, counted), and the to-do row closed. The R1
  boards draw the same states inline.
- 🟡 These states are not drawn, but each is settled by shipped behaviour or the handoff's rules:
  - Nothing short: the row keeps today's line (T4). The groups follow Consider's order (`orderShelves`).
  - Maybeboard empty, or its read failed: there is no group. `useDeckMaybe()` gives null or `[]`.
  - A group with ≤ 6 rows: no `Show all`.
  - The seed still in flight: the list opens with nothing selected, as today.
  - Ran out, all negative, illegal rows, Set aside / Show it again, the bulk-plan loading and error notes, and the
    commit refusal: all shipped inside `TopOffFrame` / `TopOffList`, and they now draw inside the sheet. A commit
    refusal sits in the sheet's foot (W1).
  - The deck fills while the sheet is open (from another door): the strip unmounts.
  - Signed-out: not applicable. The deck page is owner-only, and friend decks have no top-off.
- 🟡 A selection hidden by the cap. T3 pins only the rows the list opens with. A later bulk press can select a card
  ranked 7th or lower in its group, and a collapsed group would then hide it. The mock fixture happens not to show this.
  See clarification 6.

### 🔌 Data contract

- 🟡 **T2 role.** `TopOffCandidate` is `SynergyCard`, and it has no `role`. `readSynergyCards`, behind the cached
  `readDeckSynergy`, selects no `oracleText`, `keywords` or `layout`, and `primaryRole` (`src/lib/recs/roles.ts`) needs
  them. The diff adds an optional `role?` that nothing fills, so as written every candidate lands in Threats & synergy.
  The role has to be attached server-side (clarification 1).
- 🟡 **T2 figures.** `roleFigures` (`runFiguresOf(cards, labelRows, mix)`, builder-shell.tsx:1774) exists and is what
  Consider's coverage reads. It can be handed to the strip as the diff does.
- 🟡 **T6 price.** `page.tsx` prices only `candidateCards.filter((c) => !c.owned)`, and `assembleTopOffCandidates`
  sets `price: c.owned ? null : …`. A held owned card therefore reaches the row with `price: null`. The diff's switch
  from `!c.owned` to `!canSeed(c)` would then count it in `N to buy` with no money figure. The fixture priced it by hand
  (clarification 2).
- ✅ **T6 deck names.** `availability.claims` (`DeckClaim.name`, `id`, `mature`) already reaches each owned candidate,
  read from the deck's own vantage (`excludeDeckId`). `hardDecks()` / `holdingDecks()` and
  `availabilityCopy.marker.hardIn` / `hardMulti` exist.
- ✅ **T6 bulk.** `Select the N this deck needs` is `readBulkPlans` → `planFromPool("all")` → `buildFillPlan`, which
  already applies H1/H2 (held copies only as buys at or under `CARD_CAP_CENTS`, unpriced ones dropped). `Select N from
  my collection` is `sleeveable` / `canSeed`, which never takes a held copy. The server side needs no change.
- 🟡 **T1 Maybeboard.** `DeckMaybeProvider` wraps the builder (page.tsx:890). `useDeckMaybe().cards` (`MaybeCard`:
  oracleId, name, cost, type, owned, `notLegal`) can be read from the list, and context crosses the sheet's portal.
  But the diff only sends pool cards that are on the Maybeboard into the group. A Maybeboard card outside the EDHREC
  pool has no candidate row (no synergy, price, availability or facts) and is not in `topOffAllowList`, so it never
  shows. `MaybeCard` alone cannot draw a top-off row (clarification 3).
- ✅ **Q1.** A Maybeboard card that the top-off adds leaves the box with no new code. The `deck_cards` insert trigger
  deletes the `deck_maybe_cards` row, and `readMaybe` also excludes anything in the 99. `runTopOff` needs no Maybeboard
  write. The box's client list refreshes with the page after the commit (clarification 3b).
- ✅ T4's short-role line needs only `figures` and the candidates' roles, both client-side once clarification 1 lands.

### 🧱 Codebase fit

- ✅ `ModalChrome` (`receipt-modal.tsx`) takes `width={900}` (in its union), `cap`, `capEdge`, `foot` ("Pinned under the
  scrolling body, outside it"), `closeHeld` (✕ and drag held while a write is out) and `returnFocusRef`. The pass sheet
  and the Suggested changes confirm use the same chrome.
- ✅ The tokens used all exist in `globals.css`: `--warning`, `--accent-text`, `--fg-faint`, `--avail-hard-fg`,
  `--surface-raised`, `--border-strong` and `--fg-locked`.
- ✅ The group head reuses Consider's copy (`addPanelCopy.shelf.labels / count / coverage / coverageOver / noTarget`,
  `addPanelCopy.consider.showAll / showAllAria / collapse`), `maybeCopy.box.label`, `SHELF_CAP` (`src/lib/decks/shelf-cap.ts`)
  and an ordering that mirrors `orderShelves`. The diff's ROLE_ORDER matches Consider's `SHELF_ROLES`.
- 🟡 The new strings in the diff (`rowBodyShort`, `orderingGrouped`, `topOffGroupCopy.maybeClause`) are marked DRAFT and
  belong in `src/lib/copy/top-off.ts` (not an `export const` inside `top-off-rows.tsx`), then go to `/copy-review`.
- 🟡 The diff adds a new `HeldClause`. `AvailabilityMarker` (without `nameless`) already picks `hardIn` against
  `hardMulti` from `hardDecks`. Reuse that logic so two or more decks read "none free, across N decks" (clarification 4).
- 🟡 The diff ignores ModalChrome's `foot` and hand-rolls a sticky bar with negative margins (see C2, clarification 5).

### ♿ Cross-cutting

- 🟡 **Focus.** ModalChrome's `useDialogA11y` sends focus to the sheet heading on open and back to the opener on close.
  The strip's own `moveFocus` effect (`pressRef.focus()` plus `reveal(rootRef, "start")` on every open and close) has to
  go, or it fights the dialog and scrolls the page under the scrim. That would break "the deck list never moves". On
  the `openRequest` path the opener (Suggested changes' link) has unmounted, so pass `returnFocusRef={pressRef}`. After
  a commit that fills the deck, the row unmounts with the sheet. Keep today's post-fill focus and announce path
  (clarification 7).
- 🟡 **Grouping semantics.** Each group is `role="group"` with `aria-label`. The `Show all N ›` press is a text press
  (focus-rule F-class text: ring on the words, no `focus:`/`active:` ring), Instant and local. The sheet's existing
  live-region announce (`announceOpen`) stays.
- 🟡 **Press registry.** New or changed presses need rows in `docs/agents/press-registry.md`: `Choose ›` opens the
  sheet (Instant), the group's `Show all N` / `Show fewer` (Instant), and the sheet ✕ / scrim / drag (held while the
  commit is out, `closeHeld`, K4). The existing `Top off commit` / bulk / Cancel row (Waits) carries over. Its "dashed
  unavailable look" wording predates K5 and must not be copied into new rows.
- ✅ **Performance.** Grouping 262 rows on the client is trivial (memoize on pool, maybe ids, figures and pins). The
  open list goes from about 262 rows to about 36 on a phone. Adding a role string per candidate and pricing a handful of
  held cards cost nothing measurable.
- ✅ **Analytics.** The handoff asks for none. The existing top-off events and announcements are unchanged.

### ⏰ Drift from reality

- ✅ The frames were rendered on main `3eca708`, and the diff applies cleanly to main `56cd8f8b` (the builder-shell hunk
  lands at a small offset, 2093 → 2098). Every file, symbol and prop it names exists: `LastSlotsStrip`, `onBarHeight`,
  `onOpenChange`, `openRequest`, `topOffBarHeight`, `top-off-bar-reserve`, `useDeckMaybe`, `SHELF_CAP`, `orderShelves`,
  `runFiguresOf`, `canSeed`, `held-copy.ts` and `ModalChrome`.
- ✅ Held-copy rules (#3969/#3970/#3973) are on main. `held-copies.md` lists the top-off as "Follows H8" today, so T6
  adds H1/H2/H6 on top. The Surfaces table row must be updated in the same PR.
- 🟡 **C3 breaks pinned tests.** `deck-bottom-stack.test.tsx` checks `top-off-bar-reserve` and its 72px height and
  presses `strip.close`. `last-slots-strip.test.tsx:471` checks that the press relabels to Close.
  `top-off-list.test.tsx` passes `onBarHeight`. These tests have to be rewritten to the new behaviour, not deleted
  (clarification 8).

### 📝 Decision log

- ✅ Hugh's rulings are dated (the decision card, R1, R2). The calls are numbered and locked, Q1–Q3 are resolved, and
  Hugh's note inviting the phone header to be tightened "if it follows drawn patterns" is recorded.
- ✅ The README marks `proposal.diff` as mock-grade and names its two shortcuts (sticky bar, press toggle
  short-circuited with `false`).

## Gaps requiring a Design round-trip (Orange/Red only)

None.

## Eng-side clarifications (Yellow only)

1. **Attach `role` server-side (T2).** Compute `primaryRole` for each candidate where the pool is built and send it as
   a required field. Do this the way Consider does for an EDHREC pick (`shelfRoleOf` → `primaryRole(c)`): the plain
   classifier, not label sets. Recommended: after `listLastSlotsCandidates`, add one batched read on `page.tsx` that
   selects `oracleText`, `keywords` and `typeLine` from `cards` for the candidate ids, inside the existing
   `Promise.all` wave. Attach the role in `assembleTopOffCandidates`, which the landing demo exporter shares. Leave the
   cached `readSynergyCards` that `/commanders` shares unwidened, and keep oracle text off the client payload. Make
   `role` required on `TopOffCandidateWithFacts`, so deleting the attachment fails typecheck (the file's own
   dead-payload rule). Coverage `have` stays `roleFigures` (label-based), exactly as Consider pairs them.
2. **Price held owned candidates (T6, H1).** Price the owned candidates too in the existing `loadPrices` call. Set
   `price` when `!owned || isHeldCopy(availability)` (using `held-copy.ts`; no second `free <= 0` test). A held card
   with no price draws the buy tag's unpriced state, and `N to buy · $X` counts it as the shipped `summarisePrices`
   does. Use `canSeed`'s negation for "is a buy" in the bar, the bulk note and the commit receipt, consistently.
3. **Maybeboard group (T1).**
   a. Decision for the plan: the group shows every legal Maybeboard card not in the deck, as T1 says, not only those
      in the EDHREC pool. The server adds Maybeboard cards that are missing from the pool as candidates, with null
      synergy and inclusion. They are priced and get availability like any other candidate, and the `notLegal` ones
      are dropped. Add them to `topOffAllowList` only if the bulk plans may pick them. Recommended: they may not; T1
      calls them "your shortlist", picked by hand. They sort after pool members inside the group (null synergy sorts
      last under `orderBySynergy`). If this proves costly, the fallback is the intersection only. It must be recorded
      as a decision, because it narrows T1.
   b. Q1 is already met by the `deck_cards` insert trigger and `readMaybe`. Undo of a top-off pass does not put a card
      back on the Maybeboard (same as the box's Add to deck after its undo window). Record this.
4. **Held-copy naming (T6, H6).** Read the deck name with `hardDecks(availability)` (mature claims). The diff's
   `claims.length === 1` also counts draft claims and draws nothing for two decks. Draw `hardIn(name)` for one deck
   and `hardMulti(n)` for several, through `AvailabilityMarker`'s naming path or a shared helper, not a second
   `HeldClause` wording. When a row is both held and a combo completion, the combo clause keeps the tail (as drawn) and
   the held deck moves to the row's `aria` text. Desktop puts the name in the tail; phone puts it on line 2.
5. **C2 commit bar as `foot`.** Lift `TopOffFrame`'s commit row out of the scrolling body into ModalChrome's `foot`.
   Recommended: `TopOffList` renders the `ModalChrome` itself, or `TopOffFrame` returns `{ body, foot }`, so the bar,
   its cap line at phone, its buy figures and the commit refusal banner (W1) are in the pinned foot at both widths.
   Pass `closeHeld={inflight}`. Drop `barRef`, `onBarHeight` and the `fixed bottom-[var(--tabbar-h)]` branch.
6. **A selection is never hidden by the 6-row cap (T2 + T3).** A selected row past `SHELF_CAP` in a collapsed group
   still draws, after the shown rows and before `Show all`. Rows the list opened with stay pinned first (T3). A row
   ticked later stays in rank, as the handoff says. The seed's pins freeze once per open (reset on reopen, as the
   seed is). A bulk press does not re-pin, which follows T3's "a row selected later stays where it was".
7. **C1/C3 open, close and focus.** Remove the strip's open-time `reveal` and `moveFocus` (the deck list never moves)
   and the `open ? Close : door` relabel (the row stays the door, and `Choose ›` is its only face while closed). Use
   `returnFocusRef={pressRef}`, which covers the `openRequest` path whose link has unmounted. Keep the unmount cleanup
   for `onInflight`.
8. **C3 plumbing removal.** Remove `topOffOpen`/`setTopOffOpen` and the dock's `max-md:hidden` (the sheet's scrim
   covers the dock), `topOffBarHeight` and `top-off-bar-reserve`, and the `onBarHeight` / `onOpenChange` props on the
   strip and the list. Rewrite `deck-bottom-stack.test.tsx` (it should assert that no reserve exists and the dock is
   not hidden while the sheet is open), the Close-relabel test in `last-slots-strip.test.tsx`, and `top-off-list.test.tsx`'s
   harness.
9. **Phone header tightening (Hugh's optional note).** If the plan takes it, it uses only drawn patterns. For example,
   the bulk control and its `replaces your N selections` note on one row, as at desktop, and the legend key collapsed
   behind the shipped key toggle if one exists. Otherwise ship as drawn.
10. **Copy.** Move the R1 strings into `src/lib/copy/top-off.ts` and run `/copy-review` on `rowBodyShort`,
    `orderingGrouped` and the Maybeboard clause. Keep the sheet title as `topOffCopy.strip.open(n)` (`Choose the last N`).
11. **Docs in the same PR.** Update `held-copies.md` Surfaces (top-off: H1, H2, H6, H8) and add the press-registry rows
    listed under Cross-cutting. Per AGENTS.md, the UI PR cites its `probe:routes` sheet (signed-in) at 390 and 1300.

## Decisions inherited

- Refresh in place, in the shipped `ModalChrome` sheet: bottom sheet at 390, `width={900}` modal from md, `cap capEdge`.
  No new tab or route (Hugh, 2026-12-19, R1/R2).
- Group order: Maybeboard → short roles (most short first, warning ink) → Threats & synergy → roles at or over target.
  EDHREC rank holds inside a group. 6 rows per group, then `Show all N ›` (Q3).
- The picks lead their group, frozen at first render. Rows selected later stay in place (T3).
- The to-do row names only short roles that have a candidate, and keeps today's line when nothing is short (T4).
- A bulk control equal to the current selection is hidden (T5, extending b3).
- Held copies (H1, H2, H6, H8): a buy at a new copy's price, the deck named, counted in `N to buy · $X`. Only
  `Select the N this deck needs` takes one (≤ $12, as a buy). Never seeded, and never taken by `Select N from my collection`.
- A Maybeboard card that is added leaves the Maybeboard (Q1). The record-of-passes wording stays this round (Q2).
- T7 is unchanged: row columns, Set aside / Show it again, the cap line, the record of passes. C4: desktop columns keep
  their widths at 900, and the card column gives.
- Mobile and desktop parity ship in the same PR. The design-review skill runs before `gh pr create`. `design/` is
  never imported.
