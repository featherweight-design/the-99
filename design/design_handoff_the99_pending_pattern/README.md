# The pending pattern: nothing waiting or unavailable is dimmed

Canvas: https://claude.ai/artifact/TmfmBS7gD2JycAnobejdUT. Boards: **Main** (the rule K1–K8, the specimen, six themes), **UndoTag** (the tag while an Undo is out, deck row and cart line), **Door** ("Bought this card?" in card details) and **Audit** (control classes C1–C13, shipped dims D1–D12, gaps). Open any `.dc.html` from disk.

Every frame is rendered from main's own components (base 52e0ab53) with `scratch-gen/proposal.diff` applied. Fixtures only set data; the waiting, answered and refused frames drive the real flow (tag → Add → Esc → answer, then Undo with the revert held).

## Why

Hugh ruled that no pending press breaks the no-opacity rule. Yesterday's buy tag handoff (`design_handoff_the99_got_it_pending/`) drew the answer for the tag's own Add. Two surfaces still dimmed: the tag while an Undo of its card is out (A9, plate at 0.45) and the card details door (`disabled:opacity-45`). Engineering also asked for one rule so it stops coming back one surface at a time. This is it, with the two surfaces drawn in it.

## The rule (K1–K8)

A control that can't be pressed is in one of two states, and they never share a look. Full rule for engineering: `docs/agents/pending-pattern.md`, added in this PR with an `AGENTS.md` bullet and index line.

| | Waiting | Unavailable |
| --- | --- | --- |
| Means | A write on this thing is out (this press, or another press on the same card, row or form) | Nothing to send yet: no change, a floor, a pick needed, no credits |
| Look | The look it had at the press, full opacity, plus the busy edge | Fill or underline goes; dashed `--border-strong` hairline; label `--fg-muted` |
| Moves | Only the edge's segment | Nothing |
| Markup | `aria-busy` + `aria-disabled`, never native `disabled` | Native `disabled` |

- **K1 Waiting keeps its look and draws the edge.** A pressed control keeps its pressed look; one held by a press elsewhere keeps its rest look minus hover and press washes. The busy edge (`BusyEdge`, or the global `aria-busy` strip) runs along its foot, under the words on a text press.
- **K2 Everything stays legible.** Label, figure, ink unchanged; width never changes; no `Adding…` / `Checking decks…` / `Undoing…` swaps (they become the spoken name).
- **K3 Only the edge moves.** 120 ms beat, 900 ms sweep; reduced motion a still strip. No opacity transition, no layout shift.
- **K4 Not pressable twice; nothing else locks.** Click guard, cursor default, focus kept. Other rows, Cancel and unread fields stay live (pending presses P2).
- **K5 Unavailable is an outline, not a fade.** Filled → dashed hairline, no fill, `--fg-muted`. Outlined → dashed border, `--fg-muted`. Text press → `--fg-muted`, no underline. Checkbox → dashed box (✓ in `--accent-text` on no fill). Matches si3's "dim = dashed, no opacity" and the filter chassis (no opacity on an unlit pip). `--fg-muted` reads 5.2:1–7.4:1 on `--bg`, `--surface` and `--elevated` in all six themes.
- **K6 The answer.** Edge stops. Answered → answered state. Refused → at rest and pressable, refusal by error placement W1–W4.
- **K7 A waiting region stays at full ink.** No opacity or `pointer-events-none` over a sheet or list; fields the write reads go read-only at full ink; the pressed control carries the edge.
- **K8 Content isn't a control.** A card taken out or set aside follows the same no-opacity rule (line-through or dashed edge, si3).

**The decklist pending row's exception (A8): retired, confirmed.** #3774's G1–G3 are on main; nothing there dims. K1 is that look for every control.

## The Undo-in-flight tag (U1–U4)

- **U1** While an Undo of the card is out, the tag (deck row `decklist-row.tsx`, cart line `cart-line.tsx`, both through `buy-tag.tsx` `disabled`) keeps its idle wash (13%, no hover), full opacity, and draws `BusyEdge` on the plate. `aria-busy` + `aria-disabled`; a press opens nothing (as shipped). Spoken: `gotItCopy.receipt.undoing`.
- **U2** The pressed Undo in the receipt keeps its word `Undo` in `--accent-text`, full opacity; the global `aria-busy` strip is its edge. The `Checking decks…` / `Undoing…` swap and the 80% `--fg-muted` go; those strings become its `aria-label` while busy. History still steps aside (C3, shipped).
- **U3 Answered**: edges stop; the receipt's shipped Undone line; tag at rest.
- **U4 Refused**: edges stop; tag pressable; the answer stays in the receipt that held the Undo, as shipped (`Couldn’t undo that.` + Open History; brought back by `failedAway` if the toast was replaced, W4).

