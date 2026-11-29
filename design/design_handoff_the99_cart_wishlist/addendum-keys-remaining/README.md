# Addendum: every key on one style, the remaining surfaces

Cart + wishlist · 2026-11-29 · light addendum to [`addendum-sections-keys/`](../addendum-sections-keys/) (#3480).
Approved by Hugh on 2026-11-29 (R1: "This LGTM"). Q1 to Q3 were taken as recommended.

Canvas: https://claude.ai/artifact/FmGdhk7nuUwTNngkPwPKBf. The boards are in `canvas/` (`Main`, `Phone-1`, `Phone-2`,
`Desktop-1` to `Desktop-3`). They draw their images from the canvas's own asset store; the same frames are in
`previews/`: `today-{p,d}-*` is main as shipped, `r1-{p,d}-*` is proposed (`p` is 390 wide, `d` is 1300). Every frame
is the shipped shell and the shipped component rendered from main (2571f14) with the shipped CSS. PROPOSED adds
#3480's approved change (`../addendum-sections-keys/scratch-gen/proposal.diff`) and this round
(`scratch-gen/proposal-r1.diff`, which applies on top of it).

Nothing here is a new control. Every key is the house key from #3480: `MarkKey phoneColumns={3}` (three columns on a
phone, one wrapping line from `md`) inside `KEY_BOX` (1px `--border`, 12px corners, no fill, 14 × 11px padding, 16px
across from `md`, hidden when empty).

## The rule

**A key decodes a mark on a row or a card, so it joins. A legend names the fills of one chart, often with a figure, so
it stays.**

## A · Card-mark keys: all seven join

| | Surface | File | Change |
|---|---|---|---|
| A1 | Open precon `/decks/precons/[fileName]`, list and cards | `open-precon-view.tsx` | Today the only key is foil, unboxed, while a foil is in view. Proposed: **you own it**, **you don't** (the rows and tiles already draw the dot with no key), plus **foil** while one is in view, boxed, always drawn. Same words as a friend's deck (`socialCopy.friendDeck.keyOwned` / `keyNotOwned`). |
| A2 | A friend's deck | `friend-deck-view.tsx` | Same two entries, boxed, 3 columns. The "Your collection" lead goes: no other key carries a lead, and the entries say it. |
| A3 | Rule 0 table `/friends/table/[id]` | `read-card.tsx` | Boxed. The one key that keeps **2 columns** (`phoneColumns={2} keepColumnsFromMd`): the read sits in a narrow column at every width (392px on desktop), and in the box 3 columns wrap Game changers, Mass land denial and Two-card infinites onto two lines each (Q3). |
| A4 | Landing demo, deck and buy steps | `demo-step-deck.tsx`, `demo-step-buy.tsx` | They draw the deck page's key, so they take the deck page's box and columns (`mb-[14px]` above the list). |
| A5 | A friend's wishlist, have-it key | `friend-wishlist-have.tsx` | The `<ul>` of marks (you can spare, asked you, offered, accepted, under your threshold) becomes `MarkKey` entries in the box, full width under the filter. Same show rules; `data-testid="have-key"` stays on the box. Region label: `spareCopy.keyRegionAria`. |
| A6 | Deck Shopping, I got it off | `stand-in-limit.tsx`, `shopping-key.tsx` | The limit line's ⇄ sentence and its **buy over $N** item move into the Shopping key in the box, as they read with I got it on: ⇄ cheaper stand-ins, buy over $N. One key per list whichever switch is on. The sentence's second half ("Any card's stand-ins are also in its details") is dropped, as the I-got-it-on key already does (Q1). |
| A7 | `/decks` Stats lineup | `lineup/shared-card.tsx`, `lineup/among-card.tsx` | Cards your decks share (has a copy, no copy left) and This deck among yours (the deck, the other N, the median deck) become boxed MarkKeys: 10px mono in place of 11.5px sans, the samples unchanged. |

## B · Chart legends: the ruling

**Join**

- **Games, Matchups** (`game-matchups.tsx`). W, L, D and the dash are marks on each opponent's row. The row's own
  square is the sample, a size down (16px). Boxed, `mt-[10px]`.
