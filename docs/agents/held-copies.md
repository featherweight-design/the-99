# A card another deck holds

Hugh's ruling, 2026-12-19. It applies to every surface that picks, ranks or offers cards for a deck: the create's fill (Start the deck, Help me choose), the guided build, the top-off list, Tuning (Suggested changes, Proposed cuts, strategy focus), swaps and stand-ins, near combos, staples, and any builder added later. A new surface that picks cards for a deck follows these rules. If it can't, it says why in its PR and is listed under "Surfaces" below.

**Held copy.** A card the player owns where every copy is listed by another deck. That means `loadAvailability` gives it `free <= 0`, read from the building deck's point of view (`excludeDeckId`). A **spare copy** is an owned card with `free > 0`. `loadAvailability` already decides who holds what: sleeved versions, brews, seniority, pulls and proxies. This file adds no second reading of it.

## Why

Reaching for a card the player owns isn't always cheaper. Hugh's examples:

- **Smothering Tithe:** one copy, a staple in the deck it sits in, and $50 to buy another. Recommending it to a new deck makes no sense.
- **Sol Ring:** never pulled from an existing deck either. But a second one costs about $1, so adding it to a new deck is fine.

The new deck pays one of two prices: the cost of a second copy, or taking the card out of the deck that has it. The second is never ours to choose. So a held copy is priced as the first.

## The rules

**H1. A held copy is a second copy.**
- It is never free, and it never ranks in the owned tier.
- It is a buy, priced at what a new copy costs at the reader's store (`cheapestNow`).
- It competes with other buys on the surface's own terms: inclusion, synergy and the model's pick.

**H2. One ceiling: `CARD_CAP_CENTS` ($12).**
- A held copy is offered by a builder only when a new copy costs $12 or less at the reader's store.
- A held copy with no price is left out.
- Where the surface has a budget, the held copy's price also counts against it.
- Above the ceiling, the card is left out and a spare or cheaper card takes its slot.
- It is the same $12 per-card limit the guided build's Buy some cards already promises ("each under $12"), so the player learns one number, not two.

**H3. Nothing is pulled on the player's behalf.**
- Moving a copy from one list to another is always the player's press: Pull it, Include my other decks (Tuning's Apply asks for each card), or a bulk pull from one deck (see Open).
- A builder never writes `pull_releases` and never edits another deck's list.

**H4. Only cards I own never takes a held copy.**
- It buys nothing, and a held copy is a buy (H1).
- The one exception is a surface that offers Include my other decks, when the player has turned it on. Its Apply then pulls each card under H3.

**H5. Ties go to the spare copy.**
- When two cards rank equally, the one with a spare copy goes first (`spareBeforeHeld`, `src/lib/tuning/limits.ts`).

**H6. Name the deck that holds it.**
- A held copy shown as a buy names the deck it is in, in the availability copy's own words (`availabilityCopy.marker.hardIn`: "none free, in Elves", or across N decks).
- `whereIs` (`src/lib/combos/near-combos.ts`) and `holdingDecks` already give this.
- Lists only, never boxes or sleeves (the rule in `availability.ts`).
- **Exception (Hugh, 2026-12-19): count-only surfaces.** Where a row has no room for a name, it draws the count-only capacity chip ("none free", "short 1", `nameless`), and card details says where the copy is. The Commander page (Role coverage, EDHREC synergy) and New deck's pick tiles are such surfaces (`design/design_handoff_the99_commander_page`, C1, C4). A card can sit in several decks, and these screens show the minimal state. The spoken label may still name the deck, because it takes no room.
- **Exception: top-off rows** (Hugh, 2026-12-19, the same ruling). A held row draws the buy tag at a new copy's price and no deck name beside it, at either width; card details says where the copy is.
- **Exception: deck search rows** (Hugh, 2026-12-19, keeping his 2026-12-12 row-width ruling). The row says *none free* and stops, because the deck name does not fit beside the Maybeboard press, above all on a phone. Its spoken sentence (`markerAria`) and card details still name the deck.

