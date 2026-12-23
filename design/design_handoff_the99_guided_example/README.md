# See an example, and Guided build in the launch email (R2, 2026-12-23)

A player deciding on a Guided build could not see what one gives back before spending 3 credits, and the launch email's
four features left Guided build out.

Canvas: https://claude.ai/artifact/RhPHpQfr24rX4zYYiEcHyW (boards Main, Example, Email). Rendered from main 89efada9 with
`proposal.diff` on top, at 390 and 1300, with the short credit line also checked at 320 and 360.

**Approved by Hugh 2026-12-23 ("This LGTM").** R1 used another deck; Hugh asked for Thranduil, and for the credit line to
stay on one line. R2 has both.

## The calls
- **E1** *See an example* sits on the Guided build row, everywhere the row is drawn: New deck, and the new-deck screen that
  Help me choose and a commander's page lead to. It is underlined text with a 44px target, and never picks the row.
- **E2** It opens a finished build in the result screen players already get. It costs nothing and makes no call. It works
  when the player is short of credits, when it matters most.
- **E3** The example is Hugh's own Thranduil build (bracket 4, a $150 budget, December 22), with the words the player wrote.
  One stored build (`src/lib/guided/example.ts`) serves every surface that shows an example.
- **E4** Lines that would claim the cards are the reader's own are worded for the example. The foot has one press, *Back to
  your deck*.
- **E5** Short of credits, the row says *You have 0 of 3 credits.* on one line.
- **E6** The launch email gains a second section, after *See what you can build*.

## Words
| Where | Words |
|---|---|
| Row | See an example |
| Row, short of credits | You have {n} of 3 credits. |
| Row, short with no way to buy | You have {n} of 3 credits. Free credits alone can’t run one. |
| Example, title | Example: {deck} |
| Example, line | Built from one player’s cards, with a $150 budget. Yours starts from the cards you own. |
| Example, the player's words | The player wrote |
| Example, game plan | The game plan this build aimed at. |
| Example, money row | $149.65 of a $150 budget / {n} cards come from the player’s spare copies first, at no cost. |
| Example, foot | Back to your deck |
| Email, title | Have the whole 99 drafted |
| Email, body | Pick your themes, a bracket and a budget. A Guided build drafts the deck, starting from your cards, and tells you what the key cards do. It uses 3 credits. |
