# Press registry

One row per press. The classes and the rule behind them live in `docs/agents/code-rules.md` ("A light press is optimistic"): Instant, Design, Waits, Heavy, tested in that order. Every UI PR that adds or changes a press cites its row here and adds or updates it.

A press that fits no class gets the response that makes it feel heard (an optimistic state or a loading state, never silence). Record it as a row with the reason, and flag it in the PR.

Columns: the press; the surface file that draws it; its class; the reason it falls there; the measured server p95 (only for a heavy or borderline press, taken on staging, never estimated); and the PR or probe that proves it.

Rows were seeded on 2026-12-05 from what shipped, each class checked against the surface code. A row marked **unverified** names a fact that was not confirmed from code or a probe.

| Press | Surface file | Class | Reason | p95 | Proof |
| --- | --- | --- | --- | --- | --- |
| Maybeboard park, unpark, send | `src/components/decks/maybe-box.tsx`, `deck-maybe-context.tsx`, `quick-add-bar.tsx`, `suggested-changes-run.tsx`, `src/components/cards/card-modal-maybe.tsx` | Instant | State is the card's own place in the deck's list, a refusal toast exists, refusal is a race. | n/a | #3748; `pnpm probe:maybe-entry`, `pnpm probe:maybe-box` |
| Wishlist Add, Remove, stepper, printing pick, Accept | `src/components/wishlist/wishlist-groups.tsx`, `wishlist-search.tsx`, `card-wishlist.tsx`, `want-stepper.tsx`, `src/components/cards/card-modal.tsx`, `printings-panel.tsx` | Instant | Success is the count or printing the reader just chose; the surface draws a refusal. | n/a | #3750; `pnpm probe:optimistic-wishlist` |
| Tokens Join, Leave, hand mark | `src/components/decks/token-row.tsx`, `token-tile.tsx` | Instant | Membership and mark are knowable at the press; the token refusal toast rolls it back. | n/a | #3749; `pnpm probe:tokens-optimistic` |
| Social: spare Yes and No, friend Accept, Decline, Put back, Have reply | `src/components/social/waiting-on-you.tsx`, `spare-answer.tsx`, `friend-wishlist-have.tsx`, `src/components/feed/feed-item.tsx`, `src/components/home/lead-story.tsx` | Instant | The presser's own screen answers at once; the other player sees it when the server delivers. The Have reply is covered by a component test only, not the browser probe. | n/a | #3753; `pnpm probe:social-optimistic` (Have reply: component test) |
| Fits picker Add, Remove | `src/components/cards/fits-picker.tsx`, `fits-rows.tsx`, `fits-view.tsx`, `fits-view-drawing.tsx` | Instant | The stamp draws from the picked deck. Writes run serialized per item, so the stamp draws at the press and the second call fires after the first answers. | n/a | #3757; `pnpm probe:press-group-f` |
| Deck overflow ticks: Hidden from friends, Keep off wishlist | `src/components/decks/deck-card-overflow.tsx` | Instant | A tick is knowable at the press; the existing refusal rolls it back. | n/a | #3757; `pnpm probe:press-group-f` |
| Spare Ask, Ask instead, Ask again, Offer | `src/components/social/friend-spares.tsx`, `friend-wishlist-have.tsx`, `spare-markers.tsx`, `decks/cart/cart-by-friend.tsx`, `your-requests.tsx` | Waits | The server-minted id is the withdraw handle (Hugh, 2026-12-05). The pressed button draws the busy edge (`aria-busy`, label kept, nothing dims or locks); other rows stay pressable and their press queues on the card's lane. A refusal is a `MutationError` line under the row. | n/a | `pnpm probe:pending-presses-ask` (holds the reply 2 s at 390 and 1300) |
| Add note, Edit note | `src/components/decks/notes/note-field.tsx`, `deck-notes-panel.tsx`, `note-row.tsx` | Waits | The server mints the id, time and tags. Busy edge on the pressed button; the field stays editable and Cancel stays live. | n/a | Ruling 2026-12-05; #3763; `pnpm probe:notes-pending` |
| I got it | `src/components/decks/got-it-confirm.tsx`, `got-it.tsx`, `src/components/decks/cart/cart-got-it.tsx` | Waits | The receipt is the server's answer. The busy edge draws on the pressed Add button at the press; the label stays and nothing dims or locks. The shipped A8 pending row (tag "adding…", row at 0.6) stays until the answer, a deliberate exception to the handoff's no-dim rule (orchestrator ruling; Hugh may override). | n/a | `pnpm probe:got-it-busy` (2 s hold; phone and desktop) |
| Pull control Pull | `src/components/decks/pull-control.tsx` | Waits | The success state is the server's buy and total arithmetic plus a row redraw. The label reads "Pulling…" at the press. | n/a | Blocked in #3757 by the per-item test; no probe |
| Stand-in swap | `src/components/decks/stand-ins-sheet.tsx` | Waits | The taken row and its Undo need the server's `swapId` and receipt. The pressed edge shows at once (`PendingLabel`). | n/a | Blocked in #3757 by the per-item test; no probe |
| Notes Mark done, Reopen, Delete | `src/components/decks/notes/note-row.tsx`, `deck-notes-panel.tsx` | Instant | Drawn 2026-12-05 (`design/design_handoff_the99_note_presses_edit_finish/`, N1–N7): the move draws at the press; a refusal rolls the row back to its place, with a line under it (error-placement W3), or the deck toast when it lands under a closed Done (W4). Delete asks in the floating `DeleteConfirm` pane. Not built yet: today it disables the row while it waits. | n/a | Ruling 2026-12-05; handoff above; probe owed with the build |
| Edit copies Foil chip, foil split, rejoin | `src/components/collection/edit-copies-sheet.tsx`, `add-line.tsx` | Instant | Staged in the sheet's local state until Save: no server call, so the line moves at the press and nothing can refuse it. | n/a | `pnpm probe:edit-foil-split` |
| Help me choose | `src/app/commanders/(list)/choose/page.tsx` | Heavy | Its submit spends a credit and makes a model call. A loading state is drawn. | not measured; heavy by credits and model call, not by latency | Credit standing read in the route; no probe (**unverified** loader beyond the code read) |
| Guided build | `src/components/decks/guided/guided-sheet.tsx`, `guided-run-view.tsx`, `src/lib/guided/run.ts` | Heavy | Credits are reserved before the model call, and the run is held in `after()`. The run view draws a busy state. | not measured; heavy by credits and model call, not by latency | `src/lib/guided/run.ts` header; no probe |

## Adding a row

1. Class the press by the four tests, in order. Read the surface code; never class from memory.
2. If the class is Instant or Waits, add the delayed-reply probe (2 s) and cite it.
3. If the class is Heavy by latency, measure server p95 on staging and record the figure here. A figure that was not measured is left as "not measured".
4. If the class is Design, stop and report it; the row stays "Design (pending)" until Design rules.
