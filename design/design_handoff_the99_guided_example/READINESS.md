# Readiness Review: See an example, and Guided build in the launch email (R2)

**Verdict:** 🟢 Green
**Audited:** 2026-12-23, main 4d048697
**Inherits:** `design_handoff_the99_guided_build/` (the row, the result screen), `design_handoff_the99_emails/addendum-launch/`

- **Scope:** one press on a shared row, one variant of a shipped screen, one email section.
- **States:** the row ready, short of credits (with and without a way to buy) and at 320 to 390 wide are drawn. The example
  has no loading or failed state, because it ships with the page.
- **Data:** nothing new. The stored run holds no user id and no deck id.
- **Codebase fit:** both new-deck screens draw `BuildChoice`, so the row owns the press and the window.

## Engineering clarifications
1. `proposal.diff` passes the press in from the page. The build keeps it inside `BuildChoice` (`ExampleBuildDialog`).
2. On a phone the row sits in New deck's build sheet, which moves with a drag, so the example is portalled to the page.
3. The row's focus ring follows its radio only, so focus on the link rings its words and not the whole row.
4. A v1 row has no link: its build swaps cards into a deck, which is not what the example shows.
5. `feature-guided@2x.png` is shot from the example's own rows by hand: that screen is signed in, so
   `gen-email-images.mts` cannot reach it.
