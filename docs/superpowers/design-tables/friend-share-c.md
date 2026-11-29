# Design Property Table — Share my spares, PR C (N boards)

Source: `design/design_handoff_the99_social_r3/addendum-friend-share/N-Ask.dc.html` (parsed from inline styles), README "The ask (A, N boards)" (A1-A6), STATES.md "## The ask (N)", `copy strings.ts` `feed` block and `box` block. Design only; no implementation read.

Board numbering in the file: N1 Home row open, N2 receipt, N3 push (phone), N4 push tapped (friend page), N5 desktop Home, N6 asker told, N7 desktop push banner. Board frame: phone 390 wide, radius 22, bg #14110E, border 1px #2B241B. Desktop frame 1280x440, radius 14.

Theme-token mapping: the board names only "accent" (README: kicker "in the accent", `--accent-text` for the T3 line). No other token is named; hex values below are recorded with a likely role. Palette seen: accent #CF8745; accent hover #DE9757; accent deep #6B482A; text #EDE6D8 (bone); body #C0B8A6; muted #A59C89; dim #948B78; faintest #6E6654; surface #14110E; card #1B1712; raised #1E1A15 / #211D18 / #29241F; hairline #2B241B; stronger border #3A3229.

Copy keys: `feed.kicker`, `feed.title`, `feed.line`, `feed.press`, `feed.pressAria`, `feed.receiptTitle`, `feed.receiptLine`, `feed.pushBody`, `feed.grantedTitle`, `feed.grantedLine`, `feed.grantedPress`, `box.label`, `box.aria`, `box.asked`.

## Shared row shell (N1, N2, N5, N6)

Feed container (the "What's new" card): margin-top 6, border 1px #2B241B, radius 12, bg #1B1712, overflow hidden. Section head above it: flex, space-between, align center, min-height 44; h2 "What's new" Cinzel 600 17px/1.2 #EDE6D8 (serif); count "2 new" mono 400 11px/1 #948B78. Page content padding on phone: 20px 16px 0.

Each row: position relative; grid, columns `46px minmax(0,1fr)`, gap 0 12px; padding 12px 14px. Rows after the first: border-top 1px #2B241B.

