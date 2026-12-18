# Readiness Review — Banned cards in deck search (R1)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-18
**Related ticket(s):** tester report 2026-12-18; follows PR #3917 (the empty-state line). No addenda.
**Plan PR target:** TBD

## Summary

The handoff is small, well bounded and buildable as drawn on main 1355a818 (the branch base, so no drift). Every frame is the real deck page with `proposal.diff` applied, phone 390 and desktop 1300 both drawn for each call, and Hugh approved R1 with Q1 and Q2 standing. The data contract is one column already on `cards` (`commander_legal`): no migration, no new endpoint. What is not settled is engineering-side: the README asks engineering to decide what the other `searchCards` caller (the import resolution expander) does with a `notLegal` row, and as written the proposal would list banned cards there with a **Use** press that `resolveUnresolvedRow` refuses on the server. Four smaller points (the ARIA grid losing its Maybeboard cell, the `NoticeMark` ground, the LIMIT 20 page, S6 having two cases not one) are settled from the handoff's own patterns. The plan PR records the clarifications below as decisions; UI work may then proceed.

## Per-dimension findings

### 🗺️ Scope clarity

- [✅] Boundary is clear: the deck page's dock search (`QuickAddBar` / `QuickAddRow`) and `searchCards`; seven numbered calls S1–S7 with a Surfaces list naming the files.
- [✅] Non-goals are implicit but plain: no migration, no new copy beyond two keys, card details' own *Not legal in Commander* line belongs to a separate card-details round (canvas FSKXHdvNVfhLZ2BGqDW5Td, no handoff folder in `design/` yet).
- [🟡] The README leaves one scope question to engineering: "Other `searchCards` callers (the resolution expander) pass `colorIdentity: null`: check what they should do with a `notLegal` row." Resolved as Clarification 1 (unchanged behaviour there).
- [✅] Open questions logged (Q1, Q2) with recommendations Hugh approved.

### 🎭 State coverage

- [✅] Phone and desktop drawn for every call: *Primeval titan* with Owned only on (S1/S2), *titan* filter on and off with the banned row last (S1/S3), keyboard ↓ through rows with ↵ adding nothing (S3, desktop), *astral* flavor-name hit (S4), and Today frames for each.
- [✅] Loading, failure (timeout toast, Try again) and stale-rows behaviour are unchanged: they live in `useCardSearch` and the proposal does not touch them. Signed-out is n/a (deck page is authenticated).
- [✅] Empty state: S6 keeps PR #3917's `quickAddEmpty.notLegal` line for the remaining miss.
- [🟡] S6 says "the one case left" is off-colour. There is a second: Owned only on, the banned card in colour but **unowned** (Primeval Titan typed into a Green deck by a player who does not own it). `searchCards` returns nothing, `notLegalMatch` still answers the name, and the #3917 line shows with the filter escape suppressed — even though dropping the filter would now list the row. Clarification 4.
- [🟡] A banned card already in the deck (imported, or banned after it was added) is both `applied` and `notLegal`. The proposal lets *✓ In deck* win; not drawn. Clarification 5.
- [🟡] Banned row on a surface with no Maybeboard (`maybe === null`, e.g. the About figure or a deck the reader does not own): the proposal falls back to `min-w-[56px]` for the slot; not drawn, settled by the In deck row's own no-maybe layout. Covered in Clarification 2.

### 🔌 Data contract

- [✅] `cards.commanderLegal` exists and is already selected beside `searchCards`' filter; `SearchResult.notLegal?: boolean` is additive. No migration (S7).
- [✅] S4 is reachable: `nameSearch` already joins flavor names (`flavorHits`) and `shownFlavor` returns *Astral Titan* when the oracle name does not hold the query; the R1 frames render it.
- [✅] S5 is reachable: the count line reads `results.length`, so a banned row counts; the listable probe change (`found.some((r) => !r.notLegal)`) keeps the bridge off for a banned-only hit.
- [✅] S3 is defended server-side too: `addCardToDeck` runs `validateCardForDeck` (legality) and `resolveUnresolvedRow` throws `card is not commander legal`, so a crafted press is refused regardless of the client guard.
- [🟡] **The resolution expander shares `searchCards` through `useCardSearch`** (`src/components/decks/resolution-expander.tsx`, `colorIdentity: null`, `ownedOnly` from its own toggle). Dropping the `commander_legal` filter unconditionally would list banned cards there with a live **Use** press, which `resolveUnresolvedRow` then refuses (its comment says "The search behind the picker already filters to commander-legal cards, so this only ever refuses a crafted request"). The handoff draws nothing for that surface. Clarification 1 keeps it unchanged.
- [🟡] `searchCards` has **no ORDER BY today**, only `LIMIT 20`. The proposal adds `orderBy(desc(cards.commanderLegal))` with no tiebreak, so legal rows keep today's unspecified order, and a broad query with 20+ legal matches pushes the banned row off the page entirely. Clarification 3.

