# Design Property Table — Share my spares D: Who sees them

Source: `design/design_handoff_the99_social_r3/addendum-friend-share/W-Settings.dc.html` (boards W1 phone collapsed, W2 phone Show all, W3 phone Nobody, desktop 1280 collapsed, desktop Show all), README W1–W4, STATES.md W, `copy strings.ts` `whoSees`. Scope: the Who sees them section only (Settings chrome ships already).

Notes on the source:
- The board is inline-styled with literal hex values; it sets NO `var(--*)` names. Hex is recorded exactly; the "Token (inferred)" column is a name hint only (README names `--surface-sunken` for the band; every other name must be resolved by matching hex against the shipped tokens, not trusted from here).
- Font families as drawn: `'IBM Plex Sans'` (body), `'IBM Plex Mono'` (mono), `'Cinzel'` (section heads). Map to the shipped font vars.
- Phone board: 390 wide, content padding `22px 16px 0`. Desktop board: content column `max-width:720px; margin:0 auto; padding:36px 0 0`, 62px icon rail at left. Every property below is IDENTICAL on phone and desktop unless a Desktop cell says otherwise. Nothing in the section changes between widths except the column width.

## Colors used (hex as drawn)

| Hex | Role | Token (inferred) |
|---|---|---|
| #EDE6D8 | primary text, section head, name, Show all label | text |
| #A59C89 | count line, foot line, how-they-see line, Nobody body | muted text |
| #948B78 | band label, › chevron, ▾/▴ glyph | faint text |
| #CF8745 | accent: ask line text, ask diamond, Friends › link | accent |
| #1A1611 | box background | surface |
| #18140F | band header background | `--surface-sunken` (README) |
| #2B241B | box border, row dividers, band top border, foot top border | border |
| #29241F | face placeholder background (behind image) | — |

## Section order inside the section (top to bottom)

1. Section head (h3) 2. Count line (p) — absent in Nobody 3. Box 4. Line under box (flex row) — absent in Nobody (the Friends › link lives inside the box instead).

## Property table

