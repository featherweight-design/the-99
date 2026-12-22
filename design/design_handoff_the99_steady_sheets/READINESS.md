# Readiness Review: Steady modals and sheets

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-21
**Related ticket(s):** none named in the handoff
**Plan PR target:** TBD

## Summary

The rule is clear, approved and buildable with CSS and the shells that exist. Every file in the README's two tables
exists, and `proposal.diff` applies cleanly to this branch. Nothing needs a new drawing. The audit does miss or misfile
four surfaces that resize while open (C1 to C4), and S5 is not met by a height change alone on some sheets (C6, C7).
The rule settles each one, so they are plan decisions. This was a code read: nothing was rendered or measured.

Paths below are under `src/components/`.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ Boundary and non-goals are stated: popovers and button menus out; no copy, data or press changes.
- 🟡 The audit is not complete: C1 to C4.

### 🎭 State coverage
- ✅ The guided sheet is drawn before and after on three states. The README covers its phone height, which already holds.
- 🟡 The other sheets are listed, not drawn. S1 to S5 settle their height; their button position needs C6 and C7.
- 🟡 "Both" is wrong for two rows (C5), and Trade's read-only state is unstated (C8).

### 🔌 Data contract
- ✅ No schema, action or payload change. Every state named is existing client state.

### 🧱 Codebase fit
- ✅ Precedents exist: `ModalChrome` `stand` and `fitMin` (`decks/receipt-modal.tsx:334-341`), `SocialModal` `steady`
  (`social/social-modal.tsx:112`), `Sheet` `height` (`ui/sheet.tsx:144`).
- 🟡 None of them gives 760 or 640 on desktop in `ModalChrome`, and `fitMin` is phone only (C9, C10).
- ✅ The proposed classes meet the cap check in `ui/modal-shells.test.ts`: it accepts an `h-` value holding `dvh`.

### ♿ Cross-cutting
- ✅ Focus, scroll lock and drag stay in the shells and are not touched.
- 🟡 Keyboard: `Sheet`, `SocialModal`, `FilterPanel` and the precon link shell follow the visible window.
  `ModalChrome`, I got it and Export guides do not. S2 accepts that; keep `--vv-h` in every class that has it now.
- 🟡 No regression check is named (C12).

### ⏰ Drift from reality
- ✅ The three guided windows still carry `md:h-auto md:max-h-[88dvh]`, as the diff expects.
- 🟡 The phone theme picker is already held (C4).

### 📝 Decision log
- ✅ Approval and the phone question are dated. The 2026-10-27 stand-ins ruling (85dvh) is kept as "already steady".

## Eng-side clarifications (Yellow only)

- **C1 · Report a problem is misfiled as "fits its content".** Its form becomes a short sent message
  (`feedback/report-body.tsx:129`) in a `fit` sheet (`feedback/report-form.tsx:40`). Same case as Check-in: use S4.
- **C2 · The deck menu sheet is misfiled as "fits its content".** On the phone its rows swap for Rename, Move to,
  Delete and Share (`decks/deck-menu-sheet.tsx:135`, modes at `decks/deck-card-overflow.tsx:263`). Use S4: hold at
  least the height it opened at. Its measured cap stays. The card and
  collection menus share this sheet, so fix it there.
- **C3 · The pass sheet is missing from the audit.** Removing a card drops its row (`decks/pass-sheet.tsx:85`), so the
  desktop box shrinks. The other-drafts form (`:163`) and Role cards (`decks/role-cards-sheet.tsx:73`, filed as "fits")
  draw the same live rows. Use S4 on desktop: keep the opened height. The phone already holds.
- **C4 · "Phone pickers with a search" needs exact targets.**
  - `decks/games-filter-controls.tsx` holds two sheets: the deck picker (`:219`) and Filter games (`:478`), whose
    Played against list also searches (`:512`). Hold both.
  - `ui/filter-panel.tsx:1230` also serves panels with no search (`searchable = false`, `:146`). Hold only when
    `searchable`; the rest fit (S3).
  - The phone theme list is `SetListSheet`, already 86dvh (`ui/set-list-sheet.tsx:184`). No change.
- **C5 · Two "Both" rows apply at one width.** Jump to a month is a popover from `md`
  (`announcements/archive-view.tsx:285`), so only its phone sheet changes. Change deck's phone sheet opens after its
  list has loaded and has no search (`rule-zero/change-deck.tsx:79`), so it never resizes: hold the desktop modal
  (`:142`); holding the phone too is harmless and matches the table.