| Element | Typography | Color | Spacing / layout | Dimensions | Border / radius | Conditional |
|---|---|---|---|---|---|---|
| Picture column | n/a | n/a | grid-row span 2, align-self start | 46 x 64 box (wrapper `flex:none`) | n/a | n/a |
| Card back | n/a | bg #211D18 | `position:absolute; inset:0` in the 46x64 box | 46 x 64 | radius 4; border 1px #3A3229 (box-sizing border-box) | Spares-ask rows only (N1, N2, N5, N6). A real card image row (Price drop) uses a 46x64 img radius 4, object-fit cover instead |
| Card back inner frame | n/a | border #6B482A | `inset:4px` | n/a | radius 3; border 1px #6B482A; no fill | with card back |
| Card back diamond | n/a | border #6B482A (outlined, no fill) | position absolute, left 17, top 26 | 10 x 10, rotated 45deg | border 1.5px #6B482A, radius 0 | with card back |
| Face badge | n/a | bg #29241F (image behind), img object-fit cover, object-position 50% 35% | position absolute, right -6, bottom -5 (overlaps the card back's bottom-right corner) | 24 x 24 | radius 7; border 1.5px #1B1712 (the feed bg, a knockout ring); inner image box radius 0, overflow hidden | all four spares-ask boards; face = the other person (Ash on N1/N2/N5, Colin on N6) |
| Text column | n/a | n/a | flex column, gap 3, min-width 0; **padding-right 34 on the open row (N1, N5) only** to clear the ✕; no padding-right on N2 and N6 | n/a | n/a | n/a |
| Kicker row | flex, align center, gap 7 | n/a | n/a | n/a | n/a | n/a |
| Kicker unread diamond | n/a | bg #CF8745 | n/a | 6 x 6, rotate 45deg, flex none | none | **N1, N5, N6: present. N2 (receipt): absent** |
| Kicker text | mono 500 9.5px/1, letter-spacing .12em, uppercase | **open (N1, N5): #CF8745 accent. Answered (N2): #6E6654. N6: #948B78** | n/a | n/a | n/a | key `feed.kicker` ("Spares ask") on N1/N2/N5. N6 draws the word "Spares" with no key in the strings file (flag) |
| Age | mono 400 10.5px/1 (a `small`) | #948B78 | follows kicker, gap 7 | n/a | n/a | "2h" on N1/N2/N5, "now" on N6 |
| Title | sans 600 14px/1.35 | #EDE6D8 | margin 0 | n/a | n/a | N1/N5 `feed.title`; N2 `feed.receiptTitle`; N6 `feed.grantedTitle` |
| Line | sans 400 12.5px/1.5 | #C0B8A6 | margin 0 | n/a | n/a | N1/N5 `feed.line`; N2 `feed.receiptLine`; N6 `feed.grantedLine` |
| PRIMARY press ("Share my spares") | sans 600 13px/1 | **ink #14110E on fill #EDE6D8 (bone)** | wrapper div: grid-column 2, margin-top 7; button padding 0 14 | min-height 44; inline-flex, align center; width = content (not full width) | radius 8; no border (all:unset) | N1, N5 only; key `feed.press`, aria `feed.pressAria` ("Share my spares with Ash") |
| ✕ (hide) | 14px icon, stroke 2, round caps (path M6 6l12 12M18 6L6 18) | #948B78 | position absolute, right 4, top 4 | 34 x 34 hit box, icon centered | radius 8 | **N1 and N5: present. N2 receipt: absent. N6: absent.** aria-label "Hide this for good" |
| Receipt link "Change it on Ash's page ›" | inherits line (sans 400 12.5px/1.5) | **#CF8745 accent, text-decoration none** (global `a:hover` #DE9757) | inline in the line, after "Ash can see them now." with a space | n/a | none | N2 only. It is an `<a href>`: yes, a link. Not underlined |
| "› See Colin's spares" press | sans 500 13.5px/1 | #CF8745, text-decoration none | wrapper grid-column 2, margin-top 7 | inline-flex, align center, min-height 44, no padding, no fill | none | **N6 only; a text link, not a filled button**; key `feed.grantedPress` |

## N1 Home row, open ask (phone 390 x 639)

| Element | Property | Value |
|---|---|---|
| Frame | size / shell | 390 x 639, radius 22, bg #14110E, border 1px #2B241B; header 79px tall (padding 20 20 14, bottom border 1px #2B241B), tab bar 74px (padding 8 8 14, bg #1A1611, top border 1px #2B241B, Home active) |
| Content area | inset | `inset:79px 0 74px 0`, overflow hidden |
| Row 1 | the ask | full shell above: card back + Ash badge; kicker row with diamond, "Spares ask" #CF8745, "2h"; title; line; PRIMARY press; ✕ top-right |
| Row 2 | a neighbor | Price drop row (face-less card image 46 x 64), kicker #948B78 with accent diamond; context only |
| Header count | text | "2 new" |
| Board caption | text | "Kicker in the accent while unanswered. The press turns the share on in place; ✕ hides it, and Ash is never told." |

## N2 After the press (phone 390 x 639)

Same frame and Row 1 shell, with these differences from N1:

| Element | N1 | N2 |
|---|---|---|
| Kicker diamond | shown, #CF8745 | **removed** |
| Kicker color | #CF8745 | **#6E6654** |
| Title | `feed.title` | `feed.receiptTitle` "You share your spares with Ash" |
| Line | `feed.line` | `feed.receiptLine`: "Ash can see them now." + link |
| Line link | none | "Change it on Ash's page ›": `<a>`, #CF8745, no underline |
| Text column padding-right | 34 | none (no ✕) |
| PRIMARY press | shown | **gone** (no button, no grid row 2 content) |
| ✕ | shown | **gone** |
| Card back + face badge | shown | unchanged (same card back, same 24px badge) |
| Header count | "2 new" | "2 new" (unchanged) |

