# Guided build addendum: Take cards from your decks? (R4, approved)

Approved by Hugh on 2026-12-22 ("This LGTM. I still think the copy needs adjusting, but will deal with that later. Proceed."). Canvas: https://claude.ai/artifact/RQ84mvCTANyB1mUmeqbEc1 (Round 4).

When a player lets the build take cards from another of their decks, a copy that only that deck holds counts free instead of as a buy (narrows the held-copy rule, `docs/agents/held-copies.md`, for the decks the player selects). This addendum draws where the player chooses those decks.

## Calls

- **B1 · Which decks.** Every one of the player's other decks holding at least one card the build could take: inside the commander's colors and legal in Commander. Basic lands, that deck's own commander and locked cards don't count. A deck led by this same commander never shows. Code only, no model call.
- **B2 · The box.** On the Cards step, under the three buy options, above You wrote. Head `Take cards from your decks?`, line `These decks hold cards that could go in this one. Select a deck and its cards count as free, not toward your budget.` Chips carry the deck name only, equal widths on a grid: two a row on a phone, three on desktop; a long name truncates. A selected chip takes the accent edge and a check. Decks holding the most such cards come first.
- **B3 · Selecting.** Instant, local to the sheet. Any number. Selected decks' cards count free in every buy option; in Only cards I own they become cards the build may use. Nothing is pulled until the player presses Pull these on Ready (P5: kept as shipped).
- **B4 · Words.** Words that name a deck select its chip on arrival; the read-back draws no chip for it. Clearing the chip wins over the words. The Cards step line stays `A card already in another deck counts as a buy.`
- **B5 · Many decks.** Phone: five chips, then `+ N more` in the sixth cell; pressing it shows the rest in place. Desktop shows them all.
- **B6 · No decks.** No box.
- **P1** The words placeholder keeps `e.g. sharks and pirates, or take cards from my Elves deck`. The caption is unchanged from main.

## Art

`art/m-s*.webp` phone, `art/d-s*.webp` desktop: s1 nothing selected, s2 Elves selected, s3 words named Elves, s4 phone folded, s5 every deck (phone after + N more; desktop), s6 no decks.