### 🧱 Codebase fit

- [✅] Reuses `NoticeMark` (deck notices' red !), `deckNoticesCopy.tag.notLegal`'s word *Not legal* (new key `quickAdd.rowNotLegal` mirrors it), the In deck row's held treatment (`dim` → thumbnail 0.5 + grayscale, `--fg-muted` name, `cursor-default`, `aria-disabled` on the cells). No new token, colour, size or font: `--fg`, `--danger`, 12.5px semibold sans as the In deck word.
- [✅] Unavailable look follows `pending-pattern.md` K5 by precedent: the held row is the shipped In deck treatment; the reason word *Not legal* stays at full ink (a reason line never dims).
- [🟡] `NoticeMark`'s tint mixes into its `ground` prop, typed `"--surface-inset" | "--bg"` and defaulting to `--surface-inset`; the quick-add row's ground is `--surface`. `status-style.test.ts` measures the mark's contrast only on those two grounds. Clarification 6.
- [🟡] Press registry: the change removes presses (Add, Maybeboard) from a held row and adds none; the name press is unchanged. The Maybeboard row (`press-registry.md`, "Maybeboard park, unpark, send") names `quick-add-bar.tsx`. Clarification 7.
- [✅] Copy: two new keys in `src/lib/copy/decks-builder.ts` (`rowNotLegal`, `rowNotLegalAria`). Wording goes to `copy-review`, not a Design gap. Two stale comments need updating with the change: `quickAddEmpty.notLegal`'s "dropping it finds nothing" and `notLegalMatch`'s/`QuickAddBar`'s bridge comment ("not Commander-legal ... is never listed"), plus `scripts/probe-non-game.ts`'s note that `searchCards` "reads commander-legal cards only".

### ♿ Cross-cutting

- [✅] Screen reader: S3 specifies *…, not legal in Commander* on the row description and both cells' `aria-label`, mirroring In deck.
- [🟡] **ARIA grid shape.** The proposal stops rendering the Maybeboard gridcell on a not-legal row, but the bar's `order` still contains `"maybe"`, `→` still steps to it and `aria-activedescendant` becomes `cellId(activeIndex, "maybe")`, an id that is not in the DOM (the code's own comment: "a reference to an element that is not in the DOM is one an assistive tech cannot follow"). A grid row also loses a column. Clarification 2.
- [✅] Q1 (hint still reads *↵ to add* on a held row) is approved as is, matching In deck.
- [✅] Performance: same single statement; `ORDER BY commander_legal` over a ≤35k scan already done per keystroke is negligible (`SEARCH_TIMEOUT_MS` measurements stand). `chainArt`/availability reads unchanged.
- [✅] Analytics: none expected or named; none needed.

### ⏰ Drift from reality

- [✅] Rendered from main 1355a818, which is this branch's base: zero drift. `searchCards`, `notLegalMatch`, `SearchResult`, `QuickAddRow`, `useCardSearch`, `NoticeMark`, `addPanelCopy.quickAdd`, `quickAddEmpty.notLegal` all exist as named, and the diff's context lines match the files.
- [✅] The card-details *Not legal in Commander* line referenced in S2's board text is from a separate, not-yet-landed round; this feature does not depend on it (card details already opens on a not-legal card: `card-detail-provider-fits.test.tsx`).

### 📝 Decision log

- [✅] S1–S7 are the approved R1 calls; Q1 and Q2 are approved with their recommendations ("Hugh approved R1 with these recommendations standing").
- [✅] `proposal.diff` is marked reference, not code to apply, with no tests.
- [🟡] The open engineering question (other callers) is logged but unanswered; answered in Clarification 1.

## Gaps requiring a Design round-trip (Orange/Red only)

None.

## Eng-side clarifications (Yellow only)