The row keeps its card back and badge; nothing else (no tick, no ghost button) is drawn in place of the press.

## N3 Push, phone lock screen (390 x 300) and N7 desktop banner (420 x 200)

| Element | Typography | Color | Layout / dims | Border / radius |
|---|---|---|---|---|
| N3 frame | n/a | bg #0B0C10 | 390 x 300, flex column, align center, padding-top 28, gap 10, box-sizing border-box | radius 22; border 1px #2B241B |
| Clock "9:41" | 300 54px/1, `-apple-system` then Plex Sans | #E9E6E0 | n/a | n/a |
| N7 frame | n/a | bg #0B0C10 | 420 x 200, padding 16, flex, justify flex-end | radius 14; border 1px #2B241B |
| Banner card | font-family `-apple-system, 'IBM Plex Sans'` | bg rgba(58,54,50,.92) | N3: width 358, align-self flex-start. N7: width 360. padding 12px 14px; flex, gap 11, align flex-start | radius 20; box-shadow 0 8px 24px rgba(0,0,0,.4) |
| App icon tile | Cinzel 700 13px/1 "99" | text #CF8745; bg #14110E | 38 x 38, flex none, centered | radius 9; border 1px #3A3229 |
| Header line | sans 600 13px/1.3 "The 99" | #F2F0EC | flex, space-between | n/a |
| "now" | weight 400 (inherits 13px) | #B9B4AC | right end | n/a |
| Title | sans 600 14.5px/1.3 | #FFFFFF | margin-top 2 | n/a; text `feed.title` |
| Body | sans 400 14px/1.35 | #E6E2DC | n/a | text `feed.pushBody` "Share them from Ash's page." |

N3 and N7 carry identical copy. No action buttons, no unread diamond. N3 caption: "The feed item's words. A tap opens Ash's page with the share row lit (N4)." Tap never shares (A4).

## N4 Push tapped: the friend's page, share row washed (phone 390 x 779)

The page is the friend page (T board layout) with the share row drawn in the washed state.

| Element | Typography | Color | Spacing / layout | Dimensions | Border / radius |
|---|---|---|---|---|---|
| Content padding | n/a | n/a | padding 18px 14px 0 (inside the 79px-header / 74px-tab-bar content area) | n/a | n/a |
| Back link "‹ Friends" | sans 400 14px/1.4 | #A59C89, no underline | n/a | n/a | n/a |
| Head row | n/a | n/a | margin-top 14, flex, align center, gap 16 | n/a | n/a |
| Friend face | n/a | bg #29241F, img cover at 50% 35% | n/a | 56 x 56 | radius 13 |
| Name | Cinzel 700 24px/1.2 | #EDE6D8 | text column flex column gap 3 | n/a | n/a |
| "Friend since Oct 2" | sans 400 13px/1.4 | #A59C89 | margin 0 | n/a | n/a |
| ⋯ actions | n/a | #A59C89 | n/a | 44 x 44 | radius 8 |
| **Share row wash (`data-share-row`)** | n/a | **background `color-mix(in oklab, #CF8745 12%, transparent)` (accent at 12%), plus inset ring `box-shadow: inset 0 0 0 1px #6B482A`** | margin `10px -10px 0` (bleeds 10px each side), padding `0 10px 6px` | wraps the checkbox label and the asked line | radius 10 |
| Wash duration | **2s, stated only in the board caption** ("the row washed for 2s as Settings' hash wash does"). The source has no animation, keyframes or fade timing: the board draws the static washed state. No easing stated. | | | | |
| Checkbox label row | sans 400 13px/1.35, gap 10 | #C0B8A6 | min-height 44, flex, align center, relative | n/a | n/a |
| Checkbox box | glyph "✓" sans 700 12px/1 | unchecked: border 1.5px #948B78, bg transparent, tick transparent | flex none | 18 x 18 | radius 4; native input is visually hidden over it, aria-label `box.aria` "Share my spares with Ash" |
| Label text | as label row | | | | `box.label` "Share my spares" (no name, R2b) |
| Asked line (T3) | mono 400 11px/1.5, gap 7 | #CF8745 | wrapper margin-top -8; p flex, align center | n/a | text `box.asked`: "Ash asked to see them · 2 days ago" |
| Asked-line diamond | n/a | bg #CF8745 | n/a | 6 x 6, rotate 45deg | none |
| Tabs nav | tab text sans 500 14px/1; count mono 400 12px/1 #948B78 | active #EDE6D8 with border-bottom 2px #CF8745; inactive #A59C89, 2px transparent | margin 18px -14px 0; padding 0 4px 0 6px; border-bottom 1px #2B241B; tabs flex 1, height 44, gap 7 | n/a | Decks (4) active, Wishlist (9), Spares |
| Hint line | mono 400 11px/1.5 | #948B78 | margin-top 12 | n/a | "Newest first. Open one to see its list." |
| Deck tiles | title Cinzel 700 17px/1.2; sub mono 400 11.5px/1.4 #C0B8A6 | tile bg #1E1A15 | grid 1 col, gap 12, margin-top 12; text inset left 12 right 12 bottom 10 | art 118 tall; gradient bottom 80 tall from rgba(20,17,14,.92) to 0 | radius 14, border 1px #3A3229 |
| Behavior | | | | | A tap never shares (A4); the wash is the only emphasis on the tapped page |

