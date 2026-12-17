# Readiness Review — Per-deck card tags

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-17 (cold read by a fresh subagent, per `readiness-review`)
**Related ticket(s):** design PR #3902 (R1, R2 and R3 in one handoff). It depends on PR #3905, the build of the card ⋮ menu, which is not merged yet. That menu's design addendum is PR #3895 (`design_handoff_the99_maybeboard/addendum-move/`). The MDFC By role bug #3899 is out of scope.
**Plan PR target:** TBD

## Summary

The handoff can be built as drawn on the code of #3905, with the clarifications below. The scope is tight and every call (T1–T11, X1–X5, Y1–Y4) has phone and desktop frames. The tokens and primitives it uses all exist. The anchored panel already does R3's flip and cap (Y1). The grouping switch, the group-head fold and the toast frame are reusable as they are.

What is not settled is mostly on the eng side:

- **Deleting a slot must not cascade off `deck_cards`.** A version restore or discard, and a precon apply, delete and re-insert every row. A cascade from that table would wipe a deck's tags.
- **`the99:deck-grouping` is shared with Suggested changes.** Widening the validator to accept `"tag"` changes that surface too.
- **Tagging while reading By tag unmounts the row the open ⋮ hangs from.** This state is not drawn, and it is the most common way people will tag.
- **Some cards cannot be tagged at all.** Basic lands on the stepper, multi-copy stacks and commanders have no ⋮. Locked cards are the only case the handoff raises (Q1).
- **The refusal states are placed by the rules but not drawn.** Refusals of Rename, Delete and Undo, and the rename collision case, are missing. The Delete toast's refusal also has no copy that names the tag.

**Only the unbuilt menu blocks work.** Three of the four files that `proposal.diff` patches against #3905 no longer apply as written. Next: #3905 merges, then a plan PR records each clarification below as a decision. Copy goes to `/copy-review`. Backend work (table, migration, actions) can start now.

## Per-dimension findings

### 🗺️ Scope clarity

- [✅] The boundary is clear. Tags organise only, and T10 lists every figure they never move. Roles stay with the classifier, and #3899 is explicitly out.
- [✅] Non-goals are stated: no tag chip on rows or tiles (T9), no tag library (X2, X5), no import or export (Q2), no friend view (Q3).
- [✅] Open questions are logged as Q1–Q3, each with a recommendation. Hugh approved the design at R3 but has not ruled on Q1–Q3. The plan proceeds on the recommendations and records them as tentative.
- [🟡] Which cards can be tagged is not stated beyond locked cards (Q1). On #3905 the ⋮ is drawn only when `maybe !== null && !stepperOn && !inShopping && card.quantity <= 1` and the card is not locked (`decklist-row.tsx:656-674`, `deck-card-tile.tsx:626-633`). Commanders draw no row in the type and role groups at all (`decklist.tsx` `orderedIds` comment). So basic lands on the stepper, multi-copy stacks and commanders cannot be tagged in R1 and always sit in *No tag*. See clarification 6.

### 🎭 State coverage

