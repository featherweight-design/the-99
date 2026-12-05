# Addendum: foil or non-foil for each scanned copy

2026-12-05 · approved by Hugh at R4 (11:05 AM MT). An addendum to the card-scan handoff. There's no new surface: it changes the shipped Add cards line (the scan's review, L1) at both widths.

Canvas: https://claude.ai/artifact/JUwECWx3qVSpGM3qLXkFyn (boards: `Main.dc.html`, `Phone.dc.html`, `Desktop.dc.html`). Open them with `support.js` beside them. The repo copies load their frames from `art/`. Every frame is the app's own `AddLine`, built from `scratch-gen/proposal.diff` on main 88e8ab4 (Amonkhet theme). How they were made is in `scratch-gen/HOW.md`.

## The problem

Hugh scanned two copies of one card from packs, one non-foil and one foil. Every review line already had a Foil chip. But a second scan of the same card folds into one ×2 line, and Foil flipped both copies, so one session couldn't hold one of each.

## The calls

| # | Call |
|---|---|
| F1 | **One copy lands non-foil.** As shipped, the Foil chip is off. A foil or etched line draws `FoilMark` (the 12px glint the collection rows use) after its name, in the full line and in the one-line row. |
| F2 | **Same finish folds.** A second copy in the same finish makes one line ×2, as R3/R4 already draw it. |
| F3 | **Foil ▾ on a line of ×2 or more.** The unlit Foil chip becomes the app's dropdown: the same single-choice `FilterPanel` as Sort ▾, with the trigger `◆ Foil ▾`. On desktop it opens a popover (180 wide, 28px trigger); on a phone it opens a sheet titled *How many are foil?*. The rows are bare counts, 1 to N. A pick applies at once. Picking N changes the whole line. Picking fewer moves that many copies to a foil line directly under it, or into a foil line of that printing already on the list. A ×1 line keeps the plain toggle. This applies to every line, scanned or searched. |
| F4 | **No foil guess.** The scanner recognises the card only, so every copy lands non-foil and the player says which ones are foil. |
| F5 | **No foil printing.** The shipped chip stays, inert at 50%, with *no foil printing* in its title and accessible name. A foil-only printing has the chip lit and locked, and the line draws the glint. |
| F6 | **Edit until Save.** Chips stay live on every line. The one-line rows keep the glint. A re-chosen printing keeps the line's finish when the new printing has it (today it falls back to non-foil). |
| F7 | **Changing back uses the same chip.** There's no Undo row. A lit Foil turns the line off, and the line rejoins the non-foil line (the shipped fold). |
| F8 | **The printing step says less.** The line *Foil and how many come next, once it’s chosen.* is gone. |

The states are in `STATES-scan-finish.md`, and the strings are in `scan-finish · copy strings.ts`.

## For engineering

- **E1** `setFinish(lines, id, finish, cap, count?)` in `src/lib/collection/add-lines.ts`. When `count` is less than the line's quantity, that many copies move to a new line (`{id}~{finish}`) right after it, or into the twin holding. No count (or all of them) keeps the shipped whole-line change and fold. The call in `edit-lines.ts` doesn't change.
- **E2** `choosePrinting` keeps `finish` when the new printing lists it.
- **E3** `AddLine` gets `onFinish(finish, count?)`. The dropdown is `FilterPanel` with `selectionMode="single"`, `showCounts={false}`, `searchable={false}`, `selectionOrnament={false}`, `widthPx={180}`, `desktopTriggerHeightPx={28}` and copy built on Sort's block. It renders in place, not through `portalSheet`: the Add cards sheet is itself prepended to `<main>` at z-50, so a portalled phone sheet would sit under it.
- **E4** Copy goes under `collectionEditCopy.add` through /copy-review. `afterPrinting` retires.
- `proposal.diff` is the scratch used to draw the frames. It isn't reviewed code, and it carries no tests.

## Open

- **Q1** On a foil line, the holdings note reads *you own ×1 in other printings* when the player holds the same printing non-foil. That wording already ships, and it isn't changed here. A later pass could say *you own ×1 non-foil*.
