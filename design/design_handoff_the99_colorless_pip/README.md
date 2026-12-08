# Colorless pip in every colour filter (R1b, approved by Hugh 2026-12-07 6:04 PM MT)

Addendum to the filter chassis. Every WUBRG pip row gets a sixth pip, ◇ Colorless. No new screens.
Source of truth: Hugh's ask 12-07 ("players must be able to filter colorless cards"). Until now
`src/lib/collection/color-filter.ts` said colorless was deliberately absent.

Canvas (review copy): https://claude.ai/artifact/JduoyNgQ5eC7osGZyFFKxb (Main, Selected, Desktop, Phone). Boards are also in this folder (`*.dc.html`, art in `art/`).
Frames are the real components rendered with `scratch-gen/proposal.diff` applied to main `5c2ac11` (applies cleanly on `75f2cc7`),
at 390 and 1300. Folder mirrors `design_handoff_the99_store_choice/`.

## Decisions log

| # | Call | Why |
| --- | --- | --- |
| P1 | ◇ stands alone. Pressing ◇ puts any lit colours out; pressing a colour puts ◇ out. One helper, `togglePip`, used by every mount. | Every surface keeps what carries EVERY lit colour (`matchesColors`, `filterPrecons`, decks `filterDecks`). Nothing carries White and no colour at once, so ◇ beside a colour could only ever empty the list. |
| P2 | With ◇ lit, Any/Exactly grey in place (the nothing-lit look), keep their value. No Exactly chip while ◇ is on. The rack box border lights for ◇ too. | For the empty identity both modes return the same list; greying says the mode has nothing to act on (call 1 of the chassis handoff). |
| P3 | The pip is Scryfall's `{C}` (`public/mana/C.svg`, already a sprite cell), sixth after Green, same size, ring, gap and `.42` disabled dimming. aria-label "Colorless", "Colorless, no matches" when dead. | Already the app's colourless mark (Tokens handoff rows, precon rows draw `C`). Not colour alone: a hollow diamond glyph against sun, drop, skull, fire, tree; the greyscale strip on Main shows it. |
| P4 | Colorless = an empty colour identity on every surface. | All eight filters already read identity (Collection's heading says "Color identity"), so commander, deck and card filters agree. Sol Ring, Command Tower, Kozilek's `{C}` spells are in; devoid cards with coloured costs and artifacts with a coloured activation are out. Card lists will include colourless lands. |
| P5 | No count is drawn for ◇ (none is drawn for the five). Its count feeds the sheet's "n of N match", Show button, live announcement, and zero-match dimming where the surface has it. | The mobile Color ▾ panel the brief names was retired by the filter chassis: the pips lead each Filters sheet. `buildColorOptions` / `buildSpareColorOptions` / Set page `unavailableColours` gain a C row so dimming works. |
| P6 | Chip: "Colorless" (never "1 color"), dot `--fg-faint`. | Same dot the precon Announced rows draw for colourless. Surfaces that name a single colour already say the name. |
| P7 | Precons phone: Sort moves onto the search row (search · sort · view well); pips take their row whole. Pick view gets `narrowStep`. | Six 44px pips are 314 of 326 at 390; with Sort beside them the sort overlapped ◇. /decks' phone row already puts sort beside search. Under 390: 40px at 8 gaps, 280 of 296. |
| P8 | URL: ◇ is `C` in each colour param; `parseColors` keeps a hand-typed mix's colours and drops ◇. | One encoding per route, no new param. |
| P9 | Help me choose caption with ◇: "Only colorless commanders." | The existing caption ("Any identity that includes Colorless.") reads wrong. |
| P10 | Selected reads louder (Hugh 12-08): lit ring is a 2px accent ring held 2px off the pip (`before:-inset-[4px]`), plus the checkbox's accent ✓ badge at four-thirty (11px wide / 17px sheet); desktop gap 6→10. In ColourPips, so every surface. | The old ring sat on the pip ground, 1.0–2.8:1 against the theme accents; off the pip it sits on the page ground, 4.5–9.4:1 in all six themes. The badge says "on" without hue. |

Press: a pip press is local state plus `mirrorUrl`, class Instant, answers in the frame (docs/agents/press-registry.md has no pip row yet: G4).

## Surface inventory (every ColourPips / ColourControl mount in src)

| Surface | Component | Zero-match dimming today | Drawn |
| --- | --- | --- | --- |
| Collection › Cards | collection/filter-bar.tsx, filter-sheet.tsx | yes | rest, on+chip, swap, dead · 390 + 1300 |
| Commanders lanes | commanders/rack/filter-rack.tsx, filter-sheet.tsx | no | rest, on+chip, swap |
| Decks | decks/decks-view.tsx, deck-filter-sheet.tsx | no | rest, on+chip, swap |
| Commander precons | decks/precons/precon-list-view.tsx | no | rest, on+chip, swap |
| Precons I own (pick) | decks/precons/precon-pick-view.tsx | no | rest, on, swap |
| Set page | sets/set-grid-view.tsx | yes | rest, on+chip, swap, dead |
| A friend's Spares | social/spares-chassis.tsx | yes | rest, on+chip, swap, dead |
| Help me choose | intake/intake-form.tsx | no | rest, on, swap |

Surfaces without dimming keep their own no-match state (e.g. precons "No precon matches those colors").

## Gap report

- G1 Help me choose: `rank.ts` filters through `filterByColors` (now ◇-aware); confirm the read's pool query does not pre-filter colour server-side.
- G2 Precons Announced: `filterAnnounced` reads ◇; `filterEarly` / `filterSlots` still need `identityMatches`.
- G3 Tests counting five pips / WUBRG parse (colour-pips.test, color-filter.test, chips, lane-params, sets filters, spare-browse, precons list) move to six.
- G4 Add a press-registry row for colour pips (Instant).
- G5 Decks, Commanders, Precons and Help me choose never dim a pip; ◇ follows. Adding dimming there is out of scope.
- G6 Typecheck not run here (private `@fwd-stack` dep 403s in this sandbox); esbuild bundles every surface clean.

## Copy strings

- `filterCopy.colour.names.c` = "Colorless"; `COLOR_NAMES.C`, `color-labels MONO_NAMES.C` = "Colorless"
- pip aria when dead: "Colorless, no matches" (existing `pipAriaUnavailable`)
- `helpMeChooseCopy.intake.colorsColorless` = "Only colorless commanders."
- Chips: "Colorless" on every surface's colour chip when ◇ is the selection.
