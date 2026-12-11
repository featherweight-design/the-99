# The 99: Scan and manage tokens (design handoff, R2)

`design/design_handoff_the99_token_scan_manage/` · 2026-12-08 · mirrors `design_handoff_the99_card_scan/`

**Status: R2, awaiting Hugh's review.** Brief: Design 8.12 (Hugh, 2026-12-08). Source of truth read first:
`design_handoff_the99_tokens/README.md` (R2, approved) and `design_handoff_the99_deck_tokens/README.md` on main.
R1 drew a Tokens tab; Hugh (12-08, 5:42 PM MT): no Tokens tab, look at how other apps do it (ManaBox lumps tokens into Cards).
R2 puts tokens in Cards. Canvas: https://claude.ai/artifact/NC4kNpPWA1rBQog2LJ1rwt (boards Main, Cards, Edit, Scan, Deck).

Every frame is the app's own component tree built from `scratch-gen/proposal.diff` on main 5c2ac11, phone 390 and
desktop 1300. Press rows: `docs/agents/press-registry.md`. Error lines: `docs/agents/error-placement.md` (W1–W4).

## The answer

**Tokens live in Cards, among your cards, the way ManaBox keeps them.** No tab of their own. A token is an ordinary tile or row with a **TOKEN** tag (the deck's token glyph and the word, in the mono kicker) where a card shows its rarity. A **Tokens** chip in the shipped Quick strip, last after Foil, shows them on their own; with no tokens it is not drawn, as every Quick chip. A token's count changes the way a card's does: open it, _Edit copies_, the shipped sheet with − / + and _Remove from collection_, then the shipped toast with Undo. Scanning is the shipped card scanner, which now reads tokens and tags them; Save puts them in Cards. The deck's hand mark reads the same count: none is _I have one_, one is _✓ I have one_, two or more is _✓ I have 3 ›_, a link to Cards with the Tokens chip on.

## Decisions log (Design's calls)

| # | Call |
|---|---|
| T1 | **Where: inside Cards (R2, Hugh 12-08: no Tokens tab).** ManaBox, Moxfield and Archidekt all keep tokens in the one collection list. The tab strip is unchanged: Cards · Sets · Proxies · History · Wishlist. |
| T2 | **A token stays out of every card figure.** The head's _2,790 cards · 1,984 unique_, the collection's value and every Sets figure count cards alone. The list's own line counts what it shows (_Showing 4 of 18_). Decks claim cards, never tokens, so _In no deck_ and the Availability menu leave tokens out (14, not 18). |
| T3 | **The tile and the row.** The tile's sub-line draws the tag (compact, 14px, to fit the line) and the set where a card has _set · rarity_; the name keeps ×N. The row draws the tag after the name, type line as Scryfall writes it (_Token Creature — Goblin_), ×N and set as any row. A to Z among the cards by name. |
| T4 | **Empty, few, many are the Tokens chip.** No tokens: no chip (the Quick rule: a chip with nothing is not drawn). Few: _Tokens 4_, pressed it lists the four. Many: _Tokens 17_, the grid at any count, no fold. URL `?quick=token`, as the other chips. |
| T5 | **Card details for a token** (shipped `loadTokenDetail`) gains the receipt every owned card has: _IN YOUR COLLECTION ×3_ with _Edit copies_. Nothing else on the token's details changes. |
| T6 | **Edit copies is the shipped sheet.** The line carries the TOKEN tag and no Foil chip (as the scan line, T7). − / + / _Remove from collection_ / Save as shipped. _Add another printing_ stays: a token's printings are already held per printing (Q2). |
| T7 | **A scanned token reads as a token.** `TokenTag`: drawn above the name in the scanner's answer, under each Not sure pick, above the name on the Add cards line and at the end of a search result. Token lines draw no Foil chip. |
| T8 | **Hit, ambiguous, not found are the shipped scanner panels** (Scan board, unchanged from R1). |
| T9 | **The deck's hand mark reads the same count.** 0: _I have one_. 1, any source: _✓ I have one_, whose press unmarks. 2 or more: _✓ I have 3 ›_, a link to `/collection?quick=token`, never an unmark. The upload-only fact _in your collection_ retires. |
| T10 | **Undo.** Edit copies' toast: _Saved. Treasure ×4._ + Undo; _Treasure removed · 3 copies_ + Undo. The deck's mark keeps #3610's _Elemental token marked as yours._ + Undo. |

## Presses and errors

- **P1** **Save on a raise is Instant (shipped).** The sheet closes, details reopen at ×4 at the press, the write goes behind, the toast with Undo follows.
- **P2** **A token's lower and remove go Instant too (new).** A card's lower waits on _Checking decks…_ because the server may answer `wouldShort`; no deck claims a token, so nothing can ask. Remove closes the sheet onto the list, the row leaves on the list's re-read, the toast names it with Undo. `edit-copies-sheet` / `-host`: `removed` on the optimistic result. Press-registry row: _Edit copies Save (token)_, Instant.
- **P3** **Refused: rolled back, said once.** The count goes back on the re-read and the shipped toast says _We couldn’t confirm that saved…_ (W4: the sheet is gone, nothing holds a line). Same for a refused removal: the row comes back.
- **P4** **Save in the Add cards sheet stays Waits** (shipped). Scanned tokens ride the same save and History entry.

## Gap report (engineering)

- **G1** **The list payload has no tokens.** `loadCollectionList` reads cards alone; it gains the reader's tokens as `BrowseListCard`s with `kind: "token"` (set, quantity, art). `quickMask` stays cards'; the chip reads `kind`.
- **G2** **Every card figure filters `kind`.** Head stats, value, Sets, Set ▾ counts, colour and type filters and the CSV export read cards; tokens join none of them (export: Q3).
- **G3** **One count, several sources.** `token_ownership` is one row with one source; a hand-edited upload count needs per-source quantities summed, so Replace removes only what the upload wrote.
- **G4** **Edit copies for a token.** `loadEditSheet` / `editCollection` read and write `token_printing_holdings` + `token_ownership` for a token oracle id; the History entry and Undo take tokens back.
- **G5** **The scan index has no tokens.** `scan-plan.ts` takes game layouts only; token printings need rows and the match answers `kind: "token"`.
- **G6** **Receipt copy.** Add cards' saved receipt counts cards only; with tokens: _3 cards and 2 tokens added_.
- **G7** **Fixture art.** Scryfall's image host is blocked here: only Treasure, Goblin, Elemental and Thopter carry real art. Others draw the colour ground; real art fills them in the build.

## Open questions

- **Q1** **The tag inside the Tokens chip view.** Every tile there is a token, so the tag repeats. Drawn: kept, one look everywhere. Drop it while the chip is on?
- **Q2** **Printings.** A token is held per printing (`token_printing_holdings`); Edit copies keeps _Add another printing_ and the set chip. Drawn: yes.
- **Q3** **Export.** Should Export include tokens (ManaBox's CSV does)? Proposed: yes, after the cards.

## Copy (new, for /copy-review)

| Key | String |
|---|---|
| `quickFilterCopy.chips.token` | Tokens |
| `tokensCopy.collection.tag` | Token |
| `row.haveMany(n)` | ✓ I have 3 |
| `row.haveManyAria(name, n)` | You have 3 Treasure tokens. See them in your collection. |
| `(shipped) copies.saved / remove.toast` | Saved. Treasure ×4. · Treasure removed · 3 copies |

## Research (R2)

ManaBox keeps tokens in the same collection list as cards (tokens are scannable and filterable there). Moxfield and
Archidekt collections also hold tokens as ordinary collection entries alongside cards. None of them gives tokens a
separate place; the collection list plus a filter is the shared pattern, which R2 follows with the existing Quick strip.

## Addendum R3: the TOKEN chip moves above the name (approved 2026-12-09)

As built from R2, the tag sat on the tile's sub-line in rarity's place: a boxed caps tag in a 9px `leading-none` `truncate` line, heavier than the chips around it, and its bottom border clipped (the 14px compact tag overflows the line's box). Hugh (2026-12-09): put it where _none free_ sits. Approved 8:48 PM MT. Board `Chip.dc.html`, rendered from main f49bff67 with `scratch-gen/proposal_r3.diff`.

- **C1 Tile.** A token's tile draws a TOKEN chip as the first occupant of the caption's meta line (after the foil glint): `CARD_TILE_SLOT_BOX`, 1px `--border-strong` outline (`slotOutline`), `--fg-muted` ink, token glyph at 9px, then the word in the slot's lowercase mono (_token_), the same box, height and type as _none free_. Decks never claim tokens, so it never meets an availability chip. Phone keeps the word (it fits the 3-up caption).
- **C2 Sub-line.** The token's sub-line is the set code alone. The `compact` TokenTag variant is retired.
- **C3 Row.** Unchanged: the tag stays after the name, in the cluster where the availability marker sits.
- **B1 Build bug.** The clipped border is the compact tag inside the sub-line's overflow box; C1 removes it.

## Files

- `art/tk2-*.webp` (R2 Cards and Edit boards), `art/tk-scan-*`, `art/tk-sheet-*`, `art/tk-deck-*` (R1, unchanged)
- `art/tk3-*.webp` and `Chip.dc.html` (R3 addendum); `scratch-gen/gen_r3.py`, `proposal_r3.diff`, `entry_r3.tsx`, `specs_r3.json`, `sizes_r3.json`
- `scratch-gen/` harness: `entry.tsx`, `specs.json`, `gen.py`, `proposal.diff` (R2), `HOW.md`

## Addendum: scan pick (2026-12-11, approved R1)

A scanned token never adds by itself, in Auto or Normal: the shipped Not sure panel asks *Which token is it?* with tagged
tiles, a tap adds one copy (`addTokenLine`, no printing step), *Skip* turns the read down. Supersedes T7/T8's "scanner
reads tokens" for the add step. See `addendum-scan-pick/README.md` (calls P1–P9, engineering flags E1–E4, READINESS Yellow).
