# Public pages aligned (R1b, 2026-12-19)

The public card page (`/card/[slug]`) and public commander page (`/commander/[slug]`), last drawn Oct 18
(`design_handoff_the99_public_pages/`), brought in line with the public deck link (Dec 17,
`design_handoff_the99_public_deck_link/`), which already reuses their shell. The round also fits in what landed since:
the Out date (`design_handoff_the99_unreleased_out_date`, call O3) and Card of the week's *The story* box (Lore C1).
Pre-launch plan part D: these pages are what a shared link shows people who don't use the app, and they turn on with
the public landing (`PUBLIC_PAGES_ENABLED`, Hugh's Nov 8 ruling).

Canvas: https://claude.ai/artifact/8gjqxdwibNG4PrkZceVzP8 (boards Main "The calls", Card, Commander, Deck). Rendered
from main 86d3a404 with `proposal.diff` on top, phone 390 and desktop 1300, real Scryfall art. EDHREC figures, the
prose sentence, most-played shares and the Card of the week title are samples.

## The calls (S1–S9)
- **S1** **One frame for all three pages, the deck link's:** 1320px wide, a 384px left column, 56px between the columns (the card page was 1104px, the commander page 1120px, each with its own gaps).
- **S2** **One head, in the left column under the card:** a kicker (*CARD*, *COMMANDER*, *COMMANDER DECK*), the name, the cost at its right (the shipped `ManaCost` mana symbols, never the row cost pips), one line under it (the type line, or the deck's commanders), then the identity line (dots and name; the deck adds *· 100 cards*). The card page's title in the right column moves here, and Identity leaves its facts row.
- **S3** **Each page's cross-link sits in the same slot,** under the head with a hairline above it: *Zimone as a commander →* on the card and deck pages, *The card, its text and printings →* on the commander page. The card page's two-line link row at the foot goes; the Scryfall link-out stays last in the right column.
- **S4** **Every section head is the deck list's group head** (`DecklistGroupHeader` with `diamond`): the ◆, the display face, an accent count where there is one, the gloss in mono under it. Covers Why this commander, The story, On EDHREC, Themes, Brackets, Most played, Similar commanders, Bracket facts, Printings, and the facts row, now headed *In Commander* (Rarity, Commander). Figures sit in the rail box at 10px corners: On EDHREC drops its 14px box and inner label; Brackets gets the box.
- **S5** **The commander page's lists look like the deck list.** Most played = the deck list's rows (`ROW_SHELL`, two columns from `md`, art on hover) with the share of decks at the row's end. Similar commanders = the Cards view tiles with art. Each opens its public page.
- **S6** **Out {date}:** the card page keeps O3 (*Commander: Out Apr 9, 2027*) in the In Commander box. A commander not out yet says it on its identity line: *Golgari · Out Apr 9, 2027* (needs `outOn` on the commander read, as the card read has).
- **S7** **The commander page also shows The story and names its printing.** The story box goes second, under Why this commander (also in the absent state, after the note), from the card page's per-request read. The pictured printing (*SOC · 10*) goes under the card, as on the card and deck pages (needs the pictured printing on the commander read).
- **S8** **Every link on the three pages takes the keyboard ring** (focus rule: 2px accent, `:focus-visible` only). Not drawn.
- **S9** **Unchanged:** the top bar, the signed-out block and its slot, the phone order (art band, head, link, content, block last), the flip control, printing chips, no price anywhere. The deck page draws through the same shared parts and looks as today.

## Questions, answered (Hugh 2026-12-19, "This all LGTM")
- **Q1** The story on the commander page: **yes**, under Why this commander.
- **Q2** Printing line under the commander card: **yes**.
- **Q3** The signed-out block still says invite-only: unchanged here; if sign-up opens, that work changes it.

## Decision log
Locked: S1–S9, Q1–Q2. R1b (Hugh 2026-12-19): the head's cost is the real mana symbols (`ManaCost`), not cost pips.
Approved R1b by Hugh 2026-12-19 8:41 AM CT.

## Build notes
- `proposal.diff` (vs main 86d3a404) is the drawn UI: new `src/components/public/page-shell.tsx` (`PublicShell`,
  `PublicCardBand`, `PublicHead`, `IdentityLine`, `PublicHeadLink`, `PublicSectionHead`, `RING`); card, commander and
  deck pages drawn through it; `PublicLinkRows` / `PublicLinkTiles` added to `deck-list.tsx` (client, hover preview);
  printings head; copy `card.kicker`, `card.factsHead`; `StoryBox` exported from `card-page.tsx`.
- Not drawn and still to build: `outOn` and `printing` on `PublicCommander` (`src/lib/public/commander.ts`, catalog
  read only); the commander route reads `readCardStory` per request, like the card route; tests for the new order and
  heads; the focus ring on every link (S8). The commander page becomes partly client (the rows' hover): keep it a
  server component that renders the client list parts.
- Public surface guard (`check:public-reads`): new files under `src/components/public/` are walked; `DecklistGroupHeader`,
  `ROW_SHELL`, tile parts and `HoverPreviewProvider` are already imported by `deck-list.tsx`.

Boards: Main, Card, Commander, Deck (.dc.html, art/a1-*.webp); rebuild per scratch-gen/HOW.md.
