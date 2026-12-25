# Design property table: How this deck wins

Handoff: `design/design_handoff_the99_how_this_deck_wins/` (`Main.dc.html`). Behind `HOW_DECK_WINS_ENABLED`.

| Element | Property | Phone | Desktop | Built in |
|---|---|---|---|---|
| Question before Analyze | label | "How does this deck win?", one line, mono caps, the ⓘ beside it | same | `analysis-empty.tsx` |
| Question | help line | "Optional. We work it out from your cards either way." | same | `copy/how-deck-wins.ts` |
| Question, Guided Build deck | value and help | what the player typed there, "From your Guided Build. Change it if you like." | same | `analysis-empty.tsx`, `how-deck-wins/store.ts` |
| Question | counter | "0 / 800" (🔸 the board draws 400; Guided Build takes 800, so its words always fit) | same | `how-deck-wins/words.ts` |
| Question | frame, size, tag key | the description field's own | same | `deck-description-field.tsx` |
| Box | place | under the Overview, 26px below | in the Overview's column, beside the bracket box, 26px below | `builder-shell.tsx`, `how-deck-wins.tsx` |
| Box | band | "How this deck wins", the AI icon beside it | same | `how-deck-wins.tsx` |
| Guided Build line | text | "You built this deck around **X** and **Y**.", 12.5px muted | same | `how-deck-wins.tsx` |
| Paragraph | type | 13.5px / 1.65 | 15px / 1.7, 760px at most | `how-deck-wins.tsx` |
| Card groups | layout | two columns, 14px apart | one wrapping row, 22px apart | `how-deck-wins.tsx` |
| Card groups | label | mono 10px caps, one line, ellipsis | same | `how-deck-wins.tsx` |
| Card groups | card | 48 by 67 (🔸 40 by 56 under 390px, so three fit) | 56 by 78 | `synopsis-stages.tsx` `CardImage` |
| Foot, no note | words and link | the line, then the link under it, 44px tall | one row, the link at the end | `how-deck-wins.tsx` |
| Foot, note open | field | label 13px semibold, the tag field, help, Save note and Cancel sharing the row, 44px | buttons at their own width, 36px | `how-deck-wins.tsx`, `deck-description-field.tsx` |
| Foot, note open | tag key and ⓘ | the app's own, on every field that takes a card tag (🔸 not on the board) | same | `tagged-box.tsx` |
| Foot, note saved | note | "Your note", "Change your note", one line with an ellipsis, "Suggested changes and Proposed cuts use it now." | same | `how-deck-wins.tsx` |
| Banner | sentence | "Re-analyze to add your note to the Overview.", one line; a cleared note says "Re-analyze to take your note out of the Overview." (🔸 not on the board) | same | `analysis-banner.tsx` |
| Banner, failed | sentence | "We couldn’t re-analyze your deck just now." (🔸 not on the board) | same | `analysis-banner.tsx` |
| Box, no plan | content | the saved note alone, so it can still be changed (🔸 not on the board) | same | `how-deck-wins.tsx` |
