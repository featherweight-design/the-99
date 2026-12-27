# Readiness Review: deck list without the "auto" tag

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-26
**Depends on:** PR #4269 (By owned)

## Summary

The handoff can be built. It removes shipped UI and reuses Review's Discard question. There is no query, migration or flag. One server write is new. Phone, tablet and desktop are drawn. The points below are engineering detail, settled by a shipped pattern.

## Clarifications

1. **New server path.** `discardDeckDraft` refuses a deck with no version. It takes a null version and empties the deck under the same locks as a discard to a version. A commit that lands first refuses it.
2. **Side records.** Proxies, locks, unmatched import lines and pending picks go with the cards. The decks a pull had freed a copy for are refreshed, as a committed discard does.
3. **Focus after the discard.** A deck with no version draws no version line, so focus lands on the deck's name.
4. **The empty deck** draws the shipped "Back to just the commander" state.
5. **Press class.** The confirm is the shipped Discard press, on its existing press-registry row.
6. **Refusal.** It shows in the question, with the shipped discard lines.

## Design round-trip needed

None.
