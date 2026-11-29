# Addendum: card-shop tester thank-you note

Account 2 · 2026-11-29 · flyer trial addendum. **Approved by Hugh, R7, 2026-11-29** ("this looks pretty awesome … then I think we're good").

Canvas: https://claude.ai/artifact/GmVv4aYjCf17vuRUYC4xQL (boards `Main`, `Pack` (live, with Replay), `Phone`, `Desktop`).
Open the boards with `support.js` beside them; captures and fonts are in `art/`. Frames are rendered from `src/` at main
a4c5f97 over the shipped first-run Home.

It builds on the r4 creator note, **PR #3517** (`src/components/about/reference/creator-note.tsx`, `NoteDialog`): same
sheet/dialog, Dogmeat face, byline, drop cap, italic questions, swash signature and paw. What is new is its own banner
(a PLAYTEST BOOSTER opening), the who-sees-it rule, and the handoff to the tour.

## The note

- **Who**: accounts in a group a flyer code feeds (`flyer_codes.group_id`, sign-ups and their invitees) whose new
  `tester_note_seen_at` is null. Testers who joined before it ships see it once on their next Home visit.
- **When**: once, on Home, in the first paint, before the first-run tour. Stamped as it opens, claimed the way
  `tour_seen_at` is (written once, only while null), so it never shows twice. There is no About row and no way back to it
  (Hugh, R2): it is a one-time thank-you.
- **Frame**: the creator note's frame. A sheet below `md` sized to its letter (up to 92dvh), the 640 dialog from `md` (up
  to 90dvh). The letter scrolls inside under a fixed foot bar with one button. The mono "Creator of The 99" line under
  the signature is dropped; the byline already says it.
- **Handoff to the tour**: the note is a dialog, so it holds the scroll lock that `FirstRunTour` already waits on
  (`overPageCount().locks`). The tour opens `ARRIVE_MS` (600 ms) after the note closes, by the button, ✕, Esc or the
  scrim. No new handoff code. The button reads **Show me around** while the tour is owed, **Close** once it is spent.
- **No feedback link**: there is nothing to report on a first sign-in. The letter names the two doors that ship, Home's
  check-in and About › Report a problem.
- **Copy**: `tester note · copy strings.ts` is a stand-in. Hugh writes the letter with engineering. Hold its rules: "free
  credit" never "free run", no launch-gift amount, The 99 on one line.

## The banner: a PLAYTEST BOOSTER opening

`pack-band.mjs` is the approved band as CSS + markup (`css`, `html({ t })`, `SETTLED`). Port it to a component; keep the
class names or rename them, but keep the timing. It replaces the creator note's card-fan band in the same box: **132 tall
below `md`, 156 from `md`**, the stage 300 × 132 scaled 1.16 from `md`, clipped to the band.

Hugh's storyboard (R5–R7):

1. **0–0.6s** The foil pack zooms in from 16% with a small overshoot. Its window shows the crowned 99 and PLAYTEST BOOSTER.
2. **0.95s** It slides down 16px. **0.98s** its straight top strip peels back to the left (0.8s, no wiggle) and is gone.
3. **1.05s** A pop of light and 24 pieces of diamond confetti (2.5s fall).
4. **1.12–1.6s** Five pack-sized cards fly up out of the mouth one every 0.12s, off the top of the band.
5. **1.6–2.05s** The pack slides away down. Only then do the cards drop back in.
6. **2.1–3.0s** The cards land one by one in a fan: outer pair, inner pair, The 99 card last in the centre.
7. **3.25s** The sunburst and glow come up behind The 99 card. **3.35s** it takes the foil shine (every 4.8s) and a 9% holo;
   **3.9s** it floats gently. Sparkles twinkle from 4.0s. Settled at **5.2s**.

Settled fan (R7, about 15% larger than R6): outer cards ±78px, −22px, ±19°, scale .67; inner ±40px, −32px, ±9°, .69;
The 99 card 0, −38px, .78. Cards are 74 × 104 before scale, with a black border, name bar, art, type bar, text box.

**The crowned 99** matches the app icon (`src/app/icon.svg`, `Crowned99`): Cinzel 900 numeral in `--fg` (cream, not
accent), accent diamonds .26em / .37em / .26em with .27em gaps, .34em clear above the numeral, `font-style: normal` (it
sits in `<i>` in the band, which made it italic in R4).

**Mechanics**: CSS only, no JS timers. Every animated piece has `--d` (start time) and the shared rule
`animation-delay: calc(var(--d) - var(--t))`, so one variable draws any moment. **Reduced motion**: set `--t` to `SETTLED`
and pause, so the band is drawn still in its settled state. Colours are the theme tokens (`--accent`, `--accent-dim`,
`--fg`, `--bg`, `--surface*`), so the band follows the theme.

## Measured (stand-in letter)

| Viewport | Result |
|---|---|
| 390 × 844 | sheet 772 tall, the letter (501) does not scroll |
| 375 × 667 | the letter scrolls 181 under the fixed foot |
| 1300 × 900 | dialog 721 tall, no scroll |

A longer letter scrolls the same way, so nothing clips.

## Not in this addendum

The R1 About row ("A note for testers") is dropped (R2). The R2 corkboard and R3 banner options are not taken.