## N5 Desktop Home, compact row in the 316px right column (1280 x 440)

| Element | Value |
|---|---|
| Frame | 1280 x 440, radius 14, bg #14110E, border 1px #2B241B |
| Icon rail | 62px wide, bg #1A1611, border-right 1px #2B241B, padding 14 0, slots 38 x 38 radius 10, Home slot bg #29241F text #EDE6D8, other slots #948B78; help "?" mono 500 16px; account circle 30 x 30, radius 50%, border 1px #3A3229 |
| Page area | left 62, right 0; padding 20px 26px 0; grid `minmax(0,1fr) 316px`, gap 20 |
| Main column | placeholder box: height 180, radius 14, border 1px #2B241B, bg #1E1A15; label mono 400 12px #6E6654 "Home's main column, as today" |
| Right column | 316px wide: "What's new" head and the feed card exactly as the phone shell (same 46px picture column, 12px gap, padding 12 14, press under the words, ✕ top-right at right 4 / top 4, 34 x 34) |
| Row differences from phone | none; Spares-ask row identical to N1 (diamond, #CF8745 kicker, padding-right 34, PRIMARY min-height 44 / radius 8 / padding 0 14 / bone fill #EDE6D8 / ink #14110E, ✕ shown). A5/A2: "Home's right column draws the compact row at every width" |
| Text width | column 316 minus 2 border minus 28 row padding minus 46 minus 12 gap minus 34 padding-right = 194px text measure (derived) |

## N6 Asker told (phone 390 x 379)

| Element | Value |
|---|---|
| Frame | 390 x 379, radius 22; no tab bar: content area `inset:79px 0 0px 0` |
| Header count | "1 new" |
| Row | same shell: card back + **Colin's** 24px face badge (right -6, bottom -5, radius 7, border 1.5px #1B1712); kicker row diamond #CF8745 + "Spares" mono 500 9.5px .12em uppercase **#948B78** + "now" mono 10.5px #948B78 |
| Title | sans 600 14px/1.35 #EDE6D8, `feed.grantedTitle` "Colin shared their spares with you" |
| Line | sans 400 12.5px/1.5 #C0B8A6, `feed.grantedLine` "Colin has 212 spares. 3 are on your wishlist." |
| Press | text link, not a button: `feed.grantedPress` "See Colin's spares ›", sans 500 13.5px/1 #CF8745, no underline, inline-flex, min-height 44, wrapper margin-top 7, grid-column 2 |
| ✕ | not drawn |
| Padding-right on text column | none |
| Caption | "Same kind. The figures are Colin's count and how many are on Ash's wishlist." Board title "Ash's Home once Colin shares (Q3)" |
| Push for A6 | not drawn separately; "its push" uses the N3/N7 banner form with the granted copy (no board) |

## Key answers

- PRIMARY button: fill #EDE6D8 (bone), ink #14110E, 600 13px sans, min-height 44, padding 0 14, radius 8, width to content, margin-top 7 under the words.
- Kicker color: open #CF8745 (with 6px accent diamond); answered receipt #6E6654 (no diamond); N6 granted #948B78 (diamond shown).
- Receipt link "Change it on Ash's page ›": a link, #CF8745, no underline, inline at end of the line (hover #DE9757 from the global rule).
- ✕ shows on open rows (N1, N5) only; not on the receipt (N2) or asker-told (N6).
- Card back 46 x 64 radius 4 (#211D18 fill, 1px #3A3229 border, inner frame inset 4 radius 3 1px #6B482A, outlined 10px diamond at left 17 / top 26, 1.5px #6B482A). Face badge 24 x 24, offset right -6 / bottom -5, radius 7, border 1.5px #1B1712.
- Wash on N4: the share row block (checkbox plus asked line), accent #CF8745 at 12% (`color-mix in oklab`) with 1px inset #6B482A ring, radius 10, bleeding 10px each side; "2s" stated in the caption only, no animation in the source.

## State Coverage (STATES.md "The ask (N)")

| State | What draws | Board | Covered by this table |
|---|---|---|---|
| Home row, open | Card back + Ash's face badge; `SPARES ASK` accent kicker; title, line; PRIMARY `Share my spares` | N-Ask 1 | N1 section and shell: yes |
| Home row, sharing | The press's busy state | rule only | No board; no busy style drawn (flag: unspecified, inherit the shipped PRIMARY busy state) |
| Home row, answered | Receipt: `You share your spares with Ash` / `Ash can see them now. Change it on Ash's page ›` | N-Ask 2 | N2 section: yes |
| Answered from the page instead | The row turns into the same receipt | rule only | Same as N2 (no separate drawing) |
| ✕ pressed | Row hidden; Ash is never told; the 14-day clock runs from the ask | rule only | No board; row removed, nothing drawn |
| Push | Title as the row; `Share them from Ash's page.` | N-Ask 3 | N3/N7 section: yes |
| Push tapped | Ash's page, the share row washed; never shares | N-Ask 4 | N4 section: yes (wash static; 2s per caption) |
| Desktop Home | Compact row in the 316px right column, press under the words | N-Ask 5 | N5 section: yes |
| Asker told | Colin's Home: `Colin shared their spares with you` / `Colin has 212 spares. 3 are on your wishlist.` + `See Colin's spares ›`; and its push | N-Ask 6 | N6 section: yes (push has no board of its own) |
| Desktop banner | The shipped push banner with the same title and body | N-Ask 7 | N3/N7 section: yes |
| Push kind off in Settings › Notifications | No push; the Home row still lands | rule only | No board |

## Flags

- N6 kicker draws "Spares" (no "ask"); `copy strings.ts` `feed` has only `kicker: "Spares ask"`, no key for the granted kicker.
- N6 shows its unread diamond with a #948B78 kicker, while open N1 uses #CF8745: the kicker color follows ask-open, not unread.
- README A2 says the kicker is `SPARES ASK` uppercase; the source stores "Spares ask" with `text-transform: uppercase` (copy key `feed.kicker` is mixed case).
- No theme token names appear on the N boards; all colors are raw hex in source.
- The wash has no animation in source; the 2s fade is caption-only. The shipped Settings hash wash is the reference.
