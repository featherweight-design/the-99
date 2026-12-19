# Readiness Review — Maybeboard: send from Find a deck for it

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-19
**Related ticket(s):** none (addendum to `design/design_handoff_the99_maybeboard/`, approved R1b 2026-12-19)
**Plan PR target:** TBD

## Summary

The addendum can be built as drawn on main today. Every frame is the shipped `FitsViewDrawing` with a small, props-only
diff, at phone 390 and the desktop details pane, for rest, a read-row send, a list send, and both together. The server
side already exists: `parkCard` and `unparkCard` are owner-checked server actions that take any deck id and revalidate
that deck's surfaces, so they work from card details on any page, and a card on a deck's Maybeboard is still an open
candidate in `loadFits` (it only checks `deck_cards`). Two small backend additions are needed and both are named by the
handoff itself: the `fits` source (one migration widening `deck_maybe_cards_source_check`, as 0301 did for `list`, plus
`MAYBE_SOURCES` and the schema's `check`), and one boolean per candidate deck in `loadFits` saying its Maybeboard holds
the card (M5). Nothing needs a Design round. The plan PR records the clarifications below as decisions, all settled by
patterns the handoff or the shipped code already draws.

## Per-dimension findings

### 🗺️ Scope clarity

- [✅] Boundary is clear: two presses (read row M1/M2, free-list square M3), the picker inherits the square (M6), the
  landing demo is out of scope. No new copy.
- [✅] Non-goals stated: no line under a sent row, no `Open the deck →`, no toast, no copy claim, no credit (R1b, M4).
- [🟡] No open-questions section; the one real open point (lit press on a stale or changed row, see Item 3) is settled
  by the shipped pattern.

### 🎭 State coverage

- [✅] Phone and desktop drawn for every state: rest, read-row sent, list open, list sent, both sent (12 frames).
- [✅] Loading, empty, failed list and signed-out are unchanged from the shipped view (the view is signed-in only; the
  demo passes no `onMaybe`, so it draws none).
- [🟡] Refusal not drawn. The row's own `MutationError` line (W3) is the shipped pattern for both the read row and the
  free list; the words come from the server (`maybeCopy.error.*`), see Item 4.
- [🟡] Held state (another write in flight) not drawn. The shipped `held()` rest look applies, as on the pair and Add.
- [🟡] The picker (M6) is not drawn separately. It draws the same `FitsRows`, so the drawn square applies as is.
- [✅] M5 opening lit is drawn by the same lit frames; the read and list both draw it from one state (Item 1).

### 🔌 Data contract

- [✅] `parkCard(deckId, oracleId, source)` and `unparkCard(deckId, oracleId)` (`src/app/decks/maybe-actions.ts`) are
  owner-checked, validate input, return refusals in words, and need no deck page. They do not depend on the deck page's
  `useDeckMaybe` handle (which is null outside a deck page; `card-modal-maybe.tsx` draws nothing there).
- [✅] `parkFor` refuses a card the deck holds or leads, enforces `MAYBE_LIMIT`, and is idempotent (a double press is
  one card). `unparkFor` on a card not on the box answers `changed: false`.
- [✅] The `deck_cards` insert trigger clears the box row when Add or Swap in lands, so a later Add never leaves the card
  in both places; the drawn rule (Add unavailable while parked) means it is never reached from here anyway.
- [🟡] Source: `fits` is not in `MAYBE_SOURCES` nor in `deck_maybe_cards_source_check` (0291, widened by
  `0301_maybe_source_list.sql`). Needs one new migration (drop and re-add the check, as 0301), the `check` in
  `src/db/schema.ts`, and `MAYBE_SOURCES`. Backend work, may land before the UI.
- [🟡] M5: `FitsRead` / `FitDeck` carry nothing about the Maybeboard today. `loadFits`'s deck query (raw SQL, already
  aliased `d`) can add one `exists (select 1 from deck_maybe_cards m where m.deck_id = d.id and m.oracle_id = ...)`
  column, carried onto `FitDeck` by `shapeFits`. `FitsReadPanel.fits` is the same `loadFits` result, so one field serves
  the read rows, the free list and the picker. The landing demo's fixtures that build `FitDeck` need the field too.

### 🧱 Codebase fit

- [✅] Every token exists: `--accent`, `--accent-text`, `--border`, `--border-strong`, `--fg-muted`, `--fg-locked`.
  The lit look (accent edge, 18% accent wash, `--accent-text`) is `card-modal-maybe.tsx`'s and the quick-add cell's.
- [✅] Components exist and are reused: `MaybeMark`, `MutationError` (`ui/mutation-error`), `held`/`waiting`
  (`ui/pending-mark`), `maybeCopy.send`, `sendAria`, `onBoard`, `onBoardAria`. No new string.
- [✅] Unavailable look follows the rule: native `disabled` at 0.5 on Swap in, Add only and the list's Add, as the read
  row already does for the pair.
