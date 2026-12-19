# Held copies: deck names and Pull these (approved R2, 2026-12-19)

The design half of the held-copy rule (`docs/agents/held-copies.md`, PR #3969; code half PR #3970). A card another deck holds is a second copy, so a buy. This round draws two things:
- rule **H6**, naming the deck that holds a card on Shopping and on the guided Ready screen;
- a bulk **Pull these** for the dismantle case. Hugh's Thranduil (Sultai) deck is built from his Elves deck's cards, so one press pulls every card on the new deck's list that Elves holds, with one undo.

Boards:
- `R2.dc.html` is the approved round. Read it first.
- `Main.dc.html`, `Pull.dc.html`, `Shopping.dc.html` and `Ready.dc.html` are R1. R2 overrides them wherever the two differ.

Art is in `art/` (`r2-*` approved, `h1-*` R1). Canvas: https://claude.ai/artifact/H2urrQkwhY4WbAcAv7xVq5
- Every frame is the real deck page or guided dialog, rendered from main 3eca708. The fixture is a Thranduil deck where 12 cards are held by Elves (Craterhoof included), 2 by Tatyova Lands and 1 across two decks. Prices are real Scryfall prices.
- `proposal.diff` is a render sketch against main 3eca708, not code to apply. It has no tests, and its write path is stubbed.

## Calls (R2, approved)

### Pull these (to-do card)
- **P1 One row per new deck, at most.** When another deck holds 3 or more of this deck's cards, the to-do card gets a row in the spoken-for family:
  - title: *12 cards are in Elves*
  - body: *Pull them, or buy copies for $61.42.* The price is what buying second copies of those cards would cost.
  - press: **Pull these**
  - Only the deck holding the most gets the row. A tie goes to the deck whose cards cost more to buy.
  - Every other held card stays on the shipped spoken-for row, which now reads *3 more cards are spoken for twice* when a pull row is above it. Those cards are also named in the Shopping groups (L1).
- **P2 One press, one write, one undo.** It runs `Pull it` on every card that deck holds (`pullSources`), in one transaction, with one `pull_releases` group.
  - Locked cards and the source deck's commander are skipped silently and never named. The toast counts only what moved (*11 pulled from Elves*).
  - A skipped card falls back to the spoken-for row.
- **P3 Waiting and result.** The press keeps its look and draws the busy edge (pending pattern) while the write runs. The result is a deck toast (`PartnerAddUndoToast` shape) with title only:
  - *12 pulled from Elves* with **Undo**
  - while undoing: *Undoing…*
  - once undone: *12 back in Elves*
  - The row leaves the to-do card once the pull lands.
- **P4 The player's press, after the build.** It shows on any deck, whatever built it: guided, Start the deck, or hand-picked. It covers hand-added cards over $12 too. It is never a setting and never runs by itself (H3).
- **P5 The Elves side is unchanged.** The pulled cards show in Elves' draft as the shipped *Going out* lines.

### Deck names (H6)
- **L1 Shopping, By role.** The *Spoken for* group splits by holding deck: *12 · in Elves*, *2 · in Tatyova Lands*. A card held by more than one deck goes in a last group, *1 · across 2 decks*. Rows stay nameless (#354).
- **L2 Shopping, By type / By tag.** There are no groups to name, so the row's availability-marker tooltip names the deck (`availabilityCopy.marker.hardIn`, *none free, in Elves*).
- **L3 Guided Ready screen.** A line under the facts:
  - one deck: *4 cards to buy are in Elves. Pull them from the deck instead.*
  - several decks: *4 cards to buy are in 2 of your decks. Pull them from the deck instead.*
  - The run must carry its held buys (`heldBuys` on the run result) for this.

## Questions (answered)
- **Q1 Threshold:** 3 or more cards from one deck (Hugh asked for this, R2).
- **Q2 Confirm:** none. The press acts, and Undo is on the toast.
- **Q3 Per-row Pull it on Shopping:** not now.
- **Many decks:** one pull row only, for the deck holding the most. The rest are on the spoken-for row and in the named Shopping groups.

## Copy (R2)
| Key (sketch) | String |
|---|---|
| `deckSummary.heldIn.title(n, deck)` | *{n} cards are in {deck}* |
| `deckSummary.heldIn.body(buy)` | *Pull them, or buy copies for {buy}.* |
| `deckSummary.heldIn.press` | *Pull these* |
| `deckSummary.heldIn.toast(n, deck)` | *{n} pulled from {deck}* |
| `deckSummary.heldIn.undone(n, deck)` | *{n} back in {deck}* |
| `deckSummary.headingMore(n)` | *{n} more cards are spoken for twice* |
| `recommendations.spokenForInClause(n, deck)` | *{n} · in {deck}* |
| `recommendations.spokenForAcrossClause(n, k)` | *{n} · across {k} decks* |
| `guided result.heldIn(n, deck)` | *{n} cards to buy are in {deck}. Pull them from the deck instead.* |
| `guided result.heldAcross(n, k)` | *{n} cards to buy are in {k} of your decks. Pull them from the deck instead.* |

## Surfaces
- `src/components/decks/todo-card.tsx`: `HeldInDeckRow`, busy press, `SpokenForTwiceRow` `more`.
- `src/components/decks/builder-shell.tsx`: group the held cards by their single holding deck (`hardDecks`), apply the threshold, keep the top one.
- A server action for the bulk pull, built on `pullInTx` and `undoPullRelease`.
- `src/components/decks/decklist.tsx`: split the Spoken for group by holder. `decklist-row.tsx`: name the deck in the Shopping tooltip.
- `src/components/decks/guided/guided-run-view.tsx` plus the guided run result (`heldBuys`).
- Copy in `src/lib/copy/availability.ts`, `recommendations.ts` and `guided-build.ts`.
