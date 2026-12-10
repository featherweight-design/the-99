# Addendum: Update collection's one home (approved R2, 2026-12-09)

Follow-up to this handoff's R5 (the phone Cards menu). Update collection leaves the phone Add + sheet, the phone menu becomes a labeled **File ▾** chip, Update collection gets a new mark, and the Collection tour gains a stop that shows where it lives. What Update collection does is unchanged; so is its name.

Canvas: https://claude.ai/artifact/ECbK2KDKUJhZkFuZAAiC9q (boards Main, Menu, Icon, Tour; copies here as `*.dc.html` with `art/`). Every frame is the real Collection page rendered from main f28a9cd7 with `proposal.diff` (applies cleanly to ac1fddfb). Approved by Hugh 2026-12-09, 9:27 PM MT.

## Decisions log (Design's calls)

| Call | What |
| --- | --- |
| M1 | The phone Add cards sheet drops the Update collection row once there are cards (`totalCardsNow > 0`). It keeps search, Scan and the precon row, the same rows desktop's Add cards shows. At zero cards the "Have a file? Upload it instead" row stays (Cards draws no File menu then); its testid becomes `collection-upload-phone`. The precon row takes `mt-[4px]` at every width. |
| M2 | The File sheet's two rows each get a 16px leading mark in `--accent-text` (the Add cards sheet rows' size and colour): Update collection (new mark), Export collection (`ExportIcon`). Row height, type and order unchanged. The deck ⋯ is untouched. |
| M3 | Desktop is unchanged in place: no menu; the head's Update · Export · Add cards. Update takes the new mark. |
| M4 | (R2, Hugh: the bare ⋯ gets lost on mobile and doesn't say what it does.) The ⋯ becomes a labeled chip **File ▾** in the same slot at the end of row B, drawn as Sort's compact `FilterPanel` chip beside it: 44px, `rounded-full`, 12.5px medium, `--elevated` on `--border-strong`, `--border-strong` fill and `--accent` edge while open, the shared `Chevron`. 63px wide, so the count keeps 58px at 360. `aria-label` "File: update or export your collection". Same `DeckMenuSheet`, same head ("Your collection" + holdings), same rows. |
| I1 | New mark (`ReplaceIcon`): a page with its corner turned and an arrow leaving it upward, on Export's 24 grid at its 2px stroke. Replaces ↻ at every `ReplaceIcon` use (head Update, File sheet row, empty-page Upload a file tile, read-only Replace link). Why: ↻ read as refresh or Sync beside Export's download tray; a page says "file", the up arrow says "in", and it pairs with Export. An upload tray was passed over because the Cards key draws tutor as an arrow rising off a baseline. |
| T1 | Collection tour stop 7, `update`, last after Add cards: slot, `under`, target `tour:collection-update`. Phone: a `TargetBox` inside the File chip. md and up: inside the head's Update button. No new motion. |
| T2 | Catch-up: accounts whose Collection tour is already spent get the stop once, alone, on the lone card (`New · Update collection`, Finish only), the Pods pattern. A full run that shows the stop stamps it. Plays at every width (Q3). |

## Tour copy (DRAFT, for /copy-review)

| Key | Text |
| --- | --- |
| `steps.update.place` | Update collection |
| `steps.update.title` | Bring in a newer file |
| `steps.update.body` | Have a newer list from another app? Upload it here to bring your collection up to date. Export is here too. |
| `lit.update` | Update collection |
| `collectionExportCopy.menuLabel` | File |
| `collectionExportCopy.menuAria` | File: update or export your collection |

One body for both widths and both runs: "here" is File on a phone and Update on desktop, and Export sits beside it in both. Stop 6 (Add cards) keeps its copy; its kicker becomes "6 of 7".

## Questions for Design, answered

- **Q1. Does any other tour step point at Add + for updating?** No. Stop 6 (Add cards) covers search and Scan only; stop 4 (History) says "Every upload, addition, and edit" without naming a place. No rewording.
- **Q2. Anchor to the menu button or to the first menu open?** The button. A first-open anchor only reaches people who already found the menu, and every shipped stop lights a control on the page. Toured accounts get it via the catch-up (T2).
- **Q3. Catch-up on desktop too?** Yes, once per account, as Pods does.

## Gap report (engineering)

- **Catch-up stop (T2), not in `proposal.diff`:** new `CatchUpStop` `"collectionUpdate"` with a `user_prefs` column (`collectionUpdateStopSeenAt`, migration), `CATCH_UP_STOPS.collection = ["collectionUpdate"]`, `TOUR_OF.collectionUpdate = "collection"`, `stamps: "collectionUpdate"` on the stop, and `CollectionTour` mounting the catch-up `PageTour` when `catchUpOwed` and not retaken (mirror `FriendsTour`).
- **Tests that move:** `add-cards-sheet.test.tsx` (`collection-update-phone`), `collection-place-head.test.tsx` (`collection-update-phone`), `collection-tour.test.tsx` (seven stops), the Cards menu's trigger name and look.
- **Copy:** route the two new `collectionExportCopy` keys and the tour step through /copy-review.

## Files

- `Main.dc.html`, `Menu.dc.html`, `Icon.dc.html`, `Tour.dc.html`, `canvas.json`, `support.js`: the boards (open `canvas.json` in the Design canvas, or each board alone).
- `art/`: renders (uh-* R1 frames still current, uh2-* R2 phone frames).
- `proposal.diff`: the UI change the frames were rendered from.
- `scratch-gen/`: the render recipe (`HOW.md`), `gen.py repo <dir>` writes the boards.
