# Readiness Review: the pending pattern

**Verdict:** 🟡 Yellow (buildable as drawn, with the checks below)
**Audited:** 2026-12-08, against main 52e0ab53
**Approved:** Hugh, 2026-12-08 (R1 canvas; Q1 settled as shipped)

## Summary

No new component and no new copy. The two surfaces still dimmed while pending (A9 Undo-in-flight tag at 0.45, the card details door at 45%) take the shipped busy edge at full opacity, and the rule behind them (K1–K8) moves into `docs/agents/pending-pattern.md` and the `ui/button` / `ui/checkbox` primitives so the sweep (D1–D12) has one target. Every frame is rendered from `scratch-gen/proposal.diff` on main.

## Checks before the build

- 🟡 **Tests that pin the old look.** `decklist-row.test.tsx` ("disables the tag while an undo…") asserts `style.opacity === "0.45"`: assert `[data-busy-edge]` and `aria-busy` instead. `got-it-door.test.tsx` ("is disabled while an undo…") asserts `toBeDisabled()`: assert `aria-disabled="true"`, `aria-busy`, and that a press opens nothing. `got-it-receipt.test.tsx` reads `button.textContent === c.checking`: read the accessible name. `checkbox.test.tsx` and any test asserting `opacity-50` on a disabled primitive.
- 🟡 **Typecheck.** Bundled cleanly with esbuild for the renders; not typechecked here (the private `fwd-stack` dependency does not install in this sandbox). Run `pnpm typecheck && pnpm lint`.
- 🟡 **Primitive callers.** `PRIMARY` and `GHOST` now draw the K5 look on native `disabled`. Callers that also add `disabled:opacity-*` will double up until D10 strips them; strip in the same PR for the files touched, then sweep.
- 🟡 **Accessible name vs visible label.** U2 keeps the visible word `Undo` and names the busy button `Checking decks…` / `Undoing…`. Check it against WCAG 2.5.3 (label in name); if it fails, use `aria-describedby` with those strings instead.
- 🟢 **Registry row.** I got it in `press-registry.md` gains the A9 sentence (in the diff). `pnpm probe:got-it-busy` gains: Undo pressed with the revert held 2 s → tag and door carry `[data-busy-edge]`, no opacity below 1, a press opens nothing.
- 🟢 **Themes.** Edge in each theme's `--busy-ink`; unavailable labels `--fg-muted` 5.2:1–7.4:1 (Main board, six themes).
- 🟢 **Parity.** Phone and desktop are the same components; one PR.

## Open

- Q1 settled by Hugh 2026-12-08: the Undo's answer stays in the deck toast, as shipped.
- G1–G3 not drawn.
