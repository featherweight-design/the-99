# Design property table: trade-agreed-asked (addendum-agreed, R4, approved 2026-11-30)

Source: `design/design_handoff_the99_friend_trades/addendum-agreed/` (README, READINESS Yellow, canvas A2/K1/B1). Phone = 390 wide (<768), desktop = 1300. Picker tile widths in A2: phone 115.33px (3-up), desktop 142px. Tokens in canvas are the default theme: accent #CF8745, success #6FA368, fact #8FA6BE, muted #A59C89, text #EDE6D8, key text #948B78, hairline #2B241B.

## Trade picker, friend's side (side === "them") tile

### Chips row container (new/changed)
| Property | Phone | Desktop |
|---|---|---|
| Position | below the Add press, margin-top 6px | same |
| Layout | flex row, gap 4px, min-width 0 | same |
| a11y | `aria-hidden="true"` (chips not spoken) | same |
| Chip order | Accepted-or-Asked first (left), wanted chip second (right) | same |
| Sharing rule | one chip fills; two share (C3) | same |
| Chips are presses | no (Q1) | no |

### ✓ Accepted chip (C1, C0)
| Property | Phone | Desktop |
|---|---|---|
| Component | `TileChip` success tone (reuse, no copy) | same |
| Shows when | `committedToReader > 0 && free > 0` | same |
| Label | `friendPage.spares.chipYours` = "Accepted" | same |
| Glyph | text "✓", font-size 11px, flex none | same |
| Color / bg | #6FA368 (--success); bg color-mix(in oklab, #6FA368 14%, transparent) | same |
| Height | 20px | 20px |
| Padding | 0 4px | 0 4px |
| Radius | 4px | 4px |
| Gap | 4px | 4px |
| Type | IBM Plex Sans 500 11px/1, nowrap, label ellipsis | same |
| Sizing | flex: 1, flex-basis 0, min-width 0 (fills; never truncates when beside wanted chip) | same |
| Alone (not wanted) | fills the row | fills the row |
| Beside wanted chip | left, whole word "✓ Accepted" kept | left, whole word kept |

### ● Asked chip (C6)
| Property | Phone | Desktop |
|---|---|---|
| Component | `TileChip` accent tone | same |
| Shows when | reader has an open, unanswered ask to this friend for the card (`ask === "requested"`, same read as the Spares tab) | same |
| Label | `friendPage.spares.chipAsked` = "Asked" | same |
| Glyph | 6px x 6px filled dot, border-radius 50%, background currentColor | same |
| Color / bg | #CF8745 (accent); bg color-mix(in oklab, #CF8745 14%, transparent) | same |
| Height / padding / radius / gap | 20px / 0 4px / 4px / 4px | same |
| Type | Plex Sans 500 11px/1 | same |
| Sizing | flex 1, basis 0, min-width 0 | same |
| Placement | exactly as Accepted (first, left, wanted chip right) | same |
| Free count | unchanged (an ask holds no copies) | unchanged |
| Add | stays live | stays live |

### Wanted chip (changed: hugging)
| Property | Phone | Desktop |
|---|---|---|
| Position | second in row, after Accepted/Asked | same |
| Sizing | flex: none (hugs content) | flex: none |
| Wishlist variant | accent #CF8745, bg 14% accent; bookmark glyph svg 11x11, viewBox 24, fill currentColor, stroke-width 1.8 | same |
| Word | dropped on a 3-up phone tile (glyph only), padding 0 5px, gap 4px, height 20px, radius 4px | keeps word "Wishlist" (Plex Sans 500 11px/1), padding 0 4px |
| Deck-need variant glyph (A2 Asked state) | 8x8 dashed circle (border 1px dashed currentColor, radius 50%), color #A59C89, bg color-mix(in oklab, #A59C89 12%, transparent), glyph only, padding 0 5px | not drawn in boards (word kept as the shipped chip) |
| Not wanted | no wanted chip; Accepted/Asked fills | same |
| Spares tab reference tile | Wishlist chip takes half beside count chip (22px high, 11.5px type, padding 0 6px) unchanged | same |

