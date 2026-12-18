# Handoff: combos not live in the deck (R1, 2026-12-18)

Status: **approved by Hugh 2026-12-18** ("This LGTM, please open a design PR, assess readiness, merge, and then proceed
with the code work"). Canvas: https://claude.ai/artifact/28nmpwBaTvcrLaTmb7SWfF (boards Main, Sheet, Phone). Research doc:
https://claude.ai/artifact/WSzt6RXa2gbSyTv3jwYQg4. Every frame is the real Analysis tab (`VerdictBlock`, `BracketClimb`,
`FindingsBlock`, `ReceiptModal`) rendered from main 3d3b9810 plus `scratch-gen/proposal.diff`, at 390 and 1000, with
real Scryfall art and real Spellbook variants (`scratch-gen/combos.json`).

## Why

Testers reported decks slotted at High-Power or Unlimited by a two-card combo the deck cannot run: Gilraen, Dúnedain
Protector + Village Bell-Ringer in a deck with no mana creatures, Walking Ballista + Heroic Feast with no lifelink. The
app counts any held two-card, template-free, infinite-or-winning variant (`assembledCombosQuery`, `isCountedCombo`) and
never reads its `notable_prerequisites` ("Needs") line. Spellbook's own `estimate_bracket` counts a Needs line as one
more "arguable" piece. Wizards' Dec 14 2026 post frames the rule as combos "possible in your deck".

Measured on the Spellbook bulk 2026-12-18 (`scratch-gen/tiers.py`): of 3,337 combos the app counts, 1,153 have no real
Needs line, **265 have a need a decklist can answer** (mana from creatures/permanents, a lifelink source, a way to gain
life), 1,283 have free-text needs, and 643 produce only helper effects.

## Decision log

### Locked (Hugh)
- L1 Check the 265 deck-checkable needs; leave the blurry ones counting (Hugh, Discord + doc, 2026-12-18).
- L2 No player override (doc Q1, recommended no).
- L3 Phone and desktop ship together.

### Calls
- N1 A held combo gets one reading: **sure** (no need beyond the two pieces: summoning sickness, counters or
  attachments on them), **met** (checked need, deck has it), **not live** (checked need, deck has nothing), **can't
  check** (any other Needs line). Only not live stops counting.
- N2 Three needs are checked: "… can tap to produce at least {N}" (creatures, or nonland permanents, that tap for mana),
  "a way to give X lifelink", "a way to gain life". Anything unrecognised counts, as today.
- N3 A not-live combo sets no bracket. The climb is unchanged: it only ever shows combos that count.
- N4 The Two-card combos tile's figure counts only counted combos. A line "1 not live in this deck" sits under the names
  (the Game changers tile's fast-mana slot). With only not-live combos the figure is 0, the tile names the first not-live
  pair, and its link reads "see why".
- N5 The combos sheet lists counted combos first, then a "Not live in this deck" heading (count + one sentence: "Both
  cards are here, but this deck can’t make it go off, so it doesn’t set your bracket."). A not-live combo's foot reads
  "not counted toward your bracket" in place of "assembled in this list".
- N6 Under the Needs line, below a hairline, The 99's own reading: not live "This deck has no creatures that tap for
  mana." / "Nothing in this deck gives {card} lifelink." / "Nothing in this deck gains you life." (`--fg`, 500); met
  "✓ {Need label} {cards}" (`--fg-muted`, cards in `--fg`, check in `--accent-text`); can't check "The 99 can’t check this
  against your cards, so it counts." (`--fg-muted`). Sure draws nothing new. The same `ComboBody` draws card details'
  combo sheet, so it shows the lines too wherever a `ComboRef` with a reading reaches it.
- N7 It flips when the deck changes: the reading is part of the profile, so the next analysis after adding a mana
  creature counts the combo again. Suggested changes / Proposed cuts read the same profile.
- N8 Engineering: parse the three need shapes from `notable_prerequisites` (already ingested), check the deck's cards,
  add `live` to `ComboRef` and `notLiveCombos` to `DeckProfile.brackets`, bump `PROFILE_VERSION` so cached decks rebuild.
  `slotDeck` is unchanged (it reads `twoCardCombos`, which no longer holds not-live combos). No migration.

### Not drawn (follow the calls)
- Loading/error states: unchanged (the reading rides the existing profile).
- Card details' combo sheet (`ComboPartnersDetail`): same `ComboBody`, same lines.

## Files
- `*.dc.html`, `canvas.json`, `support.js`: the canvas (open `Main.dc.html` from disk).
- `art/cn-*.webp`: frames. `scratch-gen/`: the rig entry, fixtures, `proposal.diff`, measurement scripts, `HOW.md`.
