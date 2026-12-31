# The 99 · Start a new game (life tracker addendum, 2026-12-31)

Canvas: https://claude.ai/artifact/4jxfSJ9RZXiUvYkbpnbcWr (boards Main, TurnsOff)
Status: **APPROVED by Hugh 2026-12-31** (R2, "This LGTM").

## The brief (Hugh, 2026-12-31)

"On the life tracker CTA that says rematch same seats, we need a way to choose new decks first. Often times we play with
the same players, but different decks." And: "If turns aren't tracked 'Who goes first' isn't needed." On R1, which kept two
buttons: "'Start a new game' is sufficient for both flows."

## Decisions

| # | Decision |
|---|---|
| N1 | **One button.** "Rematch, same seats" is gone. The result has Start a new game, at a Rule 0 table too. |
| N2 | **Opens on the decks.** Tonight's decks opens over the result with last game's players and decks picked. ‹ Players changes who. Closing goes back to the result with nothing lost: the ended game is set aside only on Next. |
| N3 | **Next: the table** goes to setup with last game's layout, starting life and, with the same players, everyone where they sat. |
| N4 | **At a Rule 0 table** the sheet reads the table at the press, so a deck a friend changed on their phone is the one drawn. Whoever set it can change the players, their own deck and the decks friends share. Anyone else changes only their own deck: no Players link, and the other seats show their deck with no arrow. |
| N5 | **A table that has closed** goes straight to setup on the last seats, as Rematch did. |
| N6 | **Turns Off** hides Who goes first and Start rolls no dice. The row returns on Track. |

The shipped copy is kept throughout. Two lines are new and were not on the canvas: the toast when the table cannot be read
("Decks didn’t load, so everyone keeps their last one.") and About's line on the button.

## Boards

| Board | What |
|---|---|
| Main | The phone flow (result, decks, a deck list, players), someone else's table, iPad, what carries over |
| TurnsOff | Setup with turns on Track and Off, phone and iPad |

Every frame is the app's own components from main dbbea60f with `scratch-gen/proposal.diff` patched in (a render patch, not
the build). To view a board, open any `*.dc.html` with `support.js` and `art/` beside it.
