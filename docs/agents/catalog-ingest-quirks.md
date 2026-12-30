# Catalog ingest quirks (background)

The full text moved out of `AGENTS.md`, verbatim. `AGENTS.md` keeps each section's rules; this file keeps the history, measurements and derivations behind them.

- **`job=printings` alone is the sharp tool, and its blast radius is every set.** The ingest
  refuses to publish denominators from a run that skipped orphans, and skipping the oracle
  refresh is what produces orphans — so the two together used to blank `base_set_size` for
  the whole database and leave every set reading `not indexed yet` until a clean run, behind
  a green job. Since #704 the publish clears and fills in one transaction, so a refused run
  leaves the previous denominators standing and EXITS NON-ZERO instead. Dispatch `job=all`
  unless you have a reason not to; the run takes about a minute either way.

- **A `reversible_card` printing is ingested from its FACES**, since 2026-09-21. Scryfall gives
  that layout no top-level `oracle_id`, no `image_uris` and no `flavor_name` — all three sit on
  the faces — so the obvious read produces an FK orphan, and the ingest used to drop the whole
  layout. What that cost is a printing a player OWNS and the catalog denies: the art then
  resolves to the set's representative printing, which is a different collector number with a
  different picture, silently. All 82 that exist carry the SAME oracle id on both faces (one
  card printed on both sides, not two cards sharing stock), which is what makes face 0 an
  answer rather than a guess; the skip is kept for faces that disagree, which is a different
  thing and exists nowhere today. `skippedReversible` in the ingest report is therefore a
  narrow counter now, not a constant ~82.

- **A foreign record never stands beside an English one with the same card, set and number** (Hugh, 2026-12-21,
  `src/lib/scryfall/one-language.ts`). `default_cards` is described as language-deduped, but the
  refresh of 2026-11-12 brought 80 Japan Showcase numbers (`fra`, `dft`, `ecl`, `eoe`, `fdn`,
  `tmt`) in Japanese beside their English record, and set pages drew each number twice. By 2026-12-21
  the bulk had dropped the Japanese records again, and an ingest that only upserts kept them. So the
  ingest skips a foreign record whose number also came in English, and deletes a stored one, whether the
  bulk still holds it or not. `printings` has no language column, so for a row the bulk dropped the
  ingest asks Scryfall (`/cards/collection`, only when such a row exists) and deletes it only if the
  answer is not English: an English record reissued under a new id stays, since precons and
  `price_history` name the old one. It first moves what names it (holding, trade card, wishlist line,
  profile face, lore piece) to the English one. A number that exists in one foreign language only
  (`sta/65`) is kept. The run's summary counts what went, and names the sets of those the bulk dropped.
  An id uploaded after its row is gone reads like any other foreign printing's: the card still matches
  by name, without that printing's picture or price. NEVER replace this with a `lang = 'en'` filter.

- `pnpm fetch:mana` downloads Scryfall's mana symbols into `public/mana/` and rewrites the
  manifest the renderer checks before reaching for one. The five WUBRG files the color filter
  draws came from the same place; this is that set extended to the 59 symbols a mana cost can
  contain, filtered on Scryfall's own `appears_in_mana_costs` so energy and loyalty never land
  here, plus tap and untap (`RULES_SYMBOLS`), which rules text draws: 61 in all. The manifest exists because that list GROWS: a set with a new symbol arrives in the
  daily catalog refresh while these files move only when someone runs this, so the large pip
  falls back to a lettered disc for a symbol it has no art for rather than drawing a 26px hole.
  The script asserts per symbol that its slug equals Scryfall's own filename, which is the one
  way a rename would otherwise ship as a silent 404.

- `pnpm build:mana-sprite` rebuilds `public/mana/sprite-<count>.svg`, the ONE file every pip draws from,
  preloaded in the head of every document by the root layout (Hugh, 2026-09-28: pips popped in,
  because a symbol drawn as a CSS background is fetched only when its pip paints). It is a CLASSIC
  sprite: every symbol in its own 100-unit square cell of one row, 10 apart, and a pip picks its
  cell with `background-size` and `background-position` in percentages (`manaSpriteBackground`),
  which hold at any box size. NOT SVG `<view>` fragments, which was the first build: a fragment
  changes what the image shows but not its intrinsic size, so `contain` drew the whole sheet into
  every pip as a thin strip, in Chromium and WebKit alike, with markup identical to a working build.
  The name carries the cell count because a pip's window is worked out from the build's symbol list: a
  tab open on an older version keeps the older sheet, so commit the new file and leave the old ones.
  `fetch:mana` runs it after writing the files; run it by hand after editing one.
  `mana-sprite.test.ts` fails when the committed sprite is not the build of the committed files, or
  holds a cell for anything but the manifest's slugs; the build and the reader share one sorted order.

## Rulings

Each card's rulings in Wizards' own words, for card details (the Rules feature; Hugh, 2026-12-29).

- **Source.** Scryfall's `rulings` bulk (about 5.5 MB compressed). Entries whose `source` is not `wotc` are Scryfall's own notes and are left out, because the app credits these to Wizards.
- **Table** (`src/lib/scryfall/rulings.ts`). `card_rulings`, one row per card, the whole list as jsonb, newest day first. A card with none has no row, so a reader may only say "none published" while the table holds rows; an empty table means not loaded yet.
- **Running it.** `pnpm db:seed:rulings`, run by the `Rulings` workflow daily at 10:10 UTC on both databases, apart from `Catalog refresh`. Only changed cards are written; cards the file no longer lists are removed. It refuses, writing nothing, when an entry's shape has moved, when the file names under 5,000 cards, or when it names under 80% of the cards saved. A database without the migration is skipped with a message.

## From AGENTS.md (moved 2026-10-28)

The rule-form bullets `AGENTS.md` carried for this area until 2026-10-28, verbatim. Where they and the text above differ in wording, both are current.

- **`job=printings` alone is the sharp tool; its blast radius is every set.** A refused run leaves the previous denominators standing and EXITS NON-ZERO (since #704). Dispatch `job=all` unless you have a reason not to.
- **A `reversible_card` printing is ingested from its FACES** (face 0 supplies `oracle_id`, `image_uris`, `flavor_name`). A layout whose faces disagree on the oracle id is skipped; `skippedReversible` is a narrow counter, not a constant.
- `pnpm fetch:mana` downloads Scryfall's mana symbols into `public/mana/` and rewrites the manifest the renderer checks (a symbol with no art falls back to a lettered disc). `pnpm build:mana-sprite` rebuilds `public/mana/sprite-<count>.svg`, the ONE file every pip draws from (a classic sprite of 100-unit cells, not `<view>` fragments); `fetch:mana` runs it, and `mana-sprite.test.ts` fails when it is stale.