- **Item 1 — The resolution expander stays legal-only.** `searchCards` gains an opt-in (e.g. a trailing `{ includeNotLegal: true }` option, or a separate flag the dock alone passes; `useCardSearch` threads it through) rather than dropping the filter for every caller. The dock and its listable probe opt in; `resolution-expander.tsx` does not, so its 20-row page is not spent on rows it would have to hide and no **Use** press lands on a card `resolveUnresolvedRow` refuses. Pattern: the README's own "check what they should do", the existing server guard in `resolveUnresolvedRow`, and R1 drawing only the dock. Pin it with a test that the expander's call omits the option and a query-shape test on `searchCards` that the legal filter is present without it.
- **Item 2 — Keep the grid's columns constant.** A not-legal row still renders the Maybeboard gridcell (empty, `aria-disabled`, `aria-label` = `rowNotLegalAria`), as the In deck row keeps its empty cell, but with zero width so the Add cell's *! Not legal* takes the two cells' room (110px phone / 104px desktop when `maybe` is present; the In deck slot's width when it is not). `→`/`←` and `aria-activedescendant` then always point at a real cell, and ↵ on it does nothing (the proposal's guard). Pattern: the In deck row ("the cell stays, empty, so Add keeps its place").
- **Item 3 — Ordering and the 20-row page.** Order `commander_legal desc` only, keeping today's (unspecified) order among legal rows: changing the legal rows' order is out of scope. Accept that a query with 20+ legal matches in the deck's colours can drop the banned row (a fuller name finds it, as S1's *Primeval* frames show). Record this as a known limit; if Hugh wants it otherwise it is a later call, not this one.
- **Item 4 — S6 covers two cases, unchanged code.** `notLegalMatch` and the #3917 line stay as shipped. Its second remaining case (Owned only on, in colour, unowned) keeps the line and suppresses the filter escape, as today; the line is still true and dropping the filter would show the held row. Update `quickAddEmpty.notLegal`'s comment ("dropping it finds nothing" is no longer true) rather than the behaviour. Pattern: S6 keeps PR #3917's line; Q2 lists unowned rows with the filter off.
- **Item 5 — In deck wins over Not legal.** A banned card already in the deck draws *✓ In deck* (the proposal's order: `applied` first, `rowNotLegalAria` only when `!applied`). The deck notices already flag it as not legal. Pattern: S2 "drawn like an In deck row"; the deck notices own legality inside the deck.
- **Item 6 — `NoticeMark` on `--surface`.** Widen `NoticeMark`'s `ground` to include `"--surface"`, pass it from the quick-add row, and add `--surface` to the ground list in `src/lib/decks/status-style.test.ts`'s 3:1 mark contrast check. Pattern: the prop exists for exactly this ("the token the tint mixes into").
- **Item 7 — Press registry.** The UI PR cites the existing quick-add rows it touches (the Maybeboard row names `quick-add-bar.tsx`; the dock's Add) and notes the change is removal of a press on a held row, as on an In deck row; no new class or p95. If the registry has no row for the dock's Add, add one in the same PR.
- **Item 8 — Tests the proposal lacks** (CI runs them; none locally): `quick-add-bar.test.tsx` cases for a `notLegal` row (click and ↵ do not call add or park, aria text, no bridge on a banned-only hit, count includes it, ↵ adds the top legal row when a banned row is also listed); a `searchCards` `.toSQL()`/shape test for the order and the opt-in.

## Decisions inherited

- S1: listed after every legal row; deck colours and Owned only still apply. Q2: unowned banned cards list with the filter off.
- S2: held like In deck (greyed thumbnail, no Maybeboard press), red `NoticeMark` + *Not legal* in the two cells' room (110px phone, 104px desktop); name still opens card details.
- S3: never addable by press or ↵; banned rows last so type-and-↵ adds the top legal match; spoken *…, not legal in Commander*. Q1: hint stays *↵ to add* on a held row.
- S4: found by flavor name with *printed as …*, via `nameSearch`.
- S5: counts in the match line; bridge never offered for a banned-only hit.
- S6: PR #3917's empty-state line stays for the misses that remain.
- S7: no migration; `commander_legal` is one boolean, so banned and never-legal read the same and the words say *Not legal*.
- House rules: UI PR passes design-review before `gh pr create`, phone and desktop ship together; copy wording via `copy-review`; About label only at Hugh's discretion.
