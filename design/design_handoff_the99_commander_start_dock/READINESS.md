# Readiness Review — Commander page: pinned Start a deck

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-20
**Related ticket(s):** none named; Hugh's note and approval of R1, 2026-12-20
**Plan PR target:** TBD

## Summary

The handoff is small and buildable on main `4374c0c`. Every file, component, copy key and token it names exists as named. The dock copies a shape the app already ships twice (`StartPrecon`, `create-picker.tsx`), and `proposal.diff` is close to the final code. Nothing needs Design. The plan PR settles the clarifications below: two press-registry rows, the Clear control's hit area and focus, the reserve and its stale comments, a dead `width="phone"` branch, and three side effects (the refusal toast, the pending overlay, the probes that press rows at 390).

## Per-dimension findings

### 🗺️ Scope clarity

- ✅ The boundary is clear: phone only, below `sm`. One new client component and one swap in `detail.tsx`.
- ✅ Non-goals are stated: what New deck offers behind the press is out of scope. Desktop is unchanged (S6).
- ✅ No open questions are logged, and none are needed.

### 🎭 State coverage

- ✅ Drawn: no picks, 3 picks, 4 picks with 2 unowned, first screen, mid-scroll, end of page, and 360 width.
- 🟡 Not drawn: no synergy panel (an unindexed commander, or all rows excluded), the synergy outage box, and the hidden-commander state. In each, no pick can be made, so the dock is the drawn no-picks frame. Yellow, settled by that frame.
- 🟡 Not drawn: the pick cap (`MAX_SELECTION`). The provider refuses the add, so the dock never shows a new state.
- ✅ Signed out does not apply: the page calls `requireUserId`.
- ✅ Parity: desktop is unchanged and already has the press in its sticky column. The 640–767px band uses the desktop grid, so the `sm:hidden` dock is right there.
- ✅ Loading: the press is a `Link` with `PendingReporter`. The shell's pending overlay (`z-[35]`, from `bottom-[var(--tabbar-h)]`) covers the dock (`z-20`) during the navigation. Both other docks behave the same way.

### 🔌 Data contract

- ✅ No backend change. The press keeps its href (`/decks?commander=…&select=…`) from `SelectableBuildButton`.
- ✅ Every line reads data the page already has: `commanderDisplayName(c)`, `colorLabel(c.colorIdentity)`, and the `owned` flag on each `SynergyCard`.

### 🧱 Codebase fit

- ✅ Tokens exist: `--bg`, `--border`, `--fg-faint`, `--accent-text`, `--warning`, `--tabbar-h`. `PRIMARY` comes from `ui/button`.
- ✅ No new copy. `addPanelCopy.createPicker.dockSummary`, `guidedBuildCopy.commander.picks`, `synergyCopy.select.clear`, `clearAria` and `promiseUnowned` all exist with the signatures the diff uses.
- ✅ The dock shape matches the two existing docks: fixed on `--tabbar-h`, `z-20`, 10/16/12 padding, a 1px `--border` top, a mono 10.5px summary, a 48px press with a 10px radius. The 7px gap matches `create-picker.tsx`. `StartPrecon` uses `gap-[8px]`. The handoff picks 7px, which is fine.
- ✅ `useDockClearance` exists and does what S5 says. The measured reserve copies `create-picker.tsx`.
- 🟡 The diff leaves `SynergySelection`'s `width="phone"` branch with no caller. Its test (`synergy-selection.test.tsx:94`) still renders it. See item 5.
- 🟡 `detail.tsx` has comments that become wrong: line 3 ("sticky bottom Build bar") and the scroll body's comment ("The bar below is in flow, not fixed"). See item 4.

### ♿ Cross-cutting

