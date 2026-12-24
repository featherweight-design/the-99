# Where an error shows

Hugh's design ruling, 2026-12-05. A press that did not happen tells the reader **where they are looking**. That means in the modal they pressed in, under the field they typed in, or under the row they pressed. A toast is used only when there is no such place left on screen. Pick the first rule below that fits.

This covers refusals and failures of presses and reads. Success receipts follow the same placement (R6). The press classes (Instant, Design, Waits, Heavy) are in `code-rules.md`. Where that file says "the refusal toast", read it as "the refusal, placed by this file".

## The rules

**W1. Pressed inside a modal, sheet or confirm pane: the error stays in it.**
- A row's error is a line under that row.
- A form's error is the form's banner above its buttons, with Try again when the press can be retried. got-it-confirm's banner is the pattern.
- A docked or inline pane counts as a modal here. That includes a DeleteConfirm in a menu or a row, the discard-draft box, and a sheet at the page's foot.
- Never draw a toast over an open modal. Never close a modal so that a toast can be seen. If the press closed the modal before the answer came back (an Instant press that closes, or the reader closed it), fall through to W3/W4.
- This is walkthrough 8.14 made general.

**W2. Something typed: the words stay and the error is a line right under the field.**
- If the press emptied or closed the field, its words come back into it. An Edit reopens its field.
- A failure that is not about the words (network, server) goes on the form's banner with Try again. It is never a toast.

**W3. On the page, the thing is in its place after the rollback: a line under it.**
- Judge by where the thing is **after** the failure, not by what the press meant to do. A row that was removed, folded under Done, or swapped at the press and is back in its place gets its line under that row.
- A chip, toggle or stepper inside a row that stays reports under the row.
- A press on a whole list (Apply all, sweep, Keep all, Done) reports under the control that was pressed, if that control is still on screen. If it isn't, use W4.
- A failed read inside a surface (a list that didn't load, a sheet's data) stays in that surface with Try again.

**W4. Nothing is left on screen to hold a line: the page's toast, naming the thing.**
- This covers a press that took the thing away for good, a chip or tile with no row, an icon, a menu that closed, a navigation, a copy to the clipboard, a background read, a deep link that no longer resolves, and a modal that has closed.
- Deck pages use DeckRefusalToast in the deck toast stack. Everywhere else uses SocialToast.
- The toast names the thing ("We couldn't remove Sol Ring") and says what to do next. "We couldn't save that" alone is not enough.

## The look

- **R1. One line.** Every line under a row or field uses MutationError (`ui/mutation-error.tsx`, moved from `decks/` in the pre-launch pattern sweep): sans 11/11.5, `--warning` ink, `role="alert"`, no icon, `mt-6`.
- **R2. One banner.** A form-level failure in a modal uses the confirm banner: an amber left rule and ⚠, with title, body and Try again.
- **R3. One ink.** "It didn't happen" is always `--warning`, whether the server refused or the network failed. `--danger` is kept for destructive presses and their confirm wording, not for errors. Auth-form validation (sign-in, sign-up, password reasons) keeps the ink approved in its own handoff.
- **R4. The line clears** on the next press of the same thing. A later press of something else does not clear it. It is not on a timer.
- **R5. Placement belongs to the surface, not the hook.** A hook returns the refusal and the surface that drew the press places it. One hook used on two surfaces can land in two places, for example `useStoreChoice` on Settings rows (W3) and on the first-run chip (W4).
- **R6. Receipts follow the same rules.** A receipt with Undo stays in the modal if it was pressed in one, otherwise it goes on the page's toast. If a toast's own action fails (Undo, Put back), that same toast says so in place.
- **R7. Copy** says what didn't happen and what to do next, for example "We couldn't add that note. Try again." It doesn't blame the reader. It names the card or person when the toast is the only place the error shows.

## Already following it

