# Life tracker addendum: first-playtest fixes (account 1, 2026-12-05)

Canvas (Design type): https://claude.ai/artifact/RY99UC8TzM5RX4bVKcE889 (Main, T1-Tap, T2-Turns, T3-Counters, T45-Press, T6-Chips, R2-PlusN, R3-Notes, R4-Split).
Playable prototype (the real tracker built from `scratch-gen/proposal.diff`): https://claude.ai/artifact/EsyeDMZZ8y9K9xfrCnukAL
Status: **APPROVED by Hugh 2026-12-05 (R5).** Every board is a screenshot of main b847755 with `proposal.diff` applied.

## The brief

Hugh's first playtest: End turn and the sheet (shelf) buttons are hard to hit; turn tracking should be optional; shared
counters (rad from The Wise Mothman) are tedious to manage in the sheet; the ±N is too small and the tap flash too faint;
tablet chips should scale with the screen. R2 to R5 come from his notes on the canvas and the playable tracker.

## Calls (final)

1. **T1 Bigger targets.** End turn 48 px tall on a phone (icon-only circle 48), 56 px on a tablet's foot. The panel's
   sheet button and the sheet's close button are 48 / 56 px ringed circles. Each takes presses 6 px past its edge.
2. **T2 Turns: Track or Off.** Setup gains a Turns row (Track | Off), default Track, remembered per device
   (`the99.tracker.turns`). Off hides End turn, the turn ring and the strip's round. The Menu gains a "Track turns" switch
   row (engine leaf `{ t: "turns", on }`, one Undo-able entry). R4: the round comes and goes the moment the switch flips;
   the open Menu stays pinned where it opened (layout offsets, so it holds on a turned table) and lets go when it closes.
3. **T3 Counters at the panel.** A counter chip opens a quick stepper on its own panel (icon, name and hint, − count +),
   each tap one entry. R3: no › to the sheet. A tap anywhere off it only closes it (the press and its click are swallowed,
   so life halves, chips and the strip don't also act); its chip again or Escape closes it too.
   The Counters tab's Rad and Poison rows gain **+1 everyone** and **+1 opponents** (alive seats, opponents exclude this
   seat), one batch entry. Research (R1b): only rad (each player: The Wise Mothman, Nuclear Fallout) and poison (each
   opponent: Phyresis Outbreak, Prologue to Phyresis) are handed to a table.
4. **R2 The +N card acts.** Every row in +N's quick look is a button with ›: a counter row opens the quick stepper, damage
   and tax open the sheet on that tab. When the stepper came from a folded row, +N turns into the ✕ that closes it (R3).
   A counter used this game (engine `SeatState.seen`) keeps a dimmed chip at 0, placed last and folded first; City's
   blessing and Dungeon are left out.
5. **T4 + R3–R5 The ±N.** 25% of the life number, never under 22 px. The life's own ink and shadow: no halo, no green or
   red (the `HALO` const and its test go). R4: gains hang off the number's right edge by +, losses off its left by −, so
   + + + − − shows +3 and −2 while the life reads the net; the commit is still one entry. R3: the number sits centred in a
   box at least two figures wide (`ch`), so both figures keep one spot from 0 to 99. R5: the committed figures fade in 250 ms (was 400).
6. **T5 A tap you can see.** Each step flashes its half: a 24% accent wash over 360 ms (plays under reduced motion), and
   the glyph lifts 1.4× in the accent (motion-safe only).
7. **T6 Chips scale.** `--chip` = `clamp(28px, 12cqmin, 46px)` on a tablet or desktop seat, 24 px on a phone; type,
   icons, art and padding follow. R3: the official counter art (Poison, Energy, Tickets, Ring) sizes with the line icons
   (`[data-official]`, 48% of the chip), Energy scaled to 82% and Poison to 118% inside their boxes so all read one size.
   Found: the badge row fit read an exact run as too long (`clientWidth` rounds down); it now measures with 1 px of slack.
8. **R3 Commander damage hold.** Holding − or + on a damage stepper runs by one every 110 ms after the life's 480 ms hold
   delay, stops at 0 and at 21, shows the running count in the accent, and commits once on release. Chosen over ±10:
   hits are mostly 2 to 8, so ten would overshoot nearly every one.

## Files

- `*.dc.html`, `canvas.json`: the boards (`../support.js`), from `scratch-gen/gen.py repo`.
- `art/`: the frames. `base-*` are main as shipped, everything else is main + `proposal.diff`.
- `scratch-gen/`: `proposal.diff` (a working build, applies to b847755), the render harness and its HOW.md, the
  prototype entry (`proto-entry.tsx`) and the behaviour checks (`ptest3/4/5.mjs`).
