# Design property table: Share my spares, PR B (friend page box, Spares empty states)

Source: `design/design_handoff_the99_social_r3/addendum-friend-share/` (README, STATES, T-Phone, T-Desktop, E-Phone, E-Desktop; Play/Main only for the E5 line). Boards draw hex, not var names. Var names below are given only where README names them (`--fg-body` = #C0B8A6, `--accent-text` for the asked line, `--surface-sunken` W-only); every other color is recorded as the hex the board draws, to be mapped to the repo token at build. Phone = board at 390 (shell 79px header, 74px tab bar, page padding 18px 14px 0); Desktop = board at 1300 (62px rail, page padding 28px 34px 0). "same" = identical to Phone.

## A. Share my spares box (T), `data-share-row`

| # | Element | Property | Phone (<768) | Desktop |
|---|---|---|---|---|
| 1 | Placement | order | under the friend head (avatar/name/⋯ row), above the `Friend sections` tab nav; shown on every tab | same |
| 2 | Row wrapper `[data-share-row]` | margin/padding | margin-top 10px (under head), padding-bottom 2px | same |
| 3 | Row wrapper | width | full column width (390 - 2x14) | wrapped in `max-width:520px`, left-aligned with the name |
| 4 | Row to tab nav gap | margin | nav margin-top 18px | nav margin-top 22px |
| 5 | Label row `<label>` | layout | flex, row, align-items center, gap 10px, position relative, cursor pointer | same |
| 6 | Label row | min-height | 44px | 44px |
| 7 | Label text slot | typography | box.label; Plex Sans 400, 13px, line-height 1.35 | same |
| 8 | Label text | color | #C0B8A6 (`--fg-body`) | same |
| 9 | Native input | a11y | visually hidden: absolute, opacity 0, 18x18, margin 0; aria-label slot box.aria(name) | same |
| 10 | Checkbox box (off) | size/shape | 18x18, box-sizing border-box, radius 4px, flex:none, centered content | same |
| 11 | Checkbox box (off) | fill/border | background transparent; border 1.5px solid #948B78; glyph color transparent | same |
| 12 | Checkbox box (on) | fill/border | background #CF8745; border 1.5px solid #CF8745; check glyph color #14110E | same |
| 13 | Check glyph | typography | `✓`, Plex Sans 700, 12px, line-height 1 | same |
| 14 | Busy/saving | state | "the pod card's busy state", rule only, not drawn | same |
| 15 | Line wrapper under label | spacing | `margin-top:-8px` (pulls line up into the 44px row's slack); empty div when no line | same |
| 16 | Faint line (box.on / podCovers / podToo) | typography | Plex Mono 400, 11px, line-height 1.5, margin 0 | same |
| 17 | Faint line | color | #948B78 | same |
| 18 | Asked line (box.asked) | typography | Plex Mono 400, 11px, line-height 1.5, margin 0; layout flex, align-items center, gap 7px | same |
| 19 | Asked line | color | #CF8745 (README: `--accent-text`) | same |
| 20 | Asked diamond | shape | inline-block 6x6, transform rotate(45deg), background #CF8745, flex:none, aria-hidden | same |
| 21 | Spoken name | a11y | `Share my spares with {name}` on the input; visible label has no name | same |
| 22 | Tab nav under the box (context, shipped) | layout | phone: flex, margin 18px -14px 0, padding 0 4px 0 6px, tabs flex:1 centered, height 44, border-bottom 1px #2B241B, active 2px #CF8745 | desktop: flex, gap 28px, margin 22px 0 0, tab padding 0 4px |
| 23 | Tab label Spares figure (E1) | conditional | no figure span while friend shares nothing with viewer (E1/E2 boards); Decks/Wishlist keep Plex Mono 400 12px #948B78 figure | same |

## B. Spares tab empty states (E)

Container `Empty` (all three states):

| # | Element | Property | Phone (<768) | Desktop |
|---|---|---|---|---|
| 24 | Empty box | margin-top | 16px (under tab nav) | 18px |
| 25 | Empty box | border/radius | 1px dashed #494037, radius 12px | same |
| 26 | Empty box | padding | 22px 20px | 30px 32px |
| 27 | Empty box | layout | flex column, align-items center (centered text) | flex row, gap 30px, align-items center (fan left, words right) |
| 28 | Words column | layout | column, gap 6px, min-width 0, align-items center, text-align center, then 14px spacer (`height:14px`) between fan and words | `flex:1; min-width:0`; title/body column gap 6px, left aligned |
| 29 | Title slot | typography | Cinzel 700, 18px, line-height 1.3 | Cinzel 700, 19px, line-height 1.3 |
| 30 | Title | color | #EDE6D8 | same |
| 31 | Body slot | typography | Plex Sans 400, 14px, line-height 1.6, max-width 600px | same |
| 32 | Body | color | #A59C89 | same |
| 33 | Press block wrapper | layout | `align-self:stretch`; inner margin-top 14px, flex column, gap 8px, align-items stretch (full width) | margin-top 14px, flex column, gap 8px, align-items flex-start (button hugs width) |
| 34 | Foot note slot (askNote / askAgain) | typography | Plex Mono 400, 11px, line-height 1.5, text-align center | Plex Mono 400, 11px, line-height 1.5, left aligned |
| 35 | Foot note | color | #948B78 | same |

Fan (shared by E2/E3/E4):

| # | Element | Property | Phone | Desktop |
|---|---|---|---|---|
| 36 | Fan | size/layout | 150x104, position relative, flex:none, aria-hidden | same |
| 37 | Card back x3 | size | 54x75 each, box-sizing border-box, radius 5px | same |
| 38 | Card back left | position/rot | left 22, top 16, rotate(-12deg) | same |
| 39 | Card back middle | position/rot | left 48, top 8, rotate(0deg) | same |
| 40 | Card back right | position/rot | left 74, top 16, rotate(12deg) | same |
| 41 | Card back face-down fill (E2/E3) | style | background #211D18; border 1px solid #3A3229; box-shadow 0 3px 10px rgba(0,0,0,.45); flex centered | same |
| 42 | Card back inner frame | style | absolute inset 5px, radius 3px, border 1px solid #6B482A | same |
| 43 | Card back center diamond | style | 12x12, rotate(45deg), border 1.5px solid #6B482A | same |
| 44 | Card back blank (E4) | style | no fill, no shadow, no inner frame/diamond; border 1.5px dashed #494037, radius 5px, same positions/rotations | same |
| 45 | Friend face | position | absolute left 96, top 62; padding 2px; radius 12px; background #14110E (page-color ring) | same |
| 46 | Friend face image | size | 40x40, radius 10px, overflow hidden, background #29241F, object-fit cover, object-position 50% 35% | same |
| 47 | Asked diamond on face (E3 only) | style | absolute right -3px top -3px; 12x12 circle #14110E; inner 6x6 rotate(45deg) background #CF8745 | same |

Presses:

| # | Element | Property | Phone | Desktop |
|---|---|---|---|---|
| 48 | Ask press (E2) | variant | `PRIMARY` bone: background #EDE6D8, color #14110E | same |
| 49 | Ask press | box | min-height 44px, radius 8px, padding 0 16px, inline-flex centered; Plex Sans 600, 13px, line-height 1; full width (stretch) | same type; width hugs content |
| 50 | Asked press (E3) | variant | `GHOST`, `disabled`: border 1px solid #3A3229, color #948B78, no fill, cursor default | same |
| 51 | Asked press | box | min-height 44px, radius 8px, padding 0 14px, Plex Sans 500, 13px, line-height 1; full width | hugs content |
| 52 | Press busy (asking) | state | busy state of press, rule only | same |

Shared-list line (E5):

| # | Element | Property | Phone | Desktop |
|---|---|---|---|---|
| 53 | Tab line slot (lineDirect / lineDirectAndPods) | typography | Plex Mono 400, 11px, line-height 1.5, margin-top 12px (Play.dc board; shipped grid line style) | same |
| 54 | Tab line | color | #948B78 | same |
| 55 | Tab line | conditional | direct share only: "Shared with you."; direct + pod: "...and {pods}."; pods only keeps shipped `Shared with {pods}.` Not drawn in T/E boards | same |

## State Coverage

| State | Trigger | What renders | Board |
|---|---|---|---|
| T1 off, no pod | direct share off, no pod covers, no open ask | box, unticked, empty line div (no line) | T-Phone 1, T-Desktop TD1 |
| T1 off, pod covers | direct off, a pod shares | unticked; podCovers line (#948B78) | T-Phone 4; no desktop board |
| T2 on | direct on, no pod | ticked (#CF8745 fill); box.on line | T-Phone 2; no desktop board |
| T2 on + pod | direct on and a pod shares | ticked; podToo line | T-Desktop TD3 (name drawn Maya); no phone board |
| T3 asked | direct off, open ask from friend | unticked; accent diamond + asked line in #CF8745 | T-Phone 3, T-Desktop TD2 |
| Saving / failed | press in flight / save error | pod card busy state / revert + shipped toast | rule only |
| Any tab | Decks, Wishlist or Spares | box stays under head above tab nav | T boards |
| E1 strip figure | viewer has no grant from friend (never asked or asked) | Spares tab label has no figure; Decks/Wishlist keep figures | E-Phone/E-Desktop 1, 2 |
| E2 not shared | no grant, no live ask | face-down fan + face, title, body, PRIMARY ask press, mono 14-day note | E-Phone 1, E-Desktop ED1 |
| E3 asked | ask recorded, under 14 days | same fan + accent diamond on face, askedBody, GHOST disabled `✓ Asked`, askAgain line | E-Phone 2, E-Desktop ED2 |
| E3 after 14 days | still not shared | back to E2 | rule only |
| E4 shared, nothing spare | grant exists, zero spares | blank dashed fan + face (no diamond), title, openBody, no press, no foot note; strip figure shows 0 | E-Phone 3, E-Desktop ED3 |
| E5 shared with spares | grant + spares | shipped grid; line per rows 53-55 | Play only (rule) |
| Share turned off later | grant removed | back to E2 | rule only |
