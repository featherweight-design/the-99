# Readiness Review: unavailable buttons and checkboxes dim

**Verdict:** 🟡 Yellow (buildable as drawn, with the checks below)
**Audited:** 2026-12-08, against main 8406e772; diffs regenerated on main 664aa5fc (PR #3801 amend)
**Approved:** Hugh, 2026-12-08 (R1 canvas)

## Summary

No new component and no new copy. The K5 dashed outline is retired: `ui/button.tsx` and `ui/checkbox.tsx` draw unavailable as one 0.5 dim, accent and danger ink to bone first. The rule doc and `AGENTS.md` landed with #3798; source is `scratch-gen/proposal.diff` (src only), then `scratch-gen/one-dim.diff` for every remaining 0.42 (README, "Applying the diffs").

## Checks before the build

- 🟡 **Typecheck.** Bundled cleanly with esbuild for the renders; not typechecked here (the private `fwd-stack` dependency does not install in this sandbox). Run `pnpm typecheck && pnpm lint`.
- 🟡 **Waiting callers.** Every caller in `SURFACES.md` §2 that passes `disabled={pending}` (or `saving`, `busy`, `isPending`) is a waiting control. Today it draws the dashed look while waiting; after this it would dim. Move each to `waiting()` (`ui/pending-mark.tsx`) in the same PR as the primitive change or the first sweep PR, so no waiting control ships dimmed.
- 🟡 **Settings checkboxes.** `friend-decks-section.tsx`, `news-section.tsx`, `wishlist-section.tsx` pass `disabled={saving}`: use `busy` (Instant tick).
- 🟡 **Hand-rolled accent buttons.** `credits/plan-card.tsx` and other accent-filled buttons take `UNAVAILABLE_TONED`; accent or danger text presses take `UNAVAILABLE_TEXT` (D2).
- 🟢 **Tests.** `button.test.tsx` and `checkbox.test.tsx` updated in the diff (assert `disabled:opacity-50`, no `dashed`). Any test asserting `peer-disabled:[border-style:dashed]` or `fg-muted` on a disabled primitive moves the same way.
- 🟢 **Themes.** Six themes drawn; contrast table in README (`scratch-gen/aa.py`, `aa2.py`).
- 🟡 **Contrast, `--fg-body` labels.** A bone label clears 3:1 at 0.5 everywhere; a `--fg-body` label (checkbox, filter name) is 2.97:1 in Eldraine and Kaldheim. Exempt (inactive), no new colour; the reason line carries the words. Stated in the README and `pending-pattern.md`.
- 🟢 **Parity.** Phone and desktop are the same primitives; one PR.

## Open

- Q1: settled by Hugh in round 2: one dim, 0.5, everywhere. Only `social/friend-card.tsx` `CardBack` stays at 0.42 (content, K8, test-pinned).
