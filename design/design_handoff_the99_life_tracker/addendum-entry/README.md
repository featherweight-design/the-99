# Life tracker · a way in for everyone (addendum)

Account 1, 2026-12-01. Round from Hugh: "Today it's tucked into Rule 0, which is only accessed when you have both friends and a pod … The life tracker is something that will keep people coming back to the app, so I want to make sure it's available, visible, and accessible."

Canvas: https://claude.ai/artifact/TRf3sU4iemoUqQ1UxPLcv6 (boards Main, Sizes, Busy-Phone, Busy-Desktop, Home-Phone, Home-Desktop, Seats, Play, Games). Status: R3, APPROVED by Hugh 2026-12-01 ("Let's open a PR now"). Q1 B, Q2 A, Q3 A.

## Rounds

- **R1.** Home card, a tableless /play with a Players stepper, Play this deck on the Games tab, manifest shortcut.
- **R2** (Hugh: seat other players in the app; "Play this deck" reads as playtesting; "on one device"; copy pass; uneven desktop buttons). Start opens Rule 0's SetupSheet seated from friends plus a guest-by-name row; renamed Track a game; Log a game and Track a game the same size, stacked on desktop.
- **R3** (Hugh: the card takes too much room, the new search box already pushes content down; drop the help text on phone and desktop; show a busy Home; how does it rank against notices?). Help text removed (card 86 px phone, 82 px desktop; live card drops its resume line). Order rule below. Hugh picked the card without text over a 58 px row, agreed with the placement, and struck the header/rail icon completely.

## Calls

1. **C1 · Seat the table.** Start (Home's card, Track a game, the shortcut) opens Rule 0's SetupSheet as shipped, sourced from your friends instead of a pod. Who's playing: you are seated; tap friends, 2 to 6 in all. A friend with no decks can sit. The invite row's dashed shape becomes "Playing with someone not on The 99?", which opens one name field and Seat them; a guest is an initials tile tagged guest, no account and no invite. Decks: Rule 0's seat rows; your seat starts on your last game's deck; a friend's row lists the decks they share with friends, or No deck; a guest has no deck. Next: the table opens the tracker's setup, which gains a Players row (faces, Change goes back to the sheet).
2. **C2 · Home card.** Rule 0's card shell (rail surface, mono kicker, display title, one row from xl), no help text: mini layout, "Life tracker", "Play a game", ghost Start ("Start a game" from xl at the table card's 40 px). Hairline, no fill: New deck stays Home's one fill (Ruling 14). Shows on every Home, friends or not, including first run (Q3).
3. **C2b · Where it sits.** Home orders its main column by what runs out first (Rule 0's cards, credits, the lead story). The idle card never runs out, so it goes right after the lead story; with no story that is the top of the column. Measured on a busy phone (announcement, game to log, credits, story): everything that runs out stays above the 844 fold, and the card lands about at the fold. On desktop it sits just under an 800 fold.
4. **C3 · Game in progress.** While this device holds an unfinished game the card turns live: accent edge, your commander's art washed behind, "Game in progress", "Round 6 · 48 min", accent Resume. It ends at 6 am, so it heads the column, above Rule 0's cards, busy or not.
5. **C4 · An open Rule 0 table wins.** Its card already carries Start the game, so the idle card steps aside. A game in progress still shows, above it.
6. **C5 · Track a game.** On a deck's Games tab, a hairline button at the log button's size: beside Log your first game (side by side from md) and in the summary box's action cell (half each on phone; stacked, full cell width, 44 px on desktop). Opens Who's playing with that deck in your seat. Opening the log form hides it.
7. **C6 · Seated friends log it too (Q1 B).** With a friend seated, Next: the table opens a real table without a pod, so the game runs exactly as a Rule 0 table: each friend gets the shipped "seated you" notice (no pod name: "Colin seated you at a game"), the result saves as a table result, and each friend's Home shows the shipped Game to log card. With only guests seated nothing reaches the server: Log this game opens your deck's Games tab with your place and the player count filled in. Back goes to Home, not Friends. A seat without art shows initials in the out list.
8. **C7 · Kept on this device.** Shipped storage and 6 am end under its own key; Resume, Undo, Rematch as at a table. Meta line "4 players · 6 rounds · 48 min" where a table prints its pod.
9. **C8 · App icon shortcut.** Manifest `shortcuts` gains Life tracker (Android long-press, desktop right-click). Not drawn.
10. **C9 · Measured.** PostHog `tracker_start` {from: home | resume | deck | shortcut | table, friends, guests} and `tracker_finish` {logged}. Watch Home starts on busy days against quiet ones; if they drop, pin the idle card directly under search instead of after the story (the agreed fallback).

Not changing: the nav bar (no header or rail icon, struck by Hugh), Rule 0 and its table page, the tracker after Start.

## Questions (all settled 2026-12-01)

- **Q1** B: each seated friend gets the result to log, as at a table.
- **Q2** A: signed out, Start asks you to sign in like every other page.
- **Q3** A: the card shows on the first-run Home, under the checklist.

## Copy pass owed

Every new string (`copy strings.ts`) is a first draft, and the shipped tracker still says "phone" in its setup lead. Run /copy-review on the set before the build.

## Files

- Boards: `Main`, `Sizes` (A chosen, B the step down), `Busy-Phone`, `Busy-Desktop`, `Home-Phone`, `Home-Desktop`, `Seats`, `Play`, `Games` (`.dc.html`), `canvas.json`, `art/*.webp`. Some boards still show R2 frames where R3 didn't touch them (Play, Seats, Games, C4); the Home card on any board without the sentence is current.
- `copy strings.ts`, `STATES.md`, `READINESS.md`.
- `scratch-gen/`: `proposal.diff` (against main 7e18634; includes scratch-only render hooks and `globalThis.__*` fixture flags, never ship those), the render pipeline (`HOW.md`), `blobs.json` (canvas asset id to art file).