**H7. A spare copy costs $0.**
- It never counts as a buy, never counts against a budget, and never goes into a To buy total.
- Owned-first ordering (`byPreference`, and Any cards' 10% played rule in `byAnyCardsPreference`) applies to spare copies only.

**H8. Hand-picked lists may show any held copy, but never select it by default.**
- A list the player picks from by hand (the top-off list, deck search, Consider) may offer a held copy above the ceiling, with its deck named where the surface has room (H6; deck search names it only in its spoken sentence and card details, the top-off row only in card details).
- It never arrives already selected (`canSeed`, `src/lib/decks/last-slots.ts`).
- Picking it is the player's call, the same as Pull it.

## Code home

- `src/lib/decks/held-copy.ts` holds `HELD_COPY_CEILING_CENTS` (re-exports `CARD_CAP_CENTS`), `isHeldCopy` (H1), `heldCopyOffered` (H2) and `isSpareCopy` (H7). Every builder decides them there, as `ownedCopyOffered` does for Tuning's owned-only reads.
- `buildFillPlan` applies H1 and H2 on every fill: the owned pool drops held copies, which come back only through the buy pools (EDHREC top cards, the staples step) at or under the ceiling.
- Once three surfaces use it, a guard should fail on any other `free > 0` / `free <= 0` test in a builder's code.

## Surfaces (2026-12-19, main `4e5105e`)

| Surface | Today | Against the rules |
|---|---|---|
| Start the deck, plain create (`buildFillPlan`, no answers) | Held copies leave the owned pool; back as buys at or under $12 | Follows H1, H2 (fixed 2026-12-19; placed a held Smothering Tithe as owned before) |
| Help me choose, Any cards | Same fill; owned and played (10% or more) leads among spare copies | Follows H1, H2 (fixed 2026-12-19) |
| Help me choose, Only cards I own | Sleeveable pool, fails closed | Follows H4 |
| Guided build, Only cards I own | Start fill sleeveable; run pool narrowed to spare copies, priced $0 | Follows H4, H7 |
| Guided build, Buy some / Budget | Start fill as every fill (H1, H2); run pool is the index ≤ $12, spare copies priced $0, held copies at a new copy's price | Follows H1, H2, H7 (a spare copy is $0 in every mode, fixed 2026-12-19); H6 on the Ready screen ("4 cards to buy are in Elves", `heldBuysOf`, read live) |
| Top-off list (`listLastSlotsCandidates`, `canSeed`) | Held copies offered, never selected; a held row draws the buy tag at a new copy's price (`assembleTopOffCandidates` prices it, `!canSeed`) and counts in `N to buy · $X`; the row names no deck (Hugh, 2026-12-19: nothing beside a capacity or buy chip, card details shows where); `Select the N this deck needs` takes one only ≤ $12 as a buy (`buildFillPlan`) | Follows H1, H2, H8; H6 by card details only |
| Select N from my collection (bulk) | `canSeed` | Follows H8 |
| Tuning owned-only (Suggested changes, strategy focus) | `ownedCopyOffered`; Include my other decks opt-in; `spareBeforeHeld` | Follows H3, H4, H5 |
| Suggested changes aimed at a strategy (`splitToward`) | A list the player picked by its cards, all drawn before the press, and each swap is then theirs to select. A held copy is a buy at a new copy's price, left out over the deck's own cap and, with Only cards I own, unless Include my other decks is on | Follows H1, H4, H7, H8: over $12 it may be offered, never selected |
| Near combos | `whereIs`: spare / elsewhere (named) / buy | Follows H6 |
| Stand-ins (swaps) | Hand-picked sheet; a held copy reads not free (`freeAfterTake`), so taking it is a buy | Follows H1, H8. H6: holding deck not named |
| Mana staples (Mana Balance) | Hand-picked; spare copies first (`rankStaples`), price shown | Follows H1, H5, H8. H6: holding deck not named |
| Bracket buy (`bracketBuys`; no screen offers it since 2026-12-22, an old tab may still send it) | May include a held copy over $12 in the set it buys | Follows H8 |
| Precon upgrade results (`panelFor`, `readUpgrade`) | A held add draws the buy tag at a new copy's price and counts in `To buy`, never in `Already yours` | Follows H1 (the two figures counted it as owned until 2026-12-23) |
| Shopping list | By role and By owned split Spoken for by holding deck ("12 · in Elves", several decks last); By type / By tag name it in the row marker's tooltip | Follows H6 |
| Commander page, Role coverage + EDHREC synergy | Hand-picked; held copies show the count-only chip, never selected; synergy + adds a pick, nothing priced as a second copy | Follows H8; H6 count-only exception (C1) |
| New deck pick tiles | Owned pick draws its capacity chip (`loadSelectedPicks` reads availability) | H6 count-only exception (C4) |
| A new deck's partner sheet, from New deck, a commander's page or Help me choose (`loadPartnerChoices`) | Hand-picked; an owned partner with no free copy keeps its place under Yours and draws the count-only chip, in the row and in the slot | Follows H8; H6 count-only exception (the row and the 220px slot have no room for a name) |
| New deck's own commander list | Hand-picked; an owned commander another deck holds draws no marker | H8; H6 not followed |
| To-do card *Pull these* | One row for the deck holding 3+ of the list's spoken-for cards; one press pulls them all (`pullManyFromDeck`), one Undo | Follows H3 |
| Change commander, Yours and Add a partner | Hand-picked; an owned commander with no free copy draws the count-only chip | Follows H8; H6 count-only exception (as the new deck's sheet, Hugh, 2026-12-21) |

## Open

- Stand-ins and mana staples still name no holding deck (H6).
- The bulk pull and H6 on Shopping and the guided Ready screen shipped from `design/design_handoff_the99_held_copies` (approved R2).
