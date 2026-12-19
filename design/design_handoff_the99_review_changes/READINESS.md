# Readiness Review — Review changes refresh R1

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-19, against origin/main `56cd8f8b` (boards drawn from `86d3a404`)
**Related ticket(s):** Hugh's pre-launch plan, part B; R1 approved 2026-12-19 (Q1 and Q2 at the recommendations)
**Plan PR target:** TBD (`docs/superpowers/plans/`)

## Summary

R1 can be built as drawn on today's main. Every surface is drawn at 1300 and 390: v1 commit, top-off (2 in, 2 out), fill (14 in), and the commit sheet. The two data changes are small, need no schema change, and stay inside `draft-state.ts` and the changes route. `scratch-gen/proposal.diff` still applies cleanly to `56cd8f8b`. The only drift since `86d3a404` is the `MutationError` import path. Nothing needs Design. The plan PR records the seven clarifications below as decisions. The most important is item 1: priced adds on a brew would let `admitsReview` admit a brew without `?commit=1`, so the plan must close that before the read changes.

## Per-dimension findings

### 🗺️ Scope clarity

- [✅] The page, the sheet and the six calls (R1–R6) are named, and R6 lists what stays unchanged. Q1 and Q2 are answered. No schema change and no migration.
- [✅] The diff is labelled reference, not code to apply. The README says the brew pricing was faked through `state` and that the column hide rides on `firstCommit`.

### 🎭 State coverage

- [✅] Phone and desktop are drawn for every moment: v1, top-off, fill and the sheet, plus BEFORE frames. The v1 sheet's Shopping link is drawn at both widths (R1), and the phone draws the Group switch on its own row above the In/Out tabs (R4).
- [✅] The failure paths reuse shipped behaviour. A failed claim read on the priced brew gives `claimsKnown: false`, so the sheet draws no money block and uses `footerUnknown`. A failed price read keeps the count and drops the total.
- [🟡] One state is not drawn: a draft with no card rows (a commander-only change, which `readDraft` returns as `bare` with `commander` set). The diff draws the Group switch whenever `!firstCommit`, so this page would get a switch with nothing to group. See clarification 5.
- [🟡] Undrawn: the v1 sheet for a reader whose store has a cart. `buyList` takes names from `rows.in`, and a brew has no rows, so `manapoolAddDeckUrl([])` returns null and the link-out disappears without notice. See clarification 3.
- [✅] Signed out: `requireUserId` and the ownership guard are unchanged. Loading: `changes/loading.tsx` is unchanged.

### 🔌 Data contract

- [🟡] **R1 brew pricing is feasible.** `readSnapshot` returns early with `draft: []` when there is no version. Under the new option it reads `deck_cards` for a brew too, then runs `draftDiff(draft, [])` so every card is an add. The rest of `readDraft` runs unchanged with `version: null`: names, basics, `loadAvailability` with `excludeDeckId`, proxies, bucketing and pick-aware prices. The commander block needs a `version`, so it is skipped. Only `/decks/[id]/changes` sets the option. These callers keep today's empty answer: the deck page (`page.tsx:348`), the pull action (`actions.ts:1908`; its comment at line 1917 depends on a brew returning empty), `profile/load.ts`, `scripts/probe-draft-state.ts:146` and `probe-change-commander-draft.ts`. Cost: two batched reads over about 99 ids, the same scale the deck page already reads. Do not use `detailed` mode for the brew (clarification 2).
- [🟡] **`admitsReview` interplay.** The route passes `changes: changeCount(state)`, and `admitsReview` returns true when `changes > 0`. Once a brew's state carries 99 adds, a brew without `?commit=1` would be admitted. That is the bug the function's own comment describes ("drew an empty page under a heading counting changes against a version it does not have"). See clarification 1.
- [✅] **R2 rows can carry `deck_cards.auto`.** The column is `boolean notNull`, and the primary key is `(deck_id, oracle_id)`, so it is one flag per card. Add it to the snapshot's draft select and pass it through `DraftRead` to `loadDraftRows`, replacing the hard-coded `auto: false` at `draft-state.ts:599`. Out rows stay false, as the README says. `versions.ts:304-311` confirms that a commit sets `auto = false`, so the lede's claim is true.
- [🟡] **R2 count source.** The diff counts `rows.in.filter(r => r.auto).length`, which is rows. The lede says "all N auto cards". An auto card can also be off the rows: for example, a cut committed card that auto-fill puts back nets to no change but carries `auto: true`, and the commit still retires it. See clarification 4.
- [✅] `?panel=shopping` exists: `BODY_PARAM`/`readDeckBody` in `builder-view.ts`, read at `decks/[id]/page.tsx:833`.
- [✅] R3 is a regrouping of shipped buckets (`claimed` plus `unowned`). The chip, the per-row "in {deck}" and Pull it are unchanged. This is consistent with held-copy rule H1 (`docs/agents/held-copies.md`).

