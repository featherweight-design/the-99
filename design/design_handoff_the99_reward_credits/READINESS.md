# Readiness Review: Reward credits

**Verdict:** 🟢 Green
**Audited:** 2026-12-25
**Inherits:** `design_handoff_the99_flyer_trial/addendum-tester-note/` (the note's frame and pack), the credits page and modal, the app's toast

- **Scope:** Home, /credits, the landing page's credits section, the launch email, the Terms, two admin lines. The rules are already in (`src/lib/rewards/`, #4217).
- **States:** drawn: the list with none, some and all earned; one, several, weekly and sixth messages; welcome credits held, partly used, about to expire and used; the note with and without the weekly line. Phone and desktop.

## Engineering clarifications
1. Hide is kept per account, not per device. It is an Instant press; the list stays on /credits.
2. The scan row opens Add cards on the camera, and the feedback row opens the feedback form. Neither has an address yet, so the build adds them.
3. A message never stacks on another toast, and waits while a sheet or dialog is open.
4. The message draws on the page the player is on when the credit lands, or on their next one when it lands after the response.
5. Reduced motion draws the settled message, with no passes of light.
6. The thank-you note needs a seen-at column and the same single claim the testers' note uses. It never opens on the same visit as the testers' note or the first-run tour.
7. The bonus is granted once per account, as a gift lot, on launch day. It counts days up to then, so it can be higher than the note said, never lower.
8. The dates (January 21 and 28) come from one constant, because launch can move.
9. Every new line is reachable in the staging copy editor.
