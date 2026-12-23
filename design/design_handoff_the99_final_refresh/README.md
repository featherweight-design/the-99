# Landing page, demo, moments and About: the final refresh (2026-12-23)

Brings the four places that explain the app up to date before launch, and shows Guided build properly in each.

Canvas: https://claude.ai/artifact/1yPXeKT6iFu3t1g7KwYaLw. Rendered from main 4d048697 with `proposal.diff` on top.

**Approved by Hugh 2026-12-23 ("This LGTM").**

## Boards
| File | What it holds | Ships in |
|---|---|---|
| `Main.dc.html` | What changes, and why | |
| `Landing.dc.html` | The Guided build section, the paid and free lists | PR 1 |
| `Demo.dc.html` | The Guided build step, 5 of 10 | PR 1 |
| `Moments.dc.html` | The New deck moment and the tours' words | PR 1 |
| `About.dc.html` | The Decks page's Guided build section | PR 2, held for its new pictures |

## The calls
- **L1** The landing page gets a Guided build section right after How it works.
- **L2** The demo gets a Guided build step after the free build (5 of 10). It is another player's finished build, and says so.
- **L3** Guided build leads the paid list, and its example matches what a build does today.
- **L4** The free list adds sample hands and the life tracker.
- **L5** The demo's saved results are read again: they date from November, before the December 14 bracket update.
- **M1** A one-time note on New deck for someone who has a deck and has never run a Guided build. It comes after Help me
  choose in the fixed order.
- **M2** The Home tour's Decks stop, **M3** the Commanders tour's Help me choose stop, and **M4** Suggested changes' note
  say what those places do now.
- **A1** About's Decks page gets a Guided build section, second on the page, with five labels, announced once on Home.
- **A2** The commander page and Overview pictures are retaken, since both now carry the AI icon. Correction when built (Dec 23): no About picture opens either screen, so none shows the icon and only the analysis pictures were retaken.

## The example build
Every picture shows one real build: Thranduil, Bracket 4, a $150 budget, $149.65 to buy. Hugh picked it. It is the same
example as "See an example" on New deck and the launch email, stored once in the repo. Words that speak to the reader
("You wrote", "your budget") change where the build is another player's.

AI is never promoted here. `proposal.diff` is the code drawn for the canvas, not the shipped code.
