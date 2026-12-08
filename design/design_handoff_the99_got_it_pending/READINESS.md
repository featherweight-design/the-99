# Readiness Review: "I got it" pending without dimming

**Verdict:** 🟡 Yellow (buildable as drawn, with the checks below)
**Audited:** 2026-12-08, against main cdb1eba
**Approved:** Hugh, pre-approved for PR in the brief's thread, 2026-12-07

## Summary

No new surface and no new component. The shipped A8 pending row (row at 0.6, tag at 0.75 reading `adding…`) becomes the shipped A7 open look held until the answer, plus the shipped `BusyEdge` on the tag's plate. Refusals that arrive after the confirm closed move from the deck and cart toasts to a `MutationError` under the row (W3). Every frame is rendered from `scratch-gen/proposal.diff` on main.

## Checks before the build

- 🟡 **Tests that pin the old look.** `buy-tag.test.tsx` asserts `adding…` in the figure slot while pending (two cases). Rewrite them to assert `[data-busy-edge]` on the tag and no `opacity` style on the row or tag, and add a host test for the `MutationError` under the row on an away refusal.
- 🟡 **Typecheck.** The proposal bundles cleanly with esbuild for the renders, but it was not typechecked here (the private `fwd-stack` dependency would not install in this sandbox). Run `pnpm typecheck` on it first.
- 🟡 **Refusal line lifetime.** The proposal clears a row's line on its next press only. Check that a list re-read (tab switch, `clearHeld`) also drops it, so a line never outlives the row it names.
- 🟡 **Cart row wrap.** The cart `li` gains `flex-wrap` so the phone line can take the full width. Check the name column still holds beside the tag on the narrowest phone (320) with a long name and a By friend Ask stacked above the tag.
- 🟢 **Registry row.** Update I got it in `docs/agents/press-registry.md`: drop the "deliberate exception" sentence; the waiting row is the A7 open look plus the busy edge on the tag, full opacity. `pnpm probe:got-it-busy` gains: after Esc, `[data-busy-edge]` on the row's tag, no `opacity` below 1 on the row or tag, a second tag press opens nothing.
- 🟢 **Copy.** `row.pending` changes and `row.refused` is new; send both to /copy-review. `gotItCopy.away.detail` and `DeckRefusalToast`'s `got-it-away` kind are no longer used.
- 🟢 **Themes.** The edge draws in each theme's `--busy-ink`; checked in all six (Main board).
- 🟢 **Parity.** Phone and desktop are the same components and ship in one PR.

## Open

- Q1 (A9 undo-in-flight tag at 0.45) is left as shipped pending Hugh's answer.
