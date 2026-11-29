# Catch-up stops (addendum to the tours)

Approved 2026-11-29 (Hugh, R1; Q1 as recommended). Boards in `catch-up/canvas/` (open `Main.dc.html`; `canvas.json` lays them out), previews in `catch-up/previews/`, generator in `catch-up/scratch-gen/` (see its HOW.md).

Target: `design/design_handoff_the99_social_r3/addendum-tour/CATCH-UP.md`, beside `README.md`.
Canvas: https://claude.ai/artifact/PrXQFt7dqyYWskZae3gAhK (boards Main, Card K1–K6, Surfaces S1–S6)

Three stops in the tours light sections that may not be on the page when the tour runs:

| Tour | Stop | Not on the page while |
|---|---|---|
| Friends (`friends-tour.ts`) | 5 · pods | the reader has no friends and no pods (`PodsPane` draws nothing) |
| A friend's page (`friend-page-tour.ts`) | 1 · decks | that friend shares no decks (Decks count 0) |
| A friend's page | 3 · spares | that friend shows the reader no spares (Spares count 0: none, or not shared with them) |

Hugh's ruling: such a stop is **skipped** when its tour runs, and **plays once, on its own** (a catch-up), the first time
its section appears. Each catch-up is marked seen on its own.

## When a catch-up plays
- Only after its tour has run without that stop. A tour that runs with the section on the page includes the stop as
  drawn in `README.md`, and no catch-up is owed.
- **Pods**: the first Friends visit on which `PodsPane` draws (a first friend, or a first pod).
- **Decks / Spares**: the first time any friend's page opens with that tab's count above 0, on whichever tab opened.
  The card names the friend whose page it is.
- It lights the same control its stop lights (the Pods pane; the strip's tab) and is placed as that stop is.
- It waits as the tours do: the page settled, then +600ms, with no sheet open (the friend-accepted sheet holds it).
- It is spent when it opens, however it ends (✕, Esc, Finish), like a tour.
- If the reader retakes the tour from About once the section is there, the stop plays in the tour and its catch-up is
  spent with it.
- Collection and the deck tour have no catch-ups: every stop they light is on the page whenever they run.

## The lone-stop card (one card for all three)
TourCard, with its count taken away. Boards Card (K1–K6) and Surfaces (S1–S6).

| Part | Tour stop (today) | Lone stop |
|---|---|---|
| Kicker | `N of M · Place` | `New · Place` (Friends, Decks, Spares) |
| ✕ | `Skip the tour` | same ✕, labelled `Close` |
| Title, body | the stop's | the stop's, unchanged |
| Picture | when the lit section is empty | same rule: Pods first draws empty, so it carries the pod picture and caption (`A pod, once you make one`); Decks and Spares play because they just filled, so never |
| Foot | stop 1 `{Count} stops · ✕ skips the tour`; last `See this tour again from About › Friends.` | the last-stop foot, unchanged |
| Diamonds | one per stop | hidden, with the row's `Step N of M` label |
| Presses | Back / Next / Finish | Finish alone, at the right |

Order in the card: kicker and ✕, title, body, picture and caption (Pods only), foot, Finish. Size and docking are the
tours': 340px from md, 16px above the tab bar at 390, 44px presses at 390.

## Knock-on for the tours
- A skipped stop drops out of the count. The Friends tour without the Pods pane is four stops; stop 1's foot reads
  `Four stops · ✕ skips the tour`, and the Friends stop becomes the last (Finish, last-stop foot). The friend's page
  tour counts the same way. The stop-1 foot becomes `{Count} stops · ✕ skips the tour`, the count spelled out.
- A friend's page tour for a friend sharing only a wishlist has one stop. It draws as the lone card, with kicker
  `Wishlist` (no `New`, since the tour itself is running).

## Per-friend sharing (#3475)
"Has no spares" means the reader is shown none: shared-but-empty, or not shared with them. The Spares catch-up plays when
Colin's spares first show to the reader, which is when its body reads true.

## Decks and Spares due on the same open
One catch-up per page open, in the strip's order: Decks now, Spares the next time a friend's page opens with spares.
Every catch-up stays the lone card.

## Copy (for /copy-review)
| Key | String |
|---|---|
| `lone.kicker` | `New · {place}` |
| `lone.close` | `Close` (the ✕'s label) |
| `lone.foot` | `See this tour again from About › Friends.` (the last-stop foot, reused) |
| `lone.finish` | `Finish` (`tourCopy.finish`) |
| stop-1 foot | `{Count} stops · ✕ skips the tour` (Friends and a friend's page count this run's stops) |
| titles, bodies | the stops' own, unchanged |