## The door (B1–B3)

- **B1** "Bought this card?" (`got-it-door.tsx`) while the card's Add or an Undo of it is out: keeps ink and underline, `aria-disabled` + `aria-busy` (not native `disabled`, so focus stays), a click guard, and the edge under its words (a 24px band centred on the link, so it sits just below the underline). Spoken: `row.pending` or `receipt.undoing`.
- **B2 Answered**, as shipped: the card is re-read (`×1`); the link is live while the list still bills the card, gone when it doesn't.
- **B3 Refused** after the confirm closed, with the card still up: `MutationError` with `gotItCopy.row.refused(answer)` under the receipt's label line, in the card (W1: the press was made in this modal). `ReceiptHeading` wraps (`flex-wrap`) so the line takes the full width. The row's own G4 line is under the row when the card closes.

## Proposal diff (`scratch-gen/proposal.diff`)

- `decks/buy-tag.tsx`: `disabled` waits like `pending` (BusyEdge, `aria-busy`), no 0.45; spoken `receipt.undoing`.
- `decks/got-it-door.tsx`: B1, B3.
- `cards/card-detail-blocks.tsx`: `ReceiptHeading` row wraps.
- `decks/got-it-receipt.tsx`: U2; `SteadyLabel` import dropped.
- `ui/button.tsx`: `UNAVAILABLE_FILLED`, `UNAVAILABLE_OUTLINED`, `UNAVAILABLE_TEXT`, folded into `PRIMARY` and `GHOST`.
- `ui/checkbox.tsx`: dashed box replaces `peer-disabled:opacity-50`.
- `press-registry.md`: the I got it row gains the A9 sentence (lands with the build).
- `docs/agents/pending-pattern.md` and the `AGENTS.md` lines are in the diff too, and already committed in this PR.

## Copy

No new strings. Reused: `gotItCopy.row.pending`, `receipt.checking`, `receipt.undoing`, `row.refused`.

## Control classes and shipped dims

The Audit board lists both; `docs/agents/pending-pattern.md` carries the class table. Shipped dims to change, D1–D12:

- D1 I got it receipt Undo swap at 80% (`got-it-receipt.tsx`): in this diff.
- D2 Other receipt Undos (`token-held-toast`, `partner-add-undo-toast`, `precons/upgrade/deck-upgrade` at 80%, `edit-toast`): K1 K2.
- D3 `PENDING_OPACITY` 0.55 (`commanders/pending.ts` + `full-card-trigger`, `rack/select`, `retry-submit`, `change-commander-door`), `card-detail-context` and `card-detail-flow-trigger` 0.55: K1, retire the constant.
- D4 Sheets frozen at 60% (`add-cards-sheet`, `edit-copies-sheet`, `sync-review`; copy-editor `tray` 55%): K7.
- D5 Collection `rows-view`, `grid-view` 0.55 while pending: K1.
- D6 Forms not ready 0.45 / sending 0.6–0.75 (`feedback/report-body`, `check-in-form`, `settings/delete-account`): K5 / K1.
- D7 `social/signature-picker` other rows 45% while one saves: K4, K1 on the pressed row.
- D8 `games-view`, `precon-pick-view` regions at 60%: K7.
- D9 `resolution-expander` 0.5, `spine-desktop` 0.6 while saving: K1.
- D10 ~120 `disabled:opacity-*` / `aria-disabled:opacity-*` sites (`rg -n "(disabled|aria-disabled):opacity" src`): K5 through the primitives.
- D11 `design_handoff_the99_deck_statuses_pending/STATES-pending-mark.md` row A still says "status colour at 50% opacity": retired by its R5, mark superseded.
- D12 Content dims (`social/trade-tab` out 45%, `card-search/ask-results` 45%): K8.

## Gaps and questions

- **G1** Life tracker controls (C13: `tracker/sheet` 40%, `spine` 35%, `who-sheet` .42, `panel` 40%): K5 applies, not drawn (its own visual language).
- **G2** Sheets and regions (K7) stated, not drawn; Add cards and Edit copies want a frame each when picked up.
- **G3** Admin surfaces: K1/K5 through the primitives, not drawn.
- **Q1 Settled (Hugh, 2026-12-08): as shipped.** On a phone, an Undo pressed in the deck toast while card details are up answers in that toast, over the card sheet. The press was made in the toast, which was on screen before the card opened, so its answer stays where it was pressed; W1 covers presses made inside a modal. The card shows its side through the door's busy edge (B1).
