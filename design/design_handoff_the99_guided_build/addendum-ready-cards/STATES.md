# States: Ready key cards and role sheets

| State | Draws |
|---|---|
| Full run | Key cards, then the role tiles (drawn) |
| Fewer than six cards qualify | The ones that do; an odd one leaves its neighbour cell empty |
| No card qualifies | No Key cards section |
| Older run: no short notes | The full notes, a line each |
| Older run: cards without image, price or id | No Key cards. The sheet's rows drop the image column and are not pressable; a buy wears `BuyTag` with no figure |
| Older run: no `lands` entry | The Lands sheet holds its basics line alone |
| Card image fails to load | Key cards: the image goes and the text takes the row. Sheet: the empty plate stays |
| Card with no reason (older run) | Name alone |
| Buy with no live price | `BuyTag`'s own states (`buy`, `sold out`) |
| Look back from the deck (How it was built) | The same sheet, over the dialog. Escape closes the sheet first |
| Three win conditions or fewer | All named, no `more` |

## R2 (K8 to K10)

| State | Draws |
|---|---|
| No win condition in the run | No Win conditions section |
| More than four | Four cards, then `Also: {names}`, each name opening its card |
| A win condition with no sentence | After those with one; name and mark alone if drawn |
| A run stored before the sentences | Its shorter reasons, on the plan's roles only |
| Grid tile without an image | The plate with the card's name on it |
| Basics in the Lands grid | One tile with its count |

## R3 (K12 to K14)

| State | Draws |
|---|---|
| Reached by one route | "{n} · {name}, through {route}", its cards under it |
| Reached by several | Every route in the head, one line each |
| Clash, reached | "3 · Clash, through Game Changers", then "No two-card combos." |
| Battlecruiser | "2 · Battlecruiser", no route: nothing is chased there |
| Missed, a limit of the player's | The call-out, and the bracket it plays as in the fact and the row, no route named |
| Missed, no limit of the player's | No call-out; the fact and the row show the bracket it plays as |
| A run stored without `reach` | The picked bracket by number and name, its Game Changers, no route |
| A miss stored without `plays` | The picked bracket, no call-out |