### Add press (C2, C5)
| Property | Phone | Desktop |
|---|---|---|
| Label | "+ Add" plus "· N free" (mono 400 10.5px, #948B78) when free count shown | same |
| Height | 32px | 28px |
| Style | margin-top 10px, radius 7px, border 1px #3A3229, Plex Sans 500 12.5px, gap 5px | same |
| Stays a press | yes with Accepted or Asked chip | yes |
| Spoken name with Accepted | gains `tradeCopy.agreedPartAria(f, n)` ("<Friend> already said yes to your ask for one." / "...for 2.") appended | same |
| Spoken name with Asked | gains `tradeCopy.askedAria(f, n)` ("You already asked <Friend> for one." / "...for 2.") appended | same |
| Price plate | left 6px, bottom 6px, 17px high, mono 500 10px (unchanged) | same |

### ✓ In the trade state (C4)
| Property | Phone | Desktop |
|---|---|---|
| Press | "✓ In the trade", aria-pressed true, color #6FA368, bg 14% success, border 1px 40% success, 32px high | 28px high |
| Tile | outline 2px #CF8745, offset 3px (unchanged) | same |
| Chips row | still draws Accepted (and wanted chip) | same |

### Other states (C4)
| Property | Phone | Desktop |
|---|---|---|
| Every copy agreed to the reader | unchanged flat "✓ Accepted" label (promised C5), no chip | same |
| Someone else's yes (partial) | unchanged: no chip, no name | same |
| Part promised on friend's side | no chip; "+ Add · N free" | same |

## Keys (C9, C10)

### Picker keys, `trade-pick-key` (both sides) and Spares tab `wanted-key`
| Property | Phone | Desktop |
|---|---|---|
| Component | `KEY_BOX` + `MarkKey`, replaces unboxed `ul` | same |
| Test ids | stay on the box | same |
| Box | border 1px #2B241B (hairline), radius 12px, no fill, flex column gap 8px | same |
| Box padding | 11px 14px | 11px 16px |
| Entry layout | grid, `phoneColumns={2}`: grid-template-columns repeat(2, minmax(0,1fr)), column-gap 12px, row-gap 6px | flex, wrap, column-gap 12px, row-gap 6px |
| Type | IBM Plex Mono 400 10px/1.5, color #948B78 | Plex Mono 400 10.5px/1.5 |
| Entry | glyph + word, gap 5px, min-width 0, align center | same |
| Mark size | real mark beside word; svg 12x12 | same |
| Reason for 2 columns | at three, "on your wishlist" and "already offered" break mid-entry | n/a (wraps) |

### Friend's side key entries (picker, and Spares tab key)
| Property | Phone | Desktop |
|---|---|---|
| on your wishlist | accent #CF8745 svg 12x12 fill, stroke 1.8 | same |
| a deck needs it | #948B78 8x8 dashed-circle | same |
| you asked (new, `tradeCopy.callout.keyAsked`) | 6px filled dot #CF8745; only while a drawn tile carries Asked | same |
| accepted (new, `tradeCopy.callout.keyAccepted`) | "✓" #6FA368 font-size 11px/1; only while a drawn tile carries Accepted | same |
| Order | wishlist, deck, asked, accepted | same |

### Your side key entries
| Property | Phone | Desktop |
|---|---|---|
| wants it | #8FA6BE (fact) two-people glyph svg 12x12, fill none, stroke 2 | same |
| already offered | #A59C89 glyph 12x12 stroke 2 | same |
| promised | #A59C89 glyph (14 wide variant), 12x12 box | same |
| Not changed | no asked/accepted entries | same |

### Spares tab key visibility
| Property | Phone | Desktop |
|---|---|---|
| Shows | whenever it has an entry, not only with the switch (C10) | same |

## Spares tab Wanted call-out (C7), `spares-wanted-callout.tsx`

### Call-out shell
| Property | Phone | Desktop |
|---|---|---|
| Outer | bg #14110E, padding 16px, radius 12px (board frame) | same |
| Card | radius 10px, overflow hidden, bg #1A1611, border 1px #2B241B | same |
| Row | flex, gap 11px, border-top 1px #2B241B | same |
| Row padding | 11px 14px | 10px 16px |
| Icon tile | 30x30, radius 8px; glyph svg 16x16; wanted row accent #CF8745 (bg 14% in #14110E, filled), wants-yours row fact #8FA6BE (stroke 1.8) | same |

### Trade press (new on last row)
| Property | Phone | Desktop |
|---|---|---|
| Text | `tradeCopy.sheet.press` "Trade" + "›" (weight 400, #948B78) | same |
| Count | exactly one press per call-out, on the last row | same |
| Size | 96px x 36px, whole row is hit area (as TodoRow) | 132px x 36px |
| Style | radius 8px, border 1px #3A3229, Plex Sans 600 12.5px/1, gap 5px, color #EDE6D8, nowrap | same |
| Rows shown | you-want only: press on that row (new); both rows: press on wants-yours row only | same |
| Behavior | opens a blank new trade | same |
| Hide rules (unchanged) | none while a trade with this friend is live or reader's offer waits unanswered (STATES S4, S9) | same |

## Friend Wishlist tab call-out (C11), `friend-wishlist-have.tsx`
### "You have 3 to spare" TodoRow under "Your spares"
| Property | Phone | Desktop |
|---|---|---|
| Spare glyph | two-people glyph, `markTone="fact"`, color --fact (#8FA6BE) (was accent) | same |
| Unchanged | under-threshold glyph stays --fg-faint | same |
| Other uses | already fact (Wanted call-out rows, Wants chip, sheet trade line, keys, empty states, section art) | same |

## Copy keys (structure only)
| Property | Phone | Desktop |
|---|---|---|
| `friendPage.spares.chipYours` | CHANGED "Agreed" to "Accepted"; drives Spares tab chip, picker full label and new chip | same |
| `friendPage.spares.chipAsked` | existing, picker Asked chip | same |
| `tradeCopy.agreedPartAria(f, n)` | new, Add spoken suffix (singular/plural count) | same |
| `tradeCopy.askedAria(f, n)` | new, Add spoken suffix | same |
| `tradeCopy.callout.keyAsked` | new, key entry | same |
| `tradeCopy.callout.keyAccepted` | new, key entry (as `haveItCopy.key.accepted`) | same |
| `tradeCopy.sheet.press` | existing, call-out press | same |
| Tests | assertions of "Agreed" move to "Accepted" | same |

## C8 (no design change)
| Property | Phone | Desktop |
|---|---|---|
| Spares sheet Trade | drawn only beside a friend; pod non-friend gets Ask; a friend with no Trade is a build bug (`loadTradePresses`, `TRADE_PRESS_FRIENDS`) | same |

## State Coverage
| State | Trigger | What renders |
|---|---|---|
| Accepted + wanted | `committedToReader > 0`, free > 0, card on reader's wishlist | left "✓ Accepted" (whole), right wanted chip: phone glyph only, desktop glyph + "Wishlist"; both hug/share; Add "+ Add · N free" live |
| Accepted, not wanted | as above, off wishlist | Accepted fills row |
| Asked + wanted | reader has open unanswered ask | left "● Asked" (6px dot), right wanted chip; Add live, free count unchanged |
| Asked, not wanted | open ask, off wishlist | Asked fills row |
| In the trade | card picked | "✓ In the trade" press, tile outline, chips row keeps Accepted/Asked |
| Every copy agreed | all free copies committed to reader | flat "✓ Accepted" label, no chip (promised C5) |
| Partly promised on friend's side | | no chip, "+ Add · N free" |
| Someone else's yes | | no chip, no name |
| Neither | no yes, no ask | no Accepted/Asked chip; wanted chip as before |
| Key, Accepted drawn | any tile on screen draws Accepted | "accepted" entry present |
| Key, Asked drawn | any tile draws Asked | "you asked" entry present |
| Key, neither drawn | | entries omitted (MarkKey rule) |
| Call-out, you-want only | Colin has wanted cards, wants none of reader's spares | one row with Trade press (new) |
| Call-out, both rows | both | Trade on last row only |
| Call-out, trade live / offer unanswered | S4/S9 | no press |
| Spares tab key, no switch | key has an entry | still shows |
