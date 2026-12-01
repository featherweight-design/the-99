# Readiness Review — Collection screens refresh

**Verdict:** 🟢 Green (Design-side note; a cold audit may replace it)
**Reviewed:** 2026-12-01
**Related ticket(s):** none (Hugh's ask 2026-11-30; canvas approved 2026-12-01 at R2)
**Plan PR target:** TBD

## Summary
A cohesion pass over the import receipt, Collection › History, the upload / choice / review steps, and (priority 2)
Error, Offline, Unsubscribe, Credits, the Rule 0 table and deck import, using shipped parts only: `DeckBox`,
`DeckBoxBand`, `DeckBoxFoot`, `splitBand`, Home's ◆ section head, `ZeroState` / `DiamondRule`, the 404 notice shape and
the Settings title scale. One redesign: the Review before you replace summary (R2). No new tokens, no new data, no new
copy strings.

## Notes for the plan
- 🟡 **Priority split.** P1 (receipt, History, upload/choice/review) ships before the Dec 5–6 trial; P2 after it.
- 🟡 **Review summary (R2).** Only for a Replace with its comparison (`change`, mode `replace`, not Sync). Add, Sync and a
  first import keep the shipped banner and stats. The issue entry moves into the last issue box's foot; with both issue
  lists on desktop it sits under the right-hand box.
- 🟡 **Meaning changes** (Main M1–M7): receipt notes read after the rows; review heads lose danger/warning colour (tone
  stays on rows); Revert moves on the phone; Offline/Unsubscribe centre; the matched banner stops being the headline.
- 🟡 **History** keeps day groups (Q2), not the month heads the brief named.
- ✅ **The receipt's "N names didn't match" line** is not drawn (owner ruling 11-30); removing it is a separate change.
- ✅ **Touch sizes:** Revert 30px in a 44px hit, Show older changes 44 phone / 32 desktop, review rows 44 (issues 48),
  View N issues 44 phone.
- ✅ **Copy:** every string is shipped; nothing for `/copy-review`.
