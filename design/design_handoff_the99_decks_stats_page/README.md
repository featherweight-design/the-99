# The 99 · all-decks Stats page (handoff, R3 approved 2026-12-10)

Canvas: https://claude.ai/artifact/MLVAuYtzZNnbm4md8yLKvT (boards Main, Desktop, Phone, Pips; the same boards are here as `*.dc.html`, open `canvas.json` with `support.js` beside them).
Hugh's brief (2026-12-10): Decks › Stats is hard to read and looks dated next to the deck's own Stats tab. Per-deck figures should lead, Last played should be redrawn but keep its main use (decks never or not lately played), impossible bracket rows go, the panels take current patterns, and the clustered pip glyph is replaced on Stats and on Deck › Games › Matchups.
Mocks are rendered from main 5541f809 with an 18-deck fixture. The reference implementation is `proposal.diff` (15 files). It applies cleanly to main 25f4510e, but it was not typechecked or linted in the repo.

## Layout (S1–S3)
- S1 Every card is open, and folds, one-line summaries, Expand all and the fold cookie retire.
- S2 (R2) Desktop (md and up) has three rows. Row 1: When each deck last played on the left, Brackets over Colors on the right. Row 2: Deck by deck at full width. Row 3: Cards your decks share over This deck among yours on the left, Your collection on the right. Gaps are 14px.
  Phone is one column: Last played, Deck by deck, Brackets, Colors, Shared, Among, Collection. One render serves both layouts: the rows and stacks are `contents` on phone, with `order-N md:order-none` on each card.
- S3 The view row is unchanged: the Decks · Stats switch, All decks / Finished only, and the scope line.

## Card frame (H1–H5, R3 style pass)
- H1 `Shell` (deck-stats-shell.tsx) becomes `DeckBox` + `DeckBoxBand as="h3"`, the deck tabs' one box from the heading sweep: the ◆ diamond, the display face at 15px (17px from md), and the denominator as the mono `--accent-text` count, on the rail band with a hairline under it. An ⓘ goes in the band's aside, and the count never splits across lines.
  The old serif head was Tailwind's default serif and had no theme token. **The deck's own Stats tab gets the same head**, because `Shell` is shared (Desktop board, last row).
- H2 Links and footnotes move to a `DeckBoxFoot`: See every game › on Last played, and "Press a column to sort." with the price line on Deck by deck.
- H3 Last played's age groups use Your deck's ◆ group head (display 15/16, mono accent count), in sentence case. Mono labels inside cards use 0.06em tracking.
- H4 Accent marks place and choice (theme accents A1). The sorted column's head is `--accent-text` with its ↓. The deck chosen in This deck among yours keeps its accent name. Buttons stay bone.
- H5 No dashed edge marks a state (K5). The Never played well and the not-analyzed bracket chip get a plain hairline.

## Deck by deck (T1–T4)
- T1 One row per deck. Desktop columns in order: name with pips, Bracket (`BracketMark` at 26px, the full mark; a range draws its upper mark dimmed beside it), Value (whole dollars, next to Bracket since R2), Avg. MV, Lands, then Ramp, Draw and Removal drawn as the Jobs card's squares, count first.
- T2 Every head sorts, most first, then by name. Value is the default sort.
- T3 (R2) On phone, the shipped `OrderMenu` pill ("Sort · Value ▾", the consider toolbar's trigger) picks the sort, in this order: Value, Ramp, Draw, Removal, Lands, Avg. MV, Bracket. Each row shows the name and bracket mark. Jobs draw squares; Lands, Avg. MV and Value draw a bar plus the figure.
- T4 It replaces Jobs (deck by deck) and What each deck is worth. A deck with no figures shows "–".

## When each deck last played (L1–L3)
- L1 Stalest first. Never played comes first, then age groups: Over 3 months ago, 1 to 3 months ago, Last 30 days, Last 7 days (`recencyGroups`, figures.ts). Within a group, the stalest deck comes first. Empty groups are not drawn.
- L2 Each deck gets its own row of Results beads, oldest to newest: up to 12 on desktop and 8 on phone, with older games counted as "+N".
- L3 The right column shows how long ago over "won X of Y". The totals line stays.
- Not redundant with Decks › Games (R2): Games lists games, so a deck that was never played, or not played lately, never shows up there.

## Brackets and Colors (B1–B4)
- B1 Brackets and Colors are two separate cards.
- B2 Only the reachable ranges appear: 1–2, 2, 3, 4, 4–5 (`isReachablePermits`). A row draws only when a deck sits on it, and Not analyzed shows only when a deck is unanalyzed.
- B3 The inside of Colors is unchanged.
- B4 (R2) A chip ends in the small declared `BracketMark` (aria "declared N") instead of the words "declared X", which wrapped. The chip no longer says "colorless" in words; the hollow pip shows it.

## Identity pips (P1–P3)
- P1 `IdentityMark` is deleted. `IdentityPips` (commander-art.tsx) goes after the name everywhere the mark was drawn: Stats names, the deck select, the Games view's Most played, and Deck › Games › Matchups › Colors.
- P2 A new `colorless` prop draws one hollow `--fg-faint` square. It is opt-in, so commander rows and spines are unchanged.
- P3 In Matchups, the thumb always sits on the `--elevated` tile, with pips at 7px and a 2px gap so five fit.

## Other
- O1 Shared, Collection and Among are unchanged inside. A tile's "See it among your decks" scrolls to the Among select and focuses it, since there is no fold to open.
- O2 The loading skeleton follows this layout (its own thread, issue #3846). That thread has the layout and the frame.
- Q1 Stalest first (approved). Q2 On phone, all cards are open (approved).
