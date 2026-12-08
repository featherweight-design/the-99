# Theme accents: place and choice (option A)

Approved by Hugh 2026-12-08 ("A is the right one and, honestly, is a big focus UX improvement for users"). Canvas: Main + Option-A boards here (`canvas.json`, open with `support.js` beside them); review canvas https://claude.ai/artifact/S6QAhWyaxUFyGo1Rv75ANK also drew options B (accent primary button) and C (accent page titles), which were not taken.

## The rule

| # | Call |
|---|---|
| A1 | **Where you are and what's picked wear the accent.** They take the chosen look the pressed filter chip already ships: `color-mix(in oklab, var(--accent) 16%, transparent)` wash plus a 1px `--accent` ring, or `--accent-text` ink on a nav slot. |
| A2 | **Nav.** The rail's and the phone tab bar's current page: wash + `--accent-text` on the icon (label per A5) (was `--elevated` / `--surface-inset` with `--fg`). Hover, pending and locked slots unchanged. |
| A3 | **Switches and toggles.** `SegmentedSwitch`'s chosen segment (one component, 28 mounts), `ViewToggle`'s pressed view (all three paint branches, incl. the pre-hydration split), and the desktop Any/Exactly pair in `ColourControl` (the phone pair already had it): wash + 1px accent ring, label `--fg`. |
| A5 | **The current page's label stays `--fg`; the accent is on the icon and the wash** (added 2026-12-08 after the contrast audit). Phone tab bar label and the touch rail's `[data-rail-label]` alike. The slot keeps `--accent-text` as its `color` so the icon (currentColor) takes it; the label overrides to `--fg`. No token changes: the wash stays 16% in every theme. |
| A4 | **Unchanged.** Buttons stay bone (refresh ruling 2). The six statuses keep their inks (ruling 3, To buy = `--accent`). Tab underlines, pressed chips, lit pips, busy edge, focus rings as shipped. Ruling 3 now reads: colour is status, plus the accent for place and choice. |

## Tab bar label contrast (A5)

Both bars draw on `--surface-rail` in every theme (`TabBar` and `NavRail` set `background: var(--surface-rail)`), so the active slot's ground is `color-mix(in oklab, var(--accent) 16%, transparent)` over `--surface-rail`. The hexes below are that composite, checked against the rendered pixels. AA: text 4.5:1, icon 3:1. Every pair passes; the old accent label failed on Oil Haze.

| Theme | Ground `--surface-rail` | Active slot (16% wash over it) | Label `--fg` | Icon `--accent-text` (3:1) | Label before (`--accent-text`) |
|---|---|---|---|---|---|
| Amonkhet (Low Sun) | `#1A1611` | `#372819` | **11.42** | 4.86 | 4.86 |
| Kamigawa (Neon Rain) | `#12141B` | `#381D2F` | **12.38** | 4.89 | 4.89 |
| Ixalan (Canopy) | `#121814` | `#29341C` | **10.45** | 6.61 | 6.61 |
| New Phyrexia (Oil Haze) | `#110F13` | `#1B2123` | **12.61** | 4.38 | 4.38 ✗ |
| Eldraine (Witching Hour) | `#15121B` | `#2D253B` | **11.09** | 5.18 | 5.18 |
| Kaldheim (First Frost) | `#181920` | `#252D3E` | **8.88** | 4.64 | 4.64 |

Why not a stronger wash: lifting Oil Haze's wash to clear 4.5 on an accent label needs a theme-only exception and still sits near the floor; `--fg` clears 8.88:1 at worst. Computed by `scratch-gen/contrast.json` (WCAG relative luminance, sRGB composite).

## Files

- `proposal.diff` (vs main de531614, applies to 3808f10a): `shell/nav.tsx` (rail + tab bar wash and icon ink, `--fg` on the tab bar label and `[data-rail-label]`, and the comment citing "locked ruling 13"), `ui/segmented-switch.tsx`, `ui/view-toggle.tsx` (comment updated), `commanders/rack/colour-control.tsx`. Class strings only; no new token, no new prop.
- `art/`: c13-* Collection at 1300 (green lit), c39-* Collection at 390, d13-* Decks at 1300, d39-* Decks at 390; `today` = main, `a2` = main + proposal.diff (with A5), `tb-a2-*` the tab bar strip at 390; six themes each.
- `scratch-gen/`: how the frames were made (collection-export recipe: esbuild bundle of the real `NavRail`/`TabBar`/`MobileHeader` + `CollectionPlaceHead` + `CollectionBrowser`, or `DecksView`; `shot.mjs` sets `data-theme` per spec; `gen.py repo <dir>` writes these boards).

## Open

- **Q1** To buy pill beside a chosen switch share a hue; shape (pill vs segment) keeps them apart. Visible on every Decks frame.
- **Q2** Oil Haze's low-chroma accent (refresh gap 2) makes A faint on Phyrexia. A follow-up could lift its wash; the token is untouched here.
- **Q3** Settled by A5 (2026-12-08): label `--fg`, icon accent.