### 🧱 Codebase fit

- [✅] Every part is a shipped piece: `SegmentedSwitch kind="radio"`, `DECK_GROUPING_ARIA`/`_KEY`/`_LABELS`, `isRunGrouping`, `useStoredView`, `suggestedChangesV2Copy.results.group`, `groupByRole`, the commit sheet's To buy block and `update-diff-row`'s `Marker`. The tokens (`--fg-faint`, `--fg-locked`, `--accent-text`, `--warning`) and the 10px mono label match Suggested changes' Group row exactly.
- [✅] The auto tag is `hidden md:inline` in `update-diff-row.tsx`, as on the deck page. The phone boards drawing no tag is shipped behaviour, not a parity gap.
- [🟡] `groupByRole` takes `DeckDetailCard[]`, not a generic. The diff casts `rows as never` and loses the `DraftRow` type. Make it generic, as `groupByCardType` already is (the comment at `grouping.ts:293` says that was the intent). Its output is labels (`addPanelCopy.shelf.labels`), and `groupHeadingId` turns "Threats & synergy" into a valid id.
- [🟡] Grouping reaches two more places in `review-changes.tsx` than the diff touches. `orderedIds` (line 180, the card modal's Prev/Next) still groups by type. The restore's focus target (line 750, `groupOfRow = restoredRow?.cardTypeGroup`) looks up a type heading that does not exist under By role. See clarification 6.
- [✅] Copy changes go in `src/lib/copy/deck-versioning.ts`, the right file. Wording goes to `copy-review`, not Design. Two points for it: "It keeps all 1 auto cards" at N = 1, and the column note's nought ("2 auto · 2 free · 0 to buy" on `r1-top-d`), which ruling 9 keeps but which sits beside R5's no-nought footers.

### ♿ Cross-cutting

- [✅] The switch is the shipped radiogroup with the accessible name "Group the list". Its keyboard behaviour and `:focus-visible` ring come from `SegmentedSwitch`, so the focus rule is already met. Group headings stay `DecklistGroupHeader` and keep focus targets (with clarification 6).
- [🟡] **Press registry.** The review page's grouping switch is a new press. Class: Instant (local storage only, no server call, regroups in the frame of the press). It needs a row in `docs/agents/press-registry.md`, like the set page's box fold (row 53). No row covers Suggested changes' switch either, so the plan can add one row that names both files. "See them in Shopping →" is a link, not a press.
- [✅] Hydration: `useStoredView` has a null server snapshot, so a By role reader sees By type for one pass and then sees the flip. Suggested changes and the deck list accept the same behaviour.
- [✅] Performance: the brew adds one availability read and one price read on a route already marked heavy. No other route pays for them. No analytics are expected. No model call. No cross-user read (availability excludes this deck and stays the owner's own).

### ⏰ Drift from reality

- [✅] Between the boards' base `86d3a404` and `56cd8f8b`, the only change to the touched files is `MutationError` moving to `../ui/mutation-error`. `proposal.diff` passes `git apply --check` on `56cd8f8b`.
- [✅] Every file, symbol and route the handoff names exists as named: `readSnapshot`, `readDraft`, `loadDraftRows`, `admitsReview`, `groupByRole`, `DECK_GROUPING_*`, `isRunGrouping`, `useStoredView`, `?panel=shopping`, `versions.ts` retiring `auto`, `buyBreakdown` and `buyBackLink`.
- [✅] The README marks the fixture caveat: BEFORE desktop frames draw `auto` tags that main does not draw today.

### 📝 Decision log

- [✅] R1–R6 are stated as calls. Q1 (link to Shopping, no buy list on the page) and Q2 (no By tag) were answered by Hugh. The approval date and wording are recorded.
- [✅] The README records which parts of the diff are faked (the brew pricing) and which are real.

## Eng-side clarifications (Yellow only)

- **Item 1 · Admission stays as it is.** Price the brew only when the reader asked to commit and can: pass `priceBrew: wantsCommit && firstCommitReady`. Both are known before the read. A brew without `?commit=1` then gets today's bare state and is still refused. Also pass `changes: state.version ? changeCount(state) : 0` so `admitsReview`'s contract does not depend on which read ran. Add an `admits-review.test.ts` case: a brew with priced adds and no `wantsCommit` is refused.
- **Item 2 · A brew is priced, never drawn.** Use the summary path (`detailed: false`): availability over the adds, prices over the unfree adds. Return `rows: { in: [], out: [] }` for a brew. The page draws no columns, chips, contested count, source figures or release reads, which follows the drawn "a first commit still draws no rows" and the shipped `inCount > 0` guards.
- **Item 3 · v1 buy-list names come from `state.names`.** Take the commit sheet's `buyList` from `state.names`, which `readDraft` fills for every changed card, instead of `rows.in`. A reader with a cart store then gets the shipped link-out on v1 as on any other commit. This follows the versioned sheet's drawn order: count and total, breakdown, link, store button.
- **Item 4 · The auto count is copies of `deck_cards.auto`, read in the same snapshot.** Use one count for v1 and for later commits, matching what the commit retires (`versions.ts:310`) and the deck page's auto count (`decklist-group.tsx:98` sums quantity). Pass it on `state` (for example `state.autoCopies`) rather than counting rows, so the lede and the "N auto" note always agree with the deck page. The note uses this count only when every auto card is in the In column. Otherwise the plan picks one figure and states it.
- **Item 5 · The Group switch shows only when there is a row to group** (`inCount + outCount > 0`), as the chips drop at nought and Suggested changes gates its own switch (`showGroupSwitch`). A brew and a commander-only draft draw no switch.
- **Item 6 · Grouping is one choice, applied everywhere.** `orderedIds` follows the chosen grouping, so Prev/Next walks the list the eye reads. The restore's focus target uses the group label the row was drawn under (its role label under By role). Pass the grouping into both or derive it in one helper. Make `groupByRole` generic over the row.
- **Item 7 · Tests, probes and registry.** Update the tests that assert changed strings or arities:
  - `src/lib/copy/deck-versioning.test.ts`: line 74, `footer(1,0,0)` "1 card ·", which R5 turns into "1 card"; lines 172–180, `groupInBreakdown`'s new signature and words. Add lede cases with `auto` (0, 1, N).
  - `src/components/decks/review-changes.test.tsx`: lines 625 and 823 (`groupInBreakdown(0,0,0)` arity), 1073 ("0 back in the pool") and 1181 ("0 released"), which R5 removes, and the `\d+ to buy` match at 1083–1087, which can now be absent.
  - `src/components/decks/commit-sheet.test.tsx`: line 198 pins `hidden md:block` on the back link (still right for a versioned draft). Add a brew case for "See them in Shopping →" at both widths, plus the lede's auto sentence.
  - `src/app/decks/[id]/changes/page.test.ts`: it mocks `loadDraftRows`; follow the new option.
  - `scripts/probe-draft-state.ts:146`: keep its brew check on the default path. Add one for the priced brew.
  - `scripts/probe-review-changes.mjs:1436`: prints "(expect 0 to buy)", which no longer appears.
  - Add the press-registry row (Instant) and cite it in the UI PR, with the `probe:routes` sheet at phone and desktop.

## Decisions inherited

- Hugh approved R1 on 2026-12-19 ("This all LGTM"). Q1: v1's money block links to Shopping (`/decks/{id}?panel=shopping`) at both widths and lists no buys on this page. Q2: no By tag here; a stored "tag" reads as By type (`isRunGrouping`).
- A first commit draws no rows, chips or columns. The page stays the commit surface.
- A held copy is a buy (H1, Hugh 2026-12-19). The Coming in note counts `claimed` with `unowned`. The chip, "in {deck}" and Pull it are unchanged.
- No nought is drawn in either footer (R5).
- The grouping key is shared with the deck list and Suggested changes (`DECK_GROUPING_KEY`).
- No schema change and no migration. The deck page's draft reads are unchanged.
- Phone and desktop parity ship in the same PR. The design-review skill runs before `gh pr create`. No About label unless Hugh picks one.
