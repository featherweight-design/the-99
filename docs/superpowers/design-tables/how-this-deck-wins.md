# Design property table: How this deck wins

Handoff: `design/design_handoff_the99_how_this_deck_wins/` (`Main.dc.html`, and `Overview.dc.html` for where the plan goes). Behind `HOW_DECK_WINS_ENABLED`.

| Element | Property | Phone | Desktop | Built in |
|---|---|---|---|---|
| Question before Analyze | label | "How does this deck win?", one line, mono caps, the ⓘ beside it | same | `analysis-empty.tsx` |
| Question | help line | "Optional. We work it out from your cards either way." | same | `copy/how-deck-wins.ts` |
| Question, Guided Build deck | value and help | what the player typed there, "From your Guided Build. Change it if you like." | same | `analysis-empty.tsx`, `how-deck-wins/store.ts` |
| Question | counter | "0 / 800" (🔸 the board draws 400; Guided Build takes 800, so its words always fit) | same | `how-deck-wins/words.ts` |
| Question | frame, size, tag key | the description field's own | same | `deck-description-field.tsx` |
| Section | place | the full Overview, after its paragraph and before the Primer, a rule above it | same | `synopsis-body.tsx`, `builder-shell.tsx` |
| Analysis tab | Overview box | as it was; nothing about the plan on the page | same | `synopsis-overview.tsx` |
| Section | heading | "How this deck wins", 16px display, the Primer's own | 17px | `how-deck-wins.tsx` |
| Guided Build line | text | "You built this deck around **X** and **Y**.", 12.5px muted | same | `how-deck-wins.tsx` |
| Paragraph | type | 13.5px / 1.65 | 14.5px / 1.7 | `how-deck-wins.tsx` |
| Card groups | layout | two columns of dark boxes, 10px apart, 8px inside | two columns, 12px apart, 12px inside | `how-deck-wins.tsx` |
| Card groups | label | mono 10px caps, one line, ellipsis | same | `how-deck-wins.tsx` |
| Card groups | card | 48 by 67 (🔸 40 by 56 under 390px and 34 by 48 under 342px, so three fit) | 72 by 100 | `synopsis-stages.tsx` `CardImage` |
| Foot, no note | words and link | the line, then the link under it, 44px tall | one row, the link at the end | `how-deck-wins.tsx` |
| Foot, note open | field | label 13px semibold, the tag field, help, Save note and Cancel sharing the row, 44px | buttons at their own width, 36px | `how-deck-wins.tsx`, `deck-description-field.tsx` |
| Foot, note open | tag key and ⓘ | the app's own, on every field that takes a card tag (🔸 not on the board) | same | `tagged-box.tsx` |
| Foot, note saved | note | "Your note", "Change your note", one line with an ellipsis, "Suggested changes and Proposed cuts use it now." | same | `how-deck-wins.tsx` |
| Banner | sentence | "Re-analyze to add your note to the Overview.", one line; a cleared note says "Re-analyze to take your note out of the Overview." (🔸 not on the board) | same | `analysis-banner.tsx` |
| Banner, failed | sentence | "We couldn’t re-analyze your deck just now." (🔸 not on the board) | same | `analysis-banner.tsx` |
| Banner, no plan yet | sentence | "Re-analyze to see how this deck wins.", in the banner and the full Overview | same | `analysis-banner.tsx`, `synopsis-body.tsx`, `how-deck-wins/flag.ts` |
| Overview box, first write | body | three lines of shapes, breathing | same | `analysis-skeleton.tsx` `OverviewShapes` |
| Overview box, rewrite | label row | "Writing a new one…", one line | same | `copy/synopsis.ts` |
| Note, shelf closed over typed words | content | opens on those words again; a save refused after it closed is the page's toast (🔸 not on the board) | same | `how-deck-wins.tsx`, `builder-shell.tsx` |
| Section, no plan | content | the saved note alone, so it can still be changed (🔸 not on the board) | same | `how-deck-wins.tsx` |
