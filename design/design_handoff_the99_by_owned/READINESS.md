# Readiness Review: By owned

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-26
**Related:** PR #4266 (Shopping counts only the missing copies)

## Summary

The handoff can be built. All data is already on the deck page (`owned`, `proxied`, `availability` on `DeckDetailCard`), so there is no query, migration, flag or server write. Phone, tablet and desktop are drawn for the list, the menu, Card view and Shopping. The points below are engineering detail, settled by a shipped pattern.

## Clarifications

1. **What the deck can use.** `availability.free` already has this deck's ask taken out, so the usable copies are `free + quantity`. With no availability read, an owned card is in Owned, the free rendering every surface falls back to.
2. **The ✕ on a split stack** takes one copy off the deck's stack, as on any stack. Both rows are the same deck card, so the missing copies go first: 9 with 5 owned becomes 5 and 3. Its accessible name says the deck's count, and a split row never gets the ⋮ menu, which is for a single copy.
3. **A draft's recount pair** (`5 → 9`) is the whole stack's, so a split row prints its own ×N and keeps the draft rule.
4. **Card details paging** visits a split card once, where it first appears, as By tag does.
5. **Shopping groups** reuse the By role path's Spoken for groups and receipts. A cut's receipt draws in Not owned or its Spoken for group.
6. **Presses.** Picking a grouping is Instant: a client regroup with nothing written. It gets a press-registry row.
7. **Undrawn states.** Loading, empty and refusal are the deck list's own and do not change.
8. **Stored value.** A stored `owned` reads as By type on Suggested changes and Review changes (`isRunGrouping`).
9. **Outside readers of the switch.** The About capture locator for By tag points at a segment that is a menu on a phone, and must move with it.

## Design round-trip needed

None.
