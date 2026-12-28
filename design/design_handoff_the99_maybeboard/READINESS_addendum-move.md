# Readiness Review — Maybeboard: move deck cards to the Maybeboard (addendum-move)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-17
**Related ticket(s):** #3895 (addendum to the Maybeboard handoff; parent READINESS and `addendum-playtest/`)
**Plan PR target:** TBD

## Summary

The addendum is buildable on today's main. Every surface is drawn at 390 and 1300 in List and Card view: deck rows and tiles, Maybeboard rows and tiles, the menu open, the sent slot, and Lock cards mode. Each call (N1–N8) says what it decides. The backend already ships the move: `sendCardOut` returns a `promote` undo token, and `undoMaybeMove` reverses the whole move. The one schema change (`list` in the source check) is small. Drift since 92558d45 is limited to one unrelated commit (price history, migration 0299), and `proposal.diff` still applies cleanly to 191a1100 (`git apply --check` passes).

What stops a Green is a set of engineering decisions that the handoff, or the reference diff, leaves open or gets wrong against the code. None needs Design:

- multi-copy non-basic cards;
- the refusal path, which in the diff draws two toasts where N8 asks for a line under the row (W3);
- keyboard and focus behaviour of the desktop panel;
- the spoken announcement after a send;
- how the slot tells a send from a remove;
- the box limit on sends.

Next step: the plan PR records each clarification below as a decision.

## Per-dimension findings

### 🗺️ Scope clarity

- ✅ The boundary is explicit:
  - deck rows and tiles (N1–N4), Maybeboard rows and tiles (N5), Lock cards (N6), exclusions (N7);
  - the press class and probe duty (N8);
  - the two superseded pieces of earlier handoffs (box *Add to deck* and ✕, tile Add foot).
- ✅ Non-goals are stated: no per-card Lock row (Hugh-approved), no new button in Card details, no toast.
- 🟡 Multi-copy non-basic cards are not in scope or in the non-goals. Examples are Relentless Rats, Shadowborn Apostle and Persistent Petitioners at `quantity > 1`. N7 excludes basic lands by their stepper, but these rows have no stepper (`decklist-row.tsx:219-221`, `deck-card-tile.tsx:164`). They would get the ⋮ and its Send row, and the server refuses the send (see Data contract).
- 🟡 No open-questions list. The Lock-per-card question in `Main.dc.html` is closed by N6, so nothing is pending.

### 🎭 State coverage

- ✅ Phone and desktop are drawn for every surface:
  - List: menu, sent, box, lock mode;
  - Tiles: menu, sent;
  - Maybeboard: list and card view, menu open;
  - close-ups of rest, menu and box.
- ✅ The menu-open, sent (`m3-sent-390`, deck count 99→98, group count 26→25) and Lock cards mode (`m3-lockmode-1300`, unchanged) states are drawn. The locked-card-at-rest state (lock in the ⋮ column) is drawn too.
- 🟡 The refusal state is described (N8: "the row comes back with the line under it (W3)") but not drawn. The drawn pattern settles it: `MutationError` under the row, as `decklist-row.tsx:950` draws for a stack. A tile refusal follows the same pattern (`deck-card-tile.tsx:640`).
- 🟡 Undo refused after a send is not described. Nearest pattern: the spent slot's own refusal (`UndoShell` `error`, `spent-slot-undo.ts` → `shell.reportFailure`).
- 🟡 A pending send (the server answer outstanding while the slot already reads *on the Maybeboard*) needs no drawing, because N8 makes it Instant. Undo pressed before the answer must wait for the token. `deck-maybe-context.tsx:131` `undo()` already awaits `moves.current`.
- 🟡 Multi-copy non-basic rows (above) are not drawn. Their ✕ today speaks "Remove one copy" (`decklist-row.tsx:613-616`, `deck-card-tile.tsx:626-629`), and the drawn menu's *Remove from deck* row does not cover that.
- ✅ Signed-out and other-reader cases cannot arise. The box and the ⋮ exist only when `DeckMaybeProvider` has cards, and the page reads them for the owner only (`src/app/decks/[id]/page.tsx:419-425`). A read-only list renders `ReadOnlyCardTile` and no ✕ (`decklist-group.tsx:122`, `decklist-row.tsx:918`).

