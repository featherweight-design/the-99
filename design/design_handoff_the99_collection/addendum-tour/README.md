# Collection: tab tour (addendum)

Approved 2026-11-28 (Hugh, 4:16 PM). Canvas: open `canvas/Main.dc.html` or any board from disk; `canvas/canvas.json` lays them out. Previews in `previews/`.

Six stops over Collection: the tabs Cards, Sets, Proxies, History, Wishlist, then Add cards (Add + on phone). Import and Sync are left to onboarding. Opens on the first Collection visit with cards in. Boards: `Collection` (C1–C6 desktop, C7–C12 phone); `Main` holds the calls for all four tours.

The generator for every tour board (this one, Friends, a friend's page, the deck) lives in this addendum's `scratch-gen/` (`gen_r6.py`; see its header and `compose.py`, `empties.py`).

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

## Copy (collection-tour.ts)
| Stop | Key | Kicker place | Title | Body |
|---|---|---|---|---|
| 1 | cards | Cards | Everything you own | Search, filter and sort every card. The Quick row finds the ones in no deck, two-card combos and game changers. |
| 2 | sets | Sets | How close you are to a set | Every set you hold cards in, newest first, with how much of its checklist you have. |
| 3 | proxies | Proxies | What you’re printing | Every card your decks mark as a proxy. A proxy fills its slot and uses none of your copies. |
| 4 | history | History | Every change, and a way back | Every upload and edit from the last 90 days. A revert takes one back as of today. |
| 5 | wishlist | Wishlist | Cards you’re after | Cards you want that no deck is asking for. Friends see it, their spares list it first, and you hear when one gets cheaper. |
| 6 | add | Add cards | New cards, as you get them | Search any card by name, or scan it with your camera, and set its printing, foil and how many. Nothing is saved until you press Save. |

Foot, stop 1: `Six stops · about a minute · ✕ skips the tour`  
Foot, last stop: `See this tour again from About › Collection.`
