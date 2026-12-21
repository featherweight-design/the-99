# States: Ready trust + commander read

## Ready (v2 run)
| State | Facts | Plays | Weighed | What's in the 99 |
|---|---|---|---|---|
| done, with words | Themes · Bracket (mark) · To buy, You wrote | drawn | 7 rows (words row) | tiles, all closed |
| done, no words | as above, no You wrote | drawn | no words row | as above |
| no critic swaps | | | no second-look row | |
| owned only | To buy `none` | | money row `Only cards you own` | no `buy` tags |
| budget | | | money row `{spent} of your {budget} budget` | |
| a role open | | | | that role's cards + reasons; others closed |
| Lands open | | | | one line: basics and other lands |
| no plan stored | | not drawn | drawn | drawn |
| no facts stored (older v2 run) | | drawn | not drawn | drawn if roles stored |

## Strategy step (v2)
| State | Read box | Add a theme | Next |
|---|---|---|---|
| reading | head + PendingMark line | not drawn | unavailable |
| read, 1 to 3 themes | chips, Built around, help line | offered cards not chosen, + Add | live |
| a theme removed | + `Removed: … · Put back` | removed theme's card is offered again if it was offered | live |
| three themes | chips | cards unavailable + `Three themes at most…` | live |
| no themes | `Keep at least one theme…` (`--warning`) | cards live | unavailable |
| read failed / none | not drawn | shipped single-pick radio cards | as shipped |
