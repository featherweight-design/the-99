# Friends and a friend’s page: tours (addendum)

Approved 2026-11-28 (Hugh, 4:16 PM). Canvas: open `canvas/Main.dc.html` or any board from disk; `canvas/canvas.json` lays them out. Previews in `previews/`.

Two tours. **Friends**: five stops (how friends see you, Add a friend, the requests box, the friends list, Pods), on the first Friends visit, friends or not. **A friend's page**: three stops on the strip (Decks, Wishlist, Spares), the first time any friend's page opens. Boards: `Friends-New` (N1–N10) and `Friend-New` (Q1–Q6) show a brand-new account; `Friends` (F1–F10) and `Friend` (P1–P6) the same stops once there is something to show. The generator is in `design_handoff_the99_collection/addendum-tour/scratch-gen/`.

### Brand-new accounts
The tour runs on the page as it is. A lit section that is still empty is lit anyway, and its card carries a picture of that section once it fills (TourCard's picture box: 118px desktop, 128px phone, mono caption under it), as Home's tour does. With the section filled, no picture.

| Section | Caption |
|---|---|
| requests | Waiting on you, once a friend asks |
| friends | Your friends, once one joins |
| pods | A pod, once you make one |
| decks | Decks, once Colin shares one |
| wishlist | A wishlist, with the cards you can spare |
| spares | Spares, once Colin shares them |

The pictures are captures checked in per theme, like `tour-commanders` and its siblings. `Colin` is the friend's `ThirdPartyName` throughout.

### Catch-up stops
Pods (before a first friend) and a friend's Decks and Spares (while the friend has none) are skipped when their tour runs and play once, alone, when the section first appears: see `CATCH-UP.md`.

### Per-friend sharing (#3475)
The boards predate the per-friend share box merged in #3475. The Spares stop lights the Spares tab only; if the share box changes what that tab says when spares aren't shared, the Spares stop's body should still read true (copy review).

## The pattern (every tour)
Each tour is Home's shipped first-run tour (`src/components/discovery/first-run-tour.tsx`, `src/lib/discovery/tour-steps.ts`):
the 66% scrim drawn through an SVG mask, one cutout around the real control (5px of room, radius 14) with the accent halo,
and `TourCard` (340px from md, docked 16px from the bottom at phone width, 44px presses), with the kicker `N of M · Place`,
✕ to skip, the diamond progress and Back / Next / Finish from `tourCopy`. Desktop cards sit 18px under the lit control
(right-aligned to it when left-aligned would leave the viewport) or 24px beside a tall one. On phone the page scrolls the
target into the upper part of the screen. A tour shows once per account, is spent on stop 1 however it ends, and opens
once the page settles (the tour's +600ms).

## Taking a tour again
The account menu's `Take the tour` row is unchanged: it runs Home's app-wide tour. Each page tour is taken again from
that page's **?**, which already opens its About page: the About page's head gets `Take the tour →`, drawn as About's
own head press is (`tourAgainCopy.aboutPress`). About › Friends carries two presses: `Take the tour →` (Friends) and
`Tour a friend's page →` (runs on the first friend in the list). About › Decks runs the deck tour on the latest deck.

## Copy review
**Engineering: please run a copy review (/copy-review) of every string below before building.** None has been through
copy review yet; the tables are the full set, and `copy.json` in the collection addendum's `scratch-gen/` holds them as data.

## Copy (friends-tour.ts)
| Stop | Key | Kicker place | Title | Body |
|---|---|---|---|---|
| 1 | head | Friends | How friends see you | Your name and signature card go beside everything you share. Change either one here. |
| 2 | add | Friends | Friends join by link | Send a friend link, or show its QR code at the table. Nobody can find you by name. |
| 3 | requests | Friends | What’s waiting on you | When a friend asks for one of your spares or offers a trade, it lands here with its next step. An ask with no answer lapses after 14 days. |
| 4 | friends | Friends | Your friends | Each friend opens to their decks, wishlist and spares. The chips count their spares you want and your spares they want. |
| 5 | pods | Friends | The people you play with | A pod is a group of friends you play with. Tick one to share your spares with it, and open its Rule 0 check to compare everyone’s deck before a game. |

Foot, stop 1: `Five stops · ✕ skips the tour`  
Foot, last stop: `See this tour again from About › Friends.`

## Copy (friend-page-tour.ts)
| Stop | Key | Kicker place | Title | Body |
|---|---|---|---|---|
| 1 | decks | Decks | Colin’s decks | The decks Colin shares, newest first. Open one to see its whole list. |
| 2 | wishlist | Wishlist | What Colin is after | The cards Colin wants. A mark shows the ones you can spare, so you can offer one. |
| 3 | spares | Spares | What Colin can spare | Cards none of Colin’s decks need. Ask for one, or trade for it from both sides. Cards on your wishlist come first. |

Foot, stop 1: `Three stops · ✕ skips the tour`  
Foot, last stop: `See this tour again from About › Friends.`