- [🟡] M3 says the square is "the quick-add bar's Maybeboard square", but the shipped quick-add cell's rest edge is
  `--border-strong` at 36px desktop; the addendum draws `--border` at 32px. Follow the drawing (Item 5).

### ♿ Cross-cutting

- [✅] Toggle semantics: `aria-pressed` with `onBoardAria`/`sendAria`, and the square carries `title`. Focus ring comes
  from the global `:focus-visible` rule (F3); nothing here adds `active:` or bare `focus:`.
- [✅] Press class stated: Instant, optimistic, rollback with the row's line (M4), matching the registry's Maybeboard
  row. The PR adds or extends a `press-registry.md` row naming `read-row.tsx`, `fits-rows.tsx`, `fits-view.tsx`,
  `fits-picker.tsx`, and runs the 2 s held-reply probe.
- [✅] Error placement: fits rows are listed under W3 in `error-placement.md`; the line under the row is correct.
- [✅] Performance: one `exists` subquery per deck on an indexed primary key (`deck_id, oracle_id`); no extra round
  trip. A park must not re-read the list or mark copies spent (Item 6).
- [🟡] Analytics: none stated, and the Maybeboard's other presses capture none; the stored `source = 'fits'` is the
  record. No telemetry planned.
- [🟡] Label in name: the visible words `Send to Maybeboard` are not a contiguous part of `Send {card} to Maybeboard`.
  This is the shipped card details press as is; keep parity, note it for a later accessibility pass.

### ⏰ Drift from reality

- [✅] Drawn from main abf18783. Since then only `MutationError`'s import path moved (`decks/` to `ui/`) in
  `read-row.tsx` and `fits-rows.tsx`; nothing else in the touched files changed.
- [✅] Every named file, component, prop and copy key exists as named (`RowAct`, `FitsRows`, `FitsViewDrawing`,
  `ReadRow`, `setFitsFor`, `useFitsList`, `maybeCopy`, `MAYBE_SOURCES`, migration 0301).

### 📝 Decision log

- [✅] Calls M1 to M6 are numbered and approved (R1b, Hugh, 2026-12-19); R1b's two removals are recorded with reasons.
- [✅] `proposal.diff` is marked reference, not code; the fixture's `onMaybe` and `maybeFor` are marked stand-ins.

## Gaps requiring a Design round-trip (Orange/Red only)

None.

## Eng-side clarifications (Yellow only)

- Item 1: One parked state per deck feeds both surfaces. A deck can appear as a read row and as a free-list row; sending
  from either lights both. It starts from the server's new `FitDeck` field (M5) and is overlaid by this visit's presses,
  kept in the provider's `FitsViewMemory` so a card opened over the view and closed keeps it, as `acts` does. The
  drawn `RowAct { kind: "maybe" }` is the read row's view of that state.
- Item 2: Source `fits` for both presses (read row and list square, view and picker), via one migration modelled on 0301.
- Item 3: A lit press stays pressable to take the card off, even on a stale, changed or settled row. M5's text says
  these rows keep the press unavailable, but the diff keeps a lit press enabled (`... && !parked`) and that is the
  shipped rule for the pair (`swapOff && !swapped`). An unlit press on such a row is unavailable, as drawn.
- Item 4: Refusal words come from the server's `message` (`maybeCopy.error.inDeck`, `full`, `fallback`), drawn as the
  row's `MutationError`. `ReadRow.refused` gains a `"maybe"` kind carrying its message; the free list's `refused`
  (today a deck id with fixed `addRefused`) carries the message too. A thrown action falls back to `error.fallback`.
- Item 5: The list square is drawn as the addendum shows it (`--border` edge, 44px phone, 32px desktop, 7px radius),
  not copied from the quick-add cell's `--border-strong` and 36px.
- Item 6: A park or unpark is not a copy write: it does not set the list's `wrote`, does not re-read the list, and does
  not change the copies line. It shares the list's one-at-a-time `claim`, so while another write is in flight the press
  is held (rest look, `aria-disabled`), as Add and the pair are.
- Item 7: Opened over the reader's own deck page, a send to that same deck goes through `parkCard` like any other; the
  action's revalidation refreshes the page's box from props. No routing through the deck page's `useDeckMaybe` handle.
- Item 8: The picker (M6) gets the square with the same state and refusal handling as the view's free list; it has no
  read rows.

## Decisions inherited

- Parent handoff: the Maybeboard never touches Analysis, the bracket, Shopping, the buy list, availability or claims; a
  card in the 99 is never on the box (trigger plus `readMaybe`).
- Play-test addendum: no toasts for Maybeboard moves (P2), optimistic presses (P4).
- R1b (Hugh, 2026-12-19): no line under a sent row saying where the card went; no `Open the deck →` after a list send,
  since the deck's name already links to the deck.
- M4: both presses show with or without a free copy, including to-buy rows; no credit.
- Repo rules: Instant press class, W3 line under the row, unavailable is native `disabled` at 0.5, focus ring only on
  `:focus-visible`, mobile and desktop parity in the same PR.
