# Tokens (background)

The full text moved out of `AGENTS.md`, verbatim. `AGENTS.md` keeps each section's rules; this file keeps the history, measurements and derivations behind them.

- **The printings ingest also builds the token catalog** (`tokens`, `token_printings`, `card_tokens`;
  plan `2026-10-11-tokens-for-my-deck.md`), from the same `default_cards` pass: `src/lib/tokens/catalog.ts`
  holds the rules, `publish.ts` the transaction. A token is a `token` or `double_faced_token` printing
  (or a token filed as a `reversible_card`), never an emblem or art-series card; a card makes a token
  only through an `all_parts` entry with `component: "token"`, resolved through a token printing seen in
  the same stream. Tokens and their printings are UPSERTED and never deleted (ownership will reference
  them); `card_tokens` is an exact replace in the same transaction. Not a `cards` column, so the catalog
  fingerprint does not move and no copy is involved. The run REFUSES under a floor (`TOKEN_FLOORS`, about
  half of the 2026-10-11 measurement) and exits non-zero with the previous rows standing, and SKIPS
  cleanly when the tables do not exist yet, because production's migration applies in its next build and
  a refresh can reach it first. `pnpm check:scryfall` scans for a token printing and a card naming it,
  which the first-entry read cannot see.
  The scan index holds token rows on staging and production since 2026-12-10; its rules are in `docs/agents/collection-features.md`.

- **`pnpm db:seed:prices` also prices tokens** (`token_printing_prices`, plan `2026-10-11-tokens-for-my-deck.md`):
  a feed row whose id is a `token_printings` id is written in the SAME transaction as the card rows, and the
  step skips cleanly when the token tables do not exist yet. **A token's link line names Mana Pool's own
  product, not Scryfall's printing**: the table stores the feed's `name`, `set_code` and `number`
  (`product_*`) because they differ from Scryfall's on 42% of priced token printings (a double-faced token
  card is `Soldier // Eldrazi`, `1-17`, under the single token's Scryfall id). Since 2026-11-06 the feed gives such a card `scryfall_id: null` and both
  sides in `scryfall_ids`; the parser takes the first, the front side the old field named. `tokenManapoolLine`
  (`src/lib/tokens/price.ts`) builds the line and drops a number Mana Pool cannot place exactly (`1★`) to
  the name alone; `pnpm probe:manapool-token-link` is the proof, in a browser. A run that prices fewer than
  `TOKEN_PRICE_FLOOR` (1,400, half of the 2,919 measured) token printings against a POPULATED token catalog
  writes the card prices, writes NO token prices and exits non-zero: a collapsed id match would otherwise leave
  the table's newest `as_of` unchanged and every old token price reading as live. The same refusal applies when
  fewer than `TOKEN_IDENTITY_SHARE` (90%) of the matched rows carry Mana Pool's name, set and number (100% did on
  2026-10-11): a renamed feed field would otherwise erase every stored product identity.

