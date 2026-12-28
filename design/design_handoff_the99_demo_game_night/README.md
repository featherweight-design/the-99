# The landing demo, up to date and ending at game night (2026-12-27)

Hugh asked for "How this deck wins" in the landing demo, then for the whole demo to match the app as it is now, for Chandra's story to run through it, and for an ending that does not fall flat.

Boards: `Main.dc.html` (all 12 steps on a phone), `GameNight.dc.html` (step 12), `Ending.dc.html` (steps 9 to 11), `Step6.dc.html`, `Step7.dc.html`, and from the second round `Which.dc.html` (step 9). Art is in `art/`. Canvas: https://claude.ai/artifact/HqGrbG1CgNAYLzd1Q8Ly51

Every frame is the real demo rendered from its branch, with the data it ships.

## Calls

- **D1 Twelve steps.** Collection, commanders, Help me choose, decks, Guided build, Analysis, Suggested changes, Upgrade, Which deck needs it most?, Get it to 99, Buy only what's missing, Game night. The two steps with their own switches still leave when theirs is off.
- **D2 Paragraphs.** A blank line in a step's line starts a new paragraph.
- **D3 Analysis** draws the whole Analysis tab, with "How this deck wins" under the Overview. In the app the plan shows in the full Overview alone; the demo shows it in both. It is read only: no note.
- **D4 Suggested changes** takes the app's two columns, the request, "Most impactful first", and picks.
- **D5 Which deck needs it most?** is a step of its own. Buy only what's missing is the shopping list alone.
- **D6 Top off** groups its rows by the job they do, as the deck page does.
- **D7 Game night** is the app's own life tracker, five rounds in, against decks led by Talrand, Meren, and Lathiel. It is held in the step's state: nothing is saved or sent.
- **D8 The table's size.** It is laid out at a real tablet's size, or the size a phone's browser leaves the tracker (307 by 664), and scaled to fit, so every control keeps the tracker's own proportions. On the phone End turn is its arrow alone, as the app draws it on a seat that short.
- **D9 Left out of the demo's tracker:** Back and What's what in the Menu, and Log this game on the result. Rematch starts the same table again.
- **D10 An obscure card, on show** (second round, Hugh: "Swords to Plowshares is a staple card and easily placed in any white deck", then "we should be showing the attached UI where the card is visible"). Which deck needs it most? is asked about Through the Breach, which Hugh picked from the cards searched with Find a deck. The card and its price stand beside the answer, as the app's card details do; a press opens its details. On a phone the app's view covers the card; the demo has no details behind it, so the card stands above the answer. Send to Maybeboard is drawn beside Swap in and Add only, held like them. The credits section's example names the same result.

## Data

Which deck’s answer is a real run on Chandra’s fictional decks, word for word.

The plan and the Suggested changes run ("More interaction") are real runs on Chandra's fictional deck, word for word. The spend is in `docs/superpowers/eval/ledger-landing-demo.jsonl`.