Use these as patterns:
- **W1:** got-it-confirm and GotItReceipt `placement="modal"` (8.14), DeleteConfirm on note rows, shelves, pods and friends, ConfirmModal, the stand-ins sheet, the trade sheet's presses (`SheetLine` under the box), and a card pressed in a window that would not open (`SheetLine` in the window's `CardMissSlot`, between its body and its foot; `ModalChrome`, `SocialModal`, `Sheet`, the Guided build result and the precon upgrade result draw the slot, and a new window that shows cards draws one too).
- **W2:** NoteField and the spine rename.
- **W3:** decklist row steppers and locks, suggestion lines, cards and tiles, pull-control, quick-add bar, fits rows, and the I got it away refusal under the deck row and the cart line.
- **W4:** builder-shell removal, the token-held and partner-add Undo toasts, the deck-card overflow menu, the Maybeboard ✕ and Add, feed dismiss, and a card pressed on the page that would not open (Try again).

## Doesn't follow it yet

Taken from a read-only sweep of `src/components` at d38567e. Lines are approximate, so re-read the file before changing it. Each fix ships with the next PR that touches that surface. None of these needs a new design except where a toast needs to name the thing (R7) and the copy is missing; send those to Design.

| Surface | Press | Today | Rule |
| --- | --- | --- | --- |
| decks/token-deck-box.tsx:59; deck-tokens-context.tsx:63 | I have one, token press in a sheet | Toast outside the open sheet | W1 |
| decks/deck-maybe-context.tsx:61,67 | Maybe presses from card details or search cell | Toast over the modal or field | W1 / W3 |
| wishlist/card-wishlist.tsx:76,170 | Wishlist box in card details | Toast over the modal | W1 |
| decks/precons/upgrade/deck-upgrade.tsx:104,108 | Apply in the upgrade dialog | Toast | W1 (its other refusals are already in the modal) |
| decks/got-it-receipt.tsx:423 | Undo on a receipt shown in the modal | Deck toast | W1 |
| rule-zero/table-live.tsx:187 | Close table confirm | Confirm closes to show a toast | W1 |
| social/trade-sheet.tsx (`failed`) | Trade sheet open read | Toast in ModalChrome | W1 |
| home/answer-sheet.tsx:144 | Clear request | Toast over the sheet | W1 |
| social/friend-head.tsx:50; friends-view.tsx:384 | Remove friend confirm | Toast over the open confirm | W1 |
| social/friend-link-sheet.tsx:112 (friends-view.tsx `toast`, use-add-friend.tsx) | Link reset in the friend-link sheet | Toast over the sheet | W1 |
| social/pods-pane.tsx:120,131,141,144 | Leave or delete pod confirm, Add friends modal | Toast | W1 |
| feedback/check-in-form.tsx:102; report-body.tsx:84 | Send | Toast | W1 banner |
| home/whats-new.tsx:166 (`only`) | Clear in the Show all sheet | Toast | W1 |
| social/friends-view.tsx:349; settings/account-section.tsx:96; pods-pane.tsx:115,118,189,194 | Typed names (rename, create) | Toast, typed name reverted | W2 |
| decks/quick-add-failed-toast.tsx (quick-add-bar.tsx:627) | Quick-add | Toast | W2 |
| feedback/report-page.tsx | /report form | Toast | W2 + banner |
| social/waiting-on-you.tsx:135,167; spare-answer.tsx:93 | Accept, Decline, Yes, No | Toast, row back in place | W3 |
| home/lead-story.tsx:98 | Yes, No on the lead | Toast, back in place | W3 |
| social/your-requests.tsx:154 (✕ close); trade-rows.tsx:130,133 | Close, row marks | Toast | W3 |
| social/feed-share.tsx:27; friend-share-box.tsx:56; friend-share-empty.tsx:116,119; friend-landing.tsx:171,197,201 | Share, Ask, Accept, Decline | Toast, row stays | W3 |
| social/friends-view.tsx:438; pods-pane.tsx:159,164 | Revoke (restored), pod share | Toast | W3 |
| settings: friend-decks-section.tsx:50; news-section.tsx:189,194,302,307; wishlist-section.tsx:64; spares-section.tsx:71,76; account-section.tsx:152; stores/use-store-choice.ts:38 | Setting rows and switches | Toast, rolled back in place | W3 |
| decks/token-row.tsx:124; rule-zero/table-live.tsx:128,153; commanders/hide-commander.tsx:94; admin/show-button.tsx; wishlist/wishlist-search.tsx:157,183 | Row presses | Toast, row stays | W3 |
| decks/suggested-changes-run.tsx:707 | Pick in the add or cut column | One line under both columns | W3 under the row |
| decks/provenance-line.tsx:198 | Undo on one ledger line | Line under the whole ledger | W3 under that line |
| decks/auto-tag.tsx:88 | auto / keep chip | Line inside the chip's span | W3 under the row |
| decks/tuning-panel.tsx:1479 | Limits chips and toggles | One line under the limits box | W3 under the box is acceptable (it is the pressed control's container); keep it |
| decks/decklist.tsx:969,1282 | Sweep, keep all, undo from the auto banner | Grey line at the top of the list | W3 under the banner if it stays, else W4; R3 ink |

Look fixes (R1/R3): the copies of the delete pane's old line (shelf-menu, spine-mobile, precon-link-dialogs, start-precon; partner-add-confirm and change-commander-sheet moved 2026-12-19), spine-desktop.tsx:669, guided-run-view.tsx:139,229, whats-new 12.5px lines, stand-in-limit.tsx:191, decklist.tsx:969, and copy-editor/tray.tsx:97 all move to MutationError or the confirm banner. The errors in revert-confirm.tsx:301, history-list, signature-picker, synopsis-overview and rule-zero change-deck are drawn in body ink and need the warning ink.

Done in the deck/play/friends cohesion round (2026-12-19), play and friends: the signature picker's refused save is a line under the press in the picker (W1; Home's and the friends page's toasts are gone) and its failed search or printings read is the line with Try again; the Add a friend sheet's QR, email and create refusals are a line under the press that failed (`social/sheet-line.tsx`, W1; the email field's Not an email is W2 without the red border); /join's failures are the line and Try again under its press (W2); the Games tab's failed Show more and filter read are lines where they happened (W3).

Done in the deck/play/friends cohesion round (2026-12-19): a refused hide or unhide on For you, Discover and Hidden is a line under the row with Try again (`commanders/refusal-line.tsx`, W3, one line per row until its own next press; a row the search, filter or order took off screen before the answer has no line to hold, so the page's toast names it, W4); the commander Undo line is MutationError; the card sheet's refused deck printing save and wishlist printing pick are lines in the sheet (W1; a pick refused after the printings panel closed is said in the sheet's live region). The commander page's own Hide toggle (`hide-commander.tsx`) still toasts.

Done in the pre-launch pattern sweep (2026-12-19): collection `confirm-modal`, `short-deck-chooser` and `short-deck-warning` lines are MutationError; the `replace-flow` prepare banner takes the amber rule; admin error lines (`ERROR` in account-page, invites-section (and gift-form, which imports it), group-editor, and the role="alert" lines in override-controls, launch-email-card, email-preview-card, flyer-launch-date, flyer-launch-csv, flyer-new-form, flyer-revoke-modal, invite-tree, group-delete, setting-dialog) are `--warning` ink. Kill and destructive inks in admin stay `--danger`. A follow-up moved more failure lines from `--danger` to `--warning`: `home/whats-new.tsx` (both refusal lines), `decks/arrange-decks.tsx` `copy.failed`, `home/feed-offer.tsx` `feedCopy.news.failed`, `decks/guided/guided-run-line.tsx` (refused and failed run lines), `decks/precons/upgrade/wait-view.tsx` `copy.failed.line`.

W4 copy (R7): most SocialToast refusals say "We couldn't save that…" without naming the thing. Design owes those strings.
