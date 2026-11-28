# Deck: first deck tour (addendum)

Approved 2026-11-28 (Hugh, 4:16 PM). Canvas: open `canvas/Main.dc.html` or any board from disk; `canvas/canvas.json` lays them out. Previews in `previews/`.

Six stops over a deck page: the next-step box, Recommended mix, then the tabs Your deck, Analysis, Tuning, Games. Opens the first time a deck of the reader's own opens (every account once; for a new account, the deck it just built). Tuning's stop points at the tab's own How to tune a deck panel rather than repeating it. Boards: `Deck` (D1–D6 desktop, D7–D12 phone), drawn over the deck refresh R5 render of a 46/99 draft. The generator is in `design_handoff_the99_collection/addendum-tour/scratch-gen/`.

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

## Copy (deck-tour.ts)
| Stop | Key | Kicker place | Title | Body |
|---|---|---|---|---|
| 1 | next | Next step | What it needs next | The next thing this deck needs, with a press that does it. It changes as the list fills in. |
| 2 | mix | Recommended mix | What a deck like this runs | Ramp, draw, removal, wipes and land against a common starting point. Press consider under a short one to find cards for it. |
| 3 | deck | Your deck | The list | Every card, by type or by role. Shopping holds what you still need to buy, and the bar at the bottom adds a card by name. |
| 4 | analysis | Analysis | What’s in it, and its bracket | Counts the game changers, mass land denial, extra turns, two-card combos and tutors, each opening to its cards, and shows the bracket that puts the deck in. Describe the deck here too: Suggested changes reads it. |
| 5 | tuning | Tuning | Tools to tune it | Consider and Mana Balance are free. Suggested changes and Proposed cuts cost 1–2 credits. The tab takes you through it step by step. |
| 6 | games | Games | How it plays | Log a game in seconds: who sat down, who won, what worked. Matchups and Suggested changes read them. |

Foot, stop 1: `Six stops · about a minute · ✕ skips the tour`  
Foot, last stop: `See this tour again from About › Decks.`

Credits wording follows the house rule: `1–2 credits`, and only Consider and Mana Balance are called free.
