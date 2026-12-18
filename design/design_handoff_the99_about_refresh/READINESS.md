# Readiness: About refresh

**Verdict: Green.** R1 was approved by Hugh on 2026-12-18, and he answered Q1 and Q2 as drawn. Nothing blocks the
copy and region work.

## For Hugh

1. **Lines added since the canvas.** "Landed since the canvas" in the README proposes three labels that aren't on the
   boards: By tag, Share a link and Value. Strike any of them in review.
2. **The reshoot needs your machine.** It needs a scratch Neon branch and a local `next start`, with `DATABASE_URL`,
   `CLERK_SECRET_KEY` and `E2E_AUDIT_USER_EMAIL`.

## For engineering

1. **Pins.** A picture holds five pins at most (about visual, G6), so the phone table takes two shots.
2. **Tracker game seed.** The game is in localStorage (`the99.tracker.t1`). The capture script writes it before it
   opens /play. The result frame needs a finished game; the boards use a 4-player game with 3 rounds over 41 min.
3. **Switches.** The tracker and trades are unflagged, so their labels take `flag: null`. Share a link is gated on
   PUBLIC_DECK_LINKS_ENABLED.
4. **Tests.** `about-pages.test.ts` re-derives every `since`, and the index count line counts sections and rules for
   each area. Update both for the seventh area.
