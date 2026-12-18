# Handoff: banned cards get the red ! (R1 + R2, 2026-12-18)

Status: **approved by Hugh 2026-12-18 ("This LGTM, please open a PR")**. Canvas: https://claude.ai/artifact/FSKXHdvNVfhLZ2BGqDW5Td
(boards Main, Details, Collection for R1; R2, Decks, Lists for R2). Every frame is rendered from main 5dc7ad04 plus
`scratch-gen/proposal.diff`, at phone 390 and desktop 1300.

## Why

A tester couldn't add Astral Titan (FCA #48, the Final Fantasy printing of Primeval Titan, banned in Commander) to a
Green deck, and card details gave no hint why. PR #3917 fixed the deck search's empty state ("{Card} isn't legal in
Commander."). This handoff makes every place a card is shown say so too.

## What changes

One mark, the deck notices' existing red **!** (`NoticeMark`, kind `notLegal*`), wrapped once as `NotLegalMark`
(`src/components/cards/not-legal-mark.tsx`) with a hover/tap tooltip **Not legal in Commander** (the Notices sheet's own
group name, `deckNoticesCopy.sheet.groups.notLegal`). Card details is the one place the words are written out.

## Decision log

### Locked (Hugh)
- L1 Match the existing deck notice mark and words; invent nothing.
- L2 Hugh 2026-12-18: "We should have this marker consistent across the app." One rule on every surface that shows a card.
- L3 Q1 (R1) answered YES: deck rows and tiles carry the mark. Q2 (R1) answered "add it to all three": Wishlist, set pages, a friend's Spares.
- L4 Phone and desktop ship together.

### Calls, R1 (card details + Collection)
- B1 Card details says it under the type line: `NoticeMark` + "Not legal in Commander", `--fg` 13px (phone) / 14px (desktop), 8/10px under the type line. It sits in the head, so the phone sheet shows it at the first snap. Desktop modal and phone sheet alike, wherever card details opens.
- B2 Source is `cards.commander_legal`, already loaded by `loadCardDetail` (it gates Find a deck). It is one boolean (Scryfall's banned and not_legal together), so the copy says "not legal", never "banned". Tokens carry false and draw nothing.
- B3 Collection rows and tiles draw `NotLegalMark` first after the name, ahead of the bracket fact marks. On a tile it takes one mark's room, so the +N fold comes one mark sooner (as the foil glint does). The Collection list payload gains a `notLegal` flag.
- B4 The Collection key glosses it: "not legal in Commander", after the four bracket facts.
- B5 Nothing else changes: the card stays owned, counted, tradable, wishlistable. Find a deck already hides for these cards.

### Calls, R2 (everywhere)
- C1 One mark, one rule: `NotLegalMark` right after the card's name, ahead of the bracket marks, never folded into +N.
- C2 Deck rows and tiles (Your deck, Maybeboard, Proposed cuts, a friend's deck, the public deck link) draw it on the card itself. The deck mark key adds "! not legal in Commander" while a shown card has it (entry before the combo entries).
- C3 Wishlist tiles and set page cells draw it after the name. On a set page a missing card is dimmed; the ! is not (it is a fact about the card, not your copy): it renders outside the dimmed layer at full strength.
- C4 A friend's Spares tile draws it first in the chip row, before For {deck} and the price. Ask/Trade stay. Friend Wishlist, the trade picker and the trade box use the same tile and get it with it.
- C5 Card details is the only place with the words; elsewhere the mark, words on hover and in the key.
- C6 Suggestion surfaces never show it, because their pools already filter on `commander_legal`: Suggested changes, Consider, quick-add search, Help me choose, commanders pages, precon upgrades. No change there.

### Calls, R3 (key order, approved by Hugh 2026-12-18)
- K1 The Collection key lists *not legal in Commander* LAST. First, it pushed the key past nine entries and moved every entry one cell along the 3-column phone grid. Last, the nine keep their three rows (facts, combo + foil, the availability states) and the tenth starts a row.
- K2 The deck key lists it last too (after the facts and combo), so both keys read in one order.
- K3 Rows and tiles are unchanged: the `!` still sits first after the name. A key's order is its own. This supersedes B4's and the build's "ahead of the facts" key order.

### Inventory (R2 board)

| Surface | Draws | Drawn |
| --- | --- | --- |
| Card details (modal + sheet) | words under type line | R1 |
| Collection rows + tiles, key | ! after name, key entry | R1 |
| Your deck rows + tiles, key | ! after name, key entry | R2 |
| Maybeboard, Proposed cuts | same deck rows | via deck rows |
| Friend's deck, public deck link | same deck rows (read-only) | via deck rows |
| Wishlist (yours) | ! after name | R2 |
| Set pages | ! after name, full strength on dimmed cells | R2 |
| Friend Spares, friend Wishlist | ! first in chip row | R2 (Spares) |
| Trade picker, trade box | same tile as Spares | via Spares |
| Shopping rows, cart lines | ! after name | not drawn: follows C1 |
| Versions changes rows, proxies list | ! after name | not drawn: follows C1 |
| Import, upload and scan review lines | ! after name | not drawn: follows C1 |
| Notices sheet rows | already say it in words | unchanged |
| Suggestions (C6) | never shows | unchanged |

### Notes for the build
- How a card becomes not legal while held: imports and scans don't check legality, and a card can be banned after it was added (Mana Crypt, 2024). `add-card.ts` already refuses an illegal card in a deck.
- Press classes: no new press. The mark is not a button. Its tooltip follows the shipped fact-mark rule (hover/focus, no tap on touch); on a phone, card details (B1) is where the words are read (READINESS item 5).
- A friend's Spares key: the Spares tab has no mark key today; none is added (the tooltip carries the words).

## Out of scope
Changing what is addable or tradable; a "banned" vs "not legal" distinction (the catalog has one boolean); the deck header's Not legal tag and the Notices sheet (unchanged).

## Files
- `scratch-gen/proposal.diff` (vs main 5dc7ad04): not-legal-mark.tsx (new), card-carousel copy, card-modal-sheet.tsx, collection rows-view / grid-view / collection-mark-key, decks decklist-row / deck-card-tile / mark-key-entries, wishlist-tile, set-cell, friend-spares-tab. UI only; payload flags (`notLegal`) are read from fixtures, the server reads are not in the diff.
- R3: board `Key.dc.html`, `art/k3-*.webp`, `scratch-gen/proposal-r3.diff` (vs main 788ca09f).
- Boards `Main/Details/Collection/R2/Decks/Lists.dc.html` + `canvas.json` (from `python3 scratch-gen/gen.py . repo`), `art/b1-*.webp`, `art/b2-*.webp`, `art/sizes.json`.
- `scratch-gen/`: render rig (entries per surface, specs, build/css/page/shot.mjs, stubs, fx fixtures, cards.json).