### 🔌 Data contract

- ✅ `sendCardOut(deckId, oracleId, source)` exists (`src/app/decks/maybe-actions.ts:54`).
  - It is owner-only, validates its input and returns `{ ok, changed, undo }`.
  - `sendOutFor` returns `undo: { op: "promote", … }` (`src/lib/decks/maybe.ts:154`).
  - `undoMaybeMove` → `promoteFor` puts the card back into the 99 and deletes the box row.
  - N3's "Undo reverses the whole move with the move's undo token" is therefore met by shipped code.
- ✅ A locked card is refused server-side in the same transaction (`maybe.ts:148`, `lockedCardsCopy.remove.refused`), which backs N6.
- 🟡 **Multi-copy refusal.** `sendOutFor` refuses `quantity > 1` with `maybeCopy.error.inDeck` ("That card is already in the deck.", `maybe.ts:142-144`). That is the right refusal in the wrong words, on a press the menu would offer. The plan must hide Send (or the ⋮) for `quantity > 1`; see clarification 1.
- 🟡 **Box limit.** `sendOutFor` never checks `MAYBE_LIMIT` (200), but `parkFor` does (`maybe.ts:93-94`). Until now the only sends were Proposed and Suggested cuts. The ⋮ makes any of the 99 a send, so the box can grow past its cap. Add the same count check with `maybeCopy.error.full`.
- 🟡 **Migration.**
  - `MAYBE_SOURCES` → add `list` (`maybe.ts:31`).
  - Edit the `deck_maybe_cards_source_check` in `src/db/schema.ts:1090` and its comment at :1081.
  - Generate migration **0300** (0299 is now `price_history`; journal at `drizzle/meta/_journal.json`).
  - The constraint was created in `drizzle/0291_maybeboard.sql:7`. Widening it is a drop-and-add on a small table.
  - It applies in the Vercel production build through `MIGRATE_DATABASE_URL`, so the code and the migration can share one PR.
  - `parseMaybeUndo` accepts `list` automatically through `isMaybeSource`.
  - `proposal.diff` contains neither the schema edit nor the migration.
- ✅ `MaybeCard.typeLine`: `cards.type_line` is `notNull` (`schema.ts:58`). The field can be typed `string`, not `string | null` as the diff has it. Two test fixtures need the field (`maybe-box.test.tsx`, `quick-add-bar.test.tsx`), as the diff shows.
- 🟡 **Undo restores a fresh add.** `promoteFor` calls `addCardToDeckFor(…, { relock: false })`, which loses the printing, foil, proxy and tags the deck row had. This is the same loss the ✕'s Undo has today (`spent-slot-undo.ts` → `wiring.addCard`, with `proxied: false` in the optimistic restore), so it is parity, not a gap. Record it as accepted.

### 🧱 Codebase fit

- ✅ Reuse is as named:
  - `ANCHORED_PANEL_CLASS` and `useAnchoredPanel` (`src/components/ui/anchored-panel.ts:55,178`);
  - the deck menu's 38px `ITEM` (`deck-card-overflow.tsx:45`, needs `export`);
  - `DeckMenuSheet` and `SHEET_ROW` (`deck-menu-sheet.tsx`, props `deckName` / `commanderName` reused as name / type line);
  - `UndoShell` and `UndoTile`, `useSpentSlotUndo`, `useMarkSlotSpent`, `useRemoveOptimisticCard`.
