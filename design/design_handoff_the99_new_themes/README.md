# New themes: four more, a Themes sheet, and all ten in the tour

Approved by Hugh on 2026-12-23. Built ahead of the soft launch, on Hugh's word (2026-12-23); Undertow is in the build and offered from February 5. Review canvas: https://claude.ai/artifact/G3QkDG8s7AhTjJivhzUF2c. Open the boards here with `support.js` beside them.

## What ships

| # | Call |
|---|---|
| T1 | **Ten themes.** Today's six, then Long Night, Starfall, Updraft and Blossom Fall, in that order. Today's six keep their places. |
| T2 | **A theme can come with a set.** Undertow ships with Nauctis on February 5. A set's theme takes its colors from that release's look (`src/lib/releases/themes.ts`). |
| T3 | **The account menu has one Theme row** (miniature, "Theme", the name of the theme in force) instead of the grid. The menu stays the same size however many themes there are. |
| T4 | **The row opens the Themes sheet** over the menu, as the signature picker does: `SocialModal`, 640 wide, three columns on desktop and two on phones. Each tile is drawn in its own theme and its own display face. A press applies the theme at once and leaves the sheet open. Closing returns focus to the row. The sheet fits its content, because its list can't change while it is open (`sheet-height.md`). |
| T5 | **The tour offers all ten**, in two columns at every width, with a 42px miniature so every name fits. Its text is "Ten themes to match your playmat. Change it any time in your account menu, under Theme." |
| T6 | **A set's theme stays out of the tour.** If someone takes the tour again wearing one, it takes the tenth place. |
| T7 | **Long Night's To buy tag and bar are violet**, `#B794F0`, through a new token `--status-buy`. In every other theme that token is the accent. Silver looked too much like the gray Building tag. |
| T8 | **The public landing's theme switch shows all ten** (Hugh, 2026-12-28; it first shipped with today's six). One row on desktop, two rows of five on a phone, the chosen theme's name beside `See it in`. A set's theme stays out unless the visitor already wears it (READINESS G1). |

## The themes

Contrast is the lowest ratio against the theme's own grounds.

| Theme | Key | Plane | Page | Panel | Text | Accent | Display face | Accent contrast | Faint text contrast |
|---|---|---|---|---|---|---|---|---|---|
| Long Night | `edge` | The Edge | `#000000` | `#0B0C0E` | `#E6E8EC` | `#C1C8D3` | Antonio 600 | 10.42 | 4.62 |
| Starfall | `theros` | Theros | `#0F1119` | `#171A23` | `#E1E8F7` | `#F2D644` | Philosopher 700 | 10.65 | 4.64 |
| Updraft | `avishkar` | Avishkar | `#170F0B` | `#201814` | `#EFE4D8` | `#3DD7CF` | Rozha One 400 | 8.75 | 4.66 |
| Blossom Fall | `bloomburrow` | Bloomburrow | `#0F1610` | `#19211A` | `#E8E9DC` | `#FBABB4` | Bellota 700 | 8.03 | 4.67 |
| Undertow (February 5) | `nauctis` | Nauctis | `#0C121A` | `#141B23` | `#DCEDF4` | `#82E4F0` | Federo 400 | 10.52 | 4.66 |

Every token is in `proposal.diff` (the four) and `undertow.css`. The build lifted all five `--fg-placeholder` inks slightly, to clear 4.5:1 on the panel. All five faces are on Google Fonts under the SIL Open Font License. Updraft's and Undertow's have a single weight, so they need First Frost's rule against fake bold.

## Files

- `proposal.diff`, against main 48d614a9: the four token blocks, the registry and names, the Theme row and Themes sheet, the tour, `--status-buy`. Reference, not finished code.
- `undertow.css`: Undertow's token block. It also needs its names, its registry row, its face and the no-fake-bold rule.
- Boards: `Main` (all themes side by side), one for each new theme, and `Picker-Menu`, `Picker`, `Picker-Tour`.
- `art/`: frames of the app's real components at 1300 and 390. `scratch-gen/`: how the colors and frames were made.

## Not in this handoff

- Kamigawa: Titanbreach gets no theme. Neon Rain is already the Kamigawa theme, and it stays as it is.
- A Zhalfir theme waits until we see how Undertow does.
- Theme tracking shipped in #4174. It reads the registry, so new themes are counted without a change.
