# Readiness Review: Per-deck card tags

**Verdict:** 🟢 Green (approved by Hugh, R3, 2026-12-17). The 🟡 lines below are build notes, not blockers. Q1 to Q3 keep their recommendations unless Hugh rules otherwise.
**Reviewed:** 2026-12-17

## Notes for the plan
- 🟡 **Order.** Build PR #3895's card ⋮ menu (`CardMenu`) first. Tags extends it: `CardMenuItem` gains `hint` and `step`, and the menu gains `label`, `openStep` and `place: "head"` for the tag group head.
- 🟡 **New data.** One table, `deck_card_tags` (deck_id, oracle_id, tag), unique on (deck_id, oracle_id, lower(tag)), and one migration. Nothing else reads it: no count, role strip, target, fill, Analysis, bracket, Tuning, Suggested changes or Shopping figure.
- 🟡 **Cross-deck read (R2).** The other-deck list reads only the reader's own decks, so it is not a cross-user read and stays out of `src/lib/social/`. Friends never see tags (Q3).
- 🟡 **Presses.** Toggle, create, pick from other decks, rename, delete and undo are all Instant. Each needs a row in `press-registry.md`, plus the 2 s held-reply probe. A refused toggle shows W1, under the row in the panel or sheet. Delete shows W4: a toast with Undo.
- 🟡 **Grouping.** `DeckGrouping` gains `"tag"`, persisted per reader the way By type and By role are. Check that the stored preference accepts the new value, and check the 360px toolbar fit (measured: the toolbar ends at 310px with the short labels).
- 🟡 **Desktop panel (R3).** `useAnchoredPanel` already flips the panel and caps it to the room it has. The Tags step adds the 384px list cap, the Filters panel's fade, and a pinned New tag… row.
- 🟡 **Strip** the `__RENAME` and `__HOLD_TOAST` render hooks from the diff.
- 🟡 **Copy** is DRAFT for /copy-review.
- 🟡 **Not verified.** `proposal.diff` was rendered in a client-side rig with esbuild, not typechecked or linted against the repo. Private `@fwd-stack` packages could not be installed in the design session.
- ✅ **Reused shipped parts only:** the deck menu's Move to step and `DeckMenuSheet` step, `Checkbox`, `TextField` and `PrimaryButton`, the grouping `SegmentedSwitch`, the Stats fold, the `ToastFrame` deck stack, and `useAnchoredPanel`.
- ✅ **Mobile and desktop parity** is drawn for every state, in List view and Card view.
