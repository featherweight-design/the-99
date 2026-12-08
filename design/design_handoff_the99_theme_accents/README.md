# Theme accents: place and choice (option A)

Approved by Hugh 2026-12-08 ("A is the right one and, honestly, is a big focus UX improvement for users"). Canvas: Main + Option-A boards here (`canvas.json`, open with `support.js` beside them); review canvas https://claude.ai/artifact/S6QAhWyaxUFyGo1Rv75ANK also drew options B (accent primary button) and C (accent page titles), which were not taken.

## The rule

| # | Call |
|---|---|
| A1 | **Where you are and what's picked wear the accent.** They take the chosen look the pressed filter chip already ships: `color-mix(in oklab, var(--accent) 16%, transparent)` wash plus a 1px `--accent` ring, or `--accent-text` ink on a nav slot. |
| A2 | **Nav.** The rail's and the phone tab bar's current page: wash + `--accent-text` on icon and label (was `--elevated` / `--surface-inset` with `--fg`). Hover, pending and locked slots unchanged. |
| A3 | **Switches and toggles.** `SegmentedSwitch`'s chosen segment (one component, 28 mounts), `ViewToggle`'s pressed view (all three paint branches, incl. the pre-hydration split), and the desktop Any/Exactly pair in `ColourControl` (the phone pair already had it): wash + 1px accent ring, label `--fg`. |
| A4 | **Unchanged.** Buttons stay bone (refresh ruling 2). The six statuses keep their inks (ruling 3, To buy = `--accent`). Tab underlines, pressed chips, lit pips, busy edge, focus rings as shipped. Ruling 3 now reads: colour is status, plus the accent for place and choice. |

## Files

- `proposal.diff` (vs main de531614, applies to 3808f10a): `shell/nav.tsx` (rail + tab bar, and the comment citing "locked ruling 13"), `ui/segmented-switch.tsx`, `ui/view-toggle.tsx` (comment updated), `commanders/rack/colour-control.tsx`. Class strings only; no new token, no new prop.
- `art/`: c13-* Collection at 1300 (green lit), c39-* Collection at 390, d13-* Decks at 1300, d39-* Decks at 390; `today` = main, `a` = main + proposal.diff; six themes each.
- `scratch-gen/`: how the frames were made (collection-export recipe: esbuild bundle of the real `NavRail`/`TabBar`/`MobileHeader` + `CollectionPlaceHead` + `CollectionBrowser`, or `DecksView`; `shot.mjs` sets `data-theme` per spec; `gen.py repo <dir>` writes these boards).

## Open

- **Q1** To buy pill beside a chosen switch share a hue; shape (pill vs segment) keeps them apart. Visible on every Decks frame.
- **Q2** Oil Haze's low-chroma accent (refresh gap 2) makes A faint on Phyrexia. A follow-up could lift its wash; the token is untouched here.
- **Q3** Tab bar label takes the accent with the icon; 4.5:1 on the solid ground in all six themes, on the 16% wash slightly less. Icon-only accent is one line if contrast checks complain.