- ✅ The tokens drawn all exist: `--border-dashed`, `--fg-body`, `--danger`, `--elevated`, `--fg`.
- ✅ The exclusions match code (N7):
  - Commander: `commanderRow` branch, `decklist-row.tsx:918-927`.
  - Basics: `stepperOn` with `atOne={removeSlot}`, :928-940.
  - Shopping: `inShopping`. The diff gates `!inShopping`.
  - Read-only and `hideRemove`: :918.
  - Lock cards mode: :895, and the tile at :580.
  - Locked at rest: `lockedSlot`, :625-633. The tile has an empty column at :605-607.
  - The diff's `cardMenu ?? removeSlot` sits in the final branch only, so every exclusion holds.
- 🟡 **Refusal path in the diff is wrong for N8.**
  - `maybe.out` goes through the provider's `run`, which raises `DeckRefusalToast` on any refusal (`deck-maybe-context.tsx:55-69, 180`).
  - The row then calls `reportRemoveFailure`, the builder shell's *removal-failed* toast (`builder-shell.tsx:1441-1455`). That toast is in the wrong words for a send.
  - The result is two toasts, neither a W3 line.
  - The plan must give `out` a variant that returns the refusal message instead of toasting it. The row then brings the card back (drop the spent slot, as `reportRemoveFailure` does) and draws `MutationError` under the row or tile.
  - `error-placement.md:47` lists builder-shell removal under W4, so this send is deliberately stricter than the ✕. Say so in the PR.
- 🟡 **Slot kind is inferred, not recorded.** The diff decides "sent" against "removed" in `UndoRow` and `UndoTile` by `maybe.holds(card.oracleId)`. A card removed by ✕ and later parked from search would flip its slot to *on the Maybeboard*, and its Undo would reverse the park. Record the kind at `markSlotSpent` time instead, either as a `kind` on the shell's spent slot or as a set of sent ids in the maybe provider keyed by `moves`.
- 🟡 **Second-press guard.** The ✕ is wired `onClick={isPending ? undefined : handleRemove}` (`decklist-row.tsx:607`, `deck-card-tile.tsx:614`). The diff's menu rows call `handleRemove` and `handleSend` unguarded. Keep the guard.
- 🟡 **Sheet rows.** The diff's sheet rows lack `data-sheet-row`, which the sheet's cap measures (`deck-menu-sheet.tsx` `useCappedBody`). With two rows this is harmless, but add it for parity with `deck-card-overflow.tsx:157-163`.
- ✅ Copy goes in `src/lib/copy/maybe.ts` as `cardMenuCopy` and `maybeCopy.undo.sent`, which follows convention. Wording goes to copy-review, including:
  - the slot's Undo aria, which the diff leaves as `addPanelCopy.undo.actionAria` "Undo removing {card}", while `maybeCopy.undo.actionAria` "Undo moving {card}" exists;
  - the box tile losing `copy.row.addShort`.
- 🟡 `proposal.diff` comments still say "R2 … on a row it sits beside the ✕" (`card-menu.tsx` header, `className` prop doc). R3 folds the ✕ in. Strip stale comments when building.

### ♿ Cross-cutting

- 🟡 **Menu semantics.**
  - Follow `deck-card-overflow.tsx:702-710`: no `aria-haspopup`, no `role="menu"`, and `aria-expanded` with `aria-controls`. These are plain buttons in a panel, as the diff does. Do not add `role="menu"` without arrow-key navigation.
  - The trigger names the card ("More for {card}"), as the deck ⋯ names its deck.
- 🟡 **Desktop Escape and focus return.**
  - The diff's panel closes on Escape and on pointer-away, but leaves focus where it was. On Escape, focus must go back to the ⋮, as `handleClose` does (`deck-card-overflow.tsx:470-476`).
  - On open there is no focus move into the panel. Tab order reaches the rows only because the panel sits in the DOM right after the trigger. It is `position: fixed` when placed, so the DOM order is still after the trigger. Acceptable, but state it.
  - The phone sheet already traps focus, handles Escape and Back, and returns focus through `useDialogA11y` and `returnFocusRef` (`deck-menu-sheet.tsx:49`).
