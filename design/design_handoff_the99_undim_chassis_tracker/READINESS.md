# Readiness Review: filter chassis and life tracker, waiting only

**Verdict:** 🟡 Yellow (buildable as drawn, with the checks below)
**Audited:** 2026-12-08, against main 2f62ebf6 (diff re-checked on de531614)
**Approved:** Hugh, 2026-12-08 (R2 canvas; R1's dashed unavailable looks rejected, dims kept)

## Summary

No new component and no new copy. Two waiting states stop being silent or dimmed: a Collection filter value pressed while its rows are still arriving draws the busy edge (F5), and the tracker result's Undo keeps full opacity with the edge (T6). Unavailable filter values and tracker controls keep their shipped dims; the rule doc and `AGENTS.md` are narrowed to say so (committed here).

## Checks before the build

- 🟡 **Typecheck.** Bundled cleanly with esbuild for the renders; not typechecked here (the private `fwd-stack` dependency does not install in this sandbox). Run `pnpm typecheck && pnpm lint`.
- 🟡 **`browser.tsx` timing.** `pressedValue` must clear on `complete`, and on a press the cache answers at once it must never be set visibly (no one-frame flash). The diff sets it from `pressedValueOf(prev, next)`; check against the list cache.
- 🟡 **Registry.** Collection filter presses stay Instant; add the F5 sentence (edge while withheld rows resolve) to their `press-registry.md` row. The tracker result row's Undo gains the T6 sentence.
- 🟢 **Game log while saving (T6b, PR #3801 amend).** `tracker/result.tsx` "Log this game" span: `opacity-60` → full opacity, `aria-busy` + `aria-disabled`, `BusyEdge` child. Drawn on the Tracker board. `play-surface.test.tsx` reads only its test id; nothing pins `opacity-60`.
- 🟢 **Tests.** `play-surface.test.tsx` reads the Undo row's `aria-label` and `aria-disabled` only; nothing pins `opacity-60`. New tests in the diff: busy pip, waiting option.
- 🟢 **Themes.** Edge in each theme's `--busy-ink` (Chassis board, six themes).
- 🟢 **Parity.** Phone and desktop are the same components; one PR.

## Open

- Q1 (pip edge under the pip, not the whole well): kept as drawn.
- Commanders' same wait not wired (optional follow-up).