- **C6 · Buttons inside the scrolling body.** Change commander's confirm pins its buttons down on the phone but resets
  that on desktop (`mt-auto ... md:mt-0`, `decks/change-commander-sheet.tsx:874`), which leaves the spare room under
  them. Drop the desktop reset. Check the S4 forms whose buttons are also in the body: Check-in, Report, Delete account
  and Add a friend.
- **C7 · Inner lists with their own cap.** At a held height these leave a gap under a short scroller: the precon picker
  (`decks/precons/precon-link-dialogs.tsx:321`, 340px), Choose the last N (`decks/top-off-frame.tsx:381`, 480px) and
  Change commander's grid (`decks/change-commander-sheet.tsx:531`, 382px). In the first two, let the list fill the held
  body. `TopOffFrame` also draws without a sheet, so lift its cap only in the sheet. Judge the grid when measured.
- **C8 · Trade.** `stand` and `fit` flip with composing (`social/trade-sheet.tsx:251`), so Counter on an open trade
  also grows the sheet. Decision: `stand` always and `fit` never, covering loading, reading, composing and sent.
- **C9 · One held-height prop on `ModalChrome`.** Add 760 and 640 as whole literal Tailwind classes, passed through
  `SheetFrame` (`decks/pass-sheet.tsx:193`). Held sheets drop `fit`, which returns the phone to 52px. Three cases:
  - Over a card (Find a deck for it, `cards/fits-picker.tsx:188`): the smallest of 640px, 85dvh and the existing
    over-a-card cap.
  - `cap capEdge` (Choose the last N, `decks/top-off-frame.tsx:580`; Confirm a traded trade,
    `social/trade-confirm.tsx:160`): replace it, so the phone moves from 48px to 52px below the top.
  - The signature picker (`social/signature-picker.tsx:228`): swap `tall` for the existing `steady`, exactly
    `min(640px,80dvh)`. Its phone height already holds.
- **C10 · How S4 finds the tallest state.** `fitMin` is a fixed phone minimum, not a measurement
  (`decks/receipt-modal.tsx:334`). Extend it to desktop, and give `SocialModal` and the two hand-built dialogs the same
  minimum. Use a measured constant where the states are fixed. Where they depend on data (Where this copy goes, You
  have this, C2, C3), hold the largest height reached since opening. Notices keeps the literal 360px the board names,
  so a long list can still shrink to 360 after Re-analyze; that is the approved behaviour.
- **C11 · Shared shells must not leak.** The precon link `Shell` also draws the two confirms
  (`decks/precons/precon-link-dialogs.tsx:87`), and `Sheet`'s default panel (`ui/sheet.tsx:60`) serves fit-content
  sheets. Make holding opt-in on each. The cart drawer passes its own box (`decks/cart/cart-filter-sheet.tsx:93`).
- **C12 · Tests and docs.** `decks/combos-close-sheet.test.tsx:206-253` asserts the fit cap and the 760 width; both
  change. `ui/modal-shells.test.ts:48` checks caps only and does not list the guided windows: add them, plus a check
  that each held sheet has a height and not only a maximum. Each PR measures its sheets across their states at both
  widths, as the README promises. Record S1 to S5 in `docs/agents/` with an `AGENTS.md` line so new sheets follow it.

A single error or note line appearing (for example Start a precon) does not move a sheet from S3 to S4.

## Decisions inherited

- S1 to S5, approved by Hugh on 2026-12-21, for desktop and phone.
- Held heights: 760 at 700 wide and up, 640 below, never over 85dvh; phone 52px below the top.
- The guided windows keep 24px on the phone. Sheets that already hold keep their own height.
- Combos you're close to stays 900 wide on one combo, replacing the earlier 760 drawing.
- Notices keeps 360px, now on desktop too. No copy, data or press changes.

## Resolved by engineering (2026-12-21)
- C1 and C3 join the S4 list: Report a problem, the pass sheet and Role cards.
- C2 stays as approved: the board lists menus under "fit their content", so the deck menu sheet is unchanged.
- C5: Jump to a month and Change deck hold in the form that changes (the modal); Change deck's phone sheet keeps its fit.
- C4 and C6 to C12 are taken as written.

## Round 2, the minimum height (2026-12-22)

**Verdict:** 🟢 Green. Layout only: no data, copy or press changes, and every file named exists. Each shell takes the minimum
as its default, so a sheet added later has it without asking. Settled by engineering:

- The minimum is a floor under the sheet's own maximum, never over it (`min(360px, <its maximum>)`).
- "Small question" on desktop is opt-out: the sheet names itself small, and a guard test lists those that do.
- `ModalChrome`'s body stretches its only child, so a sheet whose child is one row must not stretch that row.