- [✅] Phone (390, plus 360 for the switch) and desktop (1300) are drawn for every surface: the Tags step, New tag…, From your other decks, typing to narrow, By tag, the *No tag* fold, the empty states (T8, X4), the tag group's ⋮ with Rename and Delete plus its toast, card view, and the many-tags panel (mid-page, near the foot, short window, typed).
- [✅] Empty states are drawn: a deck with no tags, no tags anywhere, and no match while typing.
- [✅] Loading needs no state of its own. Tags and the other-decks list arrive with the deck page payload, and every write is Instant.
- [✅] Signed-out needs nothing. Deck pages are signed-in only. Friend decks use their own route and component (`src/app/friends/[publicId]/decks/[deckId]/`), not `Decklist`, so Q3's "not shown" is the default.
- [🟡] Tagging from a row while reading By tag is not drawn. Every Tag board frame is "list view, By type". Under By tag, the first tick on a *No tag* card moves it out of that group, and unticking the group's own tag does the same. Either way the row holding the open `CardMenu` unmounts, and the panel or sheet closes after one tick. `useAnchoredPanel` only follows an anchor that moves within the same instance. See clarification 1.
- [🟡] Refusal states are not drawn: a tick (T3 names W1), create, rename, delete and undo. `error-placement.md` settles where each one goes. See clarification 7.
- [🟡] Renaming onto a name that already exists in another case (Landfall → "wincons" when Wincons exists) is not covered. The unique index on `(deck_id, oracle_id, lower(tag))` would reject it for any card carrying both tags. See clarification 4.
- [🟡] Shopping under By tag (T10) is stated but not drawn. A card carrying two tags shows as two Shopping rows. The *No tag* fold rule (T6) for Shopping is not stated. See clarification 8.
- [🟡] A card under several tags shows in several groups. Three things follow and are not covered:
  - `orderedIds`, which drives the card modal's Prev and Next, would hold duplicates.
  - The sent slot ("{card} on the Maybeboard · Undo") would draw in every group the card sat in.
  - `receiptHome(card, grouping: "role" | "type")` has no By tag case. It places swap receipts in Shopping at `decklist.tsx:120` and `:1068`, and `proposal.diff` does not touch it.

  See clarification 9.

### 🔌 Data contract

- [✅] There is no tag backend today. The handoff asks for one new table and one migration, which is in reach. The From your other decks read (X5) comes from the same table by joining the reader's own decks. It is a same-user read, so the `src/lib/social/` rule does not apply.
- [🟡] **"Cascade on the deck slot" would destroy tags.** `deck_cards` is keyed `(deck_id, oracle_id)`, so a composite foreign key with `ON DELETE CASCADE` is possible. But these writers delete every row of the deck and re-insert:
  - `versions.ts:385` (restore and discard)
  - `precons/upgrade/apply.ts:149`
  - `precons/upgrade/deck-apply.ts:115,180`

  A cascade there wipes every tag in the deck. The codebase's pattern for "one deck's statement about one slot" is `deck_proxies`, `deck_printings` and `deck_locks`:
  - a foreign key to `decks` only, with cascade;
  - a reconcile prune (`pruneOrphanProxies`) that every `delete(deckCards)` must call, which `prune-proxies.test.ts` enforces;
  - membership-scoped reads.

  Removal followed by Undo or Put back is a further question. Locks keep a dormant row for that case (`removed_at`, plus the `never_cut` insert trigger). See clarification 2.
- [🟡] **The grouping preference will accept `"tag"`, and that leaks into Suggested changes.** The preference is only `localStorage` (`useStoredView(DECK_GROUPING_KEY, isDeckGrouping)` in `builder-shell.tsx:494`). Widening `isDeckGrouping`, as the diff does, is enough for the deck page. But `suggested-changes-run.tsx:152` reads the same key with the same validator. It passes the value to `groupLines(…, by: Grouping)` (`src/lib/tuning/v2/results.ts:122`, `"type" | "role"`) and draws a two-segment switch whose value would match no segment. Typecheck will catch it; the behaviour still has to be chosen. The landing demo passes `groupingInMemory`, so it is unaffected. The server renders By type, so a reader on By tag gets the same first-paint flash By role readers get today. See clarification 3.
- [🟡] Server rules are not stated: trim, the 24-character limit (`copy.max`, enforced in the action and with a check constraint), empty refused, and how the case-blind spelling is chosen. The data section says "this deck first, then other decks". There is no cap on tags per deck or per card, and none is needed for the UI, because R3 handles any count.
- [🟡] Delete's Undo is a client snapshot in the diff (`setMap(before)`), which overwrites any tag edits made in between. The server Undo should re-insert only the deleted rows, for cards still in the deck. See clarification 5.
- [✅] Account purge and deck delete are covered by a `deck_id → decks.id` foreign key with cascade, as every sibling table does.

### 🧱 Codebase fit