- 🟡 **Focus after Send or Remove.** The trigger unmounts with the row, so the sheet's `returnFocusRef` has nothing to return to and focus falls to `body`. The ✕ has the same problem today: the deck `UndoRow` passes no `undoRef`. `UndoShell` offers `undoRef` (`src/components/ui/undo-row.tsx:41-44`). Use it: a keyboard send lands on the slot's Undo and rings by F5 (`data-ring` only after a keyboard press).
- 🟡 **Focus ring.** By `focus-rule.md`, the ⋮ is an "Icon button (no drawn box)": a 32px square centred on the glyph, radius 8 (F4). The row ⋮ is a 26px-wide, full-height button, and the caption one is 44 or 32px wide. The global `:focus-visible` ring would hug the hit box. Draw the 32px square, then pin it with `ui/focus-rule.test.ts`. The diff's open state (`bg-elevated`) is a fill, not a ring, so it is fine. No `active:` ring.
- 🟡 **Screen-reader announcement.** `markSlotSpent` drives the shell's live line `addPanelCopy.undo.announceRemoved` ("{card} removed · … · undo available", `src/lib/copy/decks-builder.ts:385`). A send would be announced as a removal. Add a sent variant (copy goes to copy-review).
- 🟡 **Telemetry.** The handoff states no expectation, and no Maybeboard move captures a PostHog event today (only `captureClientError("maybe.move")`). Decide in the plan, either way. The `source = 'list'` column already lets the database measure adoption against `cuts` and `suggested`.
- ✅ **Performance.** Instant and optimistic, with one server action. The menu is mounted only while open, so the list draws a ⋮ button per row and no panel. Fine at 99 rows.
- 🟡 **Press registry.**
  - Add a row for "Deck card ⋮ Send to Maybeboard" (Instant), citing `card-menu.tsx`, `decklist-row.tsx`, `deck-card-tile.tsx` and `deck-maybe-context.tsx`.
  - Its probe holds the action reply 2 s and asserts the slot reads *on the Maybeboard* within a frame. Without `maybe.out` outside `run` it must fail. Extend `pnpm probe:maybe-box` or add `probe:maybe-move`.
  - Update row 63 (deck card ✕) to name the menu's *Remove from deck*, and the Maybeboard row to name the box ⋮'s two rows.

### ⏰ Drift from reality

