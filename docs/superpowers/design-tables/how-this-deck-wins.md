# Design property table: How this deck wins

Handoff: `design/design_handoff_the99_how_this_deck_wins/` (`Main.dc.html`). Behind `HOW_DECK_WINS_ENABLED`. The box and its note ship apart.

| Element | Property | Phone | Desktop | Built in |
|---|---|---|---|---|
| Question before Analyze | label | "How does this deck win?", one line, mono caps, the ⓘ beside it | same | `analysis-empty.tsx` |
| Question | help line | "Optional. We work it out from your cards either way." | same | `copy/how-deck-wins.ts` |
| Question, Guided Build deck | value and help | what the player typed there, "From your Guided Build. Change it if you like." | same | `analysis-empty.tsx`, `how-deck-wins/store.ts` |
| Question | counter | "0 / 800" (🔸 the board draws 400; Guided Build takes 800, so its words always fit) | same | `how-deck-wins/words.ts` |
| Question | frame, size, tag key | the description field's own | same | `deck-description-field.tsx` |
