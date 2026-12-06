# Handoff: deck-note Mark done, Reopen and Delete · the foil split in Edit copies

2026-12-05 · approved by Hugh at R4 (6:17 PM MT). Two unfinished items from the optimistic-press tenet: the note presses had no drawn refusal or rollback place, and Edit copies had no drawn foil split.

Canvas: https://claude.ai/artifact/KCMQt8NJUH6dbuatDbc2gi (boards `Main`, `Notes-Phone`, `Notes-Desktop`, `Edit-Phone`, `Edit-Desktop`). The repo copies here load their frames from `art/` (open them with `support.js` beside them). Every frame is the app's own `DeckNotesPanel` or `EditCopiesSheet`, built from `scratch-gen/proposal.diff` on main 2541aa9 (Amonkhet theme), at 390 and at 1300. Anticipated states were captured with the server action's reply held. Refusals were captured with the reply forced to `{ ok: false }`, as the probe does.

Rules this follows: `docs/agents/code-rules.md` (press classes, #3760), `docs/agents/error-placement.md` (W1–W4, R1–R7, #3761), and the pending-presses handoff (#3762) for the copy form.

## Deck notes: Mark done, Reopen, Delete (N1–N7)

These presses are **Instant**. The success state is knowable from the note already on screen, refusals are rare (a network failure or a race), and now there's a drawn rollback place. The press registry row moves from *Design (pending)* to *Instant*.

| # | Call |
|---|---|
| N1 | **Mark done at the press.** The box fills and the text fades in place (D3's 600ms beat), then the row folds under Done and `Done (N)` steps up. Nothing waits on the server, and the box stays pressable throughout: pressing it again during the beat cancels the move. |
| N2 | **Reopen at the press.** In an open Done, unselecting a row moves it back to the open list at once, in its creation-date place. Done's count steps down. |
| N3 | **A refusal puts the row back, and the error goes where the row ends up** (error-placement W3/W4). The row returns to the list it came from, in its place, and the count steps back. If the row is on screen (the open list, or Done while it's open), the shared `MutationError` line goes under it (W3). If it's back inside a Done the reader has closed, nothing on screen can hold a line, so `DeckRefusalToast` shows in the deck toast stack, with the same title and the note quoted as its detail (W4, R7: it names the note). Done never opens itself. The line clears on that row's next press (R4). |
| N4 | **Delete asks in the app's floating delete pane.** That's `DeleteConfirm` in the anchored panel (`useAnchoredPanel`, `ANCHORED_PANEL_CLASS`, `DELETE_CONFIRM_WIDTH` 224), which the deck's delete and a logged game's × already use. It hangs from the × on desktop and from the ⋯ on a phone: picking Delete in the row's phone menu closes the menu and opens the pane there. It flips above when there's no room below. *Delete this note?* / *Keep it · Delete* are unchanged. Pressing Delete closes the pane and the row leaves at once. There's no *Deleting…*. |
| N5 | **A refused delete brings the row back** in its place, with the line under it (W3). The pane closed at the press, so W1 no longer applies, and it stays closed. |
| N6 | **No press waits behind another.** Every press draws at once. The writes still go through the panel's one `enqueue`, as shipped, so the answers come back in order. When the server answers, its view replaces the anticipated one. |
| N7 | **Live region and focus** (no frame). The shipped *Marked done.* / *Back on the list.* / *Note deleted.* are announced at the press. When a row leaves the list it's in, focus moves to the next row's box, then the previous one, then the Done toggle. |

## Edit copies: the foil split (S1–S7)

| # | Call |
|---|---|
| S1 | **Foil ▾ in Edit copies.** The finish addendum's F3 dropdown (`design_handoff_the99_card_scan/addendum-finish`) now also appears in edit mode: on a line of ×2 or more, the unlit Foil chip is *◆ Foil ▾*. It opens a popover on desktop and a sheet titled *How many are foil?* on a phone, with bare counts from 1 to N. A ×1 line keeps the toggle, and a lit chip still turns the whole line off. |
| S2 | **The split line sits directly under its source.** It's the same printing, with the glint and its own stepper. Its note is the shipped moved-from note, *was RIX · #130 · nonfoil · your 1 copy goes with it*, and the source line keeps the shipped delta, *−1*. There's no new copy. |
| S3 | **Condition and origins go with the copies.** The split copies keep the source line's condition (not drawn, as today) and take their share of its origins. That way the note and Save count them as moved copies, not as removed and added ones. |
| S4 | **Into a foil line already there.** When the player already holds that printing in foil, the copies join that line instead, with the shipped pulse and fold notice. Its note then names where they came from. |
| S5 | **Back with the same chip.** Pressing the lit Foil on the split line rejoins the source line (the shipped fold), and the sheet reads as unchanged again, with Save off. There's no Undo row. |
| S6 | **One Save.** As today: one ledger entry, and *+1 · −1*. The card's total doesn't drop, so there's no deck-short question, and the save closes the sheet at once, as shipped. |
| S7 | **The foot: buttons side by side, the change above them.** *Remove from collection* and *Save* share one row at every width, both 46 tall on a phone and 40 on desktop. What the save will do (*+1 · −1*, or a sentence like the last-copy line) moves out of that row onto its own band right above the foot: mono and right-aligned for the diff, left-aligned for a sentence. The band shows only when there's something to say. |

States per frame are in `STATES.md`, and the strings are in `copy strings.ts`.

## For engineering

- **E1 Notes panel.** Add an `anticipated` map keyed by note id (`to: done | open | gone`, `at`, `beat`), derived during render and applied only while the server view still shows the state the press started from (the `deck-maybe-context.tsx` pattern). A refusal forgets the entry and places the error: a `rowRefusal` for the row when it's on screen, otherwise the `DeckRefusalToast` (whether the row is visible is judged after the rollback, from `doneOpen`). `NoteRow` takes `onToggle`, `onDelete` and `refusal`, and loses `disabled={busy}` on the box.
- **E2 Delete pane.** `note-row.tsx` hangs `DeleteConfirm` from `useAnchoredPanel`, as `game-history-row.tsx` does. The trigger is the × from `md` and the ⋯ below it. The in-row pane, its `reveal` scroll and the `Deleting…` pending state go.
- **E3 Copy.** `deckNotesCopy.row.doneRefused`, `row.reopenRefused` and `confirm.refused` change wording (see the copy file), and `row.refusedDetail(text)` is new. These go through /copy-review.
- **E4 Edit copies.** `editSetFinish(lines, id, finish, count?)` passes `count` to `setFinish`. On a split it moves the copies' share of `origins` (from the last origin back) and the source's `condition` onto the new or joined line. `EditCopiesSheet` passes `finishCounts`. The foot's status `<span>` becomes a band above `SHEET_FOOT_CLASS`, and the foot no longer wraps.
- **E5 Rebase.** `proposal.diff` was drawn on 2541aa9. Since then, #3763 changed `note-field.tsx`, `deck-notes-panel.tsx` and `note-row.tsx` for Add and Edit (Waits). Rebase the proposal onto that work: it's scratch for the frames, not reviewed code, and it carries no tests.
- **E6 Probe.** One per press, at 390 and 1300: hold the reply 2 s and assert the anticipated state within a frame. Force a refusal and assert the rollback, plus the line under the row (Done open), or the toast (Done closed). It must fail with the fix reverted.

## Settled at approval

- **Q1** The fold notice (*… was already on the list · now ×2*) shows in Edit copies on a join or a rejoin, as shipped in Add. Kept as drawn.
- **Q2** The toast's quoted note is cut at a word to 32 characters at both widths. Kept as drawn.
