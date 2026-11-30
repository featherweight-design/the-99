# Discovery onboarding · r5 addendum: setup rows above step 1

Status: **approved by Hugh, 2026-11-30** (R2: the signature row drops Skip). First-run Home only (`src/components/home/first-run.tsx`), phone and desktop.
Builds on `r4/` (README, `step-geometry.md`). Measured on main d39b9d1 from the shipped components (`FirstRunChecklist`,
`SignatureRow`, `FirstRunStoreRow`, `FirstRunNewsRow`, `FirstRunStepOne`, `TourCard`). Boards: `Main` (the calls, 1300) and
`Phones` (390, 375).

## The ask (Hugh, locked)

Move Choose your signature card, Where do you buy cards? and Choose your news above Add your collection (step 1), so
players see them before they upload. Under the steps they went unseen: FirstRun unmounts after the first import. Asked in
r4 and missed. Branch `home-setup-rows-first` (engineering, reference only) moves the three rows as loose cards.

## Decisions log

| # | Question | Call | Why |
|---|---|---|---|
| D1 | Order | Signature card, store, news | Hugh's listed order. The card is quick and personal; the store sets the prices step 2 shows; news has nothing to show until there are cards. |
| D2 | Do Friends and Install move? | No: both stay under step 3 | Neither is a setting. Friends is social, live from the first visit and kept once done; Install is the fallback for a player who left the tour before its stop. |
| D3 | Full rows or a compact group? | A compact group under the heading | Loose, the three rows are 379 tall at 390 and push step 1 to 537. Grouped (and with no Skip), they are 320, read as one optional set apart from the numbered steps, and match step 1's own ways group (kicker, rows on hairlines). |
| D4 | Desktop layout | From 1280 (`xl`) the three sit side by side in the group: 140 tall instead of 290 | The group then costs one row of height at 1300; step 1 sits at 303 and its fan is in the first screen. Below `xl` they stack as on the phone. |
| D5 | Tour step 1 at desktop | Desktop takes the phone's rule: scroll the lit box's top to 22, so the cutout sits at 14; the card stays below it, 14 under the lit card, right-aligned | With no scroll the cutout is at 295 and the card's foot at 897, past 886. One rule at every width; no new dock. |
| D6 | Room for that scroll | While the tour runs at md+, the page gets a screen of room at its foot (the phone already gets room under its docked card) | First-run Home at 1300 × 900 is 942 tall, so it can scroll 42; step 1 needs 281. |
| D7 | Phones | Unchanged from r4 | The tour already brings Upload's top to 22: 257 clear at 390 × 844, 80 at 375 × 667, the same numbers. |
| D8 | Reachable after the first import? | No new home | Each row already has one: the signature card in the account menu and on Friends (and Home's signature strip until it is set); the store in Settings › Store; news in Settings › Notifications. The fix is that they now come first. |
| D9 | Skip on the signature row | Removed (Hugh, R2) | The row stays until a card is chosen, then shows its done state (✓ and the face). `skipFacePromptAction` is no longer reached from first-run Home. |

## The group

- **Place:** inside the steps column, first, above `FirstRunStepOne`; under the heading and the lock line, and after About's
  line and the welcome strip when those draw.
- **Kicker:** `Make it yours · optional` (new string, `refreshCopy.firstRun.setupKicker`), Mono 10 caps `--fg-faint`, the
  page kicker's type; 8 above the box.
- **Box:** radius 14, 1px `--border-strong`, `--surface-rail`, overflow hidden. Rows inside lose their own border, radius and
  fill, and are divided by 1px `--border` hairlines. Each row keeps everything else: mark, title, line, › and the store
  row's three stores. The signature row has no Skip (D9).
- **From `xl`:** a grid, columns 1fr 1.25fr 1fr (the store row is the wide one, for its three stores), vertical hairlines.
- **States:** the signature row to do, or done (✓ and the face); it never leaves the group on first run. With the store switch off, the
  group holds two rows. News is always on, so the group always draws on first run.
- **Accessibility:** a `section` labelled by the kicker. The rows' own names and focus order are unchanged, and the order is
  signature, store, news, then step 1.

## Build

- `first-run.tsx`: render the group before `FirstRunStepOne`; move `{signature}`, the store row and the news row into it, the signature row without its Skip button. Friends,
  Install and `HomeTour` stay where they are. Give the rows a `grouped` look (no frame) rather than overriding them from outside.
- `first-run-tour.tsx`: the step-one scroll drops `!desktop`, so md+ scrolls too (offset 22). The welcome stop keeps phone only.
  At md+, while the run is open, pad the page's foot by the viewport's height so the scroll is reachable.
- Desktop's step-1 target stays the whole step-1 card; the card's placement (below, 14) is unchanged.

## Acceptance: `probe:tour step 1` at 390, 375 × 667 and 1300 × 900

- the three rows sit above `[data-step1-card]`, in the order signature, store, news; Friends sits under step 3;
- phone numbers as r4 (`step-geometry.md`);
- at 1300 × 900: cutout top 14, card foot ≤ 886, Upload a CSV inside the cutout.
