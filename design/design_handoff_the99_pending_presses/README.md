# Pending states for slow presses

Approved by Hugh at R3, 2026-12-05. Canvas: https://claude.ai/artifact/NGqdNzATXueeVn8tBSCHoP. The boards in this folder are Main, Ask, Offer, Notes and IGotIt, drawn at phone 390 and desktop 1300. Open any `.dc.html` from disk.

Every frame is rendered from main's own components with `scratch-gen/proposal.diff` applied (base 4f3fe47). The fixtures only set the data.

## Scope

These presses are **Waits** in `docs/agents/press-registry.md` (#3760). The result needs the server: Ask's withdraw handle is a server id, a note needs its id, time and tags, and I got it needs its receipt. So only the result waits. The press itself answers within one frame.

| | Press | Surface |
| --- | --- | --- |
| A | Ask, Ask instead, Ask again a friend's spare | `social/friend-spares.tsx` (RequestSection, RowEnd); the all-decks cart uses the same RowEnd |
| B | Offer a spare | `social/friend-wishlist-have.tsx` (HaveSheet) |
| C | Add a note | `decks/notes/deck-notes-panel.tsx` through `note-field.tsx` |
| D | Edit a note | `decks/notes/note-row.tsx` through `note-field.tsx` |
| E | I got it (Add N copies) | `decks/got-it-confirm.tsx`, from `got-it.tsx` and `cart-got-it.tsx` |

The sibling round draws note Mark done, Reopen and Delete. Trades and heavy presses (Start this deck) are out of scope.

## The pattern (P1–P5)

- **P1 At the press.** The pressed button draws `BusyEdge` (`ui/pending-mark.tsx`), the app's one loader for a waiting control (Hugh, 2026-11-30). The button carries `BUSY_HOST` and keeps its label, so it doesn't change width. Nothing else on the surface changes.
- **P2 Still live.** Nothing dims and nothing else disables:
  - Typed words stay editable. A note field clears on the answer only if the reader didn't change it while waiting.
  - Cancel stays live.
  - Other rows stay pressable. An Ask on another row while one is out draws its own edge and is sent after the first answers, one lane per card, so it never needs the first one's id.
  - A second press of the waiting button does nothing. It carries `aria-busy` and is not `disabled`.
- **P3 The answer.** The finished state draws and focus moves to it, as shipped: Requested, Offered, the new note at the top of Open, the saved words, or the I got it receipt in its modal (8.14).
- **P4 Refused.** The edge stops and nothing has moved. The error shows where `docs/agents/error-placement.md` puts it (see below).
- **P5 Never.** Label swaps (Sending…, Adding…, Saving…), opacity, a disabled look, a spinner, or a temporary row.

## States per press

| Press | At the press | The answer | Refused (rule) |
| --- | --- | --- | --- |
| A Ask | Edge on the pressed Ask; other rows live | Requested + 14 days left. Requested, Ask and Ask instead share one centre line: the row end is a 100px column, `justify-center`. Focus goes to Requested. | Ask stays. `MutationError` with `spareCopy.request.failed` under that friend's row (W1, in the sheet). It replaces the SocialToast. |
| B Offer | Edge on Offer | Offered, drawn like Requested: an accent dot and accent-text ink, with no second spare glyph. It sits in the same 100px column. Accepted gets the ✓, as on the Ask sheet. The tile glyph keeps its mark. | Offer stays. `MutationError` under the row (W1). It replaces the toast. |
| C Add | Edge on Add; the words stay in the field | The note at the top of Open, dated today. The field clears and keeps focus. | The words are still in the field. A line right under the field, above Add on phones (W2): `add.refused`. |
| D Edit | Edge on Save; the field stays open; Cancel live | The field closes and the row shows its new words. | The field is still open. A line right under it, above Cancel and Save (W2): `edit.refused`. |
| E I got it | Edge on Add N copies. The form stays at full ink, holding its choices; Cancel, Esc and the backdrop stay live. | The modal turns into GotItReceipt `placement="modal"` (8.14), with the where-it-went line when an older deck took it. | Failed and stale banners both sit **right above the buttons**, one place for the form's answer (W1). The stale banner moves there from the top of the form. If the modal closed before the answer, the deck toast shows it (W4). |

## Proposal diff (what the build changes)

- `friend-spares.tsx`
  - `busy` becomes a set, so other rows are no longer `locked` and the Trade press is no longer disabled.
  - RowEnd's Ask gets `BUSY_HOST` and `<BusyEdge busy>`.
  - The row end goes in a 100px centred column.
  - A refusal is a `MutationError` under the row, not a toast.
- `friend-wishlist-have.tsx`
  - Offer gets `aria-busy` and BusyEdge, replacing `disabled` and `opacity-60`.
  - Offer, Offered and Accepted sit in a 100px centred column, beside Trade.
  - Offered and Accepted use the Ask sheet's status marks.
  - The offer refusal is a `MutationError` under the row.
- `note-field.tsx`
  - The submit keeps its label and draws BusyEdge, with `aria-busy`. It is not disabled while pending, and its click is ignored.
  - The textarea is no longer disabled while pending.
  - The error line moves into the field's column, right under the field.
- `got-it-confirm.tsx`
  - The form loses its 0.6 opacity, and Add loses `opacity-70` and the Adding… label. Add draws BusyEdge.
  - Cancel is not disabled while pending; Esc and the backdrop close too.
  - The stale banner moves down beside the failed banner.
- `deck-notes.ts`: `add.refused` changes (see Copy).

## Copy

See `pending-presses · copy strings.ts`. One line changes:
- `deckNotesCopy.add.refused` changes to "We couldn’t add that note. Try again." It was "We couldn’t save that. Your note is unchanged.", which doesn't fit a note that never landed.

These strings are no longer drawn by these flows: `deckNotesCopy.add.adding`, `deckNotesCopy.edit.saving` and `gotItCopy.confirm.adding`. Retire them if nothing else reads them.

## Open notes

- **Q1.** On outlined buttons (Ask, Offer) the busy edge sits on the border's own ink and reads quieter than on filled buttons. It is drawn as shipped; Hugh didn't ask for a change.
- **Q2.** If I got it is closed before its answer, the answer is the deck toast (W4), as shipped for a failed Undo.

## Rebuild

See `scratch-gen/HOW.md`. `python3 scratch-gen/gen.py repo .` regenerates the boards from `art/`.