- **Token ownership is recorded by the upload, in its own transaction** (`token_ownership`, `token_reads`; plan
  `2026-10-11-tokens-for-my-deck.md`, PR 3). `matchRows` names the token a row is from `token_printings` (never from
  a layout: emblems and art series are not tokens, and a token filed as a `reversible_card` is), the preview payload
  carries the per-token sums, and `writeUploadTokens` runs inside `replaceCollection` AND the ledger's
  `applyCollectionChange`, so a failing token write rolls the whole confirm back. **Three states, never two**:
  owned (a row), not owned (no row, and the account has a `token_reads` row), not known (neither). Only a confirmed
  upload writes the marker, including one that read an EMPTY list (a preview payload with no `tokens` at all, from before
  tokens were read, writes nothing: `recordUploadTokens`); a hand mark (`I have one`) never does, or one mark
  would turn every other token from unknown into not owned. Replace removes upload rows only (and, first, the player's joins for every token whose
  row it removes, since a held token's join is pre-rule); a hand mark an upload
  also reads becomes an upload row. The review screen's `skipped by design` count still includes tokens: they are
  not in `collection_items`.
  **Which PRINTINGS are held** is `token_printing_holdings` (token printings TP1, plan
  `boards/plan-token-printings-2026-10-14.md`): detail beside `token_ownership`, which stays the token-level truth
  every owned / not owned / not known reader asks. The upload's `TokenHolding` carries each token's `printings` (the
  row's own Scryfall id, which `matchRows` already resolves), and a precon add keeps the box's printings on its
  `collection_history.precon_tokens` entry. `writeUploadTokens` writes `upload` rows (Replace removes them all
  first, Add accumulates) and `syncPreconTokens` re-derives the `precon` rows whole from the standing adds, in the
  transactions they already run. A hand mark names no printing and writes none; a payload or an entry from before
  this names none either. `deck_token_printings` holds one chosen printing per token per deck, with no `card_tokens`
  maker join (a token only the commander makes is a deck's token too). That a pick's printing is OF its
  token is checked by the writer and the reader, never by a pair key: the token ingest upserts a printing's
  `token_oracle_id`, and such a key would roll back the whole catalog publish the day Scryfall re-filed a picked
  printing. `pnpm probe:token-printings` proves the writes on a scratch branch.
  **A deck's token printing** (TP2) follows a card's chain (`src/lib/tokens/deck-printings.ts`):
  the deck's pick while the player holds that printing, else the printing they hold most copies of that has art (as `primaryPrinting` skips an artless one), else the catalog's
  art; a pick no longer held is ignored, never deleted. `writeDeckTokenPrintingIn` is the ONE writer (the picker's
  `setDeckTokenPrinting`, and a precon start's `writePreconDeckIn`: with the box, after the add's `syncPreconTokens` wrote the holdings; a plain
  start, only what an earlier add or an upload already holds): it refuses a printing not of that token and one the player holds no
  copy of, and `loadDeckTokenPicks` joins on the token as well, so a row written past it reads as no pick. The picker
  is the card's own, opened from the token row's details: `loadTokenDetail` lists the held printings (with the switch
  on), the provider gives a deck token the deck's scope from the deck tokens context, and the modal draws a token's
  picker only where that scope can save, since a token has no Collection-wide preference.

- **A deck's tokens are read by `loadDeckTokens` and written by two actions** (plan `2026-10-11-tokens-for-my-deck.md`, PR 4a). The makers are the deck's `deck_cards` UNION both commanders (a commander
  makes tokens too), joined through `card_tokens`; `assembleDeckTokens` is the pure half. **A held token is never drawn as joined**
  whatever its `deck_token_joins` row says, and every write that makes a token held also deletes ALL of the player's joins for it, in
  the same transaction: `I have one` and the Shopping row's buy tag (`setTokenHeld`), and an upload that reads it
  (`writeUploadTokens`). Owned means owned for every deck, and unmarking restores no join. Rules text
  is attached only to a token sharing name, colors and P/T with another in the same deck. The loader never throws (a failed read is
  `failed`, drawn as the group's own line), and the actions revalidate the deck page (never the cart by path, which would clear it for every reader), never Home or `/decks`: a token
  moves none of their figures. `pnpm probe:deck-tokens` proves the queries on a scratch branch (docs/probes.md).
  **Shopping** (PR 5): a deck's joined tokens are the Tokens group LAST on its Shopping view (`TokensShoppingGroup`), and the buy
  box (`PriceStrip`) takes them in: its figure is what the link buys, a split line keeps the cards' cost apart from the tokens',
  and the link carries a line per token (`tokenShopping`, from the loader's own read). `summarisePrices`, `shoppingCount`, the
  status and the roll-up stay the cards' alone (pinned in `decklist.test.tsx`). The buy tag on a token row is the shipped tag as a
  button of its own: one press marks the token held, no confirm. A joined token whose maker has left the deck stays joined and
  says `from no card in this deck`, with only its remove press (a hand mark on it could be unmarked from nowhere, since the unmark holds the same maker rule).
  **The Tokens box** (deck-tokens surfacing, handoff `design/design_handoff_the99_deck_tokens/`): on `/decks/[id]` the group is a deck box
  (`DeckBox` plus the Announced group's folding band, `tokens-group.tsx`): `◆ Tokens N`, the note at the band's end (under the title on a
  phone), the chevron last. Folded, the band fans up to four token pictures (`HydratedImg`, `imageUriSmall`, `aria-hidden`; none means no fan);
  the count always says how many there are. The "not read yet" prompt is the box's foot band, shown only while open. A failed read stays the
  bare header and line. Heading id `deck-tokens-heading`, `tabIndex={-1}`, the fold key and the landing are unchanged.
  **Card details and About** (PR 6): from a deck, a card that makes one of the deck's tokens gets one line at the foot of the
  `In this deck` box (`TokenCardLine`, passed to `ProxyControl` as its `footer`): `Makes an Ally token · In Shopping`
  (or `· in your collection` when every token it makes is held) and a `Tokens ›` press that closes the sheet and scrolls to the
  group. It reads the deck's own tokens through the provider, so it is absent outside a deck and for a
  card no token comes from. The About entry `deck-tokens` keeps `DECK_TOKENS_ENABLED` as its historical identity through `AboutSwitch` (the switch is retired; always shown) and is
  `since: 14`, the current version: it was announced when its switch flipped, so the line **bumped nothing** and
  only re-pinned the content hash.
  **Status line** (deck tokens PR 2): the deck's status line draws `◎ 4 tokens from 7 cards ›` after the combos segment
  (`TodoFootFacts.tokens`, built in `builder-shell.tsx` from the provider's read, `ok` with at least one token only). It is
  navigation only: its press is `landOnDeckTokens`, so it opens the Tokens box and focuses its heading from Shopping, Analysis
  and Games alike, and it moves no status, roll-up or count (the `decklist.test.tsx` pins stand). Like a lone combos segment it
  counts toward `footHasSegments`, so a brew or an empty deck whose commander makes tokens draws the quiet strip for it.
  **Phone short forms** (deck tokens PR 3): below `md` the strip draws `v2 · Nov 13`, `∞ 5 near combos ›` and `◎ 4 tokens ›`, so it
  stays on one line; from `md` up it keeps the full wording. CSS picks the form (`ShortOrFull`, both in the markup), so the server and
  the browser print the same thing. The year goes within the current year through `formatPlayed`. Each press keeps the full sentence
  as its `aria-label`. `scripts/probe-deck-tokens-short-forms.mjs` (run by path, like the status probe) pins 390, 767, 768, 769 and 1300.

- **Tokens ride the `/collection` list** (task 8.12, PR 4; entry `collection`). `loadTokenListCards`
  (`src/lib/tokens/list-cards.ts`) builds one `kind: "token"` list card per token the player EFFECTIVELY holds
  (`heldTokenTotals` in `hand.ts`: the hand row, else the ownership row, above 0), through the same
  `assembleTokenDetail` the details sheet uses, and `loadBrowseCards` appends them after the cards. `quantity` is
  the effective total, `added` the write date of that figure, `price` the one-integer code `copiesPriceCode` reads of
  the token's nonfoil fact. A token read that fails is a soft failure (the list is not stored), and the fields route
  (`loadBrowseCardsFor`) never reads tokens. Name and type search include tokens; a pressed Availability filter and
  every card chip leave them out. The Tokens quick chip and the Scan board are PR 6/7; the scan token pick (a scanned token asks which token, one tap adds one copy) shipped with the scanner, see collection-features.md. Any action that marks or
  unmarks a token by hand calls `invalidateCollectionReaders` (`hand-guard.test.ts` pins it); an upload, a precon add
  and the Edit copies path already do.

- **Token foil is a hand-layer fact** (migration 0298; handoff `design/design_handoff_the99_token_foil/`). `token_hand_printings`
  carries a `finish` (`nonfoil` | `foil`) in its key, and `token_hand_counts.foil_quantity` is the copies held foil that name no
  printing (a "No printing recorded" line's foil). Per printing and finish, `effectivePrintings` reads: nonfoil = its hand row, else
  the upload and precon holdings sum; **foil = its hand row alone**, since an upload and a precon never say foil. So an upload
  and a precon add only ever raise nonfoil, and a hand foil row beside them stays; a hand nonfoil row replaces the holdings sum
  but never the foil row (tested both ways in `hand.test.ts` and `edit.test.ts`).
  **The bound** (enforced in the writer, `settleUnnamedFoil` in `edit.ts`): foil copies never exceed the total. The room for the
  unnamed foil is the total less every effective printing row of either finish; an explicit `foil` above it throws `FoilOverflow`
  (the action refuses), and an absent `foil` keeps the stored count held down to the room. The reader clamps the same way
  (`least(foil_quantity, quantity)`), so a stale row never reads above the total.
  **Unmark (T6)** sets the total, `foil_quantity` and every printing row of BOTH finishes to 0 in one write, deck-tile unmark
  included (it goes through the same `hand.ts` path); a re-mark starts from nonfoil. **History:** a foil row rides `token_rows`
  with `finish: "foil"` (the unnamed foil has `tokenPrintingId: null`), so a revert restores the split; the copies up/down sums count
  total rows only (`finish` absent). The deck tile's film still reads `soleFoilFinish` (a mixed holding draws none).
  **Printing chip:** a token line for held copies in Edit copies carries the card's printing chip (`add-line.tsx`), so a copy
  recorded with no printing or the wrong one is re-picked there. The total stays, and so does a foil mark where the new printing
  comes in foil. An Add cards token line, scanned or searched, draws no chip.
  **UI (PR B):** Edit copies splits a token's lines by finish as it does a card's; the "No printing recorded" line offers foil too
  (`syntheticPrinting` in `edit-lines.ts`), and its foil copies are the unnamed foil. Card details reads the unnamed foil as
  `BrowseCard.unnamedFoil` (`loadTokenDetail`, held to the room), which the receipt's tally (`foilTallyOfHeld`) counts and no
  film draws, so details says what the Collection row says. The Collection token tile draws the film by the Collection rule
  (part-foil ruling R6): any held foil copy of the drawn printing (`heldFoilFinish` in `loadTokenListCards`); foil on no
  printing draws none. A deck's Tokens box keeps the deck rule for its film (`soleFoilFinish` in `read.ts`), and its tally
  counts the unnamed foil too (`unnamed_foil` in `userTokenStateQuery`), so all three surfaces agree on the count.
  **Add cards:** a token line from the search names no printing, so it offers nonfoil and foil (`lineFinishes` in `add-lines.ts`): the
  Foil chip and its count dropdown split it as a card line splits, and `tokenPayload` sends one entry per token with the foil
  copies as `foil`. On an add, `foil` is how many of the ADDED copies are foil (the action holds it to the line's quantity), and
  `settleUnnamedFoil` adds it on top of the stored unnamed foil within the same room bound (the stored count yields where both
  do not fit). A scan or a pick adds to the token's nonfoil line, never its foil one.
  **A scanned token keeps its printing**: its line carries `tokenPrintingId`, two printings of one token are two lines, and the
  payload names those copies under `printings` (each a number ADDED, foil included; one the catalog no longer files under the token is kept with no printing), which `applyTokenLines` puts on top of what is
  held of that printing. Without it the token drew the catalog's printing (2026-12-23).

## From AGENTS.md (moved 2026-10-28)

The rule-form bullets `AGENTS.md` carried for this area until 2026-10-28, verbatim. Where they and the text above differ in wording, both are current.

- **The printings ingest also builds the token catalog** (`tokens`, `token_printings`, `card_tokens`; rules in `src/lib/tokens/catalog.ts`, transaction in `publish.ts`). Tokens and printings are UPSERTED and never deleted; `card_tokens` is an exact replace. The run REFUSES under `TOKEN_FLOORS` (non-zero exit, previous rows standing) and SKIPS cleanly when the tables do not exist yet.
- **`pnpm db:seed:prices` also prices tokens** (`token_printing_prices`) in the SAME transaction as card prices, skipping cleanly before the token tables exist. A token's link line uses Mana Pool's own product name, set and number (`tokenManapoolLine`). Against a populated token catalog, under `TOKEN_PRICE_FLOOR` (1,400) priced token printings, or under `TOKEN_IDENTITY_SHARE` (90%) carrying product identity, it writes card prices, NO token prices, and exits non-zero.
- **Token ownership is recorded by the upload, in its own transaction** (`token_ownership`, `token_reads`, `token_printing_holdings`, `deck_token_printings`). Three states, never two: owned (a row), not owned (no row and a `token_reads` row), not known (neither). Only a confirmed upload writes the marker; a hand mark never does. `writeUploadTokens` runs inside `replaceCollection` and `applyCollectionChange`, so a failing token write rolls the confirm back. A deck's token printing follows the chain: the deck's pick while held, else the most-held printing with art, else the catalog's art; `writeDeckTokenPrintingIn` is the ONE writer and refuses a printing not of that token or not held.
- **A deck's tokens are read by `loadDeckTokens` and written by two actions**. A held token is never drawn as joined, and every write that makes a token held deletes ALL the player's joins for it in the same transaction. The actions revalidate the deck page (never the cart by path, which would clear it for every reader), never Home or `/decks`; `summarisePrices`, `shoppingCount`, status and roll-up stay the cards' alone.
