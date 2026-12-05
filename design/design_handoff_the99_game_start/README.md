# The 99 · One game-start experience (4.6, account 2, 2026-12-02)

Canvas: https://claude.ai/artifact/5peEfEUAbtwFA7jhVwjVCH (R1, R1b card options, R1c Home stack, R1d collapse)
Status: **APPROVED by Hugh 2026-12-02** ("Alright, this LGTM. Let's open the PR.").

One consistent way to start, end and log a life-tracked game. Low Sun theme unless a board says otherwise, drawn over
the shipped Home captures (`public/about/pages/<theme>/phone/p-home-feed.webp` and the log-reminder desktop crops) and
the shipped Who's playing sheet (`src/components/tracker/who-sheet.tsx`, `SocialModal`).

To view a board, open any `*.dc.html` with `support.js`, `home.css` and `art/` beside it (`scratch-gen/map.json` maps
each `/_blob/<id>` to its `art/` file).

## The brief (Hugh, 2026-12-02, with the correction)

1. How the three starts (Home life tracker, deck details, Friends › Pods › Rule 0) converge; Rule 0 a question or a pod choice.
2. Keep Friends › Pods › Rule 0 reachable.
3. Game to log shows games from every start, with one state for ended-but-unlogged.
4. That state and the "Start a new game" choice beside Log (#3594).
5. Several unlogged games: how each row tells itself apart; the count; past four; the one-game case consistent with it.
6. Logging one row: what remains.

There is no logging bug and no duplicate-log work (the correction).

## Today, from the code (main bfea294)

- Home's Play a game (`/play?from=home`) and deck details' Track a game (`/play?deck=`) already open the same Who's
  playing sheet. A friend seated makes a pod-less friends table; with none, the game lives on the device only.
- Game to log (`src/lib/social/rule-zero-log-home.ts`) lists the viewer's results only at **ended** tables (closed, or
  past 6 am), so a guest-only game never shows and a friends game shows the next morning.
- `QuickPlay.startOver` (Start a new game) discards the held game, logged or not.

## Decisions

| # | Decision |
|---|---|
| 1 | Every start opens Who's playing. Rule 0 is a pod choice, not a question: a new **Play as a pod** row of chips (pod name + member faces) above the tiles. Picking one seats its members, shows "Seats the pod and plays at {pod}’s Rule 0 table, so the pod picks decks there.", and the footer reads **Next: the table**, which goes to that pod's Rule 0 table. Optional: unpicked, the sheet is as shipped (Next: decks). **Revised by D10 (2026-12-05, `addendum-rule-zero-home/`): with a friend seated, Next: the table on the decks step opens that friends table's Rule 0 check before the tracker.** |
| 2 | Friends › Pods › Rule 0 is unchanged. The pod row is a second door to the same table. |
| 3 | Game to log lists every ended game with the viewer's deck, from any start, as soon as its result is saved (no wait for the table's morning). The 7-day keep window is unchanged. Guest-only games are listed too. |
| 4 | Result keeps Log this game, Rematch and Start a new game. Start a new game moves an unlogged game to Game to log (never discards it); the shared toast says "Your last game is in Game to log on Home." as Who's playing opens. |
| 5 | Each row: result (+ Last day), **pod · date · start time** (`Commander Club · Dec 2 · 9:31 pm`; no pod: `Nov 29 · 4:15 pm`), **who played** (18px face stack + names; a guest is "Sam (guest)"), deck and place. Desktop puts them in columns (150 / 250 / 190 / flex). Count stays in the kicker; past four, Show N more (as shipped). One game keeps the shipped seat tiles, with the same pod · date · time line. |
| 6 | A logged game leaves the card; the count drops; at one left the card becomes the one-game card; at none it is gone. |
| ✕ | Unchanged: ✕ hides the Home reminder with the Undo toast. A table game is still loggable from the table page for its week; a no-table game can only be logged by hand from the deck's Games tab. ✕ means "I'm not logging this". Dismissed games do not appear in deck details. |
| Card | **Option C (Outline)**: no art wash; the accent border stays on a flat `--surface`. Tonight's table keeps its wash (an active event, the top priority). Board T2 compares A shipped / B quiet / C outline in all six themes. |
| Collapse | Games to log collapses. Collapsed is one 68px button (`aria-expanded`): stacked winner art (36px), "Games to log · N", "Newest: {result} · {date}, {time}", chevron. Expanded adds a chevron-up head row over the shipped rows. **Collapsed by default with 2+ games**; one game draws as the one-game card; the choice is remembered per device; a new game updates the count and never auto-expands. |

## Boards

| Board | What |
|---|---|
| Main | The R1 round on one page (decisions above supersede it for the card and collapse) |
| L0 Before (Phone, Desktop) | Shipped Game to log: same-night rows look alike |
| L1 After (Phone, Desktop) | Five games from every start, four rows + Show 1 more |
| L2 One (Phone) | One game: tiles + the pod · date · time line |
| L3 Logged (Phone) | After logging one of five |
| W0 Before (Phone) | Shipped Who's playing |
| W1 Pod (Phone, Desktop) | Play as a pod picked: Next: the table |
| W2 NewGame (Phone) | Start a new game: empty sheet, toast |
| T1 Themes | Several + one game in all six themes (the wash, before the card decision) |
| T2 Card options | A shipped / B quiet / C outline, all six themes. **C picked** |
| X1 Stack (Phone, Desktop) | C under Tonight's table, above the Price Drop lead, expanded |
| X2 Collapsed (Phone, Desktop), Expanded (Phone) | The collapse states |

## Engineering dependencies

- A server result for every tracker game, including one with only guests (guests' names stay on the device).
- Game to log reads ended **games**, not ended tables; rows read the game's start time and seated names.
- Start a new game keeps the ended game (it moves to Game to log) instead of discarding it.
- The pod chip row needs the viewer's pods in `friendsSetup`, and Next: the table hands the seats to the pod's table setup.
- Collapse state: per-device convenience storage, guarded (it may be absent).

## Copy owed to copy review

"Play as a pod", the pod note, "Next: the table" on the sheet, "Your last game is in Game to log on Home.",
"Newest: …", and the new row meta/who lines.
