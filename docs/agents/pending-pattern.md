# Pending and unavailable controls (the pending pattern)

Hugh's ruling (2026-12-08, `design/design_handoff_the99_pending_pattern/`): **no control is drawn below full opacity to say it is waiting.** A waiting control draws the busy edge. An unavailable button goes to a dashed outline and muted ink. Narrowed the same day (`design/design_handoff_the99_undim_chassis_tracker/`): an unavailable filter value (colour pip, filter option, sheet chip) and an unavailable life tracker control keep their dim, the convention a reader already knows for "nothing here"; a dashed edge there would also read as the app's "add here" mark (the Who's playing guest row). This doc is the rule engineering audits the app against. Error placement (`error-placement.md`) says where a refusal shows; the press classes (`press-registry.md`) say which presses wait at all.

## Two states, never one look

| | Waiting (K1–K4) | Unavailable (K5) |
| --- | --- | --- |
| Means | A write on this thing is out: this control's own press, or another press on the same card, row or form | Nothing to send yet: no change to save, a floor or ceiling reached, a pick needed first, out of credits |
| Look | The look it had at the press, at full opacity, plus the busy edge | Fill and underline go; dashed hairline (`--border-strong`); label `--fg-muted` |
| Moves | Only the edge's segment | Nothing |
| Markup | `aria-busy="true"` + `aria-disabled="true"`, never native `disabled` | Native `disabled` (or `aria-disabled` without `aria-busy` where focus must stay) |
| Ends | At the answer (K6) | When the reason goes |

## The rule

- **K1 Waiting keeps its look and draws the edge.** A pressed control keeps its pressed look (an open wash, a held hover ground); a control held by a press elsewhere keeps its rest look without the hover or press wash. Full opacity. The busy edge (`BusyEdge`, or the global `aria-busy` strip in `globals.css`) runs along its foot; on a text press it runs under the words. It is the app's one loader for a control (Hugh, 2026-11-30): no crown, spinner or dots on a control.
- **K2 Everything stays legible.** Label, figure, icon and ink are unchanged, and the control never changes width. No `Adding…`, `Saving…`, `Checking…` or `Undoing…` swaps: the waiting is spoken (`aria-busy`, and a visually hidden line or `aria-label` from shipped copy), not drawn.
- **K3 Only the edge moves.** Its 40% segment sweeps after the shared 120 ms beat (900 ms). Under reduced motion it is a still full-width strip. No opacity transition, no layout shift, nothing else animates.
- **K4 It cannot be pressed twice, and nothing else locks.** `aria-disabled` + `aria-busy` and a click guard; cursor default; focus stays on it (native `disabled` would drop focus to the body). Other rows, Cancel and fields the write does not read stay live (pending presses P2).
- **K5 Unavailable is an outline, not a fade.** Filled button: no fill, 1px dashed `--border-strong`, label `--fg-muted`. Outlined button: its border goes dashed, label `--fg-muted`. Text press: `--fg-muted`, no underline. Checkbox: dashed box; a set box keeps its ✓ in `--accent-text` on no fill. `--fg-muted` reads 5.2:1 to 7.4:1 on `--bg`, `--surface` and `--elevated` in all six themes. A shipped reason line stays beside it. The primitives carry it (`ui/button.tsx` `UNAVAILABLE_*`, `ui/checkbox.tsx`); callers drop their own `disabled:opacity-*`. Not for C9 or C13, which keep their dim (see the classes).
- **K6 The answer.** The edge stops. Answered: the answered state, focus to it (P3). Refused: the control is back at rest and pressable, and the refusal goes where `error-placement.md` puts it (W1 in the modal or sheet it was pressed in, W3 a line under the thing, W4 the page toast naming it).
- **K7 A waiting region stays at full ink.** A sheet saving or a list re-reading never takes `opacity` or `pointer-events-none` over its contents. Fields the write reads go `readOnly`/`aria-disabled` at full ink; the pressed control carries the edge.
- **K8 Content is not a control.** A card that is out, gone or unpicked (a trade line taken out, a dim result) is not this pattern, but it follows the same no-opacity rule: line-through or a dashed edge with `--fg-muted` (About diagrams si3).

## Control classes to audit

| Class | Where (examples) | Waiting | Unavailable |
| --- | --- | --- | --- |
| C1 Primary button | `ui/button.tsx` PRIMARY, `credit-button.tsx`, sheet Saves | K1 edge (global strip) | K5 filled |
| C2 Ghost / hairline button | GHOST, HAIRLINE, Ask/Offer | K1 | K5 outlined |
| C3 Text press | `RECEIPT_LINK_CLASS` (Bought this card?, Edit copies), Change, Open History | K1 edge under the words | K5 text |
| C4 Tag or plate press | buy tag, Fits stamps, spare markers | K1 on the plate | K5 outlined |
| C5 Row press | decklist row, picker rows, collection rows and tiles, signature picker | K1 on the pressed row only; the others stay live | K5 text on the name |
| C6 Toast action | Undo in the I got it, token held, partner add, deck upgrade and edit receipts | K1, word kept | n/a (a toast action that cannot act is not drawn) |
| C7 Checkbox, tick, toggle | `ui/checkbox.tsx`, overflow ticks, share ticks | Instant: lit at the press, no waiting look | K5 checkbox |
| C8 Stepper | `count-stepper.tsx`, `want-stepper.tsx` | Instant | K5 outlined at the floor or ceiling |
| C9 Chip, pip, filter | `ui/colour-pips.tsx`, `ui/filter-panel.tsx`, `ui/set-list-sheet.tsx` `SheetChip` | Instant; while the rows a press reached are still arriving, the pressed pip, option or chip draws the edge (a pip under itself, `busy` prop) and the list stays at full ink (K7) | Keeps its dim (0.42): the one exception to K5. An unlit pip is still never dimmed (chassis decision 7) |
| C10 Form submit | feedback forms, delete account, settings dialogs, admin forms | K1 on send | K5 until the form is ready |
| C11 Sheet or region | Add cards, Edit copies, Sync review, copy editor tray, games filters, precon pick | K7 | n/a |
| C12 Navigation press | links, `PendingReporter`, `PendingTrack` | already the link track (navigation pending P2) | n/a |
| C13 Life tracker controls | `tracker/sheet.tsx`, `spine.tsx`, `who-sheet.tsx`, `panel.tsx`, `result.tsx` | K1 (the result's Undo row draws `BusyEdge`) | Keeps its dim (steppers at a floor, strip Undo, Concede, a full Who's playing) |

`rg -n "opacity" src/components | rg -i "disabled|pending|busy|saving|sending|undoing|frozen|PENDING_OPACITY"` finds the sites; `commanders/pending.ts` `PENDING_OPACITY` goes once its five readers draw the edge.

The global `aria-busy` strip is a background, so an inset `box-shadow` hairline paints over it (at 1.5px it is gone). A control ringed that way draws `BusyEdge` as a child instead.
