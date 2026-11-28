# States · share my spares with a friend

Phone = the shipped shell at 390 (79px header, 74px tab bar); desktop = the shipped 62px rail at 1300. Colin is the
friend, Ash the asker on the sharer's side, Tuesday Pod and Friday Night the pods.

## The box on the friend's page (T)

| State | What draws | Board |
|---|---|---|
| Off, no pod covers it | `Share my spares`, unticked; no line under it | T-Phone 1, T-Desktop 1 |
| Saving | The pod card's busy state on the box; no other change | rule only |
| On | Ticked; `Colin can see them, ask for one and offer a trade.` | T-Phone 2, T-Desktop 2 |
| Off, an open ask from Colin | Unticked; accent diamond + `Colin asked to see them · 2 days ago` | T-Phone 3, T-Desktop 3 |
| Ticked from the ask state | On; the ask closes, its Home row becomes the receipt (A3) | Play |
| Off, a pod already shares | Unticked; `Colin already sees them through Tuesday Pod.` | T-Phone 4, T-Desktop 4 |
| On, and a pod shares too | Ticked; `Colin also sees them through Tuesday Pod.` | T-Phone 5, T-Desktop 5 |
| Unticked while a pod shares | Off; the pod line returns; Colin still sees them (grants add up) | rule only |
| Save failed | Box returns to its last state; the pod card's shipped failure toast | rule only |
| Reached from the push | The row washed (Settings' hash wash), box unticked | N-Ask 4 |
| Any tab (Spares, Wishlist, Decks) | The box stays under the head, above the strip | T boards |
| Unfriended | The share row is deleted with the friendship; nothing to draw | rule only |

## Friend › Spares, the viewer's side (E)

| State | What draws | Board |
|---|---|---|
| Not shared, never asked | Card-back fan + face; `Colin’s spares are face down`; body; `PRIMARY` `Ask Colin to share`; the 14-day line. Tab shows no figure | E-Phone 1, E-Desktop 1 |
| Asking | The press's busy state | rule only |
| Asked | Fan + accent diamond; `You asked Colin to share on Nov 26…`; `GHOST` `✓ Asked`, disabled; `You can ask again on Dec 10.` | E-Phone 2, E-Desktop 2 |
| Asked, 14 days passed, still not shared | Back to Not shared, the press live | rule only |
| Ask failed | Press returns; shipped failure toast | rule only |
| Shared, no spares | Blank dashed fan; `Colin has no spares to show`; body; no press. Tab shows 0 | E-Phone 3, E-Desktop 3 |
| Shared, spares | Shipped grid; line `Shared with you.` / `Shared with you and Tuesday Pod.` / `Shared with Tuesday Pod.` | rule only (shipped grid) |
| Share turned off later | Back to Not shared; open trades and requests keep their shipped rules | rule only |

## Settings › Spares › Who sees them (W)

| State | What draws | Board |
|---|---|---|
| 23 friends, collapsed | Count line naming the split; open ask (Colin) first; `DIRECTLY · 3`; `THROUGH YOUR PODS · 20`; eight rows then `Show all 23` | W-Settings 1 |
| Show all pressed | Every row in place; foot `Show fewer` | W-Settings 2 |
| Nine rows or fewer | Every row, no foot | rule only |
| Nobody | `Nobody sees your spares yet.` + body + `Friends ›` | W-Settings 3 |
| Shared both ways | Under Directly: `Directly · Tuesday Pod` | W-Settings 1 |
| A pod member who isn't a friend | Never listed | rule only |
| A row pressed | Opens that friend's page | rule only |

## The ask (N)

| State | What draws | Board |
|---|---|---|
| Home row, open | Card back + Ash's face badge; `SPARES ASK` accent kicker; title, line; `PRIMARY` `Share my spares` | N-Ask 1 |
| Home row, sharing | The press's busy state | rule only |
| Home row, answered | Receipt: `You share your spares with Ash` / `Ash can see them now. Change it on Ash’s page ›` | N-Ask 2 |
| Answered from the page instead | The row turns into the same receipt | rule only |
| ✕ pressed | Row hidden; Ash is never told; the 14-day clock runs from the ask | rule only |
| Push | Title as the row; `Share them from Ash’s page.` | N-Ask 3 |
| Push tapped | Ash's page, the share row washed; never shares | N-Ask 4 |
| Desktop Home | Compact row in the 316px right column, press under the words | N-Ask 5 |
| Asker told | Colin's Home: `Colin shared their spares with you` / `Colin has 212 spares. 3 are on your wishlist.` + `See Colin’s spares ›`; and its push | N-Ask 6 |
| Desktop banner | The shipped push banner with the same title and body | N-Ask 7 |
| Push kind off in Settings › Notifications | No push; the Home row still lands | rule only |
