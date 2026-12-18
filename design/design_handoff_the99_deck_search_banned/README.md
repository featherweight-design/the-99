# Banned cards in deck search (approved R1, 2026-12-18)

Tester report (2026-12-18): a Green deck's search for *Primeval titan* said nothing matched, though the tester owns the card as Astral Titan (FCA #48, its Final Fantasy printing). Primeval Titan is banned in Commander, and `searchCards` filters `commander_legal = true`, so the dock never listed it. PR #3917 changed the empty state to say *Primeval Titan isn't legal in Commander.* Hugh then asked for more: if a player owns it and types *Primeval*, show the row and mark it banned.

Boards: `Main.dc.html` (calls, questions, close-ups), `Phone.dc.html` (390), `Desktop.dc.html` (1300). The art is in `art/`. Canvas: https://claude.ai/artifact/UvDBwE7BGMMVWcmQK8Ankc
- Every frame is the real deck page (Zimone, Simic) rendered from main 1355a818. **Today** frames are main as is, including PR #3917. **R1** frames are main with this folder's `proposal.diff` on top.
- `proposal.diff` is a reference, not code to apply. It is a diff against main 1355a818 and has no tests.
- The mark is the deck notices' `NoticeMark` (red !), which the card details round (banned mark R1, canvas FSKXHdvNVfhLZ2BGqDW5Td) also uses.

## R1 calls
- **S1 A card not legal in Commander is listed** when its name matches, after every legal row. The deck's colours and *Owned only* still apply, so an owned Primeval Titan shows for *Primeval* or *titan* with the filter on. An unowned one shows once the filter is off.
- **S2 It is drawn like an *In deck* row:** greyed thumbnail and no Maybeboard square. Where Add would be, it shows the red ! and the deck notices' tag word *Not legal*, taking the room of both cells (110px phone, 104px desktop) so the pips and owned column stay in line with the rows above. The name still opens card details.
- **S3 It can never be added.** A press or ↵ on it does nothing, as on an In deck row, and its Maybeboard press is gone. Banned rows sort last, so typing a name and pressing ↵ still adds the top legal match. A screen reader hears *…, not legal in Commander*.
- **S4 Its other names find it too.** *astral* finds Primeval Titan by its flavor name, with *printed as Astral Titan*, as Secret Lair names already work (`nameSearch`).
- **S5 It counts as a match** in the line under the field (*1 match · Simic only*). The *Add a card to your collection* bridge is never offered for a search whose only hits are not legal (the listable probe ignores `notLegal` rows).
- **S6 PR #3917's empty-state line stays for the one case left:** the only card with that name is not legal and is outside the deck's colours (Primeval Titan typed into a mono-blue deck).
- **S7 Engineering:** `searchCards` drops its `commander_legal` filter, orders legal rows first (`commander_legal desc`), and marks the rest `notLegal: true` on `SearchResult`. No migration. `commander_legal` is one boolean, so banned and never legal (an Un-set card) read the same, and the words say *Not legal*.

## Open questions (Hugh approved R1 with these recommendations standing)
- **Q1** The keyboard hint still reads *↵ to add* while a not-legal row is active, as on an In deck row today. Recommendation: leave it so both held rows behave alike.
- **Q2** Unowned banned cards with Owned only off: list them (S1).

## Surfaces
- `src/app/decks/[id]/search-action.ts` (`searchCards`, `SearchResult.notLegal`).
- `src/components/decks/quick-add-bar.tsx` (`QuickAddRow` held state, keyboard guard, listable probe).
- `src/lib/copy/decks-builder.ts` (`quickAdd.rowNotLegal`, `rowNotLegalAria`).
- Other `searchCards` callers (the resolution expander) pass `colorIdentity: null`: check what they should do with a `notLegal` row.