- ✅ Main moved 92558d45 → 191a1100 by one commit ("Keep a daily price history", #3900), which touches `schema.ts` and adds migration 0299 only. Every file in the diff is unchanged, and `git apply --check proposal.diff` passes on current main.
- ✅ Every named file, component and export exists as named:
  - `decklist-row.tsx`, `deck-card-tile.tsx`, `deck-card-undo-tile.tsx`, `maybe-box.tsx`, `deck-maybe-context.tsx`, `deck-maybe-handle.ts`, `spent-slot-undo.ts`, `deck-card-overflow.tsx`, `deck-menu-sheet.tsx`, `anchored-panel.ts`, `lock-cards*.tsx`;
  - `sendCardOut`, `MAYBE_SOURCES`, `deck_maybe_cards_source_check`, `UndoShell`, `UndoTile`, `useDeckMutation`, `useMarkSlotSpent`.
  - `ITEM` is not exported yet; the diff exports it.
- 🟡 The migration number has moved: it is now 0300, not whatever was next at 92558d45.

### 📝 Decision log

- ✅ Locked calls N1–N8 are recorded. N6 carries Hugh's approval (no per-card Lock row), and N3 cites the play-test P2 ruling (no toast). The parent `READINESS.md` records the addendum as approved by Hugh R3 on 2026-12-14. That is Design approval, and this audit is the readiness verdict on top of it.
- ✅ Copy is marked DRAFT for /copy-review. The diff is marked reference-only.
- 🟡 N8's instruction ("call `maybe.out` OUTSIDE `useDeckMutation`'s `run`") is an implementation note in a design call. Keep it as a build note, pinned by the 2 s probe.

## Gaps requiring a Design round-trip (Orange/Red only)

- None.

## Eng-side clarifications (Yellow only)

1. **Multi-copy non-basic cards (`quantity > 1`, no stepper).** The server refuses the send (`maybe.ts:142-144`). Decision: no ⋮ on such a row or tile; the ✕ stays with its "Remove one copy" aria. This follows N7's own "Shopping rows (the ✕ stays)" pattern. The alternative, a ⋮ whose only row is *Remove from deck*, is weaker.
2. **Send refusal placement.**
   - `out` returns the refusal message instead of raising `DeckRefusalToast`, and the row does not call the shell's removal-failed toast.
   - The row or tile comes back and draws `MutationError` under itself (W3, N8). This follows the stack line at `decklist-row.tsx:950` and `deck-card-tile.tsx:640`.
   - An Undo refusal stays the slot's own line (`UndoShell` `error`).
3. **Slot kind.** Record "sent" when the slot is spent rather than inferring it from `holds()`, so a later park from search cannot relabel a ✕ slot or hijack its Undo.
4. **Box cap on sends.** Add the `MAYBE_LIMIT` count check to `sendOutFor`, refusing with `maybeCopy.error.full`. This follows `parkFor`.
5. **Migration.** `MAYBE_SOURCES += "list"`, the `schema.ts:1090` check and comment, and `drizzle/0300_*` widening `deck_maybe_cards_source_check`, all in the same PR as the code.
6. **Keyboard.**
   - Desktop Escape returns focus to the ⋮ (`handleClose` pattern).
   - After a pick removes the row, focus goes to the slot's Undo through `undoRef`, with the ring only after a keyboard press (F5).
   - No `role="menu"` and no `aria-haspopup` (`deck-card-overflow.tsx:702` precedent).
7. **Focus ring.** A 32px square on the ⋮ glyph, radius 8 (`focus-rule.md`, icon button with no drawn box). Covered by `focus-rule.test.ts`.
8. **Second-press guard.** Menu rows keep the ✕'s `isPending` guard.
9. **Live announcement.** Add a "sent" variant of `announceRemoved` and switch the slot's Undo aria to the move wording. Both strings go to copy-review.
10. **Telemetry.** Decide whether the send and the box ⋮ rows capture a PostHog event. The default is none, matching every other Maybeboard move, with adoption read from `source = 'list'`.
11. **Press registry and probe.**
    - New Instant row for ⋮ Send.
    - Update the deck ✕ row (63) and the Maybeboard row.
    - A 2 s held-reply probe at 390 and 1300 that fails with `maybe.out` moved inside `run`.
12. **Accepted parity.** Undo of a send re-adds a fresh copy: printing, foil and proxy are lost, as with the ✕'s Undo today.

## Decisions inherited

- One end control per row: the ✕ folds into the ⋮ as *Remove from deck*, in `--danger` and last. The ⋮ is drawn at rest on desktop tiles too (N1, N4).
- Desktop uses the deck ⋯ anchored panel with 38px rows. Below 768px it uses `DeckMenuSheet`, headed by the card's name and type line (N2).
- The sent state is the row's own spent slot, *{card} on the Maybeboard · Undo*. Undo reverses the whole move. No toast (N3; play-test P2 and P3).
- Maybeboard rows and tiles get one ⋮ (*Add to deck*, then *Remove from Maybeboard* in red). The tile's Add foot goes, and the box's spent slots are unchanged (N5).
- Lock cards: no per-card Lock row (Hugh). A locked card shows its lock in the column and has no menu. Lock cards mode is unchanged (N6).
- No ⋮ on the commander, basic lands, Shopping rows, read-only lists or another reader's deck. No new button in Card details (N7).
- The send is Instant and optimistic. A refusal is a W3 line under the returned row (N8).
- New source `list`, one migration. `MaybeCard.typeLine` is added for the sheet head.
- Copy is DRAFT pending /copy-review. `proposal.diff` is reference only.
