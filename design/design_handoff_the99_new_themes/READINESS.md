# READINESS: new themes (approved 2026-12-23)

Verdict: **Yellow**. Ready to build once G1 to G8 are handled in the build PR.

- **G1 CLOSED 2026-12-28: Hugh chose all ten, drawn and approved (README T8). As first written:** The public landing's theme switch keeps today's six. This is a default, not yet confirmed by Hugh, and it is open to change at build. Showing all ten would need its own drawing for review. `landing/theme-switch.tsx` maps the whole registry, so it would grow from six swatches to ten, or eleven with Undertow, as soon as the themes join. Hold it at the first six. A visitor already wearing another theme needs that one ringed, named and reachable by keyboard: let it take the sixth place, as T6 does in the tour.
- **G2 Token key list.** `contract.test.ts` names 46 keys. Add `--status-buy` to the list and declare it in every theme block; the diff's catch-all rule makes the test fail for `edge`. With the diff applied, the other 128 of its 129 tests passed.
- **G3 Tests that pin six themes or the old menu**, not updated or run: `theme-picker.test.tsx`, the account menu tests, `status-style.test.ts` (To buy is `--accent`), `fan-content-notice.test.tsx` (its table of measured ratios), the first-run tour tests.
- **G4 Fonts.** Self-host the five faces in `src/app/fonts` with their license files, as today's are. Opening the Themes sheet draws every theme's name in its own face, so it loads all of them: subset the new files, and check what a first open costs on a phone.
- **G5 Undertow and the registry.** Adding `nauctis` on February 5 makes the sheet eleven tiles. The tour stays at ten through `TOUR_THEMES`.
- **G6 Close colors.** Starfall's yellow is near the gold of `--bracket-4` (OKLab distance 0.07). The bracket mark also has its own shape and label.
- **G7 Copy.** The sheet's title, its close label and the tour text must be reachable in the staging copy editor.
- **G8 Press registry.** The Theme row and the sheet's tiles need rows in `press-registry.md`. Both are Instant.
- The full diff was not typechecked or linted: the private dependencies don't install where it was made.
