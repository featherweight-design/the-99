# Guided build · addendum: the v2 wait, results that survive leaving, 3 credits and welcome nudges (R1 to R5, 2026-12-21)

Hugh's ask (2026-12-21): the v2 build takes 60 to 85 seconds, so the wait should show what is happening and why, and the result must survive the player leaving or losing their connection. Guided v2 costs 3 credits; welcome credits should point at Guided build and Upgrade this precon; every cost line says 3.

Canvas: https://claude.ai/artifact/FKxWLuyHhrq1L4TJdnkUJk (boards here are its exports; art is local). Live prototype (the real deck page rig, 1×/4×/offline/restart): https://claude.ai/artifact/TttA6Q6EpvXSUhz672GmMv

**Status: approved (Hugh, 2026-12-21 06:04Z: "this all LGTM. Please proceed with implementation autonomously"), after one last change: no picks line above the wait (G5).** Copy review required before shipping.

**Parent:** `design/design_handoff_the99_guided_build/` (R-Run) and `addendum-ready-trust/` (the Ready overview this round reuses). Shipped parts only: `GuidedRunDialog`'s frame, `useGuidedRun`, `GamePlan`, `PendingMark`, the `ai-sweep` firefly, `ART_CROP_TRIM` + `FadingImg`, the deck ⋯ menu (`DeckCardOverflow`), Help me choose's intro `PANEL`.

Every frame is the shipped UI built from main 94d2490f with `scratch-gen/proposal.diff` applied (branch `design/guided-wait`), Amonkhet/Kamigawa themes. Fixtures are illustrative (B-arm Yuriko and Zimone builds).

**Boards, newest first:** R5, R4, R3, Main (R1/R2 calls), Wait, Credits. Where a later board changes an earlier one, the later one rules; this README is the final word.

## The wait (v2 drafted runs)

| # | Ruling | Board |
|---|---|---|
| W1 | **A row per step**, in the run's order (`GUIDED_STAGES`, `src/lib/guided/stages.ts`): *Gathering the cards that fit*, *Reading {commander}*, *Drafting the 99*, *A second look*, *Setting the mana base* (`saving` folds into the last row). A finished row says what it found from `stageFacts` (*287 cards fit · 118 are spare copies*, *Reads as Lands matter · Big numbers*, *63 cards picked*, *3 cards swapped · 1 combo broken up for your bracket*, *36 lands*). | Wait |
| W2 | **The current row says why it takes the time**: drafting *The long step, about 40 seconds…*; the second look names bracket, budget, words. | Wait |
| W3 | **An honest bar**: one segment per step sized by `STAGE_SECONDS`; done steps fill, the current one shows a quarter, never ahead. | Wait |
| W4 | **Clock**: *0:31 usually about a minute*; past `GUIDED_SLOW_MS` (2:30) *slower than usual, still going*. The run is never stopped from here. | Wait |
| W5 | **Foot**: *3 credits held until it's done. All 3 come back if it doesn't come through.* Firefly on the box, `PendingMark` on the current row, both still under Reduce Motion; screen readers hear each step once, never the clock. | Wait |
| W6 | Runs with no `stage` yet (or v1 swap runs) draw the shipped two-row wait. | — |

## Leaving and coming back

| # | Ruling | Board |
|---|---|---|
| P1 | **The run lives server-side.** Every step and its facts are written to the run's row, so closing, leaving, refreshing or switching devices picks up at the same step. Leave line: *Leave whenever you like. The build runs on our side, not on this page: come back to {deck} from Decks and it picks up at the same step, or shows what was built.* | R3 |
| P3 | **Lost connection**: after `GUIDED_LOST_AFTER` (2) failed reads in a row: *We can't reach the build right now. It's still running on our side, and we'll keep checking.* Polling continues; the line goes on the next good read. | Wait |
| P4 | Deck tiles and Home stay stage-less (cached payloads): *Building toward {strategy} · 0:31* (was *Sharpening*). | R3 |
| — | R1's P2 (deck page line naming the step) and R2's P5 (`?guided=watch`) are **dropped** by G1. | — |

