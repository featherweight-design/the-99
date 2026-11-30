# Readiness Review — Discovery r5: setup rows above step 1

**Verdict:** 🟡 Yellow
**Audited:** 2026-11-29 (cold read against origin/main 23f177c; the handoff measured d39b9d1)
**Related ticket(s):** r4 (shipped baseline, `r4/READINESS-r4.md`)
**Plan PR target:** TBD

## Summary

All four commissioned calls are drawn and answered (D1 to D9, boards at 1300, 390, 375). Nothing needs a Design round. The gaps are states and breakpoints the nearest drawn pattern settles, so the plan PR records each as a decision. The handoff widens the ask from two rows to three (news joins, per Hugh's locked list).

## The four calls

1. Row order: answered. Signature, store, news, then step 1. Friends and Install stay under step 3 (D1, D2).
2. Full rows or compact group: answered. A compact group, 320 tall at 390 versus 379 loose; side by side from `xl` (D3, D4).
3. Step 1 frames: answered. 1300 × 900 (cutout 14, card foot 617, no-scroll reference 897 past 886), 1280 × 800, 390 × 844 and 375 × 667 (D5 to D7, `step-geometry.md`).
4. Reachability after import: answered. No new home; account menu and Friends for the signature, Settings Store, Settings Notifications (D8). Verified in code: the account menu opens `SignaturePicker`, and Settings has the Notifications and Store sections.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ Scope, build list and acceptance probe are stated; Friends, Install and the phone tour are explicit non-goals.
- 🟡 The brief named two rows and r5 moves three. Hugh's locked ask lists news, so this is intended; the plan should say so.

### 🎭 State coverage
- ✅ Phone (390, 375) and desktop (1300) are drawn, with the tour at each.
- 🟡 The signature done state inside the group is described, not drawn. Follow `SignatureRow`'s done branch with the group's hairline.
- 🟡 Two-row group (store switch off, or no signature row because the friends read failed) is described, not drawn. Reuse the drawn columns, with no empty slot.
- 🟡 768 to 1279 (stacked, tall group) has no tour frame. D5 says one rule at every width and the one-viewport foot room covers it; the probe should add 768 × 1024.
- 🟡 With About's line or the welcome strip above, the scroll moves but the frame holds (stated in r4). Acceptable.

### 🔌 Data contract
- 🟡 D9 says the row "stays until a card is chosen". `faceAskPlaces` returns `row: false` once `done` (picked or skipped). A reader who skipped before r5 never sees the row, and the group holds two rows. The plan decides: keep `faceAskPlaces` as is. Skip is gone, so no new reader reaches `done` without a pick.
- ✅ `FirstRunStoreRow`, `FirstRunNewsRow` and `SignatureRow` all exist as named. No schema change.

### 🧱 Codebase fit
- ✅ `--surface-rail`, `--border-strong` and `--border` exist in `globals.css`; the radii match the shipped rows.
- 🟡 `refreshCopy.firstRun.setupKicker` is a new string, so it goes through `/copy-review`.
- 🟡 Today the Install row renders before the signature row. After the move it follows step 3, as D2 states.
- 🟡 Today's `first-run-tour.tsx` gates the step-one scroll on `!desktop`; r5 drops it (named in Build). The page foot padding while the tour runs at md+ is new code, and the plan must say when it is removed.

### ♿ Cross-cutting
- ✅ A labelled `section`; focus order signature, store, news, step 1.
- 🟡 Dropping the Skip's 44px target loses nothing; the row press stays at 56 or more.

### ⏰ Drift from reality
- 🟡 Measured on d39b9d1; main is now 23f177c. The component names match, but re-measure at the probe.
- ✅ Branch `home-setup-rows-first` is named as reference only.

### 📝 Decision log
- ✅ D1 to D9 are recorded and locked (approved 2026-11-30).

## Gaps requiring a Design round-trip

None.

## Eng-side clarifications

- Signature done state in the group: follow the `SignatureRow` done branch (face and the ✓), hairline-divided.
- Two-row group: the grid drops the empty column and keeps the store row wide.
- 768 to 1279: stacked as the phone; add 768 × 1024 to the probe.
- Previously skipped readers: no signature row, a two-row group (per `faceAskPlaces`).
- Foot room: applied while the tour is open at md+, removed on end; the plan names the owner.
- Re-measure the geometry on current main before pinning probe numbers.

## Decisions inherited

D1 to D9 stand as written. Row order signature, store, news; Friends and Install stay under step 3; no Skip on the signature row; the tour scrolls step 1 to 22 at every width; nothing from `design/` is imported.
