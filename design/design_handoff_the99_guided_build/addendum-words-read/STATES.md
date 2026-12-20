# States: words read back (D9)

| State | Block under *You wrote* | Confirm press | Foot line |
|---|---|---|---|
| idle (no words) | not drawn (no *You wrote* either) | live | credits line |
| reading | head + crown + `Reading your words…` | unavailable | `Reading your words first.` |
| read, chips | head, Must row, Leans toward row, help line | live | credits line |
| read, some removed | as above + `Removed: … · Put back` | live | credits line |
| read, all removed | head + Removed line | live | credits line |
| read, no chips | head + `Nothing here to hold the build to…` | live | credits line |
| failed | head + warning line + Try again + still-build line | live | credits line |
| skipped (daily limit) | head + warning line + still-build line | live | credits line |