| # | Element | Property | Phone (390) | Desktop (1280, column 720) | Copy key |
|---|---|---|---|---|---|
| 1 | Section head `h3` | font | Cinzel 600 15px / 1.3 | same | `whoSees.head` |
| | | color | #EDE6D8 | same | |
| | | margin | `24px 0 0` | same | |
| | | letter-spacing / transform | — | — | |
| 2 | Count line `p` | font | IBM Plex Sans 400 13px / 1.55 | same | `whoSees.count(n, direct, pod, pods)` |
| | | color | #A59C89 | same | |
| | | margin | `6px 0 0` | same | |
| | | rendering | only when list is non-empty (absent in Nobody) | same | |
| 3 | Box container (`div`) | margin | `10px 0 0` (top only) | same | |
| | | border | 1px solid #2B241B | same | |
| | | radius | 10px | same | |
| | | background | #1A1611 | same | |
| | | overflow | hidden (clips rows/bands to radius) | same | |
| | | padding | — (rows/bands run edge to edge) | same | |
| | | width | full column width (358 on phone: 390 − 2×16) | 720 | |
| 4 | Row (`a`, whole row is the link) | display / align | flex, align-items center | same | |
| | | min-height | 52px | same | |
| | | padding | `0 6px 0 12px` | same | |
| | | gap | 12px (face → text block) | same | |
| | | text-decoration | none | same | |
| | | divider | `border-top:1px solid #2B241B` on every row EXCEPT the first row in the box and the first row under a band header (the band carries its own top border) | same | |
| | | aria-label | `"{Name}, {line}"` e.g. `Maya, Directly · Tuesday Pod` | same | |
| | | hover / focus / pressed | — (not drawn) | — | |
| | | target | friend's page (pointer, never a switch) | same | |
| 5 | Face | size | 30 × 30, flex none | same | — |
| | | radius | 8px (rounded square, not circle) | same | |
| | | background | #29241F | same | |
| | | image | object-fit cover; object-position 50% 35% | same | |
| 6 | Text block | layout | flex:1; min-width:0; flex column; gap 2px | same | |
| 7 | Name | font | IBM Plex Sans 500 14px / 1.3 | same | friend name (data) |
| | | color | #EDE6D8 | same | |
| 8 | How-they-see line | font | IBM Plex Mono 400 11px / 1.4 | same | `whoSees.directly` ("Directly"), pod name(s) data, joined with ` · ` when both ways (comment in strings.ts) |
| | | color | #A59C89 | same | |
| | | layout | flex, align-items center, gap 6px | same | |
| | | letter-spacing / transform | — | — | |
| | | values drawn | `Directly`; `Tuesday Pod`; `Friday Night`; `Directly · Tuesday Pod`; `Tuesday Pod · Friday Night` | same | |
| 9 | Open-ask row (first row in box, above Directly band) | structure | same row as #4 (no band above it, no border-top) | same | `whoSees.asked(ago)` |
| | | line color | #CF8745 (accent) instead of #A59C89 | same | |
| | | line text | `Asked to see them · {ago}` (drawn `2 days ago`) | same | |
| | | leading mark | diamond: inline-block 6 × 6, `transform:rotate(45deg)`, background #CF8745, flex none, `aria-hidden`; sits inside the line flex with the 6px gap | same | |
| | | name | unchanged (#EDE6D8 500 14px) | same | |
| | | order | open asks first, before the Directly band; no band of their own | same | |
| 10 | › chevron | element | `span aria-hidden`, literal `›` glyph (no svg) | same | `whoSees.friends` is NOT used here; glyph is literal |
| | | box | width 32px, text-align center | same | |
| | | font | IBM Plex Sans 400 16px / 1 | same | |
| | | color | #948B78 | same | |
| 11 | Band header (`div`) | font | IBM Plex Mono 500 9.5px / 1.2 | same | `whoSees.bandDirect(n)` / `whoSees.bandPods(n)` |
| | | letter-spacing | .12em | same | |
| | | text-transform | uppercase | same | |
| | | color | #948B78 | same | |
| | | background | #18140F | same | |
| | | padding | `9px 12px 7px` | same | |
| | | border | border-top 1px solid #2B241B only | same | |
| | | not interactive | no hover, not a button | same | |
| | | values drawn | `DIRECTLY · 3`, `THROUGH YOUR PODS · 20` (source text is sentence case, uppercased by CSS) | same | |
| 12 | Band order | | open ask(s) (no band) → Directly band → Through your pods band; name order inside each; a friend shared both ways sits under Directly | same | |
| 13 | Foot press (Show all / Show fewer) | element | `button type=button`, `all:unset`, `aria-expanded` false (collapsed) / true (expanded) | same | `whoSees.showAll(n)` / `whoSees.showFewer` |
| | | box | width 100%, min-height 44px, box-sizing border-box | same | |
| | | layout | flex, center/center, gap 6px | same | |
| | | border | border-top 1px solid #2B241B; no other border; no background | same | |
| | | font | IBM Plex Sans 500 13px / 1 | same | |
| | | color | #EDE6D8 | same | |
| | | cursor | pointer | same | |
| | | glyph | literal `▾` collapsed, `▴` expanded; `span aria-hidden`; 11px; #948B78; text glyph, not svg | same | |
| | | label drawn | `Show all 23` / `Show fewer` | same | |
| | | hover / focus | — (not drawn) | — | |
| | | rendering | only when more than 9 rows would draw ("Nine rows or fewer: no foot"); inside the box, last child | same | |
| 14 | Collapsed window | | 8 rows drawn then foot. Row 1 is the open ask, so the window is ask + 3 Directly + 4 Through pods, with both bands still drawn (Directly · 3 and Through your pods · 20 at the cut) | same | |
| 15 | Expanded window | | every row in place (24 rows drawn: 1 ask + 23 friends), bands retained, foot flips to Show fewer | same | |
| 16 | Line under box (flex row) | layout | flex, align-items center, justify-content space-between, gap 10px | same | |
| | | margin | `6px 0 0` | same | |
| 17 | Foot sentence | font | IBM Plex Sans 400 13px / 1.55 | same | `whoSees.foot` |
| | | color | #A59C89 | same | |
| | | wrap | normal (can wrap in the flex's left cell) | same | |
| 18 | Friends › link (under box) | element | `a href`, inline-flex, align-items center | same | `whoSees.friends` |
| | | min-height | 44px | same | |
| | | padding | `0 4px` | same | |
| | | white-space | nowrap | same | |
| | | font | IBM Plex Sans 500 13.5px / 1 | same | |
| | | color | #CF8745, text-decoration none | same | |
| | | hover | global rule on the board: `a:hover{color:#DE9757}` (applies to every `a` incl. rows' text-decoration none; rows set no color, so only this link visibly changes) | same | |
| 19 | Nobody box | container | same box shell as #3 but with `padding:14px` and NO `overflow:hidden`; no rows, no bands, no foot | same shape (desktop Nobody not drawn; same markup) | |
| | Nobody title `p` | font | IBM Plex Sans 500 13.5px / 1.5, #EDE6D8, margin 0 | | `whoSees.noneTitle` |
| | Nobody body `p` | font | IBM Plex Sans 400 13px / 1.55, #A59C89, margin `4px 0 0` | | `whoSees.noneBody` |
| | Nobody link | | inline-flex, align-items center, min-height 44px, NO padding, IBM Plex Sans 500 13.5px / 1, #CF8745, no underline; sits INSIDE the box as last child | | `whoSees.friends` |
| | Nobody: count line + line-under-box | | absent | | |

## State coverage

| State | Trigger | What renders | Board |
|---|---|---|---|
| 23 friends, collapsed | more than 9 rows, foot not pressed | head, count line, box with ask row + Directly band + 3 rows + Through your pods band + remaining rows to 8 total, foot `Show all 23 ▾` (aria-expanded=false), line under box | W1 phone; desktop collapsed |
| Show all pressed | press foot | all 24 rows in place, bands kept, foot `Show fewer ▴` (aria-expanded=true), same line under box | W2 phone; desktop expanded |
| Nobody | no friend sees spares | head, then box (padding 14) with title, body, `Friends ›`; no count line, no line-under-box | W3 phone |
| Nine rows or fewer | few friends | every row, no foot | rule only (STATES.md) |
| Shared both ways | friend via direct and pod | listed once under Directly; line `Directly · {pod}` | W1 (Maya) |
| Open ask, no direct share yet | asker (Colin) | first row, accent line + diamond, no band | W1 |
| Pod member who isn't a friend | — | never listed | rule only |
| Row pressed | tap/click | opens that friend's page | rule only |
| Hover / focus / pressed on rows, foot, bands | — | not drawn | — |

## Surprising / flag for code and review

- Count vs rows: the count line says 23 friends (`3 directly, 20 through pods`), the Show all label says `Show all 23`, but the expanded list draws 24 rows because the open-ask row (Colin) is an extra row outside the 3/20 split. Collapsed draws 8 rows including the ask row.
- Dividers are row-level `border-top` (not a separator element), and omitted on the first row after a band or at the top of the box.
- The face is a rounded square (radius 8), not a circle.
- ▾ / ▴ and › are text glyphs, not svg; no icon svg exists in the section.
- No hover/focus styles drawn for rows or the foot press; only the board-global `a:hover` accent color applies.
- Nobody puts the Friends › link inside the box; the populated state puts it beside the foot sentence outside the box.
- Pod-name join for 3+ pods and singular count are undefined in the strings (READINESS yellow, copy-review item).
