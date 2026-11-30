# READINESS: accepted and asked copies in the trade picker (addendum)

**Verdict: Yellow.** Approved 2026-11-30 (R4, Q1 as recommended). The UI reuses shipped parts only (the Spares tab's `TileChip` success
and accent tones, `KEY_BOX`, `MarkKey`, `TodoRow`'s press, the picker's chips row). It is Yellow only because the picker's read of the
friend's spares lacks the reader's open asks.

For the plan:
- Data (C6): `loadTradeSheet` (`lib/social/trade-reads.ts`) gives each friend line `committedToReader` (enough for Accepted, C1) but
  not the reader's open asks to this friend. It needs the same request read the Spares tab already uses for its "Asked" chip
  (`friend-spares-tab.tsx`, `ask === "requested"`), joined per card.
- `trade-sheet.tsx` Picker, `side === "them"`: Accepted (`committedToReader > 0 && free > 0`) or Asked chip first in the chips row,
  the wanted chip after it, hugging (phone: glyph only); either alone fills (C1 to C4, C6). Reuse `TileChip` rather than copying it.
- Copy (C0): change `friendPage.spares.chipYours` to "Accepted"; add `agreedPartAria`, `askedAria`, `callout.keyAsked`,
  `callout.keyAccepted`. Tests asserting "Agreed" move to "Accepted".
- `spares-wanted-callout.tsx` (C7): the press moves to whichever row is last, so the you-want-only case gets it. Hide rules unchanged.
- Keys (C9, C10): `trade-pick-key` (both sides) and `wanted-key` become `KEY_BOX` + `MarkKey phoneColumns={2}`; keep the test ids on
  the box. Entries for asked and accepted only while a drawn tile carries that chip.
- C11: `friend-wishlist-have.tsx`, the call-out `TodoRow`: add `markTone="fact"`.
- C8 is no change; if a reported pod member is a friend without Trade, file it as a bug against `loadTradePresses`.

New strings, for copy review: README § Copy (one changed, four new).
