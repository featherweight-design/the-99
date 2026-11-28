# READINESS: a promised card in the trade picker (addendum)

**Verdict: Yellow.** Approved 2026-11-28 (R2, Q1–Q3 as recommended). The UI reuses shipped parts (the picker tile and press heights,
the Offered chip's tone and popover box, `offeredCount`, `friendPage.spares.chipYours`); it is Yellow only because the picker's reads
don't yet carry promises.

For the plan:
- Data (Q3): your own spares read gains, per card, the copies promised and to whom (friend, request id, day of the yes); a friend's
  spares read gains a promised **count only**, never a recipient, plus whether the yes was to the reader (for ✓ Agreed). Cross-user
  reads stay in `src/lib/social/` (`check:social-reads`); names only through `PersonName`/`PersonText`.
- `trade-sheet.tsx` Picker: free = spare − promised; free 0 → the Promised (or Agreed) label in the press's place, art at 50%, `toggle`
  refuses it; part promised → `+ Add · N free`; your side's promise chip + sectioned popover (C2, C4); key line "promised".
- Out of scope, flagged: a card already in a draft or open offer that you then promise is the trade box's concern.

New strings, for copy review: listed in README § Copy.
