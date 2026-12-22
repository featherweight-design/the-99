# Handoff: Guided build from Help me choose, and no bracket choice on New deck (R1b, approved 2026-12-22)

Status: **approved by Hugh 2026-12-22**: G1 to G6 ("Alright this LGTM."), then G7's corrected frames and G8 ("Both look good"). Canvas: https://claude.ai/artifact/SuVdU416JqjRhyA2wi9ocz
(`Main.dc.html` and `art/` here). The frames are the real components from main 40edbf35 with the change applied, at 390 and
1300, on a fixture collection (`scratch-gen/`). Commander in every frame: Starship Enterprise, answers Lands Matter and Landfall,
bracket 3.

## Why
Hugh, 2026-12-22, on New deck opened from Help me choose: "Why can't I do a Guided build from Help me choose?" The Guided row was
off with "Your cards don't back a strategy for this commander yet". That rule (a theme needs 5 owned cards) is from Guided v1, which only
sharpened owned cards. v2 reads the commander, drafts from its whole index and can buy, so the count says nothing about whether
it can build. Two more faults sit under it: Help me choose's themes were never shown on v2's Strategy step, and seven of the theme
keys the app looks for are not the names EDHREC uses (`lands` for `lands-matter`, `counters` for `plus-1-plus-1-counters`), so
those themes were never offered to anyone.

Then, on the bracket choice (From my collection / Hit bracket 3): "Is this section even necessary anymore?" It is not. Hit
bracket N only bought the cheapest cards that raise the label. Guided build covers buying toward a bracket, with a budget.

## What changes
| Call | Frames | Before |
| --- | --- | --- |
| G1 Guided build is always available on v2. Only credits can turn it off | `prop-m-row`, `prop-d-row` | `base-m-row` |
| G2 The bracket choice is gone. One statement in its place when the free build lands under the bracket asked for: "From your cards, the free build is bracket 1-2." Create is live at once | `prop-m-row`, `prop-d-row` | `base-m-row` |
| G3 With Guided build selected the answers stay, and the Bracket line is the plain answer, since Guided picks its own cards | `prop-m-picked`, `prop-d-picked` | |
| G4 The Strategy step opens with the answered themes first, in the order asked. What the read finds fills what is left of three. The line under them says which came from the answers | `prop-m-strategy`, `prop-d-strategy` | |
| G5 The Bracket step is as shipped, the answered bracket already selected | `prop-m-bracket`, `prop-d-bracket` | |
| G6 The commander could not be read, and there are answers: they stand as "Your themes", and the build can go on | `prop-m-fail`, `prop-d-fail` | |
| G7 The commander could not be read, and there are no themes from anywhere: a line and Try again. Next is unavailable | `prop-m-failnone`, `prop-d-failnone` | |
| G8 Help me choose's line under Bracket drops its ending, which pointed to the choice that is gone: "3 · Clash. From your cards in these colors, a deck would be bracket 1-2." | canvas board 6 | |

In `prop-*-strategy` "Charge counters" and the two Built around lines are example text; the live read writes them.

## Rules behind the frames
- A free create under the bracket asked for is made at the bracket the line states, and buys nothing.
- An answered theme the commander has no cards for (an "any of these" answer) is not carried into the Strategy step.
- A theme kept on the step reaches the build: the server accepts a theme when it is offered, is one of the commander's own stored
  EDHREC themes, or is in the cached read. It never trusts a label from the page.
- If the read fails and there are offered strategies but no answers, the shipped single pick stands, as today.
- Theme keys follow EDHREC's own slugs. Labels are unchanged except "Lands", which reads "Lands Matter". The same list feeds a
  precon's Upgrade, which can now offer these themes too.
- New deck's own picker shares G1 and G7. It has no answers to carry.
- Guided v1 (switch off) keeps its rule and its line.

## Presses (`docs/agents/press-registry.md`)
Try again on the read is a Waits press: the step goes back to its reading state at once, and focus goes to its head. The theme
chips are Instant, as shipped. The two bracket choice presses are gone.

## Decision log
Locked: G1 to G8 as drawn (Hugh, 2026-12-22). Tentative: none.
Out of scope: Help me choose's own results rows, whose "3 adds $107" figure stays; the server path for a bracket buy, which stays
for tabs already open.
