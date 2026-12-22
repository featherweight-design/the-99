# Readiness Review: Give strangers a way to join (R1)

**Verdict:** 🟢 Green
**Audited:** 2026-12-22, main ac5be94e
**Inherits:** `design_handoff_the99_public_pages_align/`, `design_handoff_the99_public_deck_link/`, the public landing handoff (launch list words and states)

- **Scope:** three routes and one shared shell. J4 is drawn and explicitly not built; J5 lists what stays.
- **States:** ready, sending, sent, not an email, too many tries, a failed send and the landing switched off are all drawn
  or named, at 390 and 1300.
- **Data:** nothing new. The landing's action already saves an address with a per-visitor limit and a ceiling across
  everyone, and never says whether an address was already listed.
- **Codebase fit:** the form is split out of `launch-panel.tsx`, so the landing, `/sign-up` and these pages draw one form.
- **Drift:** `proposal.diff` applies cleanly at the audited commit.

## Engineering clarifications
1. `check:public-reads` refuses a server action anywhere on the public surface. The three page files hand the action down
   as a prop, so `src/app/landing-actions.ts` joins `PAGE_ONLY_MODULES`; a component importing it still fails.
2. The deck page sends no referrer. The action's same-origin `fetch` still carries its `Origin` (checked in Chromium), so
   Next's origin check passes there.
3. Focus rings go on what is drawn: the words of the two foot links and the 34px *Join* button, not their 44px targets.