- **Commander Synergy** (`synergy-panel.tsx`). The figure legend and the owned-dot legend become one key: **+pts**
  synergy, **%** of decks, **—** no figure (desktop only, as today), owned, not owned (`OwnershipDot size={6}`). The
  long desktop clause ("how much more often it appears here than in decks generally") goes; the entry reads
  "synergy" (Q2).
- **Role coverage** (`coverage-section.tsx`). The owned-dot key and the chips' dash line become one box under the
  subcaption. The dot entry keeps its two forms (owned / owned and available, by `markerOnPage`). The dash entry draws
  once for the section while any panel's visible chips draw one (today it repeats under each such panel).

## Out of scope: these stay as they are

- **Commander Fit legend** (`fit-legend.tsx`, `/commanders/[slug]`). Pool, Roles and Synergy carry each segment's
  points (8/10) and hold the What's this? press: it is the Fit bar's readout, not a key.
- **Fit bar dots** (`fit-bar.tsx`, Commanders list, desktop). The same chart's legend, repeated in every card; a box per
  card would be furniture.
- **Deck Stats money and colors legends.** They name the squares and bars of a chart (owned, basic, to buy; land, other
  sources, with counts), not marks on the list.

## Copy

New key words:
- Synergy (`lib/copy/synergy-discovery.ts`): `keyPts` "synergy", `keyPct` "of decks", `keyNone` "no figure",
  `keyOwned` "owned", `keyNotOwned` "not owned".
- Coverage (`lib/copy/recommendations.ts`): `keyOwned` "owned", `keyFree` "owned and available" (the dot's two forms,
  unchanged in meaning), `keyNoFigure` "no EDHREC figure for this card" (desktop), `keyNoFigureMobile` "no EDHREC
  figure" (phone).

New region labels (`keyAria`): "What the squares mean" (Shared, Matchups), "What the strip marks mean" (Among), "What
the figures and dots mean" (Synergy), "What the marks mean" (Coverage). A friend's wishlist reuses "Spare marks".

Retired: the friend's deck "Your collection" lead (`keyLead`); the Shopping limit line's sentence ("⇄ on a marked row
opens its cheaper stand-ins. Any card's stand-ins are also in its details.").

## Questions, answered (Hugh, 2026-11-29, as recommended)

- **Q1.** A6 drops "Any card's stand-ins are also in its details". **Yes.**
- **Q2.** Synergy's +pts entry reads "synergy", with no long clause. **"synergy".**
- **Q3.** Rule 0 keeps 2 columns. **Keep 2.**

## For the build

`scratch-gen/proposal-r1.diff` is the change behind the frames, against main 2571f14 with #3480's
`proposal.diff` applied first. It is reference for the lane, not a patch to apply blind.
`scratch-gen/render-hooks-*.diff` are render-only fixture hooks and are never shipped. `scratch-gen/HOW.md` and
`r-a.tsx` re-render the frames.

- Ship after (or with) #3480's build: every surface here uses its `KEY_BOX` and `MarkKey phoneColumns={3}`.
- **#3480's diff removes `ShoppingKeyOver`, which `stand-in-limit.tsx` still imports.** A6 resolves it: the limit line
  drops the ⇄ paragraph, `ShoppingKeyOver` and `useGotIt`; `shopping-key.tsx` draws when `gotIt || tools || spares`,
  entries in order swap (tools), spares, buy (gotIt), over (tools).
- `open-precon-view.tsx`: the key always draws, in `px-[16px] pt-[10px] md:px-[26px]`, foil entry only while a foil is
  in view.
- `coverage-section.tsx`: `DotKey` takes `dash`, computed once as `showFigures` and any role's visible chips (capped
  by `COVERAGE_CAP`) holding a card with no finite `inclusionPct`; the per-panel dash legends go.
- `synergy-panel.tsx`: `KeyPip` and the `explainedCopy` legend import go.
- Region labels and words as in Copy above; no other visible copy changes, no new tokens, motion, dependencies or
  data reads.

Mobile and desktop ship in the same PR.