- [✅] Every token in `proposal.diff` exists in all six theme blocks of `globals.css`: `--danger`, `--fg`, `--fg-faint`, `--fg-muted`, `--fg-body`, `--border-dashed`, `--elevated`, `--surface`, `--bg`, `--border`, `--border-strong`, `--accent-text`, `--accent`, `--warning`. `pnpm check:tokens` should pass.
- [✅] Reuse is real:
  - `useAnchoredPanel` (flip and cap; width change triggers a re-place) and `ANCHORED_PANEL_CLASS`
  - `DeckMenuSheet` with its `step`, `onBackStep` and `mode` capped body
  - `SegmentedSwitch` (a segment takes a ReactNode `label` and an `ariaLabel`, so T5's short labels need no new API)
  - `DecklistGroupHeader`'s existing `toggle` and `headingId` fold
  - `Checkbox`, `TextField`, `PrimaryButton`, and `ToastFrame` / `useToastClock` from `edit-toast-frame`
  - the Filters panel's `max-h-[384px]` and 22px fade (`filter-panel.tsx:818,853`)
- [🟡] The diff's own toast root (a module-level `showDeleted` singleton in `TagToastRoot`) is mounted nowhere. `error-placement.md` W4 says deck pages use `DeckRefusalToast` in the deck toast stack (`DECK_TOAST_CLAIM`). The Delete receipt and its refusals should go through that stack.
- [🟡] Copy conventions:
  - **"Tag a card" already means something on this page.** `src/lib/copy/card-tags.ts` defines `TAG_A_CARD_WORDS = "tag a card"`, the `[[ ]]` card mention in Notes and the game log, on the same deck page as T8's line "No tags yet. Tag a card from its ⋮ menu: Tags." Raise this at `/copy-review`. It is not a Design gap.
  - Name the new copy file so it doesn't read as a sibling of `card-tags.ts`.
  - `"Tag · ${n} cards"` in `TagGroupMenu` is an inline literal and belongs in the copy file.
  - The Delete refusal and the Undo refusal need toast copy that names the tag (R7). Today the only refusal string is the generic "Couldn't save that tag. Try again."
  - "Tag" also already names the buy, proxy, auto and notice tags in code (`buy-tag.tsx` and others). Name components `deck-card-tags-*` or similar.
- [🟡] The fade's end colour is `--surface`, where the Filters panel uses `--surface-rail`. That is correct, because the anchored panel's ground is `--surface`. Record it so a reviewer doesn't "fix" it.

### ♿ Cross-cutting

- [✅] Accessibility is mostly specified:
  - the short segment labels keep their full spoken names (T5)
  - each tick has an `aria-label` with its tag, count and state
  - the head ⋮ is named "More for the {tag} tag"
  - the fold uses the header's `aria-expanded` and `aria-controls`
  - the toast is `role="status"`
  - text fields are 16px on touch
- [🟡] Focus is not specified at three points:
  - Entering the Tags step on desktop unmounts the pressed row, so focus drops to the body. Move it to the first tick or the kicker.
  - The diff's `close()` drops #3905's Escape-returns-focus-to-⋮ behaviour.
  - After Delete, the group and its ⋮ are gone. Focus goes to the toast's Undo, as `useLandOnUndo` does for the sent slot.

  The head ⋮ needs #3905's 32px `:focus-visible` ring square (focus rule F3), which the diff's `place="head"` branch predates.
- [🟡] Performance:
  - The other-decks read is one grouped query per deck page. Index `(deck_id)` and `(deck_id, lower(tag))`; it joins `decks` on the owner.
  - Rapid ticks on one card should serialise per card, as the fits picker does ("Writes run serialized per item"), so out-of-order replies can't roll back a later tick.
  - By tag duplicates rows, which is bounded by tag count and is fine.
- [🟡] No telemetry is asked for. Recommend none in R1, and no tag text in any PostHog property. It is player free text. It is not a third party's name, but there is no reason to send it.
- [✅] Model prompts: T10 says nothing reads tags. If a tag ever reaches a prompt, it goes through `playerText` and registers in `prompt-identity` CALLERS.

### ⏰ Drift from reality

- [🟡] The handoff's base is unbuilt and unmerged. Frames are "main 92558d45 + the approved but unbuilt Maybeboard ⋮ (PR #3895)". The menu is now built in #3905, which is still open. The `addendum-move/` folder the README points to is on `origin/design/maybe-move` only, not on main and not on #3905's branch. The README's "Depends on" names #3895, the design. The build dependency is #3905. Record both.
- [🟡] `proposal.diff` against #3905 (`git apply --check`, nothing written): 10 of 13 files apply, 3 do not.
  - **`card-menu.tsx`** has been reworked. `ITEM` from `./deck-card-overflow` is now `MENU_ITEM` from `../ui/menu-item`. A `busy` prop (`waiting(busy)`) is new. Escape now hands focus back to the trigger. A 32px focus-ring square has been added. The panel's offset is now `mt-[4px]`. The step, hint and `place="head"` additions must be re-done on that file, keeping `busy` and the Escape refocus.
  - **`deck-card-tile.tsx`**: `handleSend` now reads `isPending` and `markSlotSpent(card, "sent")`. Context only.
  - **`decklist-row.tsx`**: the import is now `useLandOnUndo, useSpentSlotUndo`. Context only.
  - Everything else still matches by name: `CardMenuItem`, `DeckMenuSheet` (`step`, `onBackStep`, `mode`), `SHEET_ROW`, `DECK_GROUPING_LABELS`, `DECK_GROUPING_KEY`, `isDeckGrouping`, `DeckGrouping`, `groupByCardType`, `groupByRole`, `byName`, the `DecklistGroup`/`DecklistGroupHeader` props, `ToastFrame`/`useToastClock`, `Checkbox`, `TextField`, `PrimaryButton`.
  - Strip the `__RENAME` and `__HOLD_TOAST` render hooks and the `openStep` render-rig prop.
- [🟡] The migration number must follow #3905's `0302` (maybe source). Generate it after #3905 merges.
- [🟡] The folder has no `support.js`, which every `.dc.html` loads, so the boards don't open from disk (`design-pipeline.md`). 8 other handoffs share the gap, including maybeboard. All 59 `art/*.webp` the boards reference are present and readable, so the frames can be audited directly.
- [✅] No route, navigation, auth or schema change since the frames conflicts with the design.

### 📝 Decision log

- [✅] The calls are numbered and dated: T1–T11 (R1), X1–X5 (R2) and Y1–Y4 (R3), with Hugh's R2 and R3 asks quoted. They are approved at R3 (2026-12-17).
- [✅] Tentative items are marked as tentative: Q1–Q3 carry recommendations that "stand unless Hugh rules otherwise". Copy is marked DRAFT for `/copy-review`.
- [🟡] The data section says "e.g. `deck_card_tags`" and "cascade on the deck slot, **or** delete in the same transaction". It is a recommendation, not locked. Clarification 2 settles it.

## Gaps requiring a Design round-trip (Orange/Red only)

None.

## Eng-side clarifications (Yellow only)

1. **Tagging from a By tag row.** Recommendation: while a card's ⋮ is open, hold the By tag grouping of the list behind it, and regroup when the panel or sheet closes. Under By type and By role, the list behind still regroups at the press (T3), because the anchor row stays. The pattern is the spent slot, which holds a row's place through a press. Show it to Hugh in the plan PR, since T3 says "the list behind regroups".
2. **Storage and lifecycle.** Use `deck_card_tags (deck_id → decks cascade, oracle_id → cards, tag, created_at)` with a unique index on `(deck_id, oracle_id, lower(tag))`, and no foreign key to `deck_cards`.
   - Prune orphans inside `pruneOrphanProxies`, so the existing `delete(deckCards)` guard covers tags.
   - Scope every read by membership.
   - Follow `deck_locks`' dormant pattern so that removal + Undo, Put back, Maybeboard Send + Undo and a discard bring a card back still tagged, as "a card that leaves the deck" means a removal that stays.
   - Commanders are not `deck_cards` rows, but they have no ⋮, so they never carry a tag.
3. **Shared grouping key.** Give Suggested changes its own validator that accepts only `"type" | "role"` and reads a stored `"tag"` as By type. It keeps its two segments (T10: it never reads tags). A press there still writes the shared key, as it does today.
4. **Rename collisions.** A rename that matches another tag case-blind merges into that tag's spelling, following T4's case-blind reuse. A rename that only changes case is allowed. An empty name is refused at the field (W2). Show this in the plan.
5. **Delete and Undo.** Delete removes this deck's rows for the tag. Undo re-inserts exactly those rows, for cards still in the deck. The toast goes through the deck toast stack (`DeckRefusalToast` and `DECK_TOAST_CLAIM`), not a new root. Undo's refusal is said in the same toast (R6).
6. **Cards with no ⋮.** In R1, basic lands on the stepper, multi-copy stacks, commanders and locked cards cannot be tagged, and they sit in *No tag*. Q1's lock-press menu is the recommendation for locked cards: build it only if Hugh confirms. Note the other three in the plan for Hugh alongside Q1.
7. **Refusal placement**, per `error-placement.md`:
   - A tick, or a tick from other decks: a line under that row in the panel or sheet (W1). If the panel was closed before the reply, W3 under the card's row, else W4.
   - Create: the words go back in the field, with a line under it (W2).
   - Rename: the form's line under the field while it is open (W2). Once it has closed, W4.
   - Delete refusal: W4, with the tag named.

   Copy for each goes to `/copy-review`.
8. **Shopping under By tag.** It groups by tag with no gap clauses, as By type does. A card shows under each of its tags. Totals already come from the rows, not the sections (`decklist.tsx`, the comment above `shoppingSections`). *No tag* folds as on All. `receiptHome` gains a By tag case: a swap receipt goes to the cut card's first tag A–Z, else *No tag*.
9. **A card under several groups.** Dedupe `orderedIds` by first occurrence, so Prev and Next visit each card once. The sent slot and any row-level line draw in every group the card was in, since each is the same card's place. *No tag* is identified by a sentinel key, not by its label, so a player tag spelled "No tag" can't take the fold or lose its ⋮.
10. **Press registry.** Add Instant rows for: tick, tick from other decks, create, Rename Save, Delete, and Undo. Each needs a delayed-reply probe (2 s hold) that fails with the fix reverted. Serialise writes per card.
11. **Copy to `/copy-review`:**
    - the clash between T8's line and the Notes "tag a card" sense
    - the new file's name
    - `"Tag · N cards"` moved into the copy file
    - toast refusal copy that names the tag

## Decisions inherited

- Approved by Hugh at R3, 2026-12-17. The calls T1–T11, X1–X5 and Y1–Y4 stand as drawn.
- Tags organise only. No count, role-strip cell, target, fill, Suggested changes, Tuning or Shopping figure reads them (T10).
- Tags is the first row of the card ⋮, so a card gains no new control (T1). Rows and tiles draw no tag chip (T9).
- Ticks are square, and every write is Instant (T3, X2). Delete's receipt is the page's toast with Undo (W4).
- By tag is the grouping switch's third segment, kept per reader. Under 400px the segments read Type · Role · Tag (T5).
- By tag groups run A–Z. A card sits under every tag it carries, and *No tag* comes last, folded once any tag exists (T6).
- 24 characters. Reuse is case-blind. There is no tag entity: a tag lives while a card carries it (T4, data section).
- Tags are per deck. Rename and Delete act on one deck. The other-decks list is read-only, from the same table, with no new migration (X5).
- On desktop the panel is the existing anchored panel. The lists scroll inside the 384px cap with the Filters fade, and New tag… is pinned at the foot. On a phone the sheet is unchanged (Y1–Y4).
- Q1–Q3 are tentative, and their recommendations stand until Hugh rules:
  - a locked card's lock opens a Tags-only menu
  - no import or export in R1
  - friends don't see tags in R1
- `proposal.diff` is a reference only. Strip `__RENAME` and `__HOLD_TOAST`.
- Built after #3905 merges. #3899 is out of scope.
