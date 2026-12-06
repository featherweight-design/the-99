# Readiness Review: Pending states for slow presses

**Verdict:** 🟡 Yellow (buildable as drawn, with the engineering checks below)
**Audited:** 2026-12-06, against main 4f3fe47
**Approved:** Hugh, R3, 2026-12-05

## Summary

There's no new surface. Five shipped presses change how they wait. Each one is Waits in `docs/agents/press-registry.md`. All of them use the shipped `BusyEdge` (`ui/pending-mark.tsx`) and the shipped `MutationError`, and they place errors by `docs/agents/error-placement.md`. Every frame is rendered from `scratch-gen/proposal.diff` on main.

## Checks before the build

- 🟡 **Per-card lane for Ask.** A second Ask on the same card while the first is out has to go after the first answers. The proposal only stops the rows from locking each other. The lane itself is engineering work: copy the serialized lane in `deck-maybe-context.tsx`. Ask instead needs the first ask's id, and the id is known by the time the queued press is sent.
- 🟡 **Note field while pending.** The words stay editable. On the answer, clear the field only if its value still equals what was sent; otherwise keep the reader's words. Pressing Enter while pending must not send the note twice. `onSubmit` is ignored while pending.
- 🟡 **I got it closed early.** Cancel, Esc and the backdrop close the confirm while the write is out. The answer then has to reach the deck: the receipt when it lands, or the deck toast if it fails (W4). Check `got-it.tsx`'s host `failedAway` path. The pending focus effect (`dialogRef.focus()` while pending) also needs a look now that Cancel is live.
- 🟢 **Registry rows.** Update the Spare Ask/Offer, Add/Edit note and I got it rows. Their "Reason" columns say busy state, saving label and pending row: change them to the busy edge on the pressed button. Add the delayed-reply probe (2 s): assert `[data-busy-edge]` on the pressed button within one frame, no other control disabled, and the refusal line under the row or field.
- 🟢 **Copy.** One changed string (`add.refused`) and three that are no longer drawn. Send them to /copy-review.
- 🟢 **Parity.** Phone and desktop are the same components at both widths and ship in one PR.
