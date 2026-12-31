# Readiness Review: Import a deck from an Archidekt link

**Verdict:** 🟢 Green
**Audited:** 2026-12-31
**Depends on:** nothing unmerged

## Summary

The handoff can be built. The deck comes from Archidekt's public deck API, which other apps' code shows needs no sign-in. No model call. The build ships behind a feature switch, which needs a migration to widen the switch check.

## Clarifications

1. **Archidekt's terms** forbid automated requests. Hugh was told and chose to go ahead and keep an eye on it (2026-12-31). The build asks only for the one deck a player pasted, limits how often, reports each kind of failure under its own tag, and stops when the switch is killed.
2. **Not tried against the live site.** The API's shape is read from other apps' code. Anything unexpected reads as "Archidekt isn't answering", never as a smaller deck.
3. **What comes over.** Cards in the deck, matched by Archidekt's printing. The sideboard, the maybeboard, and categories the player keeps out of the deck stay behind.
4. **Privacy page.** It gains a line saying a pasted link is looked up on Archidekt, with the release.
5. **Update from a list** is unchanged. It does not take a link.

## Design round-trip needed

None.