## No editing while it builds (Hugh, 2026-12-21 05:05Z)

| # | Ruling | Board |
|---|---|---|
| G1 | **The wait takes the deck's place.** While a drafted run is running, the deck page draws `GuidedRunPage` (the dialog's frame as a page: h1 title, the tracker, the wait; no ×, no window, no press). The free fill is never shown. Create lands here. | R3 |
| G2 | The shell stays (nav, Home, Decks); leaving is free (P1). | R3 |
| G3 | **The result shows once, in the same place**: *{deck} is ready* (the Ready overview). *Open {deck}* reveals the deck and writes `ready_seen_at`; later visits open on the deck. Away when it finished: the result waits for the first visit. Failed runs: *Try again* + open the free build, same place. | R3 |
| G4 | **Engineering**: `GuidedGate` wraps the deck page body, drawn from the page's server read (no flash of the deck). The server refuses deck writes while a drafted run pends (shipped: #4055 `refuseWhileBuilding`). v1 swap runs keep today's line. | R3 |
| G5 | **No picks line above the wait** (R5, Hugh): the tracker above already carries Strategy · Bracket · Cards. *You wrote* (the player's words) stays. Same for the failed view. | R3 |

## Back to the overview (R5)

| # | Ruling | Board |
|---|---|---|
| M1 | **How it was built** is the first row of the deck header's ⋯ menu (phone sheet and desktop menu), only on a deck a drafted run built (`done` or `short`), once its result has been seen. **No chip in the header** (R4's chip is dropped: the chips row is already crowded; a header audit is its own round). | R5 |
| M2 | The row opens the Ready overview as a window over the deck (`GuidedRunDialog revisit`), its press *Back to the deck*. The plan's stages lead with card images (shipped `GamePlan`, from `[[marks]]` in the plan). | R5 |
| M3 | Titled *How {deck} was built*, then *Built {Mon D}. Changes you've made since aren't shown here.* | R4, R5 |

## How it works on the sheet (v2 only)

| # | Ruling | Board |
|---|---|---|
| H1 | **How it works** at the top of the sheet's Strategy step, in Help me choose's intro look, smaller. | R3 |
| H2 | Three steps matching the wait: *We read {commander}*, *We draft the 99*, *We check it*, a line each. Phone stacks; desktop three columns. | R3 |
| H3 | *What you get: the deck, how it plays, and a reason for every card. Undo puts the free build back.* then *3 credits · all 3 come back if it doesn't come through*. | R3 |
| H4 | Open until the player's first v2 build or Hide (an account mark); then folded to one line *How Guided build works · 3 credits · a reason for every card ›*. Reopening is this visit only. | R3 |
| A1 | **The commander's whole art crop beside the kicker and title** (96×70 phone, 137×100 desktop, `ART_CROP_TRIM`), never a band, so the face is in it whatever the commander. No art: the panel draws without it. | R5 |
| A2 | Folded: a 32×22 art thumb in place of the *?* mark. | R5 |

## Credits

| # | Ruling | Board |
|---|---|---|
| N1 | New deck › Guided build row: *3 credits*, then (when welcome credits pay any part) an accent line *Welcome credits cover it* + an unbreakable *· {n} left*. | Credits |
| N2 | Home welcome strip: *Build a deck, Upgrade a precon, and more*; each spend shown only when affordable (3 / 2); *more* opens Where they work. | Credits |
| N3 | Upgrade this precon intro: the same welcome line under *2 credits a run*. | Credits |
| N4 | 3 credits everywhere guided v2 is named, the landing page included (cost chip *1–3 per run*, the guided tip, the "covers twice" sum). | Credits |

## Answered questions
- **Q1** The welcome line shows whenever welcome credits pay any part. **Q2** Where credits work keeps its list. **Q3** No push when the build finishes, for now. (All recommended; Hugh, 03:58Z.)
- How it works: yes, small, folds after the first build (Hugh, 05:00Z).
