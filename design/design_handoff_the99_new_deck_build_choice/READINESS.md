# Readiness Review — New deck build options (R1)

**Verdict:** 🟡 Yellow (eng-side clarifications C1–C10, no Design round)
**Audited:** 2026-12-20 (cold read, subagent)
**Related ticket(s):** Hugh's request of 2026-12-20, approved as drawn the same day; follows PR #4003 (a commander pick keeps the search)
**Plan PR target:** none; the build PR records the clarifications as decisions

## Summary

Buildable on today's code with no backend work, following the README's calls (N1–N8), not `scratch-gen/proposal.diff`,
which only renders the frames (it would send `build: "guided"` with no picks, which `createDeck` refuses). Everything
needed exists: `BuildChoice`, `GuidedSheet`, `ui/sheet` `Sheet`/`SheetHeader`, `createDeck(…, partnerOracleId, answers,
build, guided)`, `guidedBuildCopy.press`, and `guidedOfferAction(commanderOracleId, partnerOracleId)` in
`src/app/decks/guided-actions.ts` (same `preconUpgradeEnabled` gate, calls `loadGuidedOffer`, no client caller yet).

## Per-dimension findings

### 🗺️ Scope clarity
- [✅] Only the picker door of `/decks/new` (create mode) changes; import mode (`import-entry.tsx`), the pre-filled door and the guided sheet are unchanged. `/about` no longer renders `CreatePicker` (its `initialSelectedId` comment is stale, harmless).
- [✅] Q1/Q2 settled as L3.
- [🟡] Build from the calls, not the diff (C1).

### 🎭 State coverage
- [✅] Drawn at 1300 and 390: today, Free (default), Guided, Just the commander, phone sheet on Free and Guided. Guided dimmed/absent are `BuildChoice`'s own drawn rules. Signed-out unreachable (`requireUserId`).
- [🟡] Guided row while its offer loads is not drawn and `GuidedChoice.state` cannot express it (C2).
- [🟡] Error inside the phone sheet described (W1), not drawn (C4).
- [🟡] Partner + Guided described in words (C7). Desktop only drawn at 1300×900 (C3).

### 🔌 Data contract
- [✅] `createDeck` takes the kind and `GuidedPicks`; partner rides every kind (`lib/guided/inputs.ts` reads `decks.partnerOracleId`).
- [✅] Per-pick read needs no new endpoint (`guidedOfferAction`). `loadGuidedOffer(userId, [], env)` returns `[]` strategies and only reads the allowance.
- [🟡] The load-time offer must not be drawn through `guidedChoice` (empty strategies read `none`); `guidedOfferAction` throws rather than returning null (C5).
- [✅] `/decks/new` already sets `maxDuration = 300`.

### 🧱 Codebase fit
- [✅] Reuses existing components, copy and tokens; no new token, colour or font.
- [🟡] `BuildChoice` hard-codes ids and `name="build-kind"`; sidebar + sheet would mount two (C6).
- [🟡] `closeLabel="Close"` needs a copy constant (copy-review).
- [🟡] New error lines use `MutationError` (C4).
- [✅] N7 downgrade: pass `BuildChoice` the effective build, as `CreatePreFilled` does (C9).

### ♿ Cross-cutting
- [✅] Accessible parts reused (labelled radiogroup, `Sheet` inert/dismiss, `GuidedSheet` dialog a11y).
- [🟡] Hold the sheet's ✕ as well as the scrim while pending.
- [🟡] Sheet across the 768px breakpoint would inert the desktop page behind a hidden panel (C8).
- [✅] Presses: Create deck row 78 (Waits), Guided build (Heavy), row choice and sheet open local (Instant); the build PR updates row 78 for the dock's new meaning.
- [✅] Analytics per N8; one extra read per pick, never blocking.

### ⏰ Drift from reality
- [✅] Frames from main 4374c0cf; main is d797781c (#4003), which does not touch the Selected box, dock or create path; `proposal.diff` still applies.
- [✅] Every named file, component, action and copy key exists as named.

### 📝 Decision log
- [✅] Locked (L1–L3) kept apart from calls (N1–N8) and Not drawn.
- [🟡] N1 says `BuildChoice` unchanged; C2 and C6 are the permitted extensions.

## Gaps requiring a Design round-trip (Orange/Red only)

None.

## Eng-side clarifications (Yellow only)

- **C1 · Build from the calls.** `page.tsx` passes the load-time offer (C5); the picker reads `guidedOfferAction(selected, partnerId)` on each pick and partner change, dropping stale replies; Guided opens `GuidedSheet` with `carry = carryIn(null, strategies)`, `extraKept = []`, `keeps = []`, `searchCards = searchTagCards("guided", …)`, and its confirm calls `createDeck(id, name, [], partnerId, null, "guided", picks)`; the phone build sheet closes when the guided sheet opens; a failed guided create closes the guided sheet and shows the error where the picker draws it; `handleCreate` never sends `"guided"`.
- **C2 · Busy Guided row.** Add a reading state (`GuidedChoice.state: "reading"`): full opacity, rest look, busy edge, `aria-busy` + `aria-disabled` (never native `disabled`), click guard, no reason line (K1). Effective build stays Free until `ready`. The pre-filled screen never passes it.
- **C3 · Desktop sidebar height.** Cap the sticky Selected box to the viewport with its own scroll so the button is always reachable; verify at 1300×768 with a partner and a short-credits reason.
- **C4 · Error in the phone sheet.** A refused create pressed from the sheet draws a `MutationError` line in the sheet, under the rows and above the button (W1).
- **C5 · Load-time offer.** `requestFlags(userId).then(env => preconUpgradeEnabled(env) ? loadGuidedOffer(userId, [], env) : null).catch(() => null)`. Only an on/off signal; null = no Guided row and no per-pick read. A per-pick read that throws or returns null drops the Guided row for that pick and the effective build falls back to Free.
- **C6 · One radio group per name.** Give `BuildChoice` per-instance ids and `name` via `useId`.
- **C7 · Partner in the Guided flow.** Sheet title = trimmed deck name; `GuidedSheet.commanderName` = the primary's short name; a partner change re-reads the offer for the pair.
- **C8 · Sheet across the breakpoint.** Close the build sheet when the viewport reaches 768px (`matchMedia`).
- **C9 · Analytics and the downgrade.** `BuildChoice` and `handleCreate` take the effective build; `deck_created` source `free` / `scratch` / `guided`, `captureClientError` tags to match.
- **C10 · Tests.** `create-deck-redirect.test.tsx` and `create-picker.test.tsx` press the first Create deck button; update them (the dock now opens the sheet) and add tests for the busy row, the stale-reply drop, the Guided→Free downgrade, the in-sheet error and the guided confirm call shape. CI runs them.

## Decisions inherited

- L1–L3 (Hugh), N1–N8 as written in README.md; import mode, the pre-filled door and the guided sheet unchanged.
- The build cites press registry row 78 (Waits) and Guided build (Heavy), error placement W1, pending pattern K1, and passes design-review before `gh pr create`.