- 🟡 Press registry: no row covers *Start a deck* or *Clear selection* on the commander page. The PR moves both, so it must cite rows. See item 1.
- 🟡 Clear selection is 10.5px text in a dock under a thumb. The handoff does not say how big its hit area is or where its ring goes. See item 2.
- 🟡 Pressing Clear unmounts the Clear button, so keyboard focus falls to the body. The old bar did the same. See item 3.
- ✅ The press is a link with a centred label. The `aria-hidden` spacer is right. The live announcer stays outside both trees, as today.
- 🟡 The hide refusal toast (`RefusalToast` → `ToastFrame`, fixed at `--tabbar-h + 16px`, `z-[60]`) draws over the dock's press while it shows. No docked page lifts toasts by `--dock-h` today. See item 6.
- ✅ Fan Content notice: the dock publishes `--dock-h` through `useDockClearance`, and the notice pads by it.
- ✅ Locked shell (`--tabbar-h` 88px): the dock follows the variable.
- ✅ Performance: one ResizeObserver and one layout effect, the same as `create-picker.tsx`. No analytics are asked for.

### ⏰ Drift from reality

- ✅ Rendered from current main `4374c0c`, which is this worktree's base.
- ✅ Every file and symbol it names exists: `detail.tsx` (the `sm:hidden` bar at lines 469–486), `synergy-selection.tsx`, `start-precon.tsx`, `create-picker.tsx`, `dock-clearance.ts` and the copy files.
- 🟡 `probe:list-scroll` and `probe:commander-availability` press rows on this page at 390. A fixed dock can sit over the row a probe presses. See item 7.

### 📝 Decision log

- ✅ The calls (S1–S6) are listed as approved, dated, and tied to Hugh's "This LGTM".
- ✅ `proposal.diff` is marked as a sketch with no tests.

## Eng-side clarifications (Yellow only)

- Item 1: Add two press-registry rows and cite them in the PR. *Start a deck* (commander page, phone dock and desktop column) is a Waits navigation (`Link` + `PendingReporter`), like the "Open deck ›" row. *Clear selection* is Instant: it changes client state only, with nothing written and nothing rolled back, like the Show all row. The ordinary + press on a synergy row has no row either. Add it in the same PR if the plan touches it.
- Item 2: Give Clear selection the small-text-button treatment from `focus-rule.md`. The hit area comes from `TOUCH_HIT_INLINE` (a pseudo-element). The ring hugs the words, 2px off, radius 3. The pattern is the Show all link on this page.
- Item 3: After Clear, send keyboard focus to the dock's *Start a deck* press. Ring it only after a keyboard press (F5). The announcer already speaks the new count.
- Item 4: The reserve is the dock's border box, as the diff measures it. Keep the scroll body's 16px bottom padding as the gap above the dock (`create-picker.tsx` adds 12px for the same job). Rewrite the stale comments in `detail.tsx`.
- Item 5: Drop `SynergySelection`'s phone branch (`width === "phone"` sizes) and its test case, or keep `width` with a desktop-only caller. The plan picks one. Do not leave dead sizing.
- Item 6: The refusal toast covers the dock while it shows (a few seconds, and only on a refused hide). Accept this as the other docked pages do, and note it in the PR. Lifting toasts by `--dock-h` is a shell-wide change, not this PR's job.
- Item 7: Run `probe:list-scroll` and `probe:commander-availability` at 390 after the change. If a press lands under the dock, scroll the target clear of it in the probe. Do not drop the dock.
- Item 8: Tests replace the diff's missing ones. Pin these: the dock renders the summary with no picks, the picks line and Clear with picks, and the unowned line only when it applies; the href carries `select`; the spacer height equals the dock's height while the dock is fixed, and is 0 when it is not; `--dock-h` is published. `detail.test.tsx` already finds every *Start a deck* link in both trees, so it keeps passing.

## Decisions inherited

- S1–S6 are approved by Hugh (2026-12-20). Phone only, below `sm`. Fixed on `--tabbar-h`, `z-20`. Ground `--bg` with a `--border` top hairline. Padding 10/16/12. A mono 10.5px `--fg-faint` summary 7px above a full-width 48px `PRIMARY` press with a 10px radius.
- The summary uses existing copy only: `dockSummary(name, identity)` with no picks. With picks, it is `picks(n)` plus *Clear selection · n* on one line. The unowned line in `--warning` is the dock's only second line.
- The press keeps its label, link and `?select=` picks. Desktop is unchanged. What New deck offers is out of scope.
- The old phone bar goes. `SelectableSynergySelection` stays for desktop.
