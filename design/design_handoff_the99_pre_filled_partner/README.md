# Handoff: partner slot on the New deck screen opened from a commander's page (R1, approved 2026-12-21)

Status: **approved by Hugh 2026-12-21** ("This LGTM. Just make sure the partner modal/shelf follow our new modal
constraints."). Frames in `art/` are the real `CreatePreFilled` from main 37fe2194 plus `proposal.diff`, at 390 by 844 and
1300 by 900, with a fixture collection (`scratch-gen/entry-pp.tsx`, `specs.json`; rig as in
`design_handoff_the99_new_deck_build_choice/scratch-gen/HOW.md`). There is no canvas: the review was these frames.

## Why
Hugh, 2026-12-21: "The partner slot does not show up when coming from Tymna's page." New deck's picker (`CreatePicker`) has a
partner slot. The screen a commander's page opens (`/decks/new?commander=`, `CreatePreFilled`) has none and always creates
with one commander. He chose to add the slot to that screen.

## What changes
| Call | Phone 390 | Desktop 1300 |
| --- | --- | --- |
| P1 The shipped `PartnerSlot`, only when the commander's card has a pair ability (`partnerAbility`) | `m-empty`: in the commander's box, under its row | `d-empty`: under the card, name and type line, 220px wide |
| P2 Add a partner and Change open a sheet, "Partners for {short name}", with the picker's own rows: the player's commanders that `canPair`. A press on a row picks and closes | `m-sheet` | `d-sheet` |
| P3 The filled slot, with Change and Remove as shipped | `m-pair` | `d-pair` |
| P4 Past six partners the sheet has the picker's search | `m-many`, `m-found`, `m-nomatch` | `d-many`, `d-found`, `d-nomatch` |

- P5 The color identity row is the pair's (desktop).
- P6 The partner goes with every build kind. Just the commander reads "{commander} and {partner} with 98 empty slots."; with
  picks from the commander's page, "{commander} and {partner}, your 3 picks and 95 empty slots. Build it your way."
- P7 The Guided row reads its offer again for the pair and waits with the busy edge (pending pattern K1). A failed read drops
  the row.
- P8 The commander page's picks and the Help me choose hand-off stay. The hand-off's Bracket row is read for the pair.
- P9 A partner is never required. No partners owned: the slot still draws ("Partner · none of your commanders can pair") and
  the sheet says the same line.
- P10 Presses are Instant (local state). Nothing on the slot or the sheet can be refused; a refused create shows where it
  does today.

## Sheet height (`docs/agents/sheet-height.md`)
The sheet is `SocialModal` at 520 wide. With a search its content can change, so it takes `steady` (S1). Without one the list
cannot change while it is open, so it fits its rows (S3), as `FilterPanel` does. Measured:

| Sheet | 1300 by 900 | 390 by 844 |
| --- | --- | --- |
| 8 partners, searched, one match, no match | 640 on all | 726 on all |
| 4 partners, no search | 462 | 456 |

The title and the search stay put while the list scrolls. There are no buttons under it.

## Decision log
Locked: the slot on this screen (Hugh's pick), P1 to P4 as drawn, the sheet follows the height rule. New copy: the sheet's
title and P6's second line. Backgrounds stay out, as in New deck's picker.
Tentative: none.

## Addendum, 2026-12-21 (Hugh): partners to buy
"If we're building a new deck, we shouldn't limit partners to ones a user owns." The sheet lists the player's own first (A to
Z), then every other legal partner under **To buy**, the pair most decks run first, each with its buy tag at the end of its
caption. This replaces P2's owned-only list and P9. The search shows past six partners of both groups. The slot reads
"Partner · 4 yours, 53 to buy", or "Partner · 57 to buy" when none are owned, and a picked partner to buy keeps its buy tag in
the slot. A commander nothing legal pairs with draws no slot. The art above predates this; the review canvas has the current
screens.
