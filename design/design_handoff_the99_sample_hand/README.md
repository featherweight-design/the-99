# Sample hand with land odds — design handoff (approved R4, 2026-12-18)

Boards: the `*.dc.html` files here (art in `art/`); review canvas https://claude.ai/artifact/2E7Uu1Gvvu6oTQogkYiovV
(R4, R3, R2, Main, Phone, Desktop). Every frame is the shipped deck page from main 92558d45 with `proposal.diff` applied,
rendered on a fixture deck (Prime Time, Zimone, 39 lands in 99) with real Scryfall card images. The diff is a reference
for the build; it carries no render hooks.

Brief: gap analysis tier 1 #1 (Moxfield/Archidekt parity): draw a sample opening hand from a deck, mulligan it, draw a few
turns, and see how often the deck finds its lands. Not a playtest sandbox. Released gradually with the other tier 1 items.

## Hugh's rulings
- R1 2026-12-17: overall good; worried the box is buried in Stats.
- R2: a one-time Moment plus a Mana Balance door (What's new has no app-news kind, so no feed item).
- R3 2026-12-18: the hand gets a button in the deck header (Moxfield/Archidekt style), chosen on a decision card.
- R4 2026-12-18: the icon's lines must not cross; the desktop button says what it is, measured so narrower windows don't
  suffer. "This LGTM."

## The box (R1, stands)
- H1 First box on Your deck › Stats, full width over the two columns. The switch keeps its four segments.
- H2 Dealt when Stats opens, from the list as the page holds it (unsaved draft changes included). The commander stays in
  the command zone; the Maybeboard is left out. A card press opens the shipped card details, paging through the hand.
- H3 Whole cards (`TILE_ART_RATIO`), 7 across from md, 4 + 3 on a phone. One mono line under them: `3 lands · 4 spells`.
  No keep/mulligan verdict.
- H4 New hand · Mulligan · Draw: hairline pills (32px desktop, equal thirds at 44px on a phone). Instant, client-only.
- H5 London mulligan, first one free. From the second: a new 7, then "Choose N card(s) to put on the bottom."; a press
  marks BOTTOM; "Put on the bottom" (PrimaryButton) is unavailable (dims) until N are marked. The band counts kept cards.
- H6 Draw adds the next card under DRAWS, labelled Turn 1, Turn 2… (multiplayer: nobody skips the first draw). New hand
  or Mulligan clears draws; Draw is unavailable when the library is empty.
- H7 LAND ODDS: four rows in the Jobs card row pattern (label, `--type-land` bar, mono %): 2–4 lands in 7; same with the
  free mulligan (1-(1-p)^2); 3 lands by turn 3 (10 seen); 4 by turn 4 (11). Exact hypergeometric, from the deck's land
  count; deck-level, they don't move with the hand. Foot: "Odds from N lands in M cards, drawing on turn 1. Ramp spells
  aren't counted as lands."
- H8 Under 7 cards: band + one line, "A hand needs 7 cards. This deck has N besides the commander."
- H9 No data work. A land is a card whose front face is a Land (`isLandFace`), as the curve's Land chip.
- Q1 (answered by default, keep): MDFC land backs count as spells, as on the curve; revisit with #3899.
- Q2: hands aren't remembered. Q3: phone 4 + 3 at ~78px.

## Finding it (R2 D2 kept, R3 E3–E5, R4 F1–F4)
- D2 Mana Balance door under Lands: a folded-section band, "Sample hand", mono clause
  "76% of opening 7s hold 2 to 4 of your 39 lands", "Draw a hand ›" -> Your deck › Stats at the hand. (Q4: keep, recommended.)
- E3 The header button opens Your deck › Stats at the hand with a fresh 7 (a press with Stats open deals again). The box
  keeps scroll-margin so its band clears the pinned tab bar (128px phone, 60px md).
- E4 Moment M17 `sample-hand` on the header button (after mana-balance in the Moments order), eligible on a deck of 7+
  cards: "Sample hand deals 7 from this deck: mulligan, draw a few turns, and see how often it finds its lands. Free."
  The Stats segment is unchanged.
- E5 Button shown on any deck with cards (like Update from a list); under 7 it opens the H8 box.
- F1 Mark: two cards, the back one drawn only where it shows (stops 2 units short of the front card, no crossings), a
  diamond pip on the front card. 2px stroke, `--fg-faint`, 14px desktop / 16px phone.
- F2 Desktop: ghost pill before Export: `Update from a list · Sample hand · Export · ⋯`. Worded wherever the row holds one
  line; Update takes its existing short label "Update" (aria stays entryAria) only where the full one would wrap.
- F3 Glyph square (32px) only where even "Update · Sample hand" wraps. Header container widths (window ≈ C + 62):
  Sample hand worded at C ≥ 1238 or 1010–1199; Update full at C ≥ 1302 or 1074–1199.
- F4 Measured every 4px, 768–1600 (`scratch-gen/probe4.mjs`): never wraps sooner than main (main wraps under 1000px window,
  this under 980px).
- Phone: Export's look (hairline, 44px, mono 11px, `--accent-text`), glyph alone under 480px, label as the accessible name.
