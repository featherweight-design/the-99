# Pending and unavailable controls (the pending pattern)

Hugh's ruling (2026-12-08, `design/design_handoff_the99_pending_pattern/`): **no control is drawn below full opacity to say it is waiting.** A waiting control draws the busy edge. Settled the same day for unavailable (`design/design_handoff_the99_undim_chassis_tracker/`, then `design/design_handoff_the99_unavailable_look/`): **an unavailable control dims.** A dim is the convention a reader already knows for "off"; the dashed outline that K5 first drew is retired, because a dashed edge is the app's "add here" mark (the Who's playing guest row) and Hugh found it less clear on filters. So waiting and unavailable still never share a look: one keeps full ink and moves, the other fades and holds still. This doc is the rule engineering audits the app against. Error placement (`error-placement.md`) says where a refusal shows; the press classes (`press-registry.md`) say which presses wait at all.

## Two states, never one look

| | Waiting (K1–K4) | Unavailable (K5) |
| --- | --- | --- |
| Means | A write on this thing is out: this control's own press, or another press on the same card, row or form | Nothing to send yet: no change to save, a floor or ceiling reached, a pick needed first, out of credits |
| Look | The look it had at the press, at full opacity, plus the busy edge | The whole control at 0.5 (coloured ink to bone first); the same 0.5 on every control, filter values and tracker controls included (one dim) |
| Moves | Only the edge's segment | Nothing |
| Markup | `aria-busy="true"` + `aria-disabled="true"`, never native `disabled` | Native `disabled` (or `aria-disabled` without `aria-busy` where focus must stay) |
| Ends | At the answer (K6) | When the reason goes |

## Unavailable look by control type

A **CTA** is a press that sends or commits something: a primary or secondary button, a text press, a form submit, a tag or plate press, a toast action. A **non-CTA control** sets a value or a view: a checkbox or toggle, a stepper, a filter value, a life tracker control. Both dim; the split decides only which ones may have a waiting state (a non-CTA is Instant, except C9's arriving rows and the tracker result's Undo).

| Control type | CTA? | Unavailable look | Label contrast while unavailable (worst of six themes, on `--bg` / `--surface` / `--elevated`) |
| --- | --- | --- | --- |
| Primary button (bone fill), `PRIMARY` / `UNAVAILABLE_FILLED` | Yes | Whole button 0.5; hover holds the rest fill | 3.8:1 label on its fill; fill 3.4:1 on the ground |
| Accent or danger filled button, `UNAVAILABLE_TONED` | Yes | Fill goes to bone, label `--bg`, then 0.5 (colour says "in use" or "destroys"; neither holds while it can't be pressed) | 3.8:1 (as primary; left in accent it would fall to 2.0:1) |
| Secondary button (outlined), `GHOST` / `UNAVAILABLE_OUTLINED` | Yes | Whole button 0.5; border and label hold through hover | 3.4:1 |
| Text press, `UNAVAILABLE_TEXT` | Yes | Ink to `--fg`, underline goes, then 0.5 | 3.4:1 (accent text left coloured: 1.9:1; danger: 1.7:1) |
| Form submit, tag or plate press | Yes | As the button it is drawn as | As above |
| Checkbox and its label, `ui/checkbox.tsx` + `UNAVAILABLE_LABEL` | No | Box and the label text beside it 0.5, set or not; the row loses its pointer (`UNAVAILABLE_ROW`) | 2.97–3.12:1 on its `--fg-body` label (under 3:1 in Eldraine and Kaldheim); box edge 2.1–2.2:1 |
| Stepper at a floor or ceiling (C8) | No | Its pad 0.5 | 3.4:1 |
| Filter value: pip, option, sheet chip (C9) | No | Whole value 0.5 (was 0.42) | 2.97–3.12:1 on a `--fg-body` name |
| Life tracker control (C13) | No | Whole control 0.5 (was 35–60%) | 3.4:1 |

WCAG 2.2 exempts an inactive control from 1.4.3 and 1.4.11, so none of these is a failure. The 0.5 is chosen so a bone (`--fg`) label still clears 3:1 everywhere (Kaldheim 3.37:1): readable, not ghosted. A `--fg-body` label (checkbox, filter name) lands at 2.97–3.12:1, under 3:1 in Eldraine and Kaldheim; it stays as is (exempt, and no new colour), because the reason line beside it carries the words. **One dim, 0.5, for every unavailable control** (Hugh, 2026-12-08, `design/design_handoff_the99_unavailable_look/` round 2): two values would only read as intentional if they meant different things, and both mean "can't press this now"; 0.42 beside 0.5 on the filter panel read as a mistake. The sweep moves the shipped spread (`disabled:opacity-35` to `-80`, the chassis's 0.42, the tracker's 35–60%, and the greyed `--fg-locked` / `--border-dashed` inks on the filter panel's Clear, Clear all filters, Any / Exactly and a disabled panel trigger) to it. **A reason line never dims**: the words beside an unavailable control that say why stay at full ink, `--fg-muted` or stronger (5.2:1 or better in every theme).

| Theme | `--fg` label at 0.5 | `--fg-body` label at 0.5 | Checkbox edge at 0.5 | Reason line (`--fg-muted`, full) |
| --- | --- | --- | --- | --- |
| Amonkhet | 4.20 | 3.04 | 2.17 | 5.65 |
| Kamigawa | 4.31 | 3.03 | 2.15 | 5.67 |
| Ixalan | 4.08 | 3.12 | 2.20 | 5.79 |
| Phyrexia | 4.26 | 3.03 | 2.12 | 5.83 |
| Eldraine | 4.04 | 2.97 | 2.17 | 5.35 |
| Kaldheim | 3.37 | 2.97 | 2.22 | 5.24 |

Worst of `--bg`, `--surface` and `--elevated`. At 0.42 the Kaldheim `--fg` label is 2.81:1. The checkbox edge is a non-text part of an inactive control (exempt from 1.4.11); the tick and the label carry the state.

## The rule

- **K1 Waiting keeps its look and draws the edge.** A pressed control keeps its pressed look (an open wash, a held hover ground); a control held by a press elsewhere keeps its rest look without the hover or press wash. Full opacity. The busy edge (`BusyEdge`, or the global `aria-busy` strip in `globals.css`) runs along its foot; on a text press it runs under the words. It is the app's one loader for a control (Hugh, 2026-11-30): no crown, spinner or dots on a control.
- **K2 Everything stays legible; a write swaps to its waiting word** (Hugh, 2026-12-19). Figure, icon and ink are unchanged, the fill never changes (no accent-strong, no hairline, no dim) and the control never changes width (`ui/steady-label.tsx` `SteadyLabel` holds every word it can show). A press that writes, sends or creates through a server round trip (Waits or Heavy: Send, Save, Confirm, Continue, Make a link, Change commanders, Read, Delete) swaps its label to its waiting word from shipped copy (`Sending…`, `Saving…`, `Making a link…`, `Reading…`, `Checking…`, `Confirming…`) beside the busy edge, and the word is also what a screen reader hears. Navigations, list reads and quick adds (opening a tool, filter re-reads, Show more, Try again reads, a quick Add, a free search) stay edge-only: the label keeps its word and the waiting is spoken (`aria-busy`, and a visually hidden line or `aria-label`), not drawn.
- **K3 Only the edge moves.** Its 40% segment sweeps after the shared 120 ms beat (900 ms). Under reduced motion it is a still full-width strip. No opacity transition, no layout shift, nothing else animates.
- **K4 It cannot be pressed twice, and nothing else locks.** `aria-disabled` + `aria-busy` and a click guard; cursor default; focus stays on it (native `disabled` would drop focus to the body). Other rows, Cancel and fields the write does not read stay live (pending presses P2).
- **K5 Unavailable dims.** The whole control at 0.5, native `disabled`, nothing moving, a shipped reason line beside it where there is one. Coloured ink (accent, danger) goes to bone or `--fg` first. The primitives carry it (`ui/button.tsx` `UNAVAILABLE_FILLED`, `_TONED`, `_OUTLINED` and `_TEXT`; `ui/checkbox.tsx` with `UNAVAILABLE_LABEL` and `UNAVAILABLE_ROW`); a hand-rolled control takes `disabled:opacity-50` (the one dim) rather than its own `disabled:opacity-*`. Never on a waiting control: a control that is waiting AND unavailable afterwards draws waiting until the answer. Filter values (C9) and tracker controls (C13) take the same 0.5.
- **K6 The answer.** The edge stops. Answered: the answered state, focus to it (P3). Refused: the control is back at rest and pressable, and the refusal goes where `error-placement.md` puts it (W1 in the modal or sheet it was pressed in, W3 a line under the thing, W4 the page toast naming it).
- **K7 A waiting region stays at full ink.** A sheet saving or a list re-reading never takes `opacity` or `pointer-events-none` over its contents. Fields the write reads go `readOnly`/`aria-disabled` at full ink; the pressed control carries the edge.
- **K8 Content is not a control.** Content that is out, used up or waiting is not this pattern, but it follows the same no-opacity rule (About diagrams si3). Four cases:
  - **O1 Out of a list** (a trade card taken out or gone, a picker card with every copy promised): art keeps full strength but turns grayscale (a filter, never opacity) inside a dashed `--border-dashed` edge; a name or caption drawn for the card strikes through in `--fg-muted`; a text row strikes its name in `--fg-muted` and dashes its edge if it has one. Its tag or reason (Promised, Taken out, the ⊘ badge) keeps full strength.
  - **O2 Expired** (an invite QR, a friend card): nothing to use is drawn. The QR becomes the si3 empty slot at the live ring's size (245, 216 from md), a 1.5px dashed `--border-dashed` box holding its expired word in `--fg-muted`; the card back keeps its face, grayscale, with its edge a dashed `--border-dashed` outline (no layout change).
  - **O3 Zero or used up** (an empty finding, a used-up lot): nothing there, not out. Ink drops to `--fg-muted` and a coloured mark draws in `--fg-muted` instead of its colour (the fact marks through `--fact`). No strike, no dash.
  - **O4 Waiting is not out** (Help me choose's results while the read runs): K1 applies: full strength and `aria-busy` on the lists, and the press that started the read (Find commanders) keeps its fill and says `Reading…` beside the busy edge (K2). The read panel on the results draws no press while it reads (Hugh, 2026-12-22): its title, steps and sweep say it.
  - **Stays:** card art you don't own or a set is missing (ownership and availability, the ! marks), game art for a seat that is out and the life tracker's zero-counter chip (tracker ruling #3795), decorative washes.
  - **Following it** since the deck/play/friends cohesion round (2026-12-19): Help me choose's results while re-reading (O4); deck search "already in this deck" rows and applied suggestion tiles, grey art in a dashed edge with the name struck (O1, Hugh said yes 2026-12-19; a not-legal row greys its art and mutes its name, nothing struck); `rule-zero/table-seat`'s zero finding mark through `--fact` (O3). `scripts/check-stray-dims.mjs` `ALLOWED` names what it exempts.

## Control classes to audit

| Class | Where (examples) | Waiting | Unavailable |
| --- | --- | --- | --- |
| C1 Primary button | `ui/button.tsx` PRIMARY, `credit-button.tsx`, sheet Saves | K1 edge (global strip) | K5 filled (toned if accent or danger) |
| C2 Ghost / hairline button | GHOST, HAIRLINE, Ask/Offer | K1 | K5 outlined |
| C3 Text press | `RECEIPT_LINK_CLASS` (Bought this card?, Edit copies), Change, Open History | K1 edge under the words | K5 text |
| C4 Tag or plate press | buy tag, Fits stamps, spare markers | K1 on the plate | K5 outlined |
| C5 Row press | decklist row, picker rows, collection rows and tiles, signature picker | K1 on the pressed row only; the others stay live | K5: the row 0.5 |
| C6 Toast action | Undo in the I got it, token held, partner add, deck upgrade and edit receipts | K1, word kept | n/a (a toast action that cannot act is not drawn) |
| C7 Checkbox, tick, toggle | `ui/checkbox.tsx`, overflow ticks, share ticks | Instant: lit at the press, no waiting look | K5 checkbox |
| C8 Stepper | `count-stepper.tsx`, `want-stepper.tsx` | Instant | K5: the pad 0.5 at the floor or ceiling |
| C9 Chip, pip, filter | `ui/colour-pips.tsx`, `ui/filter-panel.tsx`, `ui/set-list-sheet.tsx` `SheetChip` | Instant; while the rows a press reached are still arriving, the pressed pip, option or chip draws the edge (a pip under itself, `busy` prop) and the list stays at full ink (K7) | K5: 0.5, the one dim. An unlit pip is still never dimmed (chassis decision 7) |
| C10 Form submit | feedback forms, delete account, settings dialogs, admin forms | K1 on send | K5 until the form is ready |
| C11 Sheet or region | Add cards, Edit copies, Sync review, copy editor tray, games filters, precon pick | K7 | n/a |
| C12 Navigation press | links, `PendingReporter`, `PendingTrack` | already the link track (navigation pending P2) | n/a |
| C13 Life tracker controls | `tracker/sheet.tsx`, `spine.tsx`, `who-sheet.tsx`, `panel.tsx`, `result.tsx` | K1 (the result's Undo row draws `BusyEdge`) | K5: 0.5, the one dim (steppers at a floor, strip Undo, Concede, a full Who's playing) |

`rg -n "opacity" src/components | rg -i "disabled|pending|busy|saving|sending|undoing|frozen"` finds the sites; `commanders/pending.ts` `PENDING_OPACITY` is retired (2026-12-19): its five readers draw the busy edge at full ink. The same sweep took the spinners off the Games tab's Load more, the Rule 0 seat being read, Ask's tool mark and the signature picker. Two sweeps that day also took the waiting words off write presses; Hugh's K2 ruling the same day put them back, at a held width with the fill unchanged: the flyer check-in and the report form (`Sending…`), the admin email cards (Check and Send), the landing launch panel, every Add a friend (friends head, pod add friends, Home friends section, the first-run friends row: `Making a link…`), and deck and game Delete (`ui/delete-confirm` `pendingLabel`, `Deleting…`). `admin/override-controls.tsx` Clear/Cancel is a different action, not a waiting word, and stays. The deck/play/friends cohesion round (`design/design_handoff_the99_cohesion_deck_play_friends`) brought back Invite by email, the invite chooser's first card (`social/invite-sheet` `onPending`), the partner and Change commander Confirm (`Changing…`), Log a game's Save, the signature picker's Saving line and the join flow's Send code, Confirm and Continue. Help me choose's paid read (Find commanders; the read panel draws no press while it reads since 2026-12-22) says `Reading…` and keeps its fill. The last of them came back with Hugh's words on 2026-12-20: Show an invite QR and Make a new QR (`Making a QR…`), the flyer list's press (`join-flow` `listPress`, `Sending…`), the friend and link landings' Accept (`Accepting…`), Join The 99 (`Opening…`) and Withdraw request (`Withdrawing…`), and the folder, friend-remove and pod panes (`shelf-menu`, `friends-list`, `pod-menu`: `Deleting…`, `Removing…`, `Leaving…`, and `Deleting…` for Leave and delete). Invite by email, Make a new QR and the join and auth presses (`join/join-parts` `press("busy")`) keep their fill while waiting. The copy-editor tray Submit and the sign-in and sign-up flows' `Sending code…` / `Checking…` already swap.

The global `aria-busy` strip is a background, so an inset `box-shadow` hairline paints over it (at 1.5px it is gone). A control ringed that way draws `BusyEdge` as a child instead.

## A list or panel being read (Hugh, 2026-12-22)

"We should have a better loading state than plain text (e.g. Looking...). This is required across the app."

- **Nothing on screen yet**: draw the shapes of what lands, with the real rows' own classes, so nothing moves when it does. `LoadingShapes` breathes them (`anim-skeleton`, still under reduced motion) and says the words to a screen reader; `LineShape` is one line of text as a bar inside that line's height.
- **A form being read** (Suggested changes, 2026-12-23): the form's own titles stand from the first frame, its controls are shapes, and what already works before the read (the focus line, the way back to History) is itself (`decks/suggested-waiting.tsx`). The section carries `data-tool-waiting`, so the Tuning hub shows it at the press instead of holding the panel transparent.
- **A count or a list being read** (Mana Balance, Proposed cuts, History, 2026-12-24): the same, sized from what the page already holds: a row per deck color, the rows the count's own rules will draw (`expectedCountRows`), a row per run the hub counted (`mana-waiting.tsx`, `cuts-waiting.tsx`, History's `RowsWaiting`). No delay before the shape: it answers the press. The hub lets its held height go when the shape mounts, so the page settles once. A History filter press keeps the rows, with the busy edge on the filter.
- **A sheet opened by a press**: it opens in the frame of the press on those shapes, and one opened earlier this session draws its last answer instead (`code-rules.md`, "A sheet opens at the press").
- **Something already stands** (a search over a list): it stays at full ink (K7), the busy edge runs on the field, and only a count nobody has computed becomes a bar (Set collections' search).
- **Text on purpose**: a control's waiting word (`Saving…`) and a short note beside content already on screen (the plan card's working line, the Fits door, the cart's friend filter). The card search's Searching line stays over its shapes or rows, under the sweep. Internal tools (the scan lab, admin) are out of scope.
- A full empty state takes a mark from `ui/empty-marks.tsx`. A one-line "no results" inside a search box or menu stays text (the 2026-12-20 audit).
