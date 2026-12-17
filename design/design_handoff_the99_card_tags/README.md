# Per-deck card tags (approved R3, 2026-12-17)

Tester ask (Discord, Dec 15-16 2026): change a card's role in a deck, custom roles, custom tags. The research doc recommended per-deck card tags plus a By tag grouping, with roles left to the classifier. The MDFC By role bug that started it is issue #3899 and is not part of this handoff.

Tags let a player label cards in one deck in their own words (Stax, Wincons, Landfall) and read the list By tag. **Tags are for organising only.** They never move a count, the role strip, a target, the fill, Tuning or Shopping's figures.

Boards: `Main.dc.html` (R1 calls and close-ups), `Tag.dc.html`, `ByTag.dc.html`, `Groups.dc.html`, `Cards.dc.html`, then `Across.dc.html` (R2) and `Many.dc.html` (R3). The art is in `art/`.
- Every frame is the real deck page rendered from main 92558d45, with the **approved but unbuilt Maybeboard ⋮ card menu** applied (PR #3895, `design_handoff_the99_maybeboard/addendum-move/proposal.diff`), and then this folder's `proposal.diff` on top. Frames use the live shell and the Zimone deck, at phone 390 and desktop 1300.
- `proposal.diff` is a reference, not code to apply. **It is a diff against main + the maybe-move proposal**, not against main alone. It holds two render hooks, `__RENAME` and `__HOLD_TOAST`; strip both.

## Depends on
- **PR #3895's card ⋮ menu (`CardMenu`) must be built first.** Tags is that menu's first row, and the step mechanism (`CardMenuItem.step`, `hint`, `STEP_WIDTH` 248) extends it.

## R1 calls
- **T1 Tags is the first row of a card's ⋮.** The ⋮ is the approved Maybeboard menu (R3, PR #3895), so a card gains no new control. The row's hint names the card's tags (*Landfall +1*), and its › says it opens a step rather than acting.
- **T2 The step is the deck menu's Move to step, with square ticks.** Same panel on desktop (a *TAGS* kicker), same sheet on a phone (‹ Tags, the card's name under it). Square ticks because a card can carry several tags (the filter panel's rule); each row shows how many cards in the deck carry it.
- **T3 A tick is Instant.** It lights in the frame of the press and the list behind regroups. A refusal puts the tick back with the line under that row, in the panel or sheet (W1).
- **T4 New tag… is the last row, and becomes a field in place.** Enter or Add puts the new tag on this card, ticked, sorted into the list A to Z. Typing an existing name in another case reuses it (stax = Stax). 24 characters. A tag lives while a card carries it, so there is no empty-tag state to manage.
- **T5 By tag is the grouping switch's third segment,** kept per reader like By type and By role. Under 400px the three read *Type · Role · Tag* so the switch and the sort still share one line at 360 (a screen reader still hears *By type*).
- **T6 By tag: one group per tag, A to Z, a card under every tag it carries** (Avenger of Zendikar is in Landfall and Wincons, as Archidekt's multiple categories do). The count is the group's cards. *No tag* comes last, folded once any tag exists, with the fold the Stats cards use.
- **T7 A tag group's own ⋮ at the end of its head:** Rename tag (a step with the deck Rename form) and Delete tag in red. Delete is Instant: the tag comes off every card, its group goes, and the page's toast says *Landfall tag deleted from 6 cards · Undo* (W4: nothing is left on screen to hold a line). The cards stay in the deck.
- **T8 No tags yet:** By tag shows one line, *No tags yet. Tag a card from its ⋮ menu: Tags.*, and the whole list as an open No tag group. The Tags step says *No tags in this deck yet.* above New tag…
- **T9 Rows and tiles draw no tag chip.** A row is one line that already carries pips, the availability marker, the buy tag and the ⋮; the group heads under By tag and the ⋮ row's hint say what a card is tagged.
- **T10 Tags never change the grade.** No count, role strip cell, target, fill, Suggested changes, Tuning or Shopping figure reads them. Shopping under By tag groups its rows by tag with no gap clauses, as By type does. Card view: the same groups and the same ⋮ row.
- **T11 Data:** a per-deck table (deck, card, tag), unique per deck on the lowercased tag; one migration. A card that leaves the deck leaves its tags. Instant writes, so each press needs a row in the press registry.

## R2: tags across decks (Hugh: "creating the same tags for every deck will be tedious")
- **X1 Your tags from other decks wait in the Tags step,** under a *From your other decks* kicker below this deck's tags. Most used first, each row saying in how many decks it lives (*Ramp · 7 decks*). Tags already in this deck are not repeated there.
- **X2 Ticking one is the same Instant tick:** the tag joins this deck with its spelling, moves up into this deck's list with a count of 1, and the card carries it. Nothing to set up first, and no tag library to manage.
- **X3 Typing in New tag… narrows both lists** by word start (*ra* finds Ramp, not Card draw), so a player who types a name they used before lands on it rather than making a near-duplicate. *No tag by that name yet.* when nothing matches; Add still makes it.
- **X4 A deck with no tags yet** opens straight on your other decks' tags, so the second deck you tag is one tick per card.
- **X5 Tags stay per deck.** Which cards carry a tag, Rename tag and Delete tag act in this deck only (T7 unchanged); renaming Ramp here leaves Ramp in your other decks. The other-deck list is read from the same table (T11): no new table, no migration beyond R1's.

## R3: many tags (Hugh: the desktop popover must not run past the page)
- **Y1 The panel never runs past the page.** The card ⋮ already uses the app's anchored panel (the deck tile ⋯ and the game log confirm use it too): it hangs below the ⋮ when it fits, flips above when above has more room, and is capped to that side's room, re-measured on scroll and resize. Nothing new here, now drawn with many tags.
- **Y2 The tag lists scroll inside the Filters panel's cap,** 384px (about ten rows), with its bottom fade as the scroll cue, shown only when the list overflows. The TAGS kicker stays at the top.
- **Y3 New tag… is pinned at the panel's foot,** outside the scroll, so adding or finding a tag is one press away however long the list. Typing there narrows both lists (X3), so a long list is searched, not scrolled.
- **Y4 Phone is unchanged:** the sheet already caps at its height and scrolls as one, New tag… last.

## Open questions (recommendations stand unless Hugh rules otherwise)
- **Q1 Locked cards can't be tagged from the row.** Their lock stands where the ⋮ would be (R3), and a wincon is exactly the card a player locks. **My recommendation:** pressing a locked card's lock opens the same menu with one row, Tags (no Send or Remove, since a locked card can't leave). Say if you'd rather keep the lock inert.
- **Q2 Imports and exports.** Archidekt and Moxfield lists can carry categories and tags. **My recommendation:** leave them out of R1 (tags are made here only) and do the round trip as its own round once people use tags.
- **Q3 A friend reading your deck.** **My recommendation:** they don't see your tags in R1. Tags are your working notes; showing them on friend decks can follow if people ask.

## Data
- New table, e.g. `deck_card_tags` (deck_id, oracle_id, tag, created_at), with a unique index on (deck_id, oracle_id, lower(tag)). One migration.
- A deck's tag list is the distinct tags on its rows. There is no tag entity: a tag lives while a card carries it.
- Case-blind reuse: when a new tag is created, its spelling is taken from this deck's existing tags first, then from the reader's other decks.
- *From your other decks* = the reader's distinct tags over their other decks, with a count of decks, minus the tags this deck already has, sorted by deck count (most first), then name.
- When a card leaves the deck, its tags go with it (cascade on the deck slot, or delete in the same transaction).
- Rename and Delete act on one deck's rows only.
- Each press is Instant (toggle, create, rename, delete, undo) and needs a row in `press-registry.md`.

## Copy (DRAFT for /copy-review)
`src/lib/copy/deck-tags.ts` in `proposal.diff`. Key strings:
- Menu row and step: "Tags"
- "New tag…", field "New tag", button "Add"
- "From your other decks", "N decks"
- "No tag by that name yet."
- "No tags in this deck yet."
- Grouping segment "By tag", and "Type · Role · Tag" under 400px
- Untagged group "No tag"
- "No tags yet. Tag a card from its ⋮ menu: Tags."
- Tag group menu: "Rename tag" (field "Tag name", Save, Cancel) and "Delete tag"
- Delete toast: "{tag} tag deleted from N cards · Undo"
- Refusal: "Couldn't save that tag. Try again."
- Maximum 24 characters.
