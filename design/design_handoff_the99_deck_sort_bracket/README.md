# Handoff: sort decks by bracket (R2, 2026-12-18)

Status: **approved by Hugh 2026-12-18** (R1 drawn low to high; Hugh: "Users should be able to sort both ascending and
descending. I'd say the default should be descending. Once that's done, please open a PR for design, assess readiness,
and implement"). Canvas: https://claude.ai/artifact/DQVvAZHLLfGUM4CFaha262 (boards Main, Phone, Desktop, DesktopLow).
Every frame is rendered from main ea1d35e6 plus `scratch-gen/proposal.diff`, at phone 390 and desktop 1300, with the real
`DecksView` and 18 fixture decks (`scratch-gen/fx.tsx`).

## Why

Hugh asked for the Decks page to be sortable by bracket, so a player can find the decks that fit a table's bracket.

## What changes

One new row, **Bracket**, in the Decks page's existing Sort menu (`DeckSortMenu` → `OrderMenu`), on phone and desktop.

## Decision log

### Locked (Hugh)
- L1 Match the existing sort pattern; no new control, no not-taken options.
- L2 Both directions, **Highest first by default** (descending).
- L3 Phone and desktop ship together.

### Calls
- B1 Bracket sits between Newest and Custom. Like the other orders it goes in the URL and is stored (`the99:decks:sort`).
- B2 Picking Bracket sorts Highest first (Unlimited → Exhibition). Picking the chosen Bracket row again flips it to Lowest first,
  as Collection's Sort flips a direction (`nextSortState`). The chosen row draws its direction beside the check in mono 11px
  `--fg-muted` ("Highest first" / "Lowest first", Collection price's words); the trigger reads `Sort · Bracket · Highest first`.
  The menu widens 186 → 208px so the hint fits at 390. Other rows draw no hint (they have no direction).
- B3 Sort key = the tile chip (`TileBracket`): `answered` if set, else the range. An answered range sorts at its answer. An open
  range (`[1,2]` or `[4,5]` unanswered) sits between its two brackets in both directions: Lowest first puts it after the decks that
  are its low bracket outright; Highest first is the exact reverse, so it comes before them.
- B4 A deck with no chip (`bracket: null`: never analyzed, edited since, or an unreachable stored range) goes last in both directions.
- B5 Inside one bracket the order is the default (last played first, never played by name, then id). Flipping does not flip it.
- B6 No group headings.
- B7 Only Bracket gains a direction; Last played, Name, Newest and Custom are unchanged.
- B8 Engineering: two `DeckSort` values behind one row, `bracket` (highest first, the row's default) and `bracketAsc`.
  `OrderMenu` gains optional `rowLabels`, `rowOf`, `hintOf`, `reverse` props (other callers unaffected). `sortDecks` gains both
  orders. `listDecksWithStats` has no SQL for the chip, so for a bracket sort it orders by last played in SQL and re-sorts the
  mapped rows with `sortDecks` (the client re-sorts with the same function anyway). No migration, no new read: `/decks`
  already passes `includeBracket`.

### Not drawn (follow the calls)
- Folder shelves: the sort applies inside the open shelf as every sort does today.
- Arrange decks… seeds from the order on screen when no Custom order exists (`arrangeSeedSort`), so a bracket order seeds it too.
- Deck flip strip with no trail falls back to `sortDecks` over rows that carry no chip, which reads as last played. A trail from
  `/decks` (the common case) carries the bracket order.

## Files
- `*.dc.html`, `canvas.json`, `support.js`: the canvas (open `Main.dc.html` from disk).
- `art/b2-*.webp`: frames. `scratch-gen/`: the rig, fixture, `proposal.diff` and `HOW.md` recipe.
