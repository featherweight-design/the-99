import { sql } from "drizzle-orm";
import {
  pgTable, text, integer, real, timestamp, jsonb, boolean, primaryKey, uuid, index, check, date,
  unique, foreignKey, uniqueIndex, bigint, bigserial, smallint, customType, type AnyPgColumn,
} from "drizzle-orm/pg-core";

import { FINISHES } from "../lib/collection/key";
import type { Job } from "../lib/labels/types";
import type { CollectedLine } from "../lib/wishlist/collected";
import type { EdhrecTag } from "../lib/edhrec/parse";
import type { CommanderEngine } from "../lib/recs/engine";
import type { DeckProfile } from "../lib/profile/types";
import type { CheckedSynopsis, FirstDraftFaults } from "../lib/synopsis/types";
import type { ToolCountSummary } from "../lib/tuning/history";
import type { ValidationReport } from "../lib/tuning/validate";
import type { CutCite } from "../lib/tuning/cuts-schema";
import type { FitsDropReason } from "../lib/swaps/fits-read";
import type { IncludedCut, StoredFitsPick } from "../lib/swaps/fits-read-state";
import type { StoredPair, UpgradeDrop } from "../lib/precons/upgrade/validate";
import type { DraftApplied, DraftCard, StartRow } from "../lib/guided/draft";
import type { StageFacts } from "../lib/guided/stages";
import type { GuidedFacts, ReadyTheme } from "../lib/guided/ready-v2";
import type { CommanderRead } from "../lib/guided/v2/commander-read";
import { withPendingDrops } from "../lib/flags/pending-drop";
import { ALL_FEATURES, SWITCH_NAMES } from "../lib/flags/registry";
import { ANNOUNCEMENT_KINDS, PUSH_OUTBOX_ALL_KINDS, STORED_KINDS } from "../lib/feed/kinds";
import { STRATEGY_KINDS, STRATEGY_ROLES, type RunStrategy, type StrategyCard } from "../lib/commander-strategies/types";

/**
 * Scryfall's set catalog (api.scryfall.com/sets). Sourced from /sets rather than derived
 * from the card bulk because only /sets carries release dates and set types, which is what
 * lets the collection filter sort chronologically instead of alphabetically.
 */
export const sets = pgTable("sets", {
  code: text("code").primaryKey(),          // lowercase, e.g. "ecl"
  name: text("name").notNull(),             // "Lorwyn Eclipsed"
  setType: text("set_type").notNull(),      // expansion | commander | token | promo | …
  releasedAt: date("released_at"),          // nullable — undated/unreleased sets exist
  cardCount: integer("card_count").notNull().default(0),
  /**
   * Count of this set's base-run printings — the denominator every completion figure
   * divides by. Written by a post-load pass over `printings`, never by the sets ingest,
   * because it is a fact about printings. NULL means "not indexed yet".
   */
  baseSetSize: integer("base_set_size"),
  digital: boolean("digital").notNull().default(false),
  iconSvgUri: text("icon_svg_uri"),
  /**
   * Scryfall's own `parent_set_code`, lowercase — present on a subset (a bonus sheet, a
   * promo insert tied to one release) and null on a standalone product. No foreign key: the
   * sets ingest upserts in one batch with no ordering guarantee between a subset and its
   * parent, and Postgres would refuse a row that named a parent not yet written.
   */
  parentSetCode: text("parent_set_code"),
});

export const cards = pgTable("cards", {
  oracleId: uuid("oracle_id").primaryKey(),
  scryfallId: uuid("scryfall_id").notNull(),
  name: text("name").notNull(),
  manaCost: text("mana_cost"),
  cmc: real("cmc").notNull().default(0),
  colorIdentity: text("color_identity").array().notNull(),
  typeLine: text("type_line").notNull(),
  oracleText: text("oracle_text"),
  keywords: text("keywords").array().notNull(),
  commanderLegal: boolean("commander_legal").notNull(),
  /**
   * A previewed card whose set is not out yet. Scryfall reads every such card `not_legal` in Commander until its
   * street date, so `commander_legal` alone drew an announced precon's new commander with the red "!" as if it were
   * banned. `isNotLegal` skips a card marked here; `commander_legal` stays false, so nothing suggests or builds with
   * a card nobody can own yet. Written by the card ingest (`toCardRow`), cleared by the first ingest after release.
   */
  unreleased: boolean("unreleased").notNull().default(false),
  imageUri: text("image_uri"),
  // The frame-free 626×457 crop. `imageUri` carries Magic's own printed name and
  // type line, which collide with our labels wherever art sits behind text.
  artCropUri: text("art_crop_uri"),
  rarity: text("rarity").notNull(),
  /**
   * Scryfall's own layout word — `normal`, `transform`, `modal_dfc`, `split`,
   * `adventure`. Stored because it is the only reliable answer to "does this
   * card have a back": the `//` in a name, in a type line or in the joined
   * oracle text is shared with split and adventure cards, which have nothing
   * to turn over. Defaults to `normal`, so a row written before the re-seed
   * under-claims — a missing mark, never a mark promising a flip the modal
   * cannot deliver.
   */
  layout: text("layout").notNull().default("normal"),
  /** The second face's art. Null for every layout with one face or one image. */
  backImageUri: text("back_image_uri"),
  /**
   * WotC's Game Changers list, as Scryfall's own boolean on the card object.
   *
   * A column rather than a transcribed list, and that is the whole point: the list is
   * maintained by WotC, republished by Scryfall, and refreshed here by the weekly catalog
   * job, so it maintains itself. A copy checked into this repository would go stale
   * silently, and the failure mode is a deck slotted into a bracket it has outgrown.
   *
   * Defaults false, so a row written before the re-seed UNDER-claims — it loses a mark
   * rather than inventing one. Same reasoning as `layout` above.
   */
  gameChanger: boolean("game_changer").notNull().default(false),
  /**
   * Scryfall's `edhrec_rank`: the card's rank by how many EDHREC decks play it, 1 the most played. Null for a card
   * EDHREC has not ranked (every card of a set not out yet). Read by a set release's release-day order (readiness C11).
   */
  edhrecRank: integer("edhrec_rank"),
  /**
   * WotC's category for a Game Changer, as Scryfall republishes it (`game_changer_category`):
   * `fastmana`, `combo`, `disruption`, `advantage` or `tutor`. Null on every other card. The
   * Dec 14, 2026 brackets cap `fastmana` (Permanent Fast Mana) on its own, so it is read from
   * here rather than transcribed, for the same reason as `gameChanger` above.
   */
  gameChangerCategory: text("game_changer_category"),
}, (t) => [index("cards_name_idx").on(t.name)]);

/**
 * Every printing in existence, from Scryfall's `default_cards` bulk — as opposed to `cards`,
 * which is oracle-level (one arbitrary printing per oracle_id) and therefore cannot answer
 * "which art does this collection actually own?".
 */
export const printings = pgTable("printings", {
  scryfallId: uuid("scryfall_id").primaryKey(),
  // FK kept; orphans are filtered at ingest by pre-loading the known oracle ids, so the two
  // catalog ingests need integrity without lock-stepping.
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  setCode: text("set_code").notNull(),                   // lowercase
  // TEXT, never an integer — Scryfall uses "31", "12a", "★".
  collectorNumber: text("collector_number").notNull(),
  // Stored, not constructed: Scryfall's docs forbid building image URLs.
  imageUri: text("image_uri"),
  imageUriSmall: text("image_uri_small"),
  /**
   * THIS printing's frame-free 626×457 crop — `cards.art_crop_uri` is the same crop stored
   * once per oracle id, taken from one arbitrary printing, which is what drew another
   * printing's art behind a commander the player owns in a different one.
   *
   * Null on every row written before this column existed, and Scryfall's docs forbid
   * constructing the URL, so a reader falls back to the oracle-level crop until the next
   * catalog refresh fills it — which is exactly where it stood before.
   */
  artCropUri: text("art_crop_uri"),
  /**
   * THIS printing's back face, for the layouts that have one. `cards.back_image_uri` is the
   * same art stored once per oracle id, which is why a flip on a picked printing used to
   * show a back belonging to another printing entirely — Secret Lair and the borderless
   * treatments redraw both faces.
   *
   * Null on every single-faced printing, and on a row written before this column existed:
   * the reader falls back to the oracle-level image, which is where it stood before.
   */
  backImageUri: text("back_image_uri"),
  finishes: text("finishes").array().notNull(),          // nonfoil | foil | etched
  isVariant: boolean("is_variant").notNull().default(false),
  // Computed by a post-load pass (see setRepresentativePrintings) so reads are a plain
  // `where is_representative` instead of a natural-sort DISTINCT ON on every query.
  isRepresentative: boolean("is_representative").notNull().default(false),
  // The name printed on this printing when it is not its oracle card's — Secret Lair's renames
  // (#467). Null on all but a few hundred printings, which is why its index is partial.
  flavorName: text("flavor_name"),
  /**
   * Scryfall's booster flag — the base-run boundary a set page divides by. NULLABLE on
   * purpose: a row written before the re-seed has no answer, and `false` would be a lie
   * that reads as "this is an extra". A set whose rows are all null is not indexed yet,
   * which is a state the index draws rather than a percentage it invents.
   */
  booster: boolean("booster"),
  /**
   * This printing's rarity, as opposed to `cards.rarity`, which is oracle-level and taken
   * from one arbitrary printing: Sacred Foundry is rare in `eoe` and mythic in `exp`.
   * Nullable for the same reason as `booster`.
   */
  rarity: text("rarity"),
  /**
   * Scryfall's id for the ARTWORK on this printing. Finishes and treatments of one artwork
   * (a foil, a surge foil, an etched or thick-stock copy) are separate printings with the
   * same illustration, so a picker that draws the art crop groups on this, not on
   * `scryfall_id`. Face 0's for a two-faced layout, which carries none at the top level.
   *
   * Null on every row written before this column existed, and on the few printings Scryfall
   * has not assigned one; a reader leaves a null row ungrouped, which is where it stood before.
   */
  illustrationId: uuid("illustration_id"),
  /**
   * The flavor text printed on THIS printing (Card of the week, C1). Printing-level: a reprint
   * often carries different flavor text, or none. Top level, else every face's joined by `\n//\n` the way
   * `cards.oracle_text` joins rules text (an empty part for a face with none).
   * Null when the printing has none, and on every row written before this column existed
   * until the next catalog refresh fills it.
   */
  flavorText: text("flavor_text"),
  /** The artist credited on THIS printing ("Lie Setiawan"); a two-faced one names every face's, "A // B". */
  artist: text("artist"),
  /** Scryfall's artist ids for THIS printing, for an artist search that survives a renamed credit. */
  artistIds: uuid("artist_ids").array(),
  /**
   * Scryfall's Story Spotlight flag: this card illustrates a Magic Story moment. Nullable for the
   * same reason as `booster`: an unwritten row has no answer, and false would claim one.
   */
  storySpotlight: boolean("story_spotlight"),
}, (t) => [
  index("printings_oracle_set_idx").on(t.oracleId, t.setCode),
  // Set-first, because every set-collection read filters on set_code alone and the
  // oracle-first index above cannot serve that: without this each set page, and each
  // owned-set index build, scans the whole printing catalogue.
  index("printings_set_code_idx").on(t.setCode),
  index("printings_oracle_idx").on(t.oracleId),
  // Partial, and that is the whole point of it: both readers want every row that has a flavor
  // name and none of the millions that do not. Neither can use it to find one name — the import
  // reads the set whole, and the card search's `%q%` ILIKE cannot be accelerated by a btree at
  // all — so what this buys is a few-hundred-row scan in place of a full one.
  index("printings_flavor_name_idx")
    .on(t.flavorName)
    .where(sql`${t.flavorName} is not null`),
]);

/**
 * Ledger of printings that are not cards (`NON_GAME_LAYOUTS` in `lib/cards/game-card.ts`). The
 * FK on `printings.oracle_id` means these can never live in `printings` (they have no row in
 * `cards`). Upload reads the TOKEN_LAYOUTS rows to tell "this ID is a token" from "this ID is
 * genuinely unknown" without a network call; the rest (theme fronts, planes, schemes) are kept
 * out of that read and report as unresolved.
 */
export const skippedPrintings = pgTable("skipped_printings", {
  scryfallId: uuid("scryfall_id").primaryKey(),
  layout: text("layout").notNull(),   // one of NON_GAME_LAYOUTS
  name: text("name").notNull(),
});

/**
 * The tokens Scryfall relates to cards (plan `2026-10-11-tokens-for-my-deck.md`), built by the
 * printings ingest from the `default_cards` bytes it already reads: no new fetch, no `cards` row,
 * and NOT part of the catalog fingerprint, which exists for products built once and copied. Each
 * database builds these from the same bytes, like `printings`.
 *
 * A token's identity is its own `oracle_id`, never its name: Scryfall gives distinct tokens of one
 * name their own ids (six different Goblin tokens), and Hugh's 21 decks make 80 distinct tokens
 * under 61 names. Emblems and art-series cards are layouts of their own and stay out.
 *
 * Upserted and never deleted, like `printings`: a player's ownership will reference these ids, and
 * a withdrawn token costs one stale row. `card_tokens` is the exception, an exact replace per run.
 */
export const tokens = pgTable("tokens", {
  oracleId: uuid("oracle_id").primaryKey(),
  name: text("name").notNull(),
  typeLine: text("type_line").notNull(),
  colors: text("colors").array().notNull(),
  // Text, not integer: a token's power can be `*` or `1+*`. Null for a token with none.
  power: text("power"),
  toughness: text("toughness"),
  // `token`, `double_faced_token` or `reversible_card` (a token Scryfall files under that layout).
  layout: text("layout").notNull(),
  // Where two tokens of one name, colors and stats can only be told apart (two red 1/1 Goblins).
  oracleText: text("oracle_text"),
});

/** Every non-digital printing of a token. Prices and ownership key on these ids. */
export const tokenPrintings = pgTable("token_printings", {
  scryfallId: uuid("scryfall_id").primaryKey(),
  tokenOracleId: uuid("token_oracle_id").notNull().references(() => tokens.oracleId),
  setCode: text("set_code").notNull(),                   // lowercase
  collectorNumber: text("collector_number").notNull(),   // TEXT, as on `printings`
  imageUri: text("image_uri"),
  imageUriSmall: text("image_uri_small"),
  artCropUri: text("art_crop_uri"),
  backImageUri: text("back_image_uri"),
  finishes: text("finishes").array().notNull(),
}, (t) => [
  index("token_printings_token_idx").on(t.tokenOracleId),
]);

/**
 * Mana Pool's price for each TOKEN printing, from the same singles feed and the same run as
 * `printing_prices` (plan `2026-10-11-tokens-for-my-deck.md`, PR 2). A table of its own rather than
 * a relaxed foreign key on `printing_prices`: every reader of that table assumes a card printing,
 * and the change that cannot surprise any of them is the one that touches none of them.
 *
 * Everything `printing_prices` documents holds here, unchanged: the feed omits out-of-stock
 * printings, the ingest upserts and never deletes, a row behind the newest `as_of` is a last-known
 * price and not a live one, and a null `price_cents` beside a set foil price is stocked in foil only.
 */
export const tokenPrintingPrices = pgTable("token_printing_prices", {
  scryfallId: uuid("scryfall_id").primaryKey(),
  priceCents: integer("price_cents"),
  priceCentsNm: integer("price_cents_nm"),
  priceCentsFoil: integer("price_cents_foil"),
  priceCentsEtched: integer("price_cents_etched"),
  availableQuantity: integer("available_quantity").notNull(),
  buyUrl: text("buy_url"),
  asOf: timestamp("as_of").notNull(),
  /**
   * Mana Pool's OWN name, set code and collector number for the product this row prices, as the
   * feed gives them. A token link names these, not Scryfall's: 42% of priced token printings differ
   * (a double-faced token card is `Soldier // Eldrazi`, number `1-17`, under the single token's
   * Scryfall id), and a line that does not match the product is not placed exactly.
   */
  productName: text("product_name"),
  productSet: text("product_set"),
  productNumber: text("product_number"),
}, (t) => [
  // Named by hand: the generated name (`token_printing_prices_scryfall_id_token_printings_scryfall_id_fk`)
  // is 64 bytes and Postgres keeps 63, so the constraint would be stored under a name the schema
  // does not say (`scripts/lib/constraints.test.mts`).
  foreignKey({ name: "token_prices_printing_fk", columns: [t.scryfallId], foreignColumns: [tokenPrintings.scryfallId] })
    .onDelete("cascade"),
]);

/**
 * One store's price for one printing, in the shape of `printing_prices` with a store in the key.
 * Columns are built fresh per table (drizzle builders cannot be shared between two tables).
 *
 * - A price column is null where the store has no price for that finish; never 0.
 * - A quantity column is null where the store gives no stock signal at all (TCGplayer, whose figure
 *   is Scryfall's market price, not a listing). 0 is a real "sold out at this store" (Card Kingdom
 *   lists a printing with a price and `qty_retail` 0).
 * - Card Kingdom sells each finish on its own page, so the foil and etched links are their own
 *   columns; null falls back to `buy_url` (a TCGplayer product page carries every finish but etched).
 * - `buy_url` is the store's plain page. An affiliate id, if one is ever added, goes on at the read,
 *   so it needs no schema change.
 * - `as_of` is the SOURCE's own time (Scryfall's bulk `updated_at`, Card Kingdom's `meta.created_at`),
 *   never the ingest's clock. Liveness is per store: a row is live when its `as_of` is the newest for
 *   its store, and a printing the store dropped keeps its last row behind that mark, as on
 *   `printing_prices`.
 */
function storePriceColumns() {
  return {
    store: text("store").notNull(),
    priceCents: integer("price_cents"),
    priceCentsFoil: integer("price_cents_foil"),
    priceCentsEtched: integer("price_cents_etched"),
    quantity: integer("quantity"),
    quantityFoil: integer("quantity_foil"),
    quantityEtched: integer("quantity_etched"),
    buyUrl: text("buy_url"),
    buyUrlFoil: text("buy_url_foil"),
    buyUrlEtched: text("buy_url_etched"),
    asOf: timestamp("as_of").notNull(),
  };
}

/** TCGplayer's and Card Kingdom's prices for each card printing. See `storePriceColumns`. */
export const printingStorePrices = pgTable("printing_store_prices", {
  scryfallId: uuid("scryfall_id").notNull()
    .references(() => printings.scryfallId, { onDelete: "cascade" }),
  ...storePriceColumns(),
}, (t) => [
  primaryKey({ columns: [t.scryfallId, t.store] }),
  check("printing_store_prices_store_check", sql`${t.store} in ('tcgplayer', 'cardkingdom')`),
  // Liveness reads `max(as_of)` per store.
  index("printing_store_prices_store_as_of_idx").on(t.store, t.asOf),
]);

/**
 * Every card printing's price over time, one row per printing, store and day ON WHICH A FIGURE CHANGED
 * (`src/lib/stores/price-history.ts`). `printing_prices` and `printing_store_prices` hold only the newest figure, and a
 * past price can never be fetched again, so this is written from the first run on, ahead of any reader (collection
 * value over time, price trends: the Dec 2026 feature-gap plan).
 *
 * Change-only: a printing whose three figures match its previous row writes nothing that day, so the price on any
 * day is the newest row on or before it. Written inside each price run's own transaction, from the rows that run left
 * live (`as_of` at the store's newest); `day` is that `as_of`'s date, never the wall clock. A printing missing from a
 * run (sold out at Mana Pool) writes nothing: its last price stands, and absence is not a price.
 *
 * No foreign key to `printings`, deliberately: a printing leaving the catalog must never take its history with it.
 * Card printings only; tokens are left out until a reader needs them.
 */
export const priceHistory = pgTable("price_history", {
  scryfallId: uuid("scryfall_id").notNull(),
  store: text("store").notNull(),
  day: date("day", { mode: "string" }).notNull(),
  priceCents: integer("price_cents"),
  priceCentsFoil: integer("price_cents_foil"),
  priceCentsEtched: integer("price_cents_etched"),
}, (t) => [
  // Also the index the change-only write's lateral lookup walks: a printing's newest row in a store before a day.
  primaryKey({ columns: [t.scryfallId, t.store, t.day] }),
  check("price_history_store_check", sql`${t.store} in ('manapool', 'tcgplayer', 'cardkingdom')`),
  // The never-backwards guard's `max(day)` per store; the primary key leads with the printing and cannot serve it.
  index("price_history_store_day_idx").on(t.store, t.day),
]);

/**
 * A card's rulings from Wizards, newest day first (`src/lib/scryfall/rulings.ts`), made to match Scryfall's `rulings`
 * bulk daily. A card with none has no row, so "none published" is only true while the table holds rows at all. No foreign
 * key to `cards`: the two files are read at different hours, and a new card's rulings can land before it.
 */
export const cardRulings = pgTable("card_rulings", {
  oracleId: uuid("oracle_id").primaryKey(),
  rulings: jsonb("rulings").$type<{ date: string; text: string }[]>().notNull(),
});

/**
 * Mana Pool's sealed products (precons, booster boxes), as its price feed names them (`src/lib/manapool/sealed.ts`).
 * `product_id` is Mana Pool's own; its catalog is built from MTGJSON, but that the ids match is not confirmed, so
 * a precon is matched by set and name (`matchSealedDeck`), never by id. `as_of` is the feed that last listed the product.
 */
export const manapoolSealedProducts = pgTable("manapool_sealed_products", {
  productId: uuid("product_id").notNull(),
  languageId: text("language_id").notNull(),
  name: text("name").notNull(),
  setCode: text("set_code"),
  tcgplayerProductId: integer("tcgplayer_product_id"),
  url: text("url"),
  asOf: timestamp("as_of", { withTimezone: true }).notNull(),
}, (t) => [primaryKey({ columns: [t.productId, t.languageId] })]);

/**
 * Each sealed product's price at Mana Pool, one row per day it was listed (Hugh, 2026-12-28: save them ahead of price
 * drop alerts, because a past day can never be fetched again). Not change-only, unlike `price_history`: the feed is
 * small, and a missing row on a day other products have one means the feed gave no usable price for it that day.
 */
export const manapoolSealedPrices = pgTable("manapool_sealed_prices", {
  productId: uuid("product_id").notNull(),
  languageId: text("language_id").notNull(),
  day: date("day", { mode: "string" }).notNull(),
  lowPriceCents: integer("low_price_cents"),
  marketPriceCents: integer("market_price_cents"),
  availableQuantity: integer("available_quantity").notNull(),
}, (t) => [primaryKey({ columns: [t.productId, t.languageId, t.day] })]);

/**
 * What a sealed Commander deck costs at each store, one row per deck, edition, store and day (precon prices, design
 * handoff `design_handoff_the99_precon_prices`). `deck_key` is the deck's set and folded name (`deckPriceKey`), never a
 * `precons.file_name`: an announced deck has a price before it has a list, and the key stays the same after.
 *
 * Mana Pool lists only what is for sale and Card Kingdom keeps a price at `quantity` 0, so a deck is for sale while its
 * newest row is the store's newest day and its `quantity` is not 0 (null: TCGplayer gives no count). `inside_cents` is
 * what the box's own cards cost bought one by one at that store that day, null when one has no price there (basic lands
 * count as nothing) or the list is not out. `checked_at` is when the run read the store. Catalog data: no reader owns a row.
 */
export const preconPrices = pgTable("precon_prices", {
  deckKey: text("deck_key").notNull(),
  edition: text("edition").notNull(),
  store: text("store").notNull(),
  day: date("day", { mode: "string" }).notNull(),
  priceCents: integer("price_cents").notNull(),
  marketCents: integer("market_cents"),
  quantity: integer("quantity"),
  insideCents: integer("inside_cents"),
  url: text("url").notNull(),
  checkedAt: timestamp("checked_at", { withTimezone: true }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.deckKey, t.edition, t.store, t.day] }),
  index("precon_prices_store_day_idx").on(t.store, t.day),
  check("precon_prices_edition_check", sql`${t.edition} in ('regular', 'premium', 'collector')`),
  check("precon_prices_store_check", sql`${t.store} in ('manapool', 'tcgplayer', 'cardkingdom')`),
  check("precon_prices_price_check", sql`${t.priceCents} > 0`),
]);

/**
 * A reader's price alert on a sealed precon: tell me when it costs `target_cents` or less. It names no store, because it
 * follows the reader's (`user_prefs.preferred_store`). It is to go off once, and the row to go when it does or when
 * the precon joins the collection; nothing writes one until the precon pages' own PR. `deck_name` is the deck as the reader saw it, for a
 * deck with no list yet. Per-user, so it is in `PURGE_ORDER`; no cached page reads it, so it has no `user_data_touch`.
 */
export const preconAlerts = pgTable("precon_alerts", {
  userId: text("user_id").notNull(),
  deckKey: text("deck_key").notNull(),
  edition: text("edition").notNull(),
  deckName: text("deck_name").notNull(),
  targetCents: integer("target_cents").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.deckKey, t.edition] }),
  check("precon_alerts_edition_check", sql`${t.edition} in ('regular', 'premium', 'collector')`),
  check("precon_alerts_target_check", sql`${t.targetCents} between 1 and 10000000`),
]);

/**
 * Each account's collection value, one row per store and day (collection value over time, design handoff
 * `design_handoff_the99_collection_value`, Q1: Hugh 2026-12-17). Written by every price run AFTER its own transaction
 * commits (`recordCollectionValues`, `src/lib/collection/value.ts`), for the day that run's history wrote, so the
 * line reaches back past the ledger's 90 days.
 *
 * A day's figure is the copies the account held when the run wrote, each at its printing's price for its finish on
 * that day (`price_history`'s newest row on or before it). Basic lands are left out entirely; copies with no figure
 * (no printing resolves, or the store has none) count in `copies` but not in `value_cents` or `priced_copies`.
 * `price_move_cents` is what the prices alone moved since the store's previous recorded day, over the copies held now
 * (a missing figure counting 0; 0 on the store's first day), so a range's change splits into price moves and the
 * rest, cards added or removed.
 *
 * Per-user: `user_id` is in `PURGE_ORDER`. Home does not read it, so it carries no `user_data_touch` trigger.
 */
export const collectionValueDays = pgTable("collection_value_days", {
  userId: text("user_id").notNull(),
  store: text("store").notNull(),
  day: date("day", { mode: "string" }).notNull(),
  valueCents: bigint("value_cents", { mode: "number" }).notNull(),
  priceMoveCents: bigint("price_move_cents", { mode: "number" }).notNull(),
  pricedCopies: integer("priced_copies").notNull(),
  copies: integer("copies").notNull(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.store, t.day] }),
  check("collection_value_days_store_check", sql`${t.store} in ('manapool', 'tcgplayer', 'cardkingdom')`),
  // The run's delete of one store's day across every account; the primary key leads with the account.
  index("collection_value_days_store_day_idx").on(t.store, t.day),
]);

/** The same for each TOKEN printing, as `token_printing_prices` is to `printing_prices`. */
export const tokenStorePrices = pgTable("token_store_prices", {
  scryfallId: uuid("scryfall_id").notNull(),
  ...storePriceColumns(),
}, (t) => [
  primaryKey({ columns: [t.scryfallId, t.store] }),
  check("token_store_prices_store_check", sql`${t.store} in ('tcgplayer', 'cardkingdom')`),
  index("token_store_prices_store_as_of_idx").on(t.store, t.asOf),
  foreignKey({ name: "token_store_prices_printing_fk", columns: [t.scryfallId], foreignColumns: [tokenPrintings.scryfallId] })
    .onDelete("cascade"),
]);

/**
 * The tokens a player holds (plan `2026-10-11-tokens-for-my-deck.md`, PR 3). Keyed by the token's own
 * oracle id: any printing counts, and one Treasure on the shelf is owned in every deck that makes one.
 * `collection_items` cannot hold a token (its `oracle_id` is a foreign key to `cards`), so this is the
 * record, and it starts EMPTY: until a player's next upload, nothing here says they own none.
 *
 * Two sources, `upload` and `precon`: an `upload` row is what the last confirmed upload read (the next
 * upload replaces them all under Replace or adds to them under Add); a `precon` row is held by the precon entry
 * that added it. The player's own marks and counts live in the HAND layer (`token_hand_counts`), which wins over
 * this table and which no upload ever writes. `manual` stays allowed by the check constraint for rows from before
 * 0296, which the migration moved to the hand layer; the code no longer writes it.
 */
export const tokenOwnership = pgTable("token_ownership", {
  userId: text("user_id").notNull(),
  tokenOracleId: uuid("token_oracle_id").notNull().references(() => tokens.oracleId),
  quantity: integer("quantity").notNull(),
  // `precon`: marked by adding a precon to the collection, and taken back by reverting that entry.
  source: text("source", { enum: ["upload", "manual", "precon"] }).notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  /** The `collection_history` entry that marked a `precon` row; null on every other source. */
  entryId: uuid("entry_id").references((): AnyPgColumn => collectionHistory.id, { onDelete: "set null" }),
}, (t) => [
  primaryKey({ columns: [t.userId, t.tokenOracleId] }),
  check("token_ownership_quantity_positive", sql`${t.quantity} > 0`),
  check("token_ownership_source_check", sql`${t.source} in ('upload', 'manual', 'precon')`),
]);

/**
 * WHICH PRINTINGS of a token a player holds (token printings plan, TP1, 2026-10-14). Detail beside
 * `token_ownership`, which stays the token-level truth every owned / not owned / not known reader asks:
 * a row here never makes a token owned on its own, and a hand mark (`I have one`) names no printing and
 * writes none. Written in the same transactions as `token_ownership`:
 *
 *   `upload`: what the last confirmed upload read, per printing. Replace removes them all first; Add adds.
 *   `precon`: re-derived from the standing precon adds (each add keeps the printings it read on its
 *     `collection_history` entry), so an add reverted takes its printings with it.
 *
 * The two sources are kept apart, and both are real copies on the shelf: a deck's printing picker offers
 * every printing with a row here. An upload from before this table names no printing until the next one.
 */
export const tokenPrintingHoldings = pgTable("token_printing_holdings", {
  userId: text("user_id").notNull(),
  tokenPrintingId: uuid("token_printing_id").notNull(),
  source: text("source", { enum: ["upload", "precon"] }).notNull(),
  quantity: integer("quantity").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.tokenPrintingId, t.source] }),
  // Named: the generated name is 72 bytes, past Postgres's 63.
  foreignKey({ name: "token_printing_holdings_printing_fk", columns: [t.tokenPrintingId], foreignColumns: [tokenPrintings.scryfallId] }),
  check("token_printing_holdings_quantity_positive", sql`${t.quantity} > 0`),
  check("token_printing_holdings_source_check", sql`${t.source} in ('upload', 'precon')`),
]);

/**
 * The player's HAND layer over token ownership (task 8.12, Hugh 2026-12-08): what the player set by hand, which wins
 * over whatever the upload and precon layers say and which no upload, Sync or precon revert ever touches.
 * `token_ownership` stays the upload/precon truth. A token's EFFECTIVE count is this row when it exists, else the
 * ownership row; zero here is an unmark and means not owned, for a token from any source. Only `src/lib/tokens/hand.ts`
 * and `ownership.ts` read it.
 */
export const tokenHandCounts = pgTable("token_hand_counts", {
  userId: text("user_id").notNull(),
  tokenOracleId: uuid("token_oracle_id").notNull().references(() => tokens.oracleId),
  quantity: integer("quantity").notNull(),
  /**
   * Of `quantity`, the copies held foil that name no printing (token foil, 2026-12-11). The writer
   * (`applyTokenLines`) keeps it at or under the total less the printing rows; the column only bounds it below.
   */
  foilQuantity: integer("foil_quantity").notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.tokenOracleId] }),
  check("token_hand_counts_quantity_nonneg", sql`${t.quantity} >= 0`),
  check("token_hand_counts_foil_nonneg", sql`${t.foilQuantity} >= 0`),
]);

/**
 * The hand layer's per-printing counts: a printing with a row here reads this count instead of its upload and
 * precon sum (zero hides it from the picker). Same ownership rules as `token_hand_counts`.
 */
export const tokenHandPrintings = pgTable("token_hand_printings", {
  userId: text("user_id").notNull(),
  tokenPrintingId: uuid("token_printing_id").notNull(),
  /** `nonfoil` or `foil` (token foil): each finish of a printing is its own hand row, read per finish. */
  finish: text("finish").notNull().default("nonfoil"),
  quantity: integer("quantity").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.tokenPrintingId, t.finish] }),
  check("token_hand_printings_finish_known", sql`${t.finish} in ('nonfoil', 'foil')`),
  foreignKey({ name: "token_hand_printings_printing_fk", columns: [t.tokenPrintingId], foreignColumns: [tokenPrintings.scryfallId] }),
  check("token_hand_printings_quantity_nonneg", sql`${t.quantity} >= 0`),
]);

/**
 * The printing a deck shows for one of its tokens (token printings plan, TP1). One per token per deck,
 * by the printing's own id. Its ONE writer is `writeDeckTokenPrintingIn` (`src/lib/tokens/deck-printings.ts`),
 * for the deck's printing picker (TP2), which offers only printings the player holds
 * (`token_printing_holdings`), and for a precon start, which will record the box's own printing. A row names a token, not a maker: a token only the commander makes is a
 * deck's token too, so nothing here requires a `card_tokens` join. Read the way `deck_printings` is: a pick
 * the player no longer holds is ignored rather than deleted, so a Replace upload never wipes a deck's choices.
 *
 * That the printing is OF the row's token is checked by the writer and again by the reader (a pick whose
 * printing names another token is ignored), never by a pair key to `token_printings`: the token ingest
 * upserts a printing's `token_oracle_id`, and a key on it would roll back the whole catalog publish, every
 * day, the first time Scryfall re-filed a printing a deck had picked.
 */
export const deckTokenPrintings = pgTable("deck_token_printings", {
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  tokenOracleId: uuid("token_oracle_id").notNull().references(() => tokens.oracleId),
  tokenPrintingId: uuid("token_printing_id").notNull(),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.deckId, t.tokenOracleId] }),
  // Named: the generated name is 69 bytes, past Postgres's 63.
  foreignKey({ name: "deck_token_printings_printing_fk", columns: [t.tokenPrintingId], foreignColumns: [tokenPrintings.scryfallId] }),
  index("deck_token_printings_user_idx").on(t.userId),
]);

/**
 * That a player's tokens have been READ: one row per account, written in the same transaction as every
 * confirmed upload, INCLUDING one that read no token. It is what tells "not owned" from "not known": an
 * empty `token_ownership` beside a row here means the upload was read and held no tokens, and beside no
 * row it means nobody has looked. A manual mark never writes it, or one mark would turn every unmarked
 * token on the account from "not known" into "not owned".
 */
export const tokenReads = pgTable("token_reads", {
  userId: text("user_id").primaryKey(),
  uploadId: uuid("upload_id"),
  readAt: timestamp("read_at").notNull().defaultNow(),
});

/**
 * A token a player has put on ONE deck's Shopping list (plan `2026-10-11-tokens-for-my-deck.md`, PR 4).
 * Per deck, because Shopping is per deck; the token's own `oracle_id` is the identity. Holding a token
 * (an ownership row) is also drawn as not joined by the READERS, and the two writers of ownership (the hand
 * mark and an upload that reads the token) delete the player's joins for it in the same transaction, so
 * owned means off every deck's list and an unmark restores none. `user_id` is carried so no
 * read needs a join to `decks` to scope by player.
 */
export const deckTokenJoins = pgTable("deck_token_joins", {
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  tokenOracleId: uuid("token_oracle_id").notNull().references(() => tokens.oracleId),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.deckId, t.tokenOracleId] }),
  index("deck_token_joins_user_idx").on(t.userId),
]);

/** Which card makes which token: `all_parts` entries with `component: "token"`, nothing else. */
export const cardTokens = pgTable("card_tokens", {
  cardOracleId: uuid("card_oracle_id").notNull().references(() => cards.oracleId, { onDelete: "cascade" }),
  tokenOracleId: uuid("token_oracle_id").notNull().references(() => tokens.oracleId),
}, (t) => [
  primaryKey({ columns: [t.cardOracleId, t.tokenOracleId] }),
  // The primary key serves "which tokens does this card make"; a deck's tokens read the other way.
  index("card_tokens_token_idx").on(t.tokenOracleId),
]);

/**
 * ManaPool's price for each printing. Refreshed weekly by its own workflow —
 * price is the one field that genuinely moves, and tying it to the monthly
 * catalog cadence would make the number wrong more often than right.
 *
 * A printing absent from this table has never been stocked at ManaPool in any
 * run so far; the feed omits out-of-stock cards rather than listing them at
 * zero. **Presence is not the same as being stocked now.** The ingest upserts
 * and never deletes, so a printing that sells out keeps its last row with a
 * frozen `as_of` — deleting it would blank the price for the length of every
 * load and lose the last known figure. A reader that needs "stocked now" must
 * compare the row's `as_of` to the newest `as_of` in the table; a row behind
 * that mark is a last-known price, not a live one.
 *
 * A row with a null `price_cents` but a set `price_cents_foil` is stocked in
 * foil only. None of these are "free" or "unknown" — they are distinct states,
 * and rendering them as one another is the mistake this comment exists to stop.
 */
export const printingPrices = pgTable("printing_prices", {
  scryfallId: uuid("scryfall_id").primaryKey()
    .references(() => printings.scryfallId, { onDelete: "cascade" }),
  // Cheapest non-foil listing. Null means the only stock is foil or etched —
  // 13,738 of 102,587 feed rows on 2026-08-29. Never defaulted to 0: a zero
  // would render a real price of nothing.
  priceCents: integer("price_cents"),
  priceCentsNm: integer("price_cents_nm"),
  priceCentsFoil: integer("price_cents_foil"),
  priceCentsEtched: integer("price_cents_etched"),
  // NOT NULL with no DEFAULT. The feed sets this on every row and never sends
  // null or zero, so a default could only ever fire for a row the feed did not
  // describe — and would be indistinguishable from real out-of-stock data.
  availableQuantity: integer("available_quantity").notNull(),
  buyUrl: text("buy_url"),
  // From the payload's meta.as_of, not ingest wall-clock. Recording when
  // ManaPool computed the price is what makes a staleness claim truthful.
  asOf: timestamp("as_of").notNull(),
});

/**
 * A holding is a *printing*, not an oracle card: `(user, oracle, set, collector number, finish)`.
 *
 * `scryfall_id` is nullable because only ManaBox exports carry one — Moxfield, Archidekt,
 * Deckbox and bare "Name,Qty" lists do not, and `collector_number NOT NULL DEFAULT ''` keeps
 * those imports behaving exactly as they did under the old key.
 *
 * `finish` is text rather than the old `foil boolean` so it matches Scryfall's `finishes`
 * vocabulary exactly (nonfoil | foil | etched) and never needs translating; 285 Scryfall
 * printings carry all three finishes under one collector number, which a boolean would merge.
 *
 * The aggregation key in src/lib/collection/key.ts MUST equal this primary key — confirm is a
 * delete-then-plain-insert with no ON CONFLICT, so a mismatch raises 23505 instead of merging.
 */
export const collectionItems = pgTable("collection_items", {
  userId: text("user_id").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  quantity: integer("quantity").notNull(),
  setCode: text("set_code").notNull(),                              // lowercase, as Scryfall emits
  // The exact printing owned, when the export tells us. Null when it does not, or when rows
  // that share the rest of the key disagree (same rule as `condition`).
  scryfallId: uuid("scryfall_id"),
  collectorNumber: text("collector_number").notNull().default(""),  // TEXT — "31", "12a", "★"
  finish: text("finish", { enum: FINISHES }).notNull().default("nonfoil"),
  condition: text("condition"),
  /**
   * When this HOLDING (the key above) reached the collection: kept through quantity changes, a new date
   * after a removal and a re-add, put back by a revert. Null on a row nothing could date (the backfill
   * found no upload and no ledger entry holding it), which sorts last and reads as unknown.
   */
  addedAt: timestamp("added_at"),
  /**
   * Whether `added_at` is a real arrival. False for the first file that filled an empty collection, whose
   * holdings all share that day: "in your collection since", not "added on". The Date added sort ties
   * inexact dates and falls to name, so it never orders holdings a file brought in one batch.
   */
  addedExact: boolean("added_exact").notNull().default(false),
}, (t) => [
  primaryKey({ columns: [t.userId, t.oracleId, t.setCode, t.collectorNumber, t.finish] }),
  // The column's enum option only narrows the TypeScript type; a text column with a closed
  // vocabulary drifts without a database-level constraint.
  check("collection_items_finish_check", sql`${t.finish} in ('nonfoil', 'foil', 'etched')`),
]);

/**
 * One collection row's state on one side of a ledger entry: what `collection_items` held for
 * that key, or `null` when the row did not exist.
 */
export type HistoryRowState = {
  quantity: number;
  scryfallId: string | null;
  condition: string | null;
  /**
   * The row's `added_at` (ISO) and whether it was exact, recorded on the BEFORE side of an entry so a revert
   * of a removal puts the date back. Not compared: two states differing only here are the same state. Absent
   * on every entry from before the column.
   */
  addedAt?: string | null;
  addedExact?: boolean;
};

/**
 * One row a ledger entry changed. `name` is the card's name AT WRITE TIME, so an entry still
 * names its card after the catalog drops it (a revert of that card then fails by name).
 */
export type HistoryRow = {
  oracleId: string;
  setCode: string;
  collectorNumber: string;
  finish: string;
  name: string;
  before: HistoryRowState | null;
  after: HistoryRowState | null;
  /**
   * Where an added copy went, on the card a purchase's pick reserved, and only when the press WROTE
   * that reservation: `deckId` is the deck it went to, `displaced` the other deck's reservation the
   * move deleted, as it stood. A retry reads it to answer as the first request did, and the undo
   * reads it to know what it may put back. Absent on every other row and entry.
   */
  placed?: { deckId: string; createdAt?: string; displaced?: { deckId: string; copies: number; createdAt: string } };
  /**
   * The decks that took or read the copies this row brought, as they stood WHEN THEY ARRIVED (History
   * deck line): never rewritten by a later move. `soft` is a brew's read rather than a held copy. Only on
   * a row whose count rose, once per card, and only while Where-a-copy-goes was on; absent on every other
   * row and on every entry written before it existed. Unlike `placed`, nothing reads it to undo anything.
   */
  wentTo?: { soft?: true; decks: { deckId: string; copies: number }[] };
  /**
   * A finish or set correction is written as two rows, the old holding going to zero and the new key arriving,
   * and these two markers tie them together so History draws ONE line and counts the copies once. `moved` sits
   * on the row the copies landed on: `from` is the holding they left and `quantity` the count it held. `movedOut`
   * sits on the row they left. Neither is read to undo anything (a revert inverts each row by its own key), and
   * both are absent on every other row and on every entry written before they existed.
   */
  moved?: { from: { setCode: string; collectorNumber: string; finish: string }; quantity: number };
  movedOut?: true;
};

/**
 * The collection ledger (collection foundation, sub-project 1; plan
 * `2026-10-09-collection-write-path.md`). One entry per collection write made through
 * `applyCollectionChange`, holding the before and after of every row it changed.
 *
 * `id` is the CALLER's idempotency id, minted once per action and reused on retry, so a second
 * submit of the same action finds its own committed entry instead of applying again. `seq` is
 * the collection half of the score generation (`recs/store.ts`); it only ever grows, because
 * retention PRUNES an entry's `rows` and never deletes the entry.
 *
 * It carries the `user_data_touch` trigger (migration 0083): Home's score compute reads the
 * generation off it, and `check:list-cache` requires every per-user table Home reads to move the
 * reader's stamp.
 */
export const collectionHistory = pgTable("collection_history", {
  id: uuid("id").primaryKey(),
  seq: bigserial("seq", { mode: "number" }).notNull().unique(),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  kind: text("kind", { enum: ["upload_replace", "upload_add", "upload_sync", "add", "edit", "revert", "trade"] }).notNull(),
  // 'csv_uploads:<id>' | 'shopping:<deck id>' | 'trade:<trade id>' | null
  source: text("source"),
  // Null while the entry is being written inside its own transaction, and once pruned.
  rows: jsonb("rows").$type<HistoryRow[]>(),
  // A precon add's tokens as it read them, kept past pruning: token ownership is derived from the
  // adds that still stand, and must not move when a later ingest changes the precon's token list.
  // Each token the add read, and (since token printings TP1) the printings it read them at; an entry
  // from before that carries no `printings`, and its tokens name no printing.
  preconTokens: jsonb("precon_tokens").$type<{ tokenOracleId: string; quantity: number; printings?: { tokenPrintingId: string; quantity: number }[] }[]>(),
  // A token edit's before and after, HAND-layer values only (null: no hand row); a revert restores them. Written by the edit path (task 8.12 PR 3); the column ships with the tables so one migration covers both.
  tokenRows: jsonb("token_rows").$type<{ tokenOracleId: string; tokenPrintingId: string | null; finish?: "foil"; before: number | null; after: number | null }[]>(),
  // The wishlist lines this write collected (`sweepCollectedIn`), so its revert can put them back (`restoreCollectedIn`).
  // Null when it collected none, and once pruned.
  collected: jsonb("collected").$type<CollectedLine[]>(),
  prunedAt: timestamp("pruned_at"),
  raised: integer("raised").notNull(),
  lowered: integer("lowered").notNull(),
  revertsId: uuid("reverts_id").unique().references((): AnyPgColumn => collectionHistory.id),
  revertedBy: uuid("reverted_by").references((): AnyPgColumn => collectionHistory.id),
}, (t) => [
  index("collection_history_user_created_idx").on(t.userId, t.createdAt.desc()),
  check(
    "collection_history_kind_check",
    sql`${t.kind} in ('upload_replace', 'upload_add', 'upload_sync', 'add', 'edit', 'revert', 'trade')`,
  ),
]);

/**
 * Which printing of a card the user chose to represent it (#105). One row per card per user,
 * so re-picking is an upsert on the primary key and (set_code, collector_number) is the value.
 *
 * Keyed on (set_code, collector_number) rather than scryfall_id because bare `Name,Qty` exports
 * carry no Scryfall ID at all, and collector number is the granularity the picker offers.
 *
 * There is deliberately NO foreign key to collection_items. replaceCollection deletes and
 * re-inserts every holding on each upload, so a FK — cascading or not — would wipe every pick
 * on every re-import. A pick whose printing is no longer owned lies dormant instead, and
 * re-acquiring the card reactivates it.
 */
export const cardArtPreferences = pgTable("card_art_preferences", {
  userId: text("user_id").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  setCode: text("set_code").notNull(),                              // lowercase, as stored everywhere
  collectorNumber: text("collector_number").notNull().default(""),  // TEXT — "31", "12a", "★", ""
}, (t) => [primaryKey({ columns: [t.userId, t.oracleId] })]);

/**
 * A shelf the player files decks on. One deck lives in exactly one folder, or
 * in none — chosen deliberately over tags, which answer a different question
 * (what is this deck like) than the one being asked here (where do I keep it).
 * One folder per deck is why this is a column on `decks` and not a join table:
 * a join table would make "two folders" representable, and then something
 * would have to decide which one a deck belongs to at read time.
 *
 * Scoped to `user_id` like every other player-owned table, and named uniquely
 * within that scope — two shelves called "Commander night" are not a state
 * worth being able to reach, and the constraint is in the database rather than
 * in a check the create path could forget.
 */
export const deckFolders = pgTable("deck_folders", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  // This unique index is also the read index: its leading `user_id` serves the
  // per-player filter and the name ordering `listFolders` asks for, so a second
  // index on `user_id` alone would cost writes and storage and buy nothing.
  unique("deck_folders_user_name_key").on(t.userId, t.name),
]);

export const decks = pgTable("decks", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  commanderOracleId: uuid("commander_oracle_id").notNull().references(() => cards.oracleId),
  // The pair's order is the column order: `commander_oracle_id` is always the
  // primary. A position field would be a second source of truth for a fact
  // two columns already carry.
  partnerOracleId: uuid("partner_oracle_id").references(() => cards.oracleId),
  notes: text("notes"),
  /**
   * The shelf this deck is filed on, or null for unfiled. NULLABLE because
   * every deck that exists today is unfiled and must stay valid — a required
   * folder would need a fabricated one to migrate into.
   *
   * `set null`, NOT cascade: deleting a shelf must never delete the decks on
   * it. They return to unfiled, which is where they started. Enforced here
   * rather than by the delete query, so no future caller can delete a folder
   * by another route and take its decks with it.
   */
  folderId: uuid("folder_id").references(() => deckFolders.id, { onDelete: "set null" }),
  /**
   * The player's own place for this deck in the Custom order, ascending. NULLABLE and never
   * backfilled: a deck nobody has arranged (every deck that exists, and every new one) is null
   * and sorts ABOVE every numbered one, newest first, so a new deck lands at the top with no
   * write. `reorderDecks` writes 0..n-1 for the whole set in one transaction.
   */
  sortPosition: integer("sort_position"),
  /**
   * The bracket the PLAYER declared for this deck, 1-5.
   *
   * NEVER INFERRED AND NEVER DEFAULTED. `slotDeck` computes which brackets a deck is
   * permitted and reports a declaration outside that range as DRIFT — a finding of its own —
   * rather than correcting it. Writing a computed value here would collapse the two into one
   * and make the drift unreportable, because there would be nothing left to disagree with.
   *
   * Null is the honest state for every deck that exists today, and stays the state until a
   * player says otherwise. No surface writes it yet.
   */
  declaredBracket: integer("declared_bracket"),
  /**
   * The strategy the player picked as the deck's focus in Tuning, or two joined with `|` (`src/lib/strategy/focus-pick.ts`):
   * each a label theme, a type-line axis or `typal:<Type>`. Null is no focus, which "Keep it balanced" writes back. Checked against the
   * vocabulary by the one action that writes it, and read through `parseFocus`, so a key retired later reads as
   * no focus rather than failing. Copied to the version at commit, as the bracket declaration is.
   */
  strategyFocus: text("strategy_focus"),
  /**
   * The not-legal cards the player last saw in the deck notices, sorted (readiness F11). Legality
   * is derived live from the deck's cards and has no log sequence to be read against when a card
   * came in by import, so its read state is the SET: a notice is unread while the deck's current
   * offending cards differ from this one. Null until the notices are first opened.
   */
  noticesLegalSeen: uuid("notices_legal_seen").array(),
  /**
   * What the player says this deck is for, in their words (H35) — read by Suggested changes and
   * the deck overview, quoted verbatim, never paraphrased. Null until stated. Up to 240 code
   * points (was 120, widened for H35).
   */
  intent: text("intent"),
  /**
   * The player's note on how the deck wins ("How does this deck win?", "Did we miss something?"), in their words, card tags
   * stored as names. Read by Suggested changes, Proposed cuts and the Overview in place of `intent` while it is set
   * (`src/lib/how-deck-wins/words.ts`). Null until answered, "" once cleared. Up to 800 code points.
   */
  winNote: text("win_note"),
  /**
   * DEAD WEIGHT since H35 (ruling 3): a fill no longer seeds a line, and nothing writes true
   * here any more. Kept for now rather than dropped — the column's future is engineering's call
   * — but every seeded row was migrated to null when this stopped.
   */
  intentSeeded: boolean("intent_seeded").notNull().default(false),
  /**
   * The Shopping view's per-card limit, in cents (swap tools, ruling 4): a Shopping row whose card
   * costs more is marked, and its cheaper stand-ins are a press away. Remembered per deck. Null is
   * the $10 default, never "off": the limit always applies. Whole dollars of at least 1, which is
   * what the field accepts.
   */
  shoppingLimitCents: integer("shopping_limit_cents"),
  /**
   * "Kept for this deck" (H35, PR 2): what Suggested changes' own swaps stay inside, held per
   * deck rather than per run. All three null until the player sets them — NO SEEDING, unlike
   * `shoppingLimitCents`'s $10 default, because an unset limit here means "no limit" rather than
   * a value the box still has to show. Read, folded into `tuningFingerprint`, and validated the
   * same way `answerBudgetCents` validates the fill's.
   */
  tuningCapCents: integer("tuning_cap_cents"),
  /** Lower-case set codes, or null for every set. Same shape as `SetsField`'s picker. */
  tuningSets: text("tuning_sets").array(),
  /** Only cards the player owns. Null reads as false — "Any card" — same as `answerOwnedOnly`'s
   *  own default, but nullable here because this one is never seeded at creation. */
  tuningOwnedOnly: boolean("tuning_owned_only"),
  /** With Only cards I own, also offer owned copies that sit in the player's other decks (Small items 4, item 2). Null
   *  reads as false, as `tuningOwnedOnly` does; it means nothing while `tuningOwnedOnly` is off. */
  tuningOtherDecks: boolean("tuning_other_decks"),
  /**
   * What the player asked for in Help me choose, when the deck was started from it (F1): the budget
   * cap in whole dollars as cents, the bracket, and the card to build around. Stored as data, so a
   * fill that failed at creation has them when its retry (`fillDeck`) runs: the same budget and
   * bracket gates, and the card placed first. All null for a deck started any other way.
   */
  answerBudgetCents: integer("answer_budget_cents"),
  answerBracket: integer("answer_bracket"),
  /** The deck was started from Help me choose, whatever was answered. Every gated answer can be
   *  null (no budget, no bracket, no build-around card), and a fill under "Any cards" still buys
   *  from the commander's best-played list where the plain build does not, so a retry
   *  (`fillDeck`) needs this to fill as the create would have. False for every other deck. */
  answerAsked: boolean("answer_asked").notNull().default(false),
  answerCardOracleId: uuid("answer_card_oracle_id").references(() => cards.oracleId),
  /** Help me choose's *Only cards I own* (three answers §3): the 99 is filled from the player's
   *  own cards, at the create and again by a retry. False for every other deck. */
  answerOwnedOnly: boolean("answer_owned_only").notNull().default(false),
  /** Help me choose's *Hit bracket N* (bracket reach PR 3b): the player chose to buy the cards that
   *  reach the bracket asked for, so the create and its retry place them. A filled create writes it
   *  true only when its own reach came back short with a set to buy; the empty-deck fallback keeps the
   *  validated ask, so the retry can honor it, and the retry rewrites it from its own reach. False for
   *  every other deck. */
  answerBracketBuys: boolean("answer_bracket_buys").notNull().default(false),
  /** The budget `answer_budget_cents` holds was RAISED to pay for *Hit bracket N*'s set (G1), so the
   *  fill buys nothing besides it, at the create and again by a retry. False for every other deck. */
  answerBudgetRaised: boolean("answer_budget_raised").notNull().default(false),
  /** The sets Help me choose asked for (the picked ones, or named in the words), as lowercase codes: owned cards printed
   *  in them lead the fill, at the create and again by a retry. Empty for a deck asking none and for every other deck. */
  answerSets: text("answer_sets").array().notNull().default(sql`'{}'::text[]`),
  /** The themes Help me choose asked for, as the tag labels the player picked: the fill builds from the
   *  commander's stored EDHREC theme pages for them (engine plan A4b), at the create and again by every
   *  retry, so a deck refills the way it was built. Empty for a deck asking none and for every other deck. */
  answerThemes: text("answer_themes").array().notNull().default(sql`'{}'::text[]`),
  /** How `answer_themes` were joined: `all` (one build of every theme) or `any` (the best of them). */
  answerThemeJoin: text("answer_theme_join", { enum: ["all", "any"] }).notNull().default("all"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  /**
   * When this deck's contents last changed — a card added or removed, basics
   * set, a fill or a sweep run, a rename, a commander swapped. Home's resume
   * block sorts on it, and the row's stamp names it: `edited 2h ago`.
   *
   * NOT NULL with a default, so no reader branches on null and no backfill can
   * be forgotten, and the migration seeds it from `created_at` rather than
   * `now()` — stamping every existing deck with the deploy instant would order
   * the whole list by an event that never happened.
   *
   * Three things deliberately do not write it. A commit has its own column
   * (`deck_versions.committed_at`) and a game has its own row, so touching here
   * would fold both into "edited" and the other two verbs would never print.
   * Filing a deck on a shelf is not work on the deck. And an open is not
   * recorded at all — a sort keyed on glances fills the block with whatever was
   * looked at rather than what was done.
   */
  lastEditedAt: timestamp("last_edited_at").notNull().defaultNow(),
  // True once a fill has run against this deck — including a fill that found
  // nothing to add, because a collection thin enough to plan zero rows still
  // answers the question this column exists to answer. Never reset when the deck empties:
  // the empty-deck copy branches on "was this ever filled", not "is it filled".
  filled: boolean("filled").notNull().default(false),
  // The precon (`precons.file_name`) a deck was started from, by "Start a deck from this". A link
  // the deck keeps, not a key: no foreign key, because the precon ingest replaces its tables whole,
  // and a precon a later feed drops must not take the deck's record of where it began with it.
  builtFromPrecon: text("built_from_precon"),
  /** The Upgrade this precon run this deck was started with (v0 is the box, v1 its swaps); null for any other deck. Set null when the run row goes. */
  builtFromUpgradeId: uuid("built_from_upgrade_id").references((): AnyPgColumn => preconUpgrades.id, { onDelete: "set null" }),
  /**
   * What the deck page's Upgrade precon Apply took, so its one Undo can put all of it back (`deck-apply.ts`): the list and
   * helm before, the list and helm it left, and the cut cards' proxy marks, printing picks and (on a brew) reservations, which the prune
   * every `deck_cards` delete takes would otherwise lose for good. Null until an Apply; cleared by its Undo. Only ever read
   * by that Undo, which refuses unless the deck is exactly as the Apply left it, so a stale value is inert.
   */
  preconUpgradeUndo: jsonb("precon_upgrade_undo").$type<PreconUpgradeUndo>(),
  // The collection add a start with "I own this precon" made in the same transaction as the deck
  // (`startPreconOwned`): what lets Undo of that add release the copies it reserved to this deck, and a
  // retry under the same action id find the deck. Null for every other deck.
  preconAddEntryId: uuid("precon_add_entry_id").references((): AnyPgColumn => collectionHistory.id, { onDelete: "set null" }),
  /**
   * The owner hid this one deck from friends (friend decks G2, the ⋯ menu's Hidden from friends): no tile on a friend's
   * Decks tab and its page is the app's 404. Read for a FRIEND only through `src/lib/social/` (`friendCanSeeDeck`),
   * beside the owner's two `user_prefs` rules. Not an edit: writing it leaves `last_edited_at` alone.
   */
  hiddenFromFriends: boolean("hidden_from_friends").notNull().default(false),
  /**
   * Keep off my wishlist (cart on your wishlist, call 1 and M1): the wishlist sync leaves this deck's Shopping out. One
   * stored choice behind both the Settings deck picker's tick and the ⋯ menu row. Not an edit: writing it leaves
   * `last_edited_at` alone.
   */
  offWishlist: boolean("off_wishlist").notNull().default(false),
  /**
   * The deck's public read-only link (`/d/<token>`, handoff `design_handoff_the99_public_deck_link` L11), or null: every
   * deck starts with none. Minted in the owner's browser (12 characters, URL-safe) so selecting the ⋯ menu's Anyone with
   * the link is Instant; written only by `setDeckPublicToken` (`src/lib/decks/public-link.ts`), read for a STRANGER only
   * by `loadPublicDeck` (`src/lib/social/public-deck.ts`). Deselecting writes null, so every copy already sent 404s, and
   * selecting again mints a new one. Independent of `hidden_from_friends` and the owner's friend prefs (Hugh Q2,
   * 2026-12-17). Not an edit: writing it leaves `last_edited_at` alone.
   */
  publicToken: text("public_token"),
},
  (t) => [
    // 1-5 or nothing. A 0 or a 6 is not a bracket, and a column that accepts one would put a
    // value on screen that WotC's system has no name for.
    check(
      "decks_declared_bracket_range",
      sql`${t.declaredBracket} is null or ${t.declaredBracket} between 1 and 5`,
    ),
    // Code points, as Postgres's char_length counts them — the app's cap counts the same way.
    // 240, up from 120 (H35): the description is read by two model readers now, not one.
    check("decks_intent_length_check", sql`${t.intent} is null or char_length(${t.intent}) <= 240`),
    check("decks_win_note_length_check", sql`${t.winNote} is null or char_length(${t.winNote}) <= 800`),
    check("decks_answer_theme_join_check", sql`${t.answerThemeJoin} in ('all', 'any')`),
    check("decks_answer_budget_check", sql`${t.answerBudgetCents} is null or (${t.answerBudgetCents} >= 100 and ${t.answerBudgetCents} % 100 = 0)`),
    check("decks_answer_bracket_range", sql`${t.answerBracket} is null or ${t.answerBracket} between 1 and 5`),
    check(
      "decks_shopping_limit_check",
      sql`${t.shoppingLimitCents} is null or (${t.shoppingLimitCents} >= 100 and ${t.shoppingLimitCents} % 100 = 0)`,
    ),
    check(
      "decks_tuning_cap_check",
      sql`${t.tuningCapCents} is null or (${t.tuningCapCents} >= 100 and ${t.tuningCapCents} % 100 = 0)`,
    ),
    check(
      "decks_partner_distinct",
      sql`${t.partnerOracleId} is null or ${t.partnerOracleId} <> ${t.commanderOracleId}`,
    ),
    // The deck grid groups by folder within one player's decks, which is this
    // index.
    index("decks_user_folder_idx").on(t.userId, t.folderId),
    // And this one, keyed on `folder_id` alone, is for the lookups that have no
    // user to narrow by: the foreign key's own `on delete set null` scan when a
    // folder is deleted. A composite index led by `user_id` cannot serve it.
    index("decks_folder_idx").on(t.folderId),
    // `notBuiltBy` is a CORRELATED `not exists`, so it is evaluated once per
    // candidate row — ~3,100 of them on the discover lane, and one per stored
    // score on the detail page's rank window. Unindexed, each of those probes is
    // a scan of every user's decks. One index per column the predicate reads,
    // both led by `user_id` so the probe lands on one player's rows first.
    index("decks_user_commander_idx").on(t.userId, t.commanderOracleId),
    index("decks_user_partner_idx").on(t.userId, t.partnerOracleId),
    // So purging a reader's upgrade runs (ON DELETE SET NULL here) does not scan every deck.
    index("decks_built_from_upgrade_idx").on(t.builtFromUpgradeId),
    // One deck per link, and the page's one lookup. Unique, so a collision on a minted token is the write's refusal.
    uniqueIndex("decks_public_token_key").on(t.publicToken),
    // The minted shape and nothing else, so a malformed value can never be stored and then matched.
    check("decks_public_token_shape", sql`${t.publicToken} is null or ${t.publicToken} ~ '^[A-Za-z0-9_-]{12}$'`),
  ],
);

/**
 * Every public deck link token that has ended (deselected, or replaced by a new one), so a token is never live twice: a
 * link an owner ended must 404 for good (handoff `design_handoff_the99_public_deck_link` L5), and the token is minted in
 * the browser, so without this a reader who saw an ended link could select it on their own deck and take its address.
 * Written by the `decks_public_token_retire` trigger (migration 0302) whenever a deck's token changes or its deck is
 * deleted (the owner's delete and the account purge included); `setDeckPublicToken` refuses a token found here as
 * `taken`. Holds the random string alone, nothing about a person or a deck, so the purge has nothing here to delete.
 */
export const deckPublicTokensRetired = pgTable("deck_public_tokens_retired", {
  token: text("token").primaryKey(),
});

export const deckCards = pgTable("deck_cards", {
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  quantity: integer("quantity").notNull().default(1),
  // A row the fill added that the player has not claimed. Cleared by
  // every commit (Hugh, 2026-09-28: committing a list claims all of
  // it). Re-sorting, regrouping, or opening the card detail must leave it set, or
  // a fill's undo would silently spare cards the player only looked at.
  auto: boolean("auto").notNull().default(false),
}, (t) => [
  primaryKey({ columns: [t.deckId, t.oracleId] }),
  // The own-both combos read asks "which decks hold this card", an oracle_id-only filter the primary key (deck_id
  // first) cannot serve: without this, each lookup Seq Scans the table.
  index("deck_cards_oracle_id_deck_id_idx").on(t.oracleId, t.deckId),
]);

/**
 * One deck's statement that its copy of a card is printed rather than owned.
 *
 * A side table rather than a column on `deck_cards`, for two reasons that each
 * decide it alone. Neither commander is a `deck_cards` row — both are columns on
 * `decks` — so a column there could not express a proxied commander at all. And
 * proxy state sits OUTSIDE versioning: a column would have to be either absent
 * from `deck_version_cards`, an asymmetry between the two lists waiting to be
 * read wrong, or present and deliberately ignored.
 *
 * No quantity. A proxy covers the deck's whole ask for the card; Commander is a
 * singleton format and the multi-copy exceptions would be printed as a set.
 *
 * A REMOVED SLOT TAKES ITS PROXY WITH IT. `pruneOrphanProxies` reconciles this
 * deck's rows against current membership, and all six writes that can shrink a
 * list call it inside their own transaction. That — not the reads — is what
 * stops a card returning to a deck silently already proxied: an orphan row that
 * merely went unread would match again the moment the card came back.
 *
 * The reads are membership-scoped as well, as defence in depth behind the
 * prune. Note that a committed deck's claims come from `deck_version_cards`
 * rather than `deck_cards`, so read-side scoping alone would not even cover a
 * draft removal from a sleeved deck.
 *
 * `created_at` is not decoration: `/collection/proxies` orders on it, and it is
 * the only record of when a printed copy entered a deck.
 */
export const deckProxies = pgTable("deck_proxies", {
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.deckId, t.oracleId] }),
  // The primary key's order serves the claim anti-join, which always knows the
  // deck. The card detail receipt asks the opposite question — every deck
  // proxying THIS card — and would scan the table for it.
  index("deck_proxies_oracle_idx").on(t.oracleId, t.deckId),
]);

/**
 * The printing a deck means for one card the player owns in more than one printing (deck
 * printings, collection home sub-project 3). The deck shows, prices and exports it.
 *
 * Shaped like `deck_proxies`, and for the same reasons: a statement about one slot, outside
 * versioning (a pick is not a deck edit), keyed per deck so a commander, which is not a
 * `deck_cards` row, can carry one. Membership-scoped on every read, and pruned with the proxies
 * when its card leaves the deck.
 *
 * A pick names a printing the player held when it was made. A printing that later leaves the
 * Collection is IGNORED by the reads rather than deleted: a Replace upload deletes and re-adds
 * the whole collection in one transaction, and deleting on that would wipe every deck's picks.
 *
 * `set_code` is lowercase and `collector_number` is text, matching `card_art_preferences`.
 */
export const deckPrintings = pgTable("deck_printings", {
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  setCode: text("set_code").notNull(),
  collectorNumber: text("collector_number").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.deckId, t.oracleId] })]);

/**
 * A player's "never cut this" on one card in one deck (Locked, sub-project 5.1). The tools that
 * cut cards (tuning's suggestions, the swaps, a fill's undo) read it as a FILTER inside their own
 * transaction; the lock is never an instruction a model is trusted to follow.
 *
 * Shaped like `deck_proxies`, and for the same reason: a statement about one slot, not versioned,
 * membership-scoped on every read. Membership is `deck_cards` ALONE: a commander is never cut, so
 * it is never offered a lock.
 *
 * `removed_at` is the one thing a proxy does not have. A removal leaves the row DORMANT rather
 * than deleting it (`pruneOrphanLocks`), because the lock ends only if the removal STAYS (L1):
 * Undo, Put back and a discard bring the card back locked, and the review screen's Put back runs
 * sessions after the removal, with nothing but this row to remember the lock by. A commit deletes
 * the dormant rows (the removal stayed). Every OTHER way a card comes back arrives unlocked, and
 * that is an `after insert` trigger on `deck_cards` (migration `never_cut`), which deletes a
 * dormant row for the inserted card and never a live one: one place every add passes through.
 */
export const deckLocks = pgTable("deck_locks", {
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  removedAt: timestamp("removed_at"),
}, (t) => [
  primaryKey({ columns: [t.deckId, t.oracleId] }),
  // Pull it asks about every deck holding a card, the opposite order to the key's.
  index("deck_locks_oracle_idx").on(t.oracleId, t.deckId),
]);

/**
 * A deck owner's own words for a card in that deck (per-deck card tags, handoff
 * `design/design_handoff_the99_card_tags/`): Stax, Wincons, Landfall. ORGANISATION ONLY: no count, role strip,
 * target, fill, Analysis, bracket, Tuning, Suggested changes or Shopping figure reads it (T10).
 *
 * There is no tag entity. A deck's tags are the distinct `tag` values on its live rows, so a tag lives while a card
 * carries it (T4). The spelling is the row's; case-blind uniqueness per card is the index's.
 *
 * NO FOREIGN KEY TO `deck_cards` on purpose: a version restore or discard and a precon apply delete and re-insert every
 * row, and a cascade from that table would wipe the deck's tags. Tags ride `deck_locks`' lifecycle instead (READINESS
 * clarification 2): `pruneOrphanLocks` leaves a removed card's tags DORMANT (`removed_at`), a discard, Put back and the
 * deck page's Undos revive them (`reviveDormantLocks`), a commit deletes them (`clearDormantLocks`), and every other way
 * back arrives untagged through the `deck_cards` insert trigger (migration `deck_card_tags`). Reads are membership
 * scoped as well.
 */
export const deckCardTags = pgTable("deck_card_tags", {
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  tag: text("tag").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  removedAt: timestamp("removed_at"),
}, (t) => [
  uniqueIndex("deck_card_tags_card_tag_uq").on(t.deckId, t.oracleId, sql`lower(${t.tag})`),
  // The deck's tag list and By tag's groups, and "From your other decks" across the owner's decks.
  index("deck_card_tags_deck_tag_idx").on(t.deckId, sql`lower(${t.tag})`),
  check("deck_card_tags_tag_shape", sql`char_length(${t.tag}) between 1 and 24 and ${t.tag} = btrim(${t.tag})`),
]);

/**
 * The Maybeboard: cards a deck's owner is considering and has not put in the 99. One row per card per deck.
 *
 * It sits OUTSIDE `deck_versions` on purpose (like `deck_proxies`): a commit snapshots the 99 and a restore
 * rewrites it, and neither one is a statement about what the owner is weighing, so neither touches this table.
 * Nothing in it moves a count, the analysis, the bracket, Shopping or the buy list.
 *
 * "Never in the list if in the 99" is held by the database, not by each writer: an `after insert` trigger on
 * `deck_cards` (migration `maybeboard`) deletes the matching row, so an add, a restore, an import and a fill all
 * clear it without knowing it exists. A basic land that is already in the 99 takes a quantity update, not an
 * insert, and so fires nothing: the reads in `src/lib/decks/maybe.ts` also leave out any card the deck holds.
 * `source` is where the card was sent from (`search`, `details`, `cuts`, `suggested`, `list`: a deck row's ⋮, `fits`: Find a deck for it); it only decides which
 * receipt the move prints and what its Undo puts back.
 */
export const deckMaybeCards = pgTable("deck_maybe_cards", {
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  addedAt: timestamp("added_at").notNull().defaultNow(),
  source: text("source").notNull(),
}, (t) => [
  primaryKey({ columns: [t.deckId, t.oracleId] }),
  check("deck_maybe_cards_source_check", sql`${t.source} in ('search', 'details', 'cuts', 'suggested', 'list', 'fits')`),
]);

/**
 * One committed state of a deck: what was sleeved, when, and why.
 *
 * A version stores the FULL list rather than a diff from its predecessor.
 * Roughly 99 rows per commit costs nothing, whereas a diff chain would make
 * "what is sleeved right now" a fold over history — and that read runs inside
 * the claim model on every availability query in the application.
 *
 * Both commander columns are snapshotted because changing a commander is a
 * version boundary like any other, and the claim model unions those columns
 * alongside the decklist. Without them the claim query would have to read the
 * live `decks` row for part of its answer, mixing draft truth and committed
 * truth in the one query that must never mix them.
 *
 * There is deliberately NO `is_draft` column anywhere. Draft state is
 * `deck_cards` differing from the newest version, so no flag can go stale
 * against the rows it describes. A deck with no row here is a brew.
 */
export const deckVersions = pgTable("deck_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  number: integer("number").notNull(),
  committedAt: timestamp("committed_at").notNull().defaultNow(),
  // Why this version exists, in the player's words. Unrecoverable afterwards,
  // which is why it is offered at commit time and never inferred.
  note: text("note"),
  commanderOracleId: uuid("commander_oracle_id").notNull().references(() => cards.oracleId),
  partnerOracleId: uuid("partner_oracle_id").references(() => cards.oracleId),
  // When this deck first sleeved each commander, in an unbroken run up to now.
  // Not the same as committed_at: see deckVersionCards.since below, which these
  // two mirror for the columns that are not deck_cards rows.
  commanderSince: timestamp("commander_since").notNull().defaultNow(),
  partnerSince: timestamp("partner_since"),
  /**
   * The printing each commander showed when this version was committed (deck printings, PR 2
   * writes them). Commanders are not `deck_version_cards` rows, so their printing lives here, in
   * the same shape as `deck_version_cards.set_code` / `collector_number`. Null on every version
   * committed before the line, which reads as today's resolver: older versions show today's art.
   */
  commanderSetCode: text("commander_set_code"),
  commanderCollectorNumber: text("commander_collector_number"),
  partnerSetCode: text("partner_set_code"),
  partnerCollectorNumber: text("partner_collector_number"),
  /**
   * What the player declared FOR THIS VERSION, copied from the deck at commit.
   *
   * The same shape as `commander_oracle_id` above and for the same reason: the deck carries
   * the live answer while a draft is being worked on, and a version carries the answer that
   * was true when it was committed. That is what lets a version say "Version 1: 4/5 split,
   * chose 4" forever, and it is why nothing ever asks a player to change what they said —
   * the old answer is history rather than a live claim.
   *
   * COPIED ONLY WHEN IT FITS. A declaration outside the permitted range of the version being
   * committed is not carried: the version records no declaration rather than one its own
   * cards contradict. The deck-level answer is left standing — stated, not deleted.
   */
  declaredBracket: integer("declared_bracket"),
  /** The deck's focus when this version was committed (`decks.strategy_focus`), copied as it stood. */
  strategyFocus: text("strategy_focus"),
  /**
   * What that version's cards permitted, as a sorted list, snapshotted at commit.
   *
   * Stored rather than recomputed because the alternative is building a second whole profile
   * from `deck_version_cards` and slotting it — measured at 630ms median and 2.2s on the
   * largest deck — every time a reader looks at a version comparison. Two column reads
   * instead.
   */
  permits: integer("permits").array(),
}, (t) => [
  unique("deck_versions_deck_number_key").on(t.deckId, t.number),
  // The same guard `decks.declared_bracket` carries. A bracket is 1-5 or unanswered, and a
  // check constraint makes a bad write loud where a bad read can only be defended against.
  check(
    "deck_versions_declared_bracket_range",
    sql`${t.declaredBracket} is null or ${t.declaredBracket} between 1 and 5`,
  ),
  index("deck_versions_deck_number_idx").on(t.deckId, t.number),
  // `max(committed_at)` per deck, which Home's resume block asks for once per
  // deck on every load. The index above is ordered by `number` and cannot answer
  // it, so without this the read walks every version of every deck as histories
  // grow. `deck_games_deck_played_idx` is the same shape for the same reason.
  index("deck_versions_deck_committed_idx").on(t.deckId, t.committedAt),
]);

export const deckVersionCards = pgTable("deck_version_cards", {
  versionId: uuid("version_id").notNull()
    .references(() => deckVersions.id, { onDelete: "cascade" }),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  quantity: integer("quantity").notNull(),
  /**
   * When this deck first sleeved this card, in an unbroken run up to this
   * version. Seniority orders on it, and it is why it is not enough to order on
   * the version's own `committed_at`: a deck that has held a card for a year and
   * then commits an unrelated swap would jump to the back of the queue on every
   * card it holds, and be told to buy copies already in its own box.
   *
   * Inherited from the predecessor version when that version held the same card,
   * and set to the new version's committed_at when it did not — so a card
   * dropped in v2 and re-added in v4 starts a fresh run at v4, and the deck that
   * sleeved it in between keeps it. Continuity is decided once, at the rare
   * write, rather than folded out of history by the hot read.
   */
  since: timestamp("since").notNull().defaultNow(),
  /**
   * The printing this card showed when the version was committed (deck printings). Null on
   * every row written before the line, which reads as today's resolver. Never part of the
   * draft-versus-version diff, which compares oracle id and quantity: a pick is not a deck edit.
   */
  setCode: text("set_code"),
  collectorNumber: text("collector_number"),
}, (t) => [
  primaryKey({ columns: [t.versionId, t.oracleId] }),
  // The claim model joins version cards by version and orders by since.
  index("deck_version_cards_oracle_idx").on(t.oracleId),
]);

/** One swap a guided pass applied (guided polish B3): the add, the cut, and the cut's row before the swap. */
export type GuidedCut = { addId: string; cutId: string; quantity: number; auto: boolean };

/**
 * One act of the app putting cards into a deck: the build's seed fill, its residual
 * top-off, a top-off the player committed from the last-N list, or a guided run's swaps.
 *
 * The record is immutable. Nothing updates or deletes a pass or its cards —
 * not a commit, not a discard, not an undo — because it records that
 * an event happened, and the provenance ledger's counts are derived by
 * comparing that record against the deck as it stands now. A pass whose cards
 * have all left the deck simply has no live rows, and renders no line.
 */
export const fillPasses = pgTable("fill_passes", {
  id: uuid("id").primaryKey().defaultRandom(),
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),                       // 'seed' | 'top_off' | 'guided'
  // Stable per deck AND per kind, so a label is read straight off the row: the
  // seed is ordinal 1 of its kind, and "top-off 3" keeps its name after
  // "top-off 1" is undone. Never recomputed — a label derived from a position
  // in the rendered ledger would renumber every time a line dropped out.
  ordinal: integer("ordinal").notNull(),
  // How many slots stood open when this pass committed. The ledger's sentence
  // reads "27 cards you chose from the last 31", and that 31 is unrecoverable
  // afterwards, because the deck has been written to since.
  openSlots: integer("open_slots").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  // Who placed it (migration 0311, guided polish B1): 'create' for the seed and the residual
  // top-off (`best fits`) the create writes, 'player' for a Choose the last N pass. Null on a guided pass.
  origin: text("origin"),
  // A 'guided' pass's strategy (B4), copied from its run so the line needs no join and the row copies alone.
  strategyLabel: text("strategy_label"),
  // A 'guided' pass's swaps as applied (B3): each add, the card it replaced, and that card's row as it stood
  // (quantity, auto), so Undo these puts back exactly what the run took out.
  cuts: jsonb("cuts").$type<GuidedCut[]>(),
}, (t) => [
  check("fill_passes_kind_check", sql`${t.kind} in ('seed', 'top_off', 'guided')`),
  check("fill_passes_origin_check", sql`${t.origin} is null or ${t.origin} in ('create', 'player')`),
  unique("fill_passes_deck_kind_ordinal_key").on(t.deckId, t.kind, t.ordinal),
  index("fill_passes_deck_idx").on(t.deckId),
]);

/** What a pass placed, at the quantity it placed. Written once, with the pass. */
export const fillPassCards = pgTable("fill_pass_cards", {
  passId: uuid("pass_id").notNull().references(() => fillPasses.id, { onDelete: "cascade" }),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  quantity: integer("quantity").notNull().default(1),
}, (t) => [primaryKey({ columns: [t.passId, t.oracleId] })]);

/**
 * One logged Commander game against one deck.
 *
 * user_id is denormalised off decks so the read path can filter by owner
 * without a join. It is written from the session, never from the caller, and
 * the action still loads the deck through requireDeck first — the column is a
 * query convenience, not the authorisation boundary.
 *
 * played_at is when the game happened and is what the history sorts on;
 * created_at is when the row was written and exists only to break ties between
 * two games logged for the same day.
 */
export const deckGames = pgTable("deck_games", {
  id: uuid("id").primaryKey().defaultRandom(),
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  result: text("result").notNull(),
  podSize: integer("pod_size").notNull(),
  // The version live when the game was played. NULLABLE and `set null`, not
  // cascade: games logged before versioning shipped were played by a list
  // nobody recorded, and null is the accurate value — a backfill would be a
  // fabricated claim. Deleting a version must never delete its games.
  versionId: uuid("version_id").references(() => deckVersions.id, { onDelete: "set null" }),
  playedAt: timestamp("played_at").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  // What happened, in the player's own words — the column #10's deck-tuning
  // handoff specifies, landing ahead of the rest of that feature.
  //
  // SINGULAR. `decks.notes` (plural) already exists and is a different thing;
  // the plan calls that collision out by name. 140 characters is the handoff's
  // cap and the reason the history line needs no truncation: it wraps to three
  // lines at 390px and two at 900px, and that is the whole design.
  //
  // The log form writes it and `logGame` enforces the same cap in code points,
  // so this check is the backstop rather than the only gate. A game ALREADY
  // logged is the exception: #9 ships no edit action, so a note added to one
  // afterwards is written by hand, and then this check is all there is.
  note: text("note"),
  // The Rule 0 table a game was logged from (life tracker PR1), set only when the log's table seats resolved under that
  // table's grant: "Not logged yet" is true while a seated player has no game with this table. `set null`: a table's
  // expiry or delete must never delete a game.
  ruleZeroTableId: uuid("rule_zero_table_id").references(() => ruleZeroTables.id, { onDelete: "set null" }),
  /** Which tracked game at that table this log drew (`rule_zero_result_seats.started_at`); null for a log made before games were addressable, or one with no tracked result. */
  ruleZeroGameAt: timestamp("rule_zero_game_at", { withTimezone: true }),
  /** The tracker game (no table) this log drew (game to log, 4.6 PR 1); null for any other log. `set null`: a game's expiry must never delete a log. */
  trackerGameId: uuid("tracker_game_id").references(() => trackerGames.id, { onDelete: "set null" }),
}, (t) => [
  index("deck_games_tracker_game_idx").on(t.trackerGameId).where(sql`${t.trackerGameId} is not null`),
  check("deck_games_result_check", sql`${t.result} in ('win', 'loss', 'draw')`),
  check("deck_games_note_length_check", sql`${t.note} is null or char_length(${t.note}) <= 140`),
  check("deck_games_pod_size_check", sql`${t.podSize} between 2 and 8`),
  index("deck_games_deck_played_idx").on(t.deckId, t.playedAt),
  index("deck_games_rule_zero_table_idx").on(t.ruleZeroTableId).where(sql`${t.ruleZeroTableId} is not null`),
  // The cross-deck history (`loadGameHistory`): one owner's games, newest first, read by keyset on (played_at, id).
  index("deck_games_user_played_idx").on(t.userId, t.playedAt.desc().nullsFirst()),
]);

/**
 * A deck's notes: short one-line reminders ("try a second sweeper") the player keeps WITH the deck.
 *
 * Keyed on the deck, not a version, because a note spans commits and a draft has no version at all.
 * `on delete cascade` from `decks`, as `deck_games` is.
 *
 * `body` holds the player's text with each card tag stored as `[[<oracle uuid>|<name then>]]` (see
 * `lib/decks/notes-body.ts`), so the stored text is LONGER than what draws: the action caps the RENDERED
 * length at 140 code points and this check is only the loose backstop. The 100-notes-per-deck cap is not
 * a check (a row count cannot be one); `insertNote` (called by `addNote`) enforces it under a lock on the deck row.
 *
 * `done_at` is null while the note is open. `created_at` is the date drawn; an edit never moves it and
 * `updated_at` is null until the first edit. No ordering column, no reminder, no due date, no sharing.
 *
 * No `user_data_touch` trigger: only the deck page reads this table (Home and `/decks` do not), so
 * `check:list-cache` stays green.
 */
export const deckNotes = pgTable("deck_notes", {
  id: uuid("id").primaryKey().defaultRandom(),
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  body: text("body").notNull(),
  doneAt: timestamp("done_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at"),
}, (t) => [
  check("deck_notes_body_length_check", sql`char_length(${t.body}) between 1 and 1000`),
  index("deck_notes_deck_created_idx").on(t.deckId, t.createdAt),
]);

/**
 * What worked and what hurt in one game.
 *
 * The composite primary key on (game_id, axis) is the whole point of the
 * table: it makes "mana worked AND mana hurt in the same game" unrepresentable
 * in the database rather than something the aggregation has to reconcile. The
 * form enforces the same rule as a move — ticking an axis on one side unticks
 * it on the other — so a violation reaching Postgres means someone called the
 * action directly.
 *
 * axis is intentionally unconstrained by a check(). Retiring an axis from the
 * vocabulary must not invalidate the games that used it; src/lib/decks/game-axes.ts
 * is the vocabulary, and the action validates against it.
 */
export const deckGameAxes = pgTable("deck_game_axes", {
  gameId: uuid("game_id").notNull().references(() => deckGames.id, { onDelete: "cascade" }),
  axis: text("axis").notNull(),
  polarity: text("polarity").notNull(),
}, (t) => [
  primaryKey({ columns: [t.gameId, t.axis] }),
  check("deck_game_axes_polarity_check", sql`${t.polarity} in ('worked', 'hurt')`),
]);

/**
 * Who sat across the table in one logged game (social scope §4, Feature C; Hugh's ruling Q15). One row
 * per recorded opponent, seat 1 upward in the order the form sent them, and always fewer than the game's
 * pod size (checked by the write, which the table cannot do; a seat left out is simply unrecorded). The rows are the GAME OWNER's,
 * reached through `game_id`, and go with the game by cascade.
 *
 * A seat is a friend (`friend_user_id`, with their display name SNAPSHOT in `friend_name_then`), a friend's
 * deck (`friend_deck_id`, whose name and commanders are snapshotted too), or anyone at all: a commander from
 * the catalog and an optional `label` the player typed. The snapshot is what every read draws, so the
 * record stays true after the friend renames, rebuilds or deletes the deck, unfriends, or deletes their
 * account; the live links only group seats, are never sent to a client, and go null when the friend's
 * account or deck goes (the purge, and `set null` on the deck).
 *
 * `won` marks the opponent who won a game the owner LOST (Q15: an optional tap). At most one per game, and
 * none on a win or a draw, both checked by the write.
 *
 * `label` is player-typed free text. It is never sent to a model: no prompt reads this table
 * (`game-opponents.test.ts` fails a module outside the allowed few that names it).
 *
 * No `user_data_touch` trigger: rows are written only with their game (whose own trigger moves the stamp)
 * and nothing Home or `/decks` reads draws them.
 */
export const deckGameOpponents = pgTable("deck_game_opponents", {
  gameId: uuid("game_id").notNull().references(() => deckGames.id, { onDelete: "cascade" }),
  seat: integer("seat").notNull(),
  friendUserId: text("friend_user_id"),
  friendDeckId: uuid("friend_deck_id").references(() => decks.id, { onDelete: "set null" }),
  friendNameThen: text("friend_name_then"),
  deckNameThen: text("deck_name_then"),
  commanderOracleId: uuid("commander_oracle_id").references(() => cards.oracleId),
  partnerOracleId: uuid("partner_oracle_id").references(() => cards.oracleId),
  label: text("label"),
  won: boolean("won").notNull().default(false),
}, (t) => [
  primaryKey({ columns: [t.gameId, t.seat] }),
  check("deck_game_opponents_seat_check", sql`${t.seat} between 1 and 7`),
  check("deck_game_opponents_label_check", sql`${t.label} is null or char_length(${t.label}) between 1 and 30`),
  check("deck_game_opponents_friend_name_check", sql`${t.friendNameThen} is null or char_length(${t.friendNameThen}) between 1 and 30`),
  check("deck_game_opponents_deck_name_check", sql`${t.deckNameThen} is null or char_length(${t.deckNameThen}) between 1 and 120`),
  check("deck_game_opponents_partner_check", sql`${t.partnerOracleId} is null or (${t.commanderOracleId} is not null and ${t.partnerOracleId} <> ${t.commanderOracleId})`),
  check("deck_game_opponents_deck_friend_check", sql`${t.friendDeckId} is null or ${t.friendUserId} is not null`),
  // A seat says SOMETHING about who sat there: a friend's name, a commander, or a label.
  check("deck_game_opponents_named_check", sql`${t.friendNameThen} is not null or ${t.commanderOracleId} is not null or ${t.label} is not null`),
  index("deck_game_opponents_friend_idx").on(t.friendUserId).where(sql`${t.friendUserId} is not null`),
  // For the `set null` a friend's deck delete runs, which would otherwise scan every seat.
  index("deck_game_opponents_friend_deck_idx").on(t.friendDeckId).where(sql`${t.friendDeckId} is not null`),
]);

/**
 * Lines an import could not match to a card, kept alongside the deck they came from.
 *
 * There is deliberately NO foreign key to cards — the whole point of a row here is that no
 * oracle_id was found. There is also no unique key on (deck_id, raw_name): the same
 * unmatched name can legitimately appear on two source lines, and source_line is what the
 * resolution UI shows the player to locate it in their original list.
 */
export const deckUnresolvedRows = pgTable("deck_unresolved_rows", {
  id: uuid("id").primaryKey().defaultRandom(),
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  rawName: text("raw_name").notNull(),
  quantity: integer("quantity").notNull().default(1),
  sourceLine: integer("source_line").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("deck_unresolved_rows_deck_idx").on(t.deckId)]);

export const edhrecCache = pgTable("edhrec_cache", {
  commanderOracleId: uuid("commander_oracle_id").primaryKey().references(() => cards.oracleId),
  payload: jsonb("payload").notNull(),
  fetchedAt: timestamp("fetched_at").notNull().defaultNow(),
});

/** Mirrors the roleCounts shape produced by src/lib/recs/score.ts. */
export type RoleCounts = Record<"ramp" | "draw" | "removal" | "wipes", number>;

/**
 * The `rank_score` a row carries when nothing wrote one. See the column below.
 *
 * Migration 0017 hardcodes this value; changing it here alone would leave the two
 * disagreeing and the sentinel unrecognisable.
 */
export const RANK_SCORE_UNWRITTEN = -1;

/**
 * Which writer produced a `commander_scores` row.
 *
 * A second sentinel, of the same shape and for the same reason as
 * `RANK_SCORE_UNWRITTEN`: the column's DEFAULT is what the *previous*
 * deployment's inserts land with, because that code does not know the column
 * exists, and every insert from this schema names it. So a row carrying
 * anything below `SCORE_WRITER_CURRENT` was written by an older writer, and the
 * reader can say so without a timestamp or a deploy marker.
 *
 * Version 2 is the first writer that scores built commanders. Version 1's sets
 * have them deleted — `persistScores` removes every row its compute does not
 * name — and such a set is neither empty nor degraded, so without this the read
 * would serve it as warm and the commander would never come back. It also closes
 * the deployment window: migrations run before the new build goes live, so the
 * old writer can repopulate the table in between, and a one-off `DELETE` would
 * be undone by it. Rows written in that window carry the default and are refused
 * like any other stale row.
 *
 * Version 3 is the first writer whose SYNERGY comes from the stored commander
 * index rather than the live EDHREC payload — Ruling D of the commander-row
 * spec. This is the case the mechanism was built for and the least visible: the
 * rows are the same SHAPE and a different MEANING, so nothing about a version-2
 * row looks stale. `probe:fit-parity` measured the two sources disagreeing on 20
 * of 95 commanders, which is how far a warm version-2 set would have been out.
 * The deployment window argument applies unchanged.
 *
 * Version 4 is the first writer that takes `SCORE_INDEX_LOCK` and checks the
 * index generation, and it is bumped for the DEPLOYMENT WINDOW alone — the two
 * writers read synergy from the same place and produce identical rows. A
 * version-3 writer calls `persistScores` with three arguments, so it takes no
 * lock and compares no fingerprint: during this rollout it can insert after a
 * rebuild's clear and mark those rows 3, and a version-3 row written safely
 * before the rollout is indistinguishable from one written into that gap. So
 * the whole version is refused rather than the unsafe subset, which is the only
 * distinction the column can draw. The cost is one recompute per reader, which
 * is what every bump here costs.
 *
 * Version 5 is the first writer that orders by the printed figure. Version 4 — the only one
 * that ever wrote a meaningful `rank_score`, since migration 0017 added the column after
 * versions 1-3 and they can only have left its sentinel — rescaled a no-synergy score from
 * 40 back to 100, which put untracked commanders at the top of every list. Version 5 stores
 * `score` itself. The rows are the
 * same shape and one column's MEANING moved, so a version-4 row looks perfectly current
 * while sorting an untracked commander above everything — exactly the blindness this
 * mechanism exists for. The deployment-window argument applies unchanged.
 *
 * Version 6 is the first writer that refuses a melded card as a commander (#712). A
 * version-5 set can hold Brisela or Hanweir, scored and ranked, and nothing about the
 * row says it should not be there: the same rows, a different verdict on which of
 * them may exist. Refusing version 5 makes the next read recompute, and
 * `persistScores` deletes every row it does not name.
 *
 * Version 7 grades the role component against each commander's MEASURED role targets rather
 * than the flat `ROLE_TARGETS` (brief 2026-09-28 §5.4): the same `pickRoleTargets` answer the
 * deck's strip and the fill read. `fit_roles`, `score` and `rank_score` all move, over rows of
 * the same shape — the blindness this mechanism exists for — so a version-6 set is refused and
 * recomputed on its next read. A warm cached payload built from one needs no bump of its own:
 * the deployment rides in every cache key (`cache/deployment.ts`).
 *
 * Version 8 is the collection ledger (plan 2026-10-09, Decision 4). What makes a score current
 * moved: the collection generation is now a token over `max(collection_history.seq)` AND
 * `max(csv_uploads.confirmed_at)`, because a hand edit moves only the first. A previous
 * deployment compares the timestamp alone and could put back scores a ledger write just
 * cleared, so its rows are refused.
 *
 * Version 9 is the label role reader's tightening (draw for opponents, land-to-hand and narrow
 * discounts no longer count). Rows counted by labels under version 8 hold role counts the reader
 * no longer produces, so they are refused and recomputed.
 *
 * Version 10 is the unlabeled-card rule (labels-everywhere PR 9): a card with no fresh label now
 * falls back to the classifier for that card, where version 9 counted it toward no role. Rows
 * counted by labels under version 9 hold role counts the reader no longer produces.
 *
 * Version 11 widens `isCommanderCandidate` to a legendary card that is a creature off the battlefield
 * (Grist, the Hunger Tide). Sets scored under version 10 never held such a card, so they are refused
 * and recomputed.
 *
 * Version 12 is the one role rule at the label reader's source (role-targets follow-up 1 of #2705):
 * a fresh label's role set is every role job of the four kinds, so a land fetched into the hand, a
 * typed discount and an opponent's draw count again, where version 9 had dropped them. Rows counted
 * by labels under version 11 hold role counts the reader no longer produces, so they are refused
 * and recomputed. The index's `label_*` targets move by the same rule once re-derived, and that
 * re-derive clears every persisted score on its own.
 *
 * Version 13 is the readers' unlabeled-card rule (role-targets PR 3): a card with no fresh label
 * counts as the classifier's SINGLE role off its front face (`primaryRole`), where versions 10 to 12
 * counted it in every classifier role. Rows counted under version 12 hold role counts the reader no
 * longer produces, so they are refused and recomputed.
 */
export const SCORE_WRITER_CURRENT = 13;

export const commanderScores = pgTable("commander_scores", {
  userId: text("user_id").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  slug: text("slug").notNull(),
  score: real("score").notNull(),
  // What the list sorts by, and the only thing it is for. It used to be `score` rescaled
  // to a 0-100 axis when the commander had no synergy read, on the argument that a gap in
  // OUR data should not demote anyone — but the weights are 15 + 25 + 60, so that rescale
  // reached untracked commanders alone and multiplied them by 2.5, handing them the top of
  // every list with a perfect 40/40. Writer 5 stores `score` verbatim instead.
  //
  // It keeps its own column rather than being folded into `score`: `loadScores` orders by
  // it in SQL, Home reads it as the ready-to-build floor, and the negative sentinel below
  // rides on it.
  //
  // The default exists for the deployment window alone: 0017 adds this column while the
  // previous deployment is still inserting rows without it. Every insert from this schema
  // writes the column, so the default is never the value that lands — which is what makes
  // it usable as a sentinel. It is negative because a computed rank score cannot be, so
  // `loadScores` can tell a row this code wrote from one it did not.
  rankScore: real("rank_score").notNull().default(RANK_SCORE_UNWRITTEN),
  // See `SCORE_WRITER_CURRENT`. The default is the sentinel: it is what the
  // deployment that does not know this column writes.
  writerVersion: integer("writer_version").notNull().default(1),
  fitPool: real("fit_pool").notNull(),
  fitRoles: real("fit_roles").notNull(),
  // Null iff synergyState !== "ok".
  fitSynergy: real("fit_synergy"),
  // "ok" = real EDHREC data; "absent" = 4xx, genuinely not indexed on EDHREC;
  // "degraded" = 5xx/timeout, must be recomputed on next read.
  synergyState: text("synergy_state", { enum: ["ok", "absent", "degraded"] }).notNull(),
  edhrecOwnedCount: integer("edhrec_owned_count"),
  edhrecTotal: integer("edhrec_total"),
  receipts: text("receipts").notNull(),
  colorPoolSize: integer("color_pool_size").notNull(),
  roleCounts: jsonb("role_counts").$type<RoleCounts>().notNull(),
  computedAt: timestamp("computed_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.oracleId] }),
  // Third key matches the `rank_score desc, oracle_id` tie-break that loadScores
  // and the findScoredCommander rank window both use, so reads need no extra
  // sort step.
  index("commander_scores_rank_idx").on(t.userId, t.rankScore.desc(), t.oracleId),
  // The column's enum option only narrows the TypeScript type; without these the
  // database would accept any text. Both invariants are load-bearing: the Retry
  // button keys off synergyState, and an "ok" row with a null fitSynergy is a row
  // that contradicts itself (it scores as "no synergy" while claiming data).
  check("commander_scores_synergy_state_check", sql`${t.synergyState} in ('ok', 'absent', 'degraded')`),
  check(
    "commander_scores_synergy_null_check",
    sql`(${t.synergyState} = 'ok') = (${t.fitSynergy} is not null)`,
  ),
]);

/**
 * The commanders a player has hidden from every list that answers "what should I build next": For you,
 * Discover and Help me choose. A row stays until the player undoes it; there is no expiry.
 *
 * Keyed on the card, never the slug: slugs carry rank-order dedup suffixes and drift when the list
 * reorders, and a hide must keep meaning the same commander. A two-faced commander is one row; partners
 * are two cards and are hidden one at a time.
 *
 * `commander_scores` is deliberately left whole: a hide filters the lists at read time and never changes
 * what was scored, so unhiding needs no recompute.
 */
export const hiddenCommanders = pgTable("hidden_commanders", {
  userId: text("user_id").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  hiddenAt: timestamp("hidden_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.oracleId] }),
  // The Hidden list, newest first.
  index("hidden_commanders_user_hidden_at_idx").on(t.userId, t.hiddenAt.desc()),
]);

/**
 * One player's decision that a particular deck gets a particular copy of a card,
 * overriding seniority.
 *
 * Seniority (`deckVersionCards.since`) is the DEFAULT and stays the default: when
 * two committed decks want a card the collection has one of, the deck that
 * committed it first gets it. This table is what the player writes when they
 * disagree, and it is deliberately the smallest thing that can express that.
 *
 * WHAT IT DOES NOT DO, and why the alternatives were rejected:
 *
 * - It does not edit the losing deck's list, and no version is cut. Giving a copy
 *   away is not a change to what that deck is trying to be — it still lists the
 *   card and still bills the purchase. `pullCardFromDeck` is the act that DOES
 *   edit a list, and the two must never be confused.
 * - It does not rewrite `since`. That column means "when this card entered this
 *   deck's committed version", and every other reader of it would inherit the lie.
 *
 * A reservation is INERT without a shortage: with enough copies for everyone, NO DECK
 * BUYS ANYTHING, before or after. That is why it needs no expiry.
 *
 * Purchases, precisely — not every figure. `free` is a deck's SURPLUS, and a copy
 * reserved to another deck is not this deck's spare, so a reservation does move a
 * covered deck's `free` from 1 to 0. That is the same reading seniority already gives
 * (a junior claim does not reduce your surplus; a reservation makes one senior for a
 * copy), and `reserved_others` is subtracted unconditionally for that reason. Do not
 * "fix" it by making the subtraction conditional — see probe:claims, which holds a
 * live reservation across the transition and asserts both buy rows and both surpluses. It is deleted when the deck's
 * newest committed version no longer lists the card — a deck that drops a card and
 * adds it back must not resurrect a decision made about a different list — and it
 * cascades when the deck is deleted.
 *
 * Commander copies are never reservable. A commander claim bounds what may be
 * reserved rather than joining the queue ahead of it (see `claimModel`). That was
 * decided while `loadDeckBuyRows` emitted no commander row (#470), when a deck left
 * short of its own commander was short in a way no surface could draw. Since H28 the
 * Shopping list draws it, and the rule stands unchanged: no surface offers to reserve
 * a commander copy.
 */
export const cardAssignments = pgTable("card_assignments", {
  userId: text("user_id").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  /**
   * How many copies this deck is reserved. One assignment is one copy by default,
   * and the chooser writes no other value today — the column exists because the
   * allocation arithmetic is a quantity model rather than a queue position, and a
   * deck asking for four copies of a card can legitimately be handed two.
   */
  copies: integer("copies").notNull().default(1),
  /**
   * Orders reservations against each other when they compete for the same copies,
   * `deckId` breaking the tie. Not decoration: two reservations for one copy are
   * resolved by this, and without a total order the loser would change between two
   * reads of unchanged data.
   */
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  // The natural key IS the key. A surrogate id would allow two rows for a pair the
  // model treats as one reservation.
  primaryKey({ columns: [t.userId, t.oracleId, t.deckId] }),
  // The cascade's own lookup, and the only index this table needs beyond its key. The
  // primary key leads with user_id and oracle_id, so the claim model's read — every
  // reservation this player holds — already uses it; a second index on that same
  // prefix would be pure write cost. What the key cannot answer is "which rows
  // reference this deck", so a deck deletion would scan the whole table without this.
  index("card_assignments_deck_idx").on(t.deckId),
  // A zero or negative value would be a durable row that reduces or inverts the
  // supply arithmetic, and a caller-side guard does not survive the next caller.
  check("card_assignments_copies_positive", sql`${t.copies} > 0`),
]);

/**
 * A copy a `Pull it` took out of a sleeved deck for another deck (Hugh's ruling, 2026-09-27).
 *
 * A pull no longer commits the deck it takes from: it edits that deck's DRAFT, which leaves the
 * source's committed version still listing the card, and a committed version claims its cards
 * against every other deck. This row is what lets the copy go anyway: the claim model subtracts
 * `copies` from the source's committed claim on the card (`all_claims` in availability-query.ts,
 * which both `loadAvailability` and `loadDeckBuyRows` read), so the asking deck finds it free at
 * once and the source reads pending with the card going out.
 *
 * It lives exactly as long as the source's draft does. The source's COMMIT deletes it (the new
 * version no longer lists the card, so there is nothing left to subtract from); its DISCARD deletes
 * it (the card is back, so the copy is claimed again and the asking deck's buy tag returns). No
 * add deletes it, Put back included: `all_claims` never subtracts more than the version lists
 * beyond the draft, so a card back in the draft cancels its own release there, and removing it
 * again before the commit makes the release count once more.
 */
export const pullReleases = pgTable("pull_releases", {
  userId: text("user_id").notNull(),
  sourceDeckId: uuid("source_deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  /** The deck the copy was pulled for, which is who has to be told when the release changes.
   *  Deleting that deck deletes the release: the copy stays out of the source's draft, and the
   *  source's version claims it again, as for any removal nobody has committed. */
  askingDeckId: uuid("asking_deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  copies: integer("copies").notNull().default(1),
  /** When this row was last TOUCHED, not merely created: `writePullRelease`'s conflict path
   *  bumps this on a second pull of the same card from the same source for the same asker, same
   *  as the insert path. `latestReleaseSources` (`pull-release.ts`) orders by this to find which
   *  source a reader's most recent pull on a card came from — without the bump, a conflict-path
   *  update left this at the row's FIRST pull, so a later re-pull from the same source could read
   *  older than a different source's pull made in between, naming the wrong deck. */
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  // One row per card per source PER ASKER, so undoing the release can tell every deck it freed a
  // copy for. A second pull of the same card for the same deck adds a copy to that row; the claim
  // model sums the rows.
  primaryKey({ columns: [t.sourceDeckId, t.oracleId, t.askingDeckId] }),
  // The claim model reads every release a player holds.
  index("pull_releases_user_idx").on(t.userId),
  check("pull_releases_copies_positive", sql`${t.copies} > 0`),
]);

/**
 * A copy the player chose to give a committed deck that does not list the card yet (Move a copy, #2980).
 *
 * The card goes into that deck's DRAFT, and a draft add never claims: `reservableAsk` reads a committed
 * deck's ask from its newest VERSION and refuses a draft-only add, and any `card_assignments` row counts as a
 * live reservation at once. So the choice waits here instead, and is NEVER read by the claim model
 * (`availability-query.ts`). It becomes a real reservation only when the deck commits a version that lists the
 * card (`applyPendingPicks`, through `assignCopyIn`), and lapses silently when the commit does not list it.
 *
 * It lives as long as the deck's draft does, as `pull_releases` does: the deck's discard deletes it, and so
 * does taking the card back out of the draft. One row per player, card and deck (the primary key): several picks
 * (Move a copy addendum, 2026-11-21) let a player pick up to the copies they own, and a pending pick counts toward
 * that cap beside the card's reservations. A reservation written for the card on the SAME deck (`assignCopyIn`)
 * deletes that deck's row; a one-copy move displaces whichever pick is oldest. Cascades with the deck.
 */
export const pendingAssignments = pgTable("pending_assignments", {
  userId: text("user_id").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  copies: integer("copies").notNull().default(1),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.oracleId, t.deckId] }),
  // The cascade's own lookup, and the commit's read of the deck's pending picks.
  index("pending_assignments_deck_idx").on(t.deckId),
  check("pending_assignments_copies_positive", sql`${t.copies} > 0`),
]);

export const csvUploads = pgTable("csv_uploads", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  filename: text("filename").notNull(),
  rowCount: integer("row_count").notNull(),
  unmatchedCount: integer("unmatched_count").notNull(),
  // Full preview payload: { unmatched, skippedByDesignCount, parseErrors, pendingItems } —
  // pendingItems are compact aggregated (oracleId,setCode,collectorNumber,finish) totals that confirm reads
  // back. A preview written before migration 0008 has no collectorNumber/finish, so confirm
  // coerces both rather than spreading undefined (which would NOT take the column default).
  previewPayload: jsonb("preview_payload").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  // Set when the preview is confirmed into the collection; null = abandoned preview.
  //
  // Also the CONFIRM'S OWN LOCK. `replaceCollection` stamps it with a conditional
  // update — `where confirmed_at is null returning id` — and aborts when no row comes
  // back, so a double submit or a retried request cannot replace the collection twice.
  // A read-then-write check here would not close that: two confirms both read null.
  confirmedAt: timestamp("confirmed_at"),
  /**
   * What the confirm did to the decks: what stopped being a purchase, what started,
   * and which arrived cards more committed decks want than there are copies.
   *
   * WRITTEN AFTER `confirmedAt`, in its own statement, and that is a limitation rather
   * than a choice: two of the three inputs to the diff are queries over the collection
   * the replace has just written, so they cannot run inside the transaction that writes
   * it. A null on a CONFIRMED row therefore means "the receipt did not survive", and the
   * route renders the nothing-to-report state — which is the state the design already
   * draws for an import that moved nothing. The invalidations run BEFORE this write for
   * the same reason: a failed receipt must not also leave stale caches behind.
   *
   * What must never happen is a recompute on a later confirm. It would diff the new
   * collection against itself, find nothing, and overwrite a real receipt with an empty
   * one — so `confirmUpload` returns early on any already-stamped row.
   *
   * Shape: `ArrivalsSummary` in `src/lib/collection/arrivals.ts`, carrying its own
   * version. Frozen on purpose: it is a receipt for one import, and its names are stored
   * so a later rename or a deleted deck cannot rewrite history. The contested section is
   * the exception and stores ids only — a reservation can be made or moved after this is
   * written, so that row's allocation is read live.
   *
   * Null for an abandoned preview, and for any upload confirmed before this column
   * existed.
   */
  summaryPayload: jsonb("summary_payload"),
});

/**
 * Precomputed EDHREC support data for every commander-legal legendary, not just
 * the ones a user owns. #213/#214/#215 all need to score against the whole
 * candidate universe, and a per-request fetch across ~3,000 commanders is not
 * something a request can do — hence an offline index.
 */
export const commanderSupport = pgTable("commander_support", {
  commanderOracleId: uuid("commander_oracle_id").primaryKey().references(() => cards.oracleId),
  // Same three-value distinction commander_scores preserves, and for the same
  // reason: "absent" is a settled fact about a commander EDHREC does not index,
  // "degraded" is an outage worth retrying. Collapsing them loses the retry signal.
  synergyState: text("synergy_state", { enum: ["ok", "absent", "degraded"] }).notNull(),
  // Null iff synergyState !== "ok". Size of the support list, before unresolvable
  // names are dropped — so an unresolvable name reduces measured overlap rather
  // than silently shrinking the denominator.
  edhrecTotal: integer("edhrec_total"),
  tags: jsonb("tags").$type<EdhrecTag[]>().notNull(),
  bracketCounts: jsonb("bracket_counts").$type<Record<string, number>>().notNull(),
  budgetCounts: jsonb("budget_counts").$type<Record<string, number>>().notNull(),
  // EDHREC's own commander-adjacency graph, resolved to ids. Unresolvable names dropped.
  similarOracleIds: uuid("similar_oracle_ids").array().notNull(),
  deckCount: integer("deck_count"),
  rank: integer("rank"),
  saltScore: real("salt_score"),
  // Null when the commander has no rules text to classify.
  engine: text("engine", { enum: ["etb", "triggered", "activated", "tap", "static"] })
    .$type<CommanderEngine>(),
  // The one accepted sentence about how this commander's decks tend to play, or null
  // when none has been accepted. A generated string that fails the prose contract is
  // not stored at all: a missing paragraph reads as missing, a truncated one does not.
  prose: text("prose"),
  // Hash of the inputs the sentence was generated from (oracle id, tag list, prompt
  // version), so a regeneration run can tell a stale sentence from a current one
  // without re-reading the generator.
  proseInputHash: text("prose_input_hash"),
  prosePromptVersion: integer("prose_prompt_version"),
  /**
   * The per-commander composition EDHREC publishes and this app discarded until 2026-09-20 —
   * the average deck for this commander, by type.
   *
   * NULLABLE, every one: a commander whose payload predates the widened parse has no
   * composition, and NULL READS AS ABSENT where a zero would read as "this commander's decks
   * run no lands". The reader falls back down §4A.6b's chain and reports which rung it used.
   *
   * `avgBasic + avgNonbasic = avgLand` — they are a BREAKDOWN of the land count, not two
   * further types. The eight real types sum to exactly 99 on every live payload measured,
   * which is the invariant that makes these trustworthy as a target rather than a statistic.
   */
  avgLand: integer("avg_land"),
  avgBasic: integer("avg_basic"),
  avgNonbasic: integer("avg_nonbasic"),
  avgCreature: integer("avg_creature"),
  avgInstant: integer("avg_instant"),
  avgSorcery: integer("avg_sorcery"),
  avgArtifact: integer("avg_artifact"),
  avgEnchantment: integer("avg_enchantment"),
  avgPlaneswalker: integer("avg_planeswalker"),
  avgBattle: integer("avg_battle"),
  /** `panels.mana_curve` — counts per mana value. Null on the same terms. */
  avgCurve: jsonb("avg_curve").$type<Record<string, number>>(),
  /**
   * Expected count of each functional role in a deck for this commander, MEASURED.
   *
   * Derived as sum(inclusion) over `commander_support_cards` filtered by the app's own
   * `classifyRoles` — never a second copy of those patterns — reading the FRONT FACE only, via
   * `castFaceText`. `oracle_text` holds both faces, so without that split a land-backed MDFC's
   * `{T}: Add {R}` reads as ramp: the mean ramp target is 8.5 on whole text against 7.8 on the
   * front face, and the commanders measuring exactly zero wipes rise from 369 to 390.
   *
   * NULLABLE, because a row written by an index build older than this derivation carries no
   * figure and the basis chain must fall through rather than read a fabricated zero.
   *
   * UNSCALED, deliberately. EDHREC's list covers 45.2 of the 63.5 non-land cards in an average
   * deck, a ratio of 0.711 — but scaling by it is NOT earned: measured against 19 human-built
   * decks, derived beats scaled on three roles of four and removal is the lone exception by
   * 0.11, which is inside the noise of that sample. Ship the number that was measured.
   */
  avgRamp: real("avg_ramp"),
  avgDraw: real("avg_draw"),
  avgRemoval: real("avg_removal"),
  avgWipes: real("avg_wipes"),
  /**
   * The same four targets derived from `card_labels` instead of `classifyRoles` (plan
   * `2026-10-10-labels-everywhere.md`): nonland cards only, a card with no fresh label counting
   * toward no role, and `counterspell` not counted as removal. That is the rule a deck's own
   * label count follows, so a reader counting a deck by label compares against these and never
   * against `avg_*`. They stand BESIDE `avg_*` until every reader of those has moved, because
   * a classifier count measured against a label target reads short on every deck. Nullable for
   * the same reason as `avg_*`.
   */
  labelRamp: real("label_ramp"),
  labelDraw: real("label_draw"),
  labelRemoval: real("label_removal"),
  labelWipes: real("label_wipes"),
  computedAt: timestamp("computed_at").notNull().defaultNow(),
}, (t) => [
  // The enum options above only narrow the TypeScript type; without these the
  // database would accept any text. Same reasoning as commander_scores.
  check("commander_support_synergy_state_check", sql`${t.synergyState} in ('ok', 'absent', 'degraded')`),
  check(
    "commander_support_total_null_check",
    sql`(${t.synergyState} = 'ok') = (${t.edhrecTotal} is not null)`,
  ),
  check(
    "commander_support_engine_check",
    sql`${t.engine} is null or ${t.engine} in ('etb', 'triggered', 'activated', 'tap', 'static')`,
  ),
  // A stored sentence without its provenance cannot be regenerated or audited, and
  // provenance without a sentence describes nothing.
  check(
    "commander_support_prose_check",
    sql`(${t.prose} is null) = (${t.proseInputHash} is null) and (${t.prose} is null) = (${t.prosePromptVersion} is null)`,
  ),
]);

/**
 * Normalised rather than a uuid[] on the header: every consuming query is
 * "intersect this support list with the oracle ids a user has", which is a join
 * Postgres does well and an array containment check does badly at ~700-900k rows.
 */
export const commanderSupportCards = pgTable("commander_support_cards", {
  commanderOracleId: uuid("commander_oracle_id").notNull()
    .references(() => commanderSupport.commanderOracleId, { onDelete: "cascade" }),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  // Null when upstream carried none. Never 0 — a 0 draws a real bar for no data.
  inclusion: real("inclusion"),
  synergy: real("synergy"),
}, (t) => [
  primaryKey({ columns: [t.commanderOracleId, t.oracleId] }),
  // #218 traverses this relation in the opposite direction: one card, which
  // commanders support it. The PK's leading column cannot serve that query.
  index("commander_support_cards_oracle_idx").on(t.oracleId),
]);

/**
 * One commander's EDHREC THEME page (`/pages/commanders/<slug>/<theme>.json`), for the top themes on
 * its `tags` (`themeSlugsToFetch`: top 3 with at least 50 decks). A theme page is the same shape as
 * the commander page, with inclusion measured within the theme's decks. It is what a chosen build
 * reads in place of the commander page: Atraxa's superfriends primer cards in a fill's first 62 rise
 * from 26 to 36 on the `planeswalkers` page (engine plan A1, docs/agents/commander-index.md).
 *
 * Slugs come only from the commander's own `tags`: a guessed slug 403s. Rewritten whole by the
 * index build, beside `commander_support_cards`; removed with the commander's support row.
 */
export const commanderThemeSupport = pgTable("commander_theme_support", {
  commanderOracleId: uuid("commander_oracle_id").notNull(),
  /** EDHREC's tag slug, as `commander_support.tags[].slug` carries it. */
  slug: text("slug").notNull(),
  /** The theme's deck count from the commander's `tags`: what `all` across several themes weights by. */
  deckCount: integer("deck_count").notNull(),
  computedAt: timestamp("computed_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.commanderOracleId, t.slug] }),
  // Named by hand: the generated name runs past Postgres's 63-byte limit (`check:constraints`).
  foreignKey({
    name: "commander_theme_support_commander_fk",
    columns: [t.commanderOracleId],
    foreignColumns: [commanderSupport.commanderOracleId],
  }).onDelete("cascade"),
  check("commander_theme_support_deck_count_check", sql`${t.deckCount} > 0`),
]);

/** A theme page's cards, normalised as `commander_support_cards` is and for the same reason. */
export const commanderThemeSupportCards = pgTable("commander_theme_support_cards", {
  commanderOracleId: uuid("commander_oracle_id").notNull(),
  slug: text("slug").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  // Within the theme's decks. Null when upstream carried none; never 0.
  inclusion: real("inclusion"),
  synergy: real("synergy"),
}, (t) => [
  primaryKey({ name: "commander_theme_support_cards_pk", columns: [t.commanderOracleId, t.slug, t.oracleId] }),
  foreignKey({
    name: "commander_theme_support_cards_theme_fk",
    columns: [t.commanderOracleId, t.slug],
    foreignColumns: [commanderThemeSupport.commanderOracleId, commanderThemeSupport.slug],
  }).onDelete("cascade"),
  // The foreign key to `cards` checks this table on every catalog delete; without it that is a
  // sequential scan of ~450k rows. `commander_support_cards_oracle_idx` exists for the same reason.
  index("commander_theme_support_cards_oracle_idx").on(t.oracleId),
]);

/**
 * A reader's owned-support count per indexed commander: how many of the commander's support cards
 * the reader owns within its colour identity (`ownedSupportTable` in `discovery/candidates.ts`).
 *
 * Stored because computing it is the costly half of `/discover`'s candidate read (~700ms on a
 * 2,926-card collection: 275k support rows), and its inputs move far less often than the page is
 * rebuilt. The page's cache misses on every deck write, and a deck write changes neither input.
 * The rows are valid only for the key in `ownedSupportStamps`. Every commander with at least one
 * owned support card gets a row, not just today's candidates, because which commanders pass the
 * candidate filter changes with the reader's decks; the rest read as 0.
 *
 * No foreign key to `commander_support`: an index copy replaces those rows exactly, and the stamp's
 * index generation is what retires these counts, not a cascade.
 */
export const ownedSupportCounts = pgTable("owned_support_counts", {
  userId: text("user_id").notNull(),
  commanderOracleId: uuid("commander_oracle_id").notNull(),
  ownedSupport: integer("owned_support").notNull(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.commanderOracleId] }),
]);

/** The inputs a reader's `ownedSupportCounts` were computed from: the owned ids, the index build and the catalog refresh. */
export const ownedSupportStamps = pgTable("owned_support_stamps", {
  userId: text("user_id").primaryKey(),
  /** sha256 of the sorted, de-duplicated owned oracle ids, `|` the index generation, `|` the catalog generation. */
  key: text("key").notNull(),
  /** The newest `commander_support.computed_at` and the catalog stamp, in epoch millis, read in the same
   *  statement that wrote the counts. A reading statement compares them against its own snapshot, so
   *  counts from one index build are never served beside another build's candidates. */
  supportMillis: bigint("support_millis", { mode: "number" }),
  catalogMillis: bigint("catalog_millis", { mode: "number" }),
  computedAt: timestamp("computed_at").notNull().defaultNow(),
});

/**
 * A partner PAIR's own EDHREC page, which neither commander's page describes.
 *
 * `commander_support` is keyed per oracle id and `edhrec_cache` carries an FK to `cards`, so
 * a pair row cannot exist in either without a migration — an earlier draft of the spec said
 * "neither is new machinery" and was wrong on both counts.
 *
 * Verified live 2026-09-20 against `atreus-impulsive-son-kratos-stoic-father`: a real 99,794
 * byte page carrying its own composition, its own `bracket_counts`, `num_decks: 13332` and
 * `rank: 159`. A pair DOES have a joint rank and a joint deck count, which is what makes this
 * table worth having rather than approximating.
 *
 * THE BODY IS 98, NOT 99. Its type counts sum to 100 minus two commanders, so every invariant
 * check must use `deckBodySize(hasPartner)` rather than a literal — measured, not assumed.
 */
export const commanderPairSupport = pgTable("commander_pair_support", {
  commanderOracleId: uuid("commander_oracle_id").notNull().references(() => cards.oracleId),
  partnerOracleId: uuid("partner_oracle_id").notNull().references(() => cards.oracleId),
  synergyState: text("synergy_state", { enum: ["ok", "absent", "degraded"] }).notNull(),
  edhrecTotal: integer("edhrec_total"),
  deckCount: integer("deck_count"),
  rank: integer("rank"),
  bracketCounts: jsonb("bracket_counts").$type<Record<string, number>>().notNull(),
  avgLand: integer("avg_land"),
  avgBasic: integer("avg_basic"),
  avgNonbasic: integer("avg_nonbasic"),
  avgCreature: integer("avg_creature"),
  avgInstant: integer("avg_instant"),
  avgSorcery: integer("avg_sorcery"),
  avgArtifact: integer("avg_artifact"),
  avgEnchantment: integer("avg_enchantment"),
  avgPlaneswalker: integer("avg_planeswalker"),
  avgBattle: integer("avg_battle"),
  /**
   * The four role targets for the PAIR, derived from `commander_pair_support_cards`.
   *
   * Here because the basis chain's pair rung is read BEFORE the commander rung, so without
   * them a partner deck resolves `of: "pair"` and gets measured types with no roles beside
   * them — which is the precise disagreement these columns exist to prevent, arriving through
   * the one rung that had been left out.
   *
   * Nullable for the same reason as the commander rung's: a pair row written before this
   * derivation existed carries no figure, and the chain must fall through rather than read a
   * fabricated zero.
   */
  avgRamp: real("avg_ramp"),
  avgDraw: real("avg_draw"),
  avgRemoval: real("avg_removal"),
  avgWipes: real("avg_wipes"),
  /** The pair's label-derived targets, as `commander_support.label_*` are the commander's. */
  labelRamp: real("label_ramp"),
  labelDraw: real("label_draw"),
  labelRemoval: real("label_removal"),
  labelWipes: real("label_wipes"),
  avgCurve: jsonb("avg_curve").$type<Record<string, number>>(),
  computedAt: timestamp("computed_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.commanderOracleId, t.partnerOracleId] }),
  // CANONICAL ORDER IS THE SCHEMA, not a convention a writer might remember: the
  // lexicographically smaller oracle id is always first, so (A,B) and (B,A) cannot both
  // exist. `decks` stores the pair in a MEANINGFUL order — the primary is first — so every
  // read has to normalise before looking here, and this constraint is what makes forgetting
  // that a loud failure rather than a silent miss.
  check("commander_pair_support_order_check",
    sql`${t.commanderOracleId} < ${t.partnerOracleId}`),
  check("commander_pair_support_total_null_check",
    sql`(${t.synergyState} = 'ok') = (${t.edhrecTotal} is not null)`),
]);

/** A pair's own support list — the cards people actually play with THAT pairing. */
export const commanderPairSupportCards = pgTable("commander_pair_support_cards", {
  commanderOracleId: uuid("commander_oracle_id").notNull(),
  partnerOracleId: uuid("partner_oracle_id").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  inclusion: real("inclusion"),
  synergy: real("synergy"),
  /**
   * The card's place in EDHREC's own ordering.
   *
   * Stored because `suggestions-read` ranks by LIST POSITION (`rankOf`), not by inclusion —
   * so a table holding only the two figures could not rebuild `topCards` without silently
   * changing what "top" means.
   */
  position: integer("position").notNull(),
}, (t) => [
  // BOTH constraints are named explicitly, and that is not tidiness.
  //
  // Drizzle derives a name from the table plus every column, and on a composite key over a
  // table with this name that runs to 130 characters. POSTGRES TRUNCATES AN IDENTIFIER AT 63
  // BYTES, and the primary key and the foreign key here truncate to the SAME 63 — so the
  // second `ADD CONSTRAINT` failed with "already exists" and took the whole migration down.
  //
  // Nothing in the repository catches that. `drizzle-kit check` compares its own snapshots,
  // typecheck and lint never see SQL, and the generated file reads perfectly. It surfaces
  // only when the migration RUNS — which, on a real deployment, is the Vercel production
  // build. `pnpm check:constraints` now fails on any generated name over 63 bytes.
  primaryKey({ name: "commander_pair_support_cards_pk",
    columns: [t.commanderOracleId, t.partnerOracleId, t.oracleId] }),
  foreignKey({
    name: "commander_pair_support_cards_pair_fk",
    columns: [t.commanderOracleId, t.partnerOracleId],
    foreignColumns: [commanderPairSupport.commanderOracleId, commanderPairSupport.partnerOracleId],
  }).onDelete("cascade"),
  // Sub-project 3 asks the opposite question — one card, which pairs play it.
  index("commander_pair_support_cards_oracle_idx").on(t.oracleId),
]);

/**
 * The demand cache for a pair nobody has built yet.
 *
 * A separate table rather than re-keying `edhrec_cache`: that one's primary key is a single
 * oracle id with an FK to `cards`, so a pair row cannot exist in it, and re-keying it would
 * rewrite every existing row for the sake of the dozens of pairs anyone has actually played.
 */
export const edhrecPairCache = pgTable("edhrec_pair_cache", {
  commanderOracleId: uuid("commander_oracle_id").notNull().references(() => cards.oracleId),
  partnerOracleId: uuid("partner_oracle_id").notNull().references(() => cards.oracleId),
  payload: jsonb("payload").notNull(),
  fetchedAt: timestamp("fetched_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.commanderOracleId, t.partnerOracleId] }),
  check("edhrec_pair_cache_order_check", sql`${t.commanderOracleId} < ${t.partnerOracleId}`),
]);

/**
 * The measured format staples, per condition.
 *
 * A card is in a condition's floor when it is recommended for at least 50% of that
 * condition's commanders AND played, on average, in at least 20% of their decks. Both axes
 * earn their place and each was defended against a named case rather than an aggregate:
 *
 *   · BREADTH alone admits cards nobody plays. `Temple of the False God` is recommended for
 *     2,296 of 3,279 commanders and played in 12.2% of their decks; a breadth-only floor
 *     puts it beside Sol Ring and tells a new player to run it.
 *   · INCLUSION alone is meaningless globally. `Swords to Plowshares` reads 35.8% breadth
 *     computed across every commander and is a 60.8% white staple — so a global floor
 *     systematically demotes every colour-specific card, and there is NO `all` condition.
 *
 * The 20% bar replaced 25% because 25 discriminated nothing it was defended on: its named
 * case was Temple at 12.2%, which any bar above ~13% excludes. What 25 actually did at the
 * boundary was admit `Swiftfoot Boots` at 32.3% and refuse `Lightning Greaves` at 23.0% —
 * the same card under two names — while dropping a Game Changer from the floor of the
 * identity that plays it most. At 20 the boundary discriminates in both directions:
 * `Teferi's Protection` (20.3%) and `Akroma's Will` (21.0%) admitted, `Cut a Deal` (19.7%)
 * and `Flowering of the White Tree` (19.9%) refused.
 *
 * Basic lands are excluded BY TYPE, never by threshold: `Plains` and `Mountain` top the
 * inclusion ranking at 95%, which is an artifact of appearing only for their own colour.
 */
export const formatStaples = pgTable("format_staples", {
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  /** Exact identity ('C','W','UW',…) or a 'count:N' fallback. See `identityCondition`. */
  condition: text("condition").notNull(),
  /** How many commanders in this condition recommend it. */
  commanders: integer("commanders").notNull(),
  /** The denominator, stored rather than inferred — every figure carries its own. */
  commanderTotal: integer("commander_total").notNull(),
  /** 0-100, the second axis. */
  avgInclusion: real("avg_inclusion").notNull(),
  /**
   * `deck_count`-weighted DISPLAY ORDER only, NEVER a membership test.
   *
   * The distinction is real rather than bookkeeping. Unweighted membership asks "is this
   * recommended for most commanders in this condition" — one commander, one vote. Weighted
   * asks "is it in most decks", which a handful of mega-popular commanders dominate. A floor
   * wants the stable question; a presentation order is free to use the other.
   */
  weightedRank: integer("weighted_rank").notNull(),
}, (t) => [
  primaryKey({ columns: [t.oracleId, t.condition] }),
  // The reader asks "what is the floor for this condition", always.
  index("format_staples_condition_idx").on(t.condition),
]);

/**
 * The composition fallback for a commander with no page of its own.
 *
 * A `GROUP BY` over the same `avg_*` columns — the mean of each count across an identity's
 * commanders, UNWEIGHTED. Each commander in the bucket counts once whatever its deck count,
 * so the target describes the typical ARCHETYPE in those colours rather than the typical
 * DECK: a 50,000-deck commander and a 50-deck one contribute equally. Weighting by
 * `deck_count` would let a handful of popular commanders set the standard for their whole
 * identity, which is the opposite of what a fallback is for.
 *
 * (An earlier draft of this comment said "weighted by `deck_count`" while the derivation
 * never weighted anything — `weight_total` was computed and never read. Corrected rather
 * than implemented: unweighted is the right answer here, and the claim was the drift.)
 *
 * It is an AVERAGE OF AVERAGES either way, and the profile labels it the weaker claim it is:
 * a commander's own page describes decks built with that commander, this describes decks in
 * those colours generally.
 *
 * It matters for two populations. 105 of 3,384 commander-eligible cards are not in the index
 * at all (3.1%) — overwhelmingly newly printed commanders, which is exactly when someone is
 * most eager to build and least able to be told anything. And it covers every deck in the
 * window before a widened index run has populated the per-commander columns.
 */
export const identityComposition = pgTable("identity_composition", {
  /** Same vocabulary as `format_staples`, so one bucket serves the floor and the target. */
  condition: text("condition").primaryKey(),
  avgLand: real("avg_land").notNull(),
  avgBasic: real("avg_basic").notNull(),
  avgNonbasic: real("avg_nonbasic").notNull(),
  avgCreature: real("avg_creature").notNull(),
  avgInstant: real("avg_instant").notNull(),
  avgSorcery: real("avg_sorcery").notNull(),
  avgArtifact: real("avg_artifact").notNull(),
  avgEnchantment: real("avg_enchantment").notNull(),
  avgPlaneswalker: real("avg_planeswalker").notNull(),
  avgBattle: real("avg_battle").notNull(),
  avgCurve: jsonb("avg_curve").$type<Record<string, number>>(),
  /**
   * The same four role targets, for the identity and count rungs of the basis chain.
   *
   * A rung that delivered a type composition with no roles beside it would put measured types
   * next to flat roles on one deck — the exact disagreement §4A.6 of the foundation spec names
   * as the bug.
   *
   * `.default(0)` IS REQUIRED, not cosmetic: `ALTER TABLE ... ADD COLUMN real NOT NULL` with no
   * default FAILS on a populated table, and this one is populated by the time the migration
   * runs. Zero is safe because the very next `db:build:staples` overwrites every row.
   */
  avgRamp: real("avg_ramp").notNull().default(0),
  avgDraw: real("avg_draw").notNull().default(0),
  avgRemoval: real("avg_removal").notNull().default(0),
  avgWipes: real("avg_wipes").notNull().default(0),
  /**
   * The bucket's means of `commander_support.label_*`. NULLABLE, unlike `avg_*` beside them: a
   * bucket none of whose commanders carries a label figure (a database the labelling job has not
   * reached, where the build writes no `label_*`) has no measurement, and a zero there would read as
   * "this identity plays no ramp" to a reader taking the labels basis.
   */
  labelRamp: real("label_ramp"),
  labelDraw: real("label_draw"),
  labelRemoval: real("label_removal"),
  labelWipes: real("label_wipes"),
  /** The bucket's size — the sample bar's own witness. */
  commanders: integer("commanders").notNull(),
  /** How many of them actually carried a composition. The denominator behind the TYPE
   *  averages, and only those. */
  withComposition: integer("with_composition").notNull(),
  /**
   * How many carried ROLE figures — the denominator behind `avg_ramp` and its three siblings.
   *
   * Its own column rather than sharing `with_composition`, because the two populations are
   * genuinely different until one index run has covered both: a commander row written before
   * the role pass existed carries a composition and no roles. Sharing the denominator would
   * publish a mean over ten commanders while the row claimed two hundred.
   */
  withRoles: integer("with_roles").notNull().default(0),
  /**
   * This row was derived from FEWER commanders than a ratified floor requires, and a reader
   * showing its figures owes the player that context.
   *
   * EXACTLY THREE BUCKETS carry it, and the rule selecting them is narrower than "every bucket
   * under the bar": a commander whose exact identity does not clear `MIN_COMMANDERS_PER_CONDITION`
   * AND whose colour-COUNT key does not either. Measured on staging 2026-09-21 over the 3,380
   * commanders that index carries with `synergy_state = 'ok'`: colourless 58, four-colour 16,
   * five-colour 60 — 134 commanders
   * that resolve to no composition row at all today, which is their sum. That measurement
   * filtered on `synergy_state = 'ok'`; the derivation does not, because `build-staples`
   * applies no state filter anywhere by design. The two agree exactly while every row is
   * `ok`, which is true of staging and local-dev today. The 46 quoted for
   * colourless in `countCondition` above is the SAME bucket on the smaller index the
   * ratified floors were measured against; both are true of their own corpus, and neither
   * is a correction of the other.
   *
   * A three-colour identity is deliberately EXCLUDED even though every one of the ten is under
   * the bar, because `count:3` is a ratified row that already serves them — and the basis chain
   * reads the identity rung BEFORE the count rung, so publishing thin exact-identity rows would
   * SHADOW that ratified row for the largest orphan group in the table. A silent basis change,
   * from a measured bucket to a below-bar one, for every three-colour commander.
   *
   * A single global row was rejected on the same measurement: the three differ from each other
   * far more than any of them differs from its own members.
   */
  thin: boolean("thin").notNull().default(false),
  computedAt: timestamp("computed_at").notNull().defaultNow(),
}, (t) => [
  // An average over nothing is not an average. A bucket where no commander carried a
  // composition must not be written at all, rather than written as a row of zeros that a
  // reader would take for a measured target.
  check("identity_composition_witness_check", sql`${t.withComposition} > 0`),
]);

/** The id of the one row. Named so the reader and the writer cannot disagree about it. */
export const CATALOG_ROW_ID = 1;

/**
 * When the card catalog last changed, as one row.
 *
 * Every cached list payload is derived from `cards`, `printings` and `sets` — the browse
 * list carries names and art, the set grid carries a checklist, the rankings carry colour
 * identities — and the catalog refresh writes all three. It cannot invalidate those
 * payloads the way a reader's own write does: `revalidateUserLists` needs a user id, and a
 * weekly job has no list of readers to fan out over. Before this, a refresh's result was up
 * to an hour late for anyone holding a warm entry, which on 2026-09-16 meant a repaired
 * database and a page still drawing the damage (#705).
 *
 * So the generation goes in the cache KEY instead: one row, stamped by each ingest, read
 * through a short-lived cache of its own, and an entry filed under the previous value is
 * never asked for again. A single row rather than a sequence because nothing needs to know
 * how many refreshes there have been — only whether this is the same catalog the entry was
 * built from.
 */
export const catalogRefreshes = pgTable("catalog_refreshes", {
  // One row, forever, and the constraint below is what makes that a fact rather than a
  // convention: a second row would make "the current generation" a question with two
  // answers, and the reader would take whichever Postgres handed back first.
  id: integer("id").primaryKey(),
  refreshedAt: timestamp("refreshed_at").notNull().defaultNow(),
}, (t) => [
  check("catalog_refreshes_single_row_check", sql`${t.id} = 1`),
]);

/**
 * One row per staging BUILD of a replicated catalog job — the commander index or the combo
 * refresh — so a copy to production can refuse a build that did not succeed, or whose catalog
 * moved under it (plan `2026-09-28-card-data-replicate.md`, §3 item 7).
 *
 * The source's own tables cannot answer that: an index build that clears the pair and staples
 * floors can still have refused its role pass or degraded past its 5% ceilings. So a build is
 * bracketed by `db:catalog-build start` before it and `finish` after it, `ok` only on its own
 * success path; a row left with `ok` null or false is a build a copy must never publish. Until the
 * build workflows call it (plan PR 3), no row exists and every copy refuses with "no build".
 *
 * `catalog_fingerprint` is the catalog INPUT fingerprint taken at the START of the build
 * (`src/lib/catalog/fingerprint.ts`). A copy compares it with both catalogs' current one, so a
 * catalog refresh that landed mid-build refuses the copy rather than shipping facts derived from
 * two different catalogs.
 */
export const catalogBuilds = pgTable("catalog_builds", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind").notNull(),
  startedAt: timestamp("started_at").notNull().defaultNow(),
  finishedAt: timestamp("finished_at"),
  ok: boolean("ok"),
  catalogFingerprint: text("catalog_fingerprint").notNull(),
  report: text("report"),
}, (t) => [
  check("catalog_builds_kind_check", sql`${t.kind} in ('index', 'combos')`),
  // A finished build says whether it succeeded; an unfinished one says nothing yet.
  check("catalog_builds_finished_check", sql`(${t.finishedAt} is null) = (${t.ok} is null)`),
  index("catalog_builds_kind_started_idx").on(t.kind, t.startedAt),
]);

/**
 * What this database last ingested of each upstream catalog source, when a `Catalog refresh` leg
 * ingested it from the files its `fetch` job saved (plan `2026-09-28-card-data-replicate.md`,
 * §4a). A leg refuses an artifact whose source is OLDER than the row here, so a re-run of an old
 * artifact cannot roll back what an artifact ingest recorded, while a retry of the same artifact
 * (same date, same hash) goes through as the no-op it is. An ingest that did not come through an
 * artifact (a `Price refresh` dispatch, a local seed) records nothing here. Our own `catalog_refreshes` stamp cannot answer that: it moves
 * on every ingest and every copy, and says nothing about how new upstream's data was.
 */
export const catalogSources = pgTable("catalog_sources", {
  source: text("source").primaryKey(),
  updatedAt: timestamp("updated_at").notNull(),
  sha256: text("sha256").notNull(),
  ingestedAt: timestamp("ingested_at").notNull().defaultNow(),
}, (t) => [
  check("catalog_sources_source_check", sql`${t.source} in ('sets', 'oracle_cards', 'default_cards', 'prices', 'precons')`),
]);

/**
 * The deck notices change log (sub-project 9): one row per bracket-relevant change the weekly
 * ingests publish under the catalog, on its OWN sequence. `catalog_refreshes` cannot key it: it
 * is one overwritten row, and most of its six writers move nothing a verdict reads.
 *
 * A deck's notices are the entries past its reading's `deck_profiles.seen_seq` whose
 * `oracle_ids` its analyzed list wholly holds (`oracle_ids <@ analyzed_oracle_ids`, hence the
 * GIN index), plus `rules` entries past its reading's `rules_version`. A `rules` entry names no
 * cards, and the unique index on its version means it can be written only once however many
 * deploys try.
 *
 * Writers today: the card ingest (`gameChanger`, `notLegal`). The Combo refresh's flag and combo
 * entries and the deploy's `rules` entry are the deck notices plan's PR 3; the kinds are declared
 * here now so the table does not change shape under them. `detail` carries what the entry needs to be read after the row it describes is gone: a
 * removed combo's card names and result (readiness F16), a rule's name and what it now reads.
 *
 * Written only by the ingests and the deploy, never by a player, and never the reason an ingest
 * fails: every write is non-fatal (`src/lib/notices/log.ts`).
 */
export const deckDataChanges = pgTable("deck_data_changes", {
  seq: bigserial("seq", { mode: "number" }).primaryKey(),
  kind: text("kind").notNull(),
  direction: text("direction").notNull(),
  oracleIds: uuid("oracle_ids").array().notNull(),
  detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
  publishedAt: timestamp("published_at").notNull().defaultNow(),
}, (t) => [
  check("deck_data_changes_kind_check",
    sql`${t.kind} in ('gameChanger', 'massLandDenial', 'extraTurns', 'combo', 'rules', 'notLegal')`),
  check("deck_data_changes_direction_check", sql`${t.direction} in ('added', 'removed', 'moved')`),
  index("deck_data_changes_oracle_ids_idx").using("gin", t.oracleIds),
  uniqueIndex("deck_data_changes_rules_version_idx")
    .on(sql`(${t.detail}->>'rulesVersion')`)
    .where(sql`${t.kind} = 'rules'`),
]);

/**
 * Per-account preferences that are not a reading habit. A reading habit —
 * which view, which order — lives in localStorage, because it belongs to the
 * device and re-prompting on a second one costs nothing. This does not: the
 * About page follows the account, and a version marker that lived per device
 * would put the page in front of the same reader on every browser they use.
 *
 * Named for what it is rather than for its one column. A second per-account
 * preference is a column here, not a second table — but it gains none
 * speculatively.
 *
 * `about_version_seen` is the highest ABOUT_VERSION this account has
 * acknowledged by pressing the page's dismiss. 0 is the default and means
 * "never seen", which is every account at launch. A row is written on first
 * dismiss; its absence reads as 0 rather than as an error.
 *
 * `about_seen_ids` records the About entries this reader has seen BY ID, for the
 * entries tied to a feature switch (Hugh, 2026-09-25). Switches flip in any order, so
 * a version number cannot say which of them a reader has met: switch B on and read
 * it, switch A on later, and A must still read as new. `about_version_seen` stays the
 * floor for every entry with no switch, so no row needs a backfill.
 *
 * It carries the `user_data_touch` stamp trigger since 0123: Home and Precons cache the
 * upcoming seen state (`upcoming_seen_codes`) in their payloads, so a dismiss or a Precons
 * visit has to retire them. The trigger fires on any UPDATE, so a writer that may change
 * nothing guards its own update (`markUpcomingSeen` writes only when it adds a key).
 */
export const userPrefs = pgTable(
  "user_prefs",
  {
    userId: text("user_id").primaryKey(),
    aboutVersionSeen: integer("about_version_seen").notNull().default(0),
    aboutSeenIds: text("about_seen_ids").array().notNull().default(sql`'{}'::text[]`),
    /**
     * The mode `/commanders` last opened in by the reader's own choice: `all` (All my cards) or
     * `free` (Free cards only). Null until they first choose, which reads as `all`. Kept per
     * account rather than per browser (Hugh, 2026-09-27), and never backfilled.
     */
    commandersAvail: text("commanders_avail"),
    /**
     * The upcoming-precons arrivals this reader has been shown (`lib/precons/upcoming.ts`): a set
     * code (`trc`) for a set announced, `lists:trc` for its decklists listed, `early:trc:3` for three of its
     * early lists shown (announcements G2; a further list adds `early:trc:4`). Keys only ever
     * accumulate: there are about fifty Commander sets in all, so it needs no pruning.
     */
    upcomingSeenCodes: text("upcoming_seen_codes").array().notNull().default(sql`'{}'::text[]`),
    /**
     * The moments this reader has been shown (discovery R1, `lib/moments/registry.ts`): ids only ever accumulate,
     * since a spent moment never returns, and there are seventeen in all. Written only when an id is added
     * (`spendMomentWrite`), because of the stamp trigger above.
     */
    momentsSpent: text("moments_spent").array().notNull().default(sql`'{}'::text[]`),
    /**
     * The precon suggestions this reader closed with the ✕ (deck messages A11, `lib/precons/suggestion-dismissed.ts`):
     * `<deck id>:<precon file name>`, per deck AND precon, so a different precon crossing the rule later can still
     * suggest. Keys only accumulate (a deck id is never reused). Written only when a key is added
     * (`dismissSuggestionsWrite`), because of the stamp trigger above.
     */
    preconSuggestionsDismissed: text("precon_suggestions_dismissed").array().notNull().default(sql`'{}'::text[]`),
    /**
     * When this reader's first-run tour was spent (discovery R3, `lib/discovery/tour.ts`): written once, only while
     * null (`spendTourWrite`), because of the stamp trigger above, so taking the tour again moves nothing. Null is a
     * tour never taken.
     */
    tourSeenAt: timestamp("tour_seen_at", { withTimezone: true }),
    /**
     * When this reader's card-shop tester thank-you note was spent (`lib/discovery/tester-note.ts`): written once, only
     * while null (`spendTesterNoteWrite`), because of the stamp trigger above. Null is a note never opened.
     */
    testerNoteSeenAt: timestamp("tester_note_seen_at", { withTimezone: true }),
    /**
     * When this reader closed Home's welcome-credits strip for good (welcome credits D2, `lib/payments/welcome-read.ts`):
     * written once, only while null (`dismissWelcomeStripWrite`), because of the stamp trigger above. Null is a strip
     * never closed. Per account, so it holds on every device; a purchase never clears it.
     */
    welcomeStripDismissedAt: timestamp("welcome_strip_dismissed_at", { withTimezone: true }),
    /**
     * When this reader was done being asked for a signature card (avatar handoff G4, `lib/discovery/face-prompt.ts`): a
     * pick, Skip on the first-run row or ✕ on Home's strip. Written once, only while null, because of the stamp trigger
     * above. Null is a reader still to be asked (when they have no face).
     */
    facePromptDoneAt: timestamp("face_prompt_done_at", { withTimezone: true }),
    /**
     * When this reader was done with Help me choose's intro (help-me-choose intro G1, `lib/intake/intro-seen.ts`): their
     * first Find commanders of any kind, or the intro's Hide. Written once, only while null, because of the stamp trigger
     * above. Null is a reader who has not run the tool yet: the intro draws open; set, it draws folded.
     */
    chooseIntroSeenAt: timestamp("choose_intro_seen_at", { withTimezone: true }),
    /**
     * When this reader was done with the Tuning landing's how-to intro (tuning hub R5c G1, `lib/tuning/intro-seen.ts`):
     * their first Suggested changes run, or the intro's Hide. Written once, only while null, because of the stamp trigger
     * above. Null draws the intro open; set, it draws folded.
     */
    tuningIntroSeenAt: timestamp("tuning_intro_seen_at", { withTimezone: true }),
    /**
     * When this reader was done with Guided build's How it works (addendum-guided-wait H4, `lib/guided/intro-seen.ts`): their
     * first drafted (v2) build, or the intro's Hide. Written once, only while null, because of the stamp trigger above. Null
     * draws the intro open; set, it draws folded.
     */
    guidedIntroSeenAt: timestamp("guided_intro_seen_at", { withTimezone: true }),
    /**
     * When this reader's page tours were spent (walkthroughs plan `2026-11-29-walkthroughs.md`, decision 16,
     * `lib/discovery/page-tours.ts`): Collection, their own deck, Friends, a friend's page and Commanders (discovery r4). Each is written once,
     * only while null, because of the stamp trigger above. Null is a tour never taken.
     */
    collectionTourSeenAt: timestamp("collection_tour_seen_at", { withTimezone: true }),
    deckTourSeenAt: timestamp("deck_tour_seen_at", { withTimezone: true }),
    friendsTourSeenAt: timestamp("friends_tour_seen_at", { withTimezone: true }),
    friendPageTourSeenAt: timestamp("friend_page_tour_seen_at", { withTimezone: true }),
    commandersTourSeenAt: timestamp("commanders_tour_seen_at", { withTimezone: true }),
    /**
     * When this reader saw the stops that can play as a catch-up (decisions 17 and 18): Pods on Friends, and a friend's
     * Decks and Spares. Stamped by the tour that showed the stop, or by the catch-up itself, once, only while null.
     * Null with the tour spent is a catch-up owed.
     */
    podsStopSeenAt: timestamp("pods_stop_seen_at", { withTimezone: true }),
    friendDecksStopSeenAt: timestamp("friend_decks_stop_seen_at", { withTimezone: true }),
    friendSparesStopSeenAt: timestamp("friend_spares_stop_seen_at", { withTimezone: true }),
    /** The Collection tour's Update collection stop, the same way (update home T1/T2). Null with the tour spent is a catch-up owed. */
    collectionUpdateStopSeenAt: timestamp("collection_update_stop_seen_at", { withTimezone: true }),
    /**
     * The fewest spare copies of a card this reader offers to friends (menu and Home G3, Settings' Spares
     * stepper, 1 to 9). 1 is every spare, the behavior before the setting existed. Read for a FRIEND only
     * through `src/lib/social/` (`loadFriendSpares`), and written only when it changes, because of the
     * stamp trigger above: the stamp is what moves a friend's `friendGeneration`.
     */
    spareMin: integer("spare_min").notNull().default(1),
    /**
     * Settings' Your decks (friend decks G2): whether friends see this reader's decks at all (on by default), and whether
     * that includes the unfinished ones, New, Draft and Building (off by default). Read for a FRIEND only through
     * `src/lib/social/` (`friendCanSeeDeck`), and written only when they change, because of the stamp trigger above.
     */
    friendsSeeDecks: boolean("friends_see_decks").notNull().default(true),
    friendsSeeUnfinished: boolean("friends_see_unfinished").notNull().default(false),
    /**
     * Settings › Wishlist's Keep my shopping on my wishlist (cart on your wishlist, call 1): off by default. On, the sync
     * (`lib/wishlist/sync.ts`) keeps `wishlist_synced` equal to what Shopping lists for every deck not kept off. Written
     * only when it changes, because of the stamp trigger above.
     */
    wishlistSync: boolean("wishlist_sync").notNull().default(false),
    /**
     * When this reader closed the Wishlist tab's offer of the switch for good (call 2, its ✕). Written once, only while
     * null, because of the stamp trigger above. Null is an offer never closed; the switch itself stays in Settings.
     */
    wishlistOfferDismissedAt: timestamp("wishlist_offer_dismissed_at", { withTimezone: true }),
    /**
     * The news kinds this reader has turned on (menu and Home, `lib/feed/prefs.ts`): kind -> when it was turned on, as
     * an ISO instant. A kind that is off is ABSENT. A kind shows only what arrived after its own instant, so turning one
     * on never backfills. Written only when the map changes (`setFeedKinds`), because of the stamp trigger above.
     */
    feedKinds: jsonb("feed_kinds").$type<Record<string, string>>().notNull().default({}),
    /**
     * The DEFAULT-ON news kinds (`DEFAULT_ON_KINDS`, spare requests G4) this reader turned OFF. A default-on kind is on
     * while it is in `feed_kinds` (since its stamp) or absent from both (since always); listed here, it is off. Written
     * only by a save that changes it (`setFeedKinds`), never on read, because of the stamp trigger above.
     */
    feedKindsDeclined: text("feed_kinds_declined").array().notNull().default(sql`'{}'::text[]`),
    /**
     * The releases whose release-day takeover this reader has seen, by main set code (Set release T1, readiness C28):
     * written once when it opens, on any device, so it never opens again. Append-only.
     */
    releasesSeen: text("releases_seen").array().notNull().default(sql`'{}'::text[]`),
    /**
     * When this reader closed What's new's offer with its ✕ (announcements call 3): an empty choice, which sticks while any kind is on. The
     * offer line stands while the reader has never chosen, which is nothing in `feed_kinds`, nothing in
     * `feed_kinds_declined` and this null (`neverChose`). Closing it turns nothing on or off: the default-on kinds stay
     * on, as for a reader who never chose. Written once, only while null (`closeFeedOffer`), because of the stamp trigger above.
     */
    feedOfferClosedAt: timestamp("feed_offer_closed_at", { withTimezone: true }),
    /**
     * UNUSED since 2026-11-25: the collection's Find a deck call-out (closed with its ✕, tool discovery call 1) was
     * removed and nothing reads or writes this column. Kept, not dropped, so no migration rides that removal.
     */
    findADeckClosedAt: timestamp("find_a_deck_closed_at", { withTimezone: true }),
    /**
     * The news kinds this reader has PUSH on (push notifications, `lib/push/`): the same closed set and the same shape as
     * `feed_kinds`, kind -> when it was turned on, and `isKindOn`'s rule (`spare-request` is on by default). A push kind
     * sends only what arrived after its stamp, so turning one on never pushes yesterday's news. Written only when the map
     * changes, because of the stamp trigger above.
     */
    pushKinds: jsonb("push_kinds").$type<Record<string, string>>().notNull().default({}),
    /** The default-on kinds this reader turned push OFF for; `feed_kinds_declined`'s rule, for `push_kinds`. */
    pushKindsDeclined: text("push_kinds_declined").array().notNull().default(sql`'{}'::text[]`),
    /**
     * When this reader last saw Home's feed: an item created after it is unseen. Null is a feed never seen, every item
     * unseen. Written only when an unseen item exists (`markFeedSeen`), because of the stamp trigger above.
     */
    feedSeenAt: timestamp("feed_seen_at", { withTimezone: true }),
    /**
     * When this reader last saw /friends: a trade match created after it counts on the Friends badge. Apart from
     * `feed_seen_at`, so Home never clears the Friends badge and /friends never clears Home's. Written only when an
     * unseen trade match exists (`markFriendsSeen`), because of the stamp trigger above.
     */
    friendsSeenAt: timestamp("friends_seen_at", { withTimezone: true }),
    /**
     * When this reader last saw the Requests box's withdrawn notices ("Colin withdrew their request"): a withdrawal or a
     * rescinded trade by the other side after it, within the notice window, is unseen. Apart from `friends_seen_at`,
     * which three other paths advance, so a notice is never skipped by a visit that cleared something else. Null is
     * never seen, which the window bounds. Written only when an unseen notice exists (`markWithdrawnSeen`), because of
     * the stamp trigger above.
     */
    withdrawnSeenAt: timestamp("withdrawn_seen_at", { withTimezone: true }),
    /**
     * The store this reader prices in (store preference plan, 2026-11-22): `manapool`, `tcgplayer` or `cardkingdom`.
     * Null until they choose, which reads as Mana Pool, so it needs no backfill. Read by `readerStore` and written by
     * `savePreferredStore` (`src/lib/stores/preference.ts`), and honored for every reader since STORE_PREFERENCE_ENABLED
     * was retired (2026-12-21). A save moves the reader's stamp (`user_data_touch`), so `cachePageForUser`'s payloads redraw in the new store.
     */
    preferredStore: text("preferred_store"),
    /**
     * When this reader first opened the installed app, signed in, on a phone (install onboarding call 7, Hugh
     * 2026-11-15, `lib/pwa/installed.ts`). Set, the header's Install slot draws nothing in any browser of this account,
     * and so neither does any ask that hangs off the slot. Written once, only while null (`markInstalledWrite`), because of the
     * stamp trigger above. Null is an app never opened, which is every account at first, so it needs no backfill.
     */
    installedAt: timestamp("installed_at", { withTimezone: true }),
    /**
     * When this reader first saved a card added from the camera (reward credits, `lib/rewards/grant.ts`): the only server
     * record that a scan happened. Written once, only while null, because of the stamp trigger above. Null is a reader who
     * has not scanned since the column shipped.
     */
    cardScannedAt: timestamp("card_scanned_at", { withTimezone: true }),
    /**
     * When this reader hid Home's Earn free credits (reward credits, `lib/rewards/read.ts`): once, only while null,
     * because of the stamp trigger above. Per account, so it holds on every device; the list stays on /credits.
     */
    rewardsHiddenAt: timestamp("rewards_hidden_at", { withTimezone: true }),
    /** When this reader's launch note was spent (`lib/rewards/launch-note.ts`), written as the tester note's is. */
    launchNoteSeenAt: timestamp("launch_note_seen_at", { withTimezone: true }),
  },
  (t) => [
    check("user_prefs_commanders_avail_check", sql`${t.commandersAvail} in ('all', 'free')`),
    check("user_prefs_preferred_store_check", sql`${t.preferredStore} in ('manapool', 'tcgplayer', 'cardkingdom')`),
    check("user_prefs_spare_min_check", sql`${t.spareMin} between 1 and 9`),
  ],
);

/**
 * When the catalog first showed a set or a precon, written by the ingest that saw it (`lib/catalog/first-seen.ts`).
 * Its own table because `precons` is REPLACED by every ingest, so a stamp on its rows would be lost on the
 * next refresh, and a column on `sets` would fail an ingest that outran its migration.
 *
 * `baseline` marks the rows written by the first run to find none of that `kind`: they were already in
 * the catalog before anything was stamped, so their `first_seen_at` is the day stamping began and says
 * nothing about when they arrived. A reader must not describe one as an arrival.
 */
export const catalogFirstSeen = pgTable(
  "catalog_first_seen",
  {
    kind: text("kind").notNull(),
    key: text("key").notNull(),
    firstSeenAt: timestamp("first_seen_at").notNull(),
    baseline: boolean("baseline").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.kind, t.key] }),
    check("catalog_first_seen_kind_check", sql`${t.kind} in ('set', 'precon')`),
  ],
);

/**
 * Commander Spellbook's combo index, projected to what a bracket verdict needs.
 *
 * Resolved at INGEST, never during a page render: a render must not depend on a third
 * party's uptime or a shared 80 req/min budget, and the per-deck API response is enormous
 * (every card carries six image URLs). So the bulk is walked weekly and slotting becomes a
 * SQL question — the same treatment Scryfall and ManaPool already get.
 */
export const spellbookVariants = pgTable("spellbook_variants", {
  /** Upstream's own id, e.g. "4067-8192". Templates appear in it as a double dash. */
  variantId: text("variant_id").primaryKey(),
  /**
   * Spellbook's opinion about which table a combo suits. STORED AND REPORTED, NEVER A RULE.
   * The vocabulary deliberately echoes WotC's bracket names, which is what makes it look
   * like the answer; it is not. The bulk's own first record — Gilder Bairn + Agatha's Soul
   * Cauldron + Bloom Tender, producing "Infinite mana of colors among permanents you
   * control" — carries `E`, Exhibition, their gentlest tag. Verified on the live bulk
   * 2026-09-20. Whatever this measures it is not whether a combo is infinite.
   */
  bracketTag: text("bracket_tag").notNull(),
  /**
   * Length of `uses` ONLY — never `uses + requires`. A two-`uses` variant that also requires
   * a TEMPLATE is a three-piece combo the deck may not be able to assemble, and counting it
   * as a two-card infinite over-slots the deck. Measured on the live bulk: 2 of 13 two-use
   * variants carry one, so the distinction is load-bearing rather than theoretical.
   */
  cardCount: integer("card_count").notNull(),
  identity: text("identity").notNull(),
  /** Nullable upstream, and kept null — a 0 reads as "nobody plays this". */
  popularity: integer("popularity"),
  /** Feature names, from `produces[].feature.name`. "Infinite mana …", "Win the game". */
  produces: text("produces").array().notNull(),
  /** Template prerequisites, stored so sub-project 3 can surface a near-miss. */
  requiresTemplateIds: integer("requires_template_ids").array().notNull(),
  /**
   * Upstream's `manaNeeded` — the cost to EXECUTE the combo once both pieces are on the
   * battlefield, not the cost to cast them. A pip string like `{2}`.
   *
   * NULLABLE, AND NULL IS NOT MISSING DATA. Measured across 347 variants on 2026-09-21, this
   * is set on 41% — and `manaValueNeeded > 0` agrees on exactly the same 41%, so the other
   * 59% genuinely need NO mana to go off. A reader must draw that as "no mana needed" rather
   * than as a blank, because a free combo is the more dangerous one and an empty slot loses
   * the very fact worth knowing.
   *
   * Sample the feed from more than its head when re-measuring this: the first 52 records
   * report 3%, which reads as broken upstream data and is an artefact of the file's order.
   */
  manaNeeded: text("mana_needed"),
  /** The same cost as a number. Upstream sets it on every record; 0 means the combo is free. */
  manaValueNeeded: integer("mana_value_needed"),
  /**
   * Upstream's `description` — the ordered steps for executing the combo, newline-separated.
   * Set on 100% of the sample (avg 395 chars, max 754), which is why the modal can rely on it.
   */
  steps: text("steps"),
  /**
   * Upstream's `notablePrerequisites` — what must already be true for the combo to work
   * ("You control at least five creatures with different powers"). Set on 64%.
   *
   * This is the field that answers "does this work in MY deck", and Round 2 never asked for
   * it. `easyPrerequisites` is deliberately NOT stored: upstream's own judgement is that those
   * are usually already true, and a line that is nearly always noise costs the modal more than
   * it returns.
   */
  notablePrerequisites: text("notable_prerequisites"),
  computedAt: timestamp("computed_at").notNull().defaultNow(),
}, (t) => [
  // The enum narrows TypeScript only; without this the database takes any text. Same
  // reasoning as `commander_support.synergy_state`. `check:spellbook` asserts upstream still
  // has exactly these seven — not because an added tag would fail an insert (the transform
  // refuses it first and DROPS the variant), but because that drop is silent and would empty
  // this table behind a green job.
  check("spellbook_variants_bracket_tag_check",
    sql`${t.bracketTag} in ('R', 'S', 'P', 'O', 'C', 'E', 'B')`),
  check("spellbook_variants_card_count_check", sql`${t.cardCount} > 0`),
  // The combo reads in `near-miss.ts` (`ownOneQuery`, `ownBothPairsQuery` and the other template-free two-card reads) want only a
  // small slice of this table. The planner, estimating one row, seq-scanned all of it on every open; this partial index names
  // the slice, so the rows are read by key. Its predicate must match those queries' `where`; `spellbook-pair-index.test.ts` pins it.
  index("spellbook_variants_pair_idx").on(t.variantId).where(sql`${t.cardCount} = 2 and cardinality(${t.requiresTemplateIds}) = 0`),
]);

/**
 * Which cards each variant uses. Normalised for the same reason `commander_support_cards`
 * is: the consuming query is always "intersect this deck's oracle ids with variant
 * membership", which is a join Postgres does well and array containment does badly.
 */
export const spellbookVariantCards = pgTable("spellbook_variant_cards", {
  variantId: text("variant_id").notNull()
    .references(() => spellbookVariants.variantId, { onDelete: "cascade" }),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  /**
   * From `uses[].mustBeCommander`. Some pieces only work from the command zone — the Najeela
   * family is the obvious case — so a deck holding the card in its 99 does not assemble that
   * combo, and the join has to know which is which.
   */
  mustBeCommander: boolean("must_be_commander").notNull().default(false),
}, (t) => [
  primaryKey({ columns: [t.variantId, t.oracleId] }),
  // Sub-project 3 traverses this the other way — one card, which combos it enables — and the
  // primary key's leading column cannot serve that.
  index("spellbook_variant_cards_oracle_idx").on(t.oracleId),
]);

/**
 * Card-level bracket facts that are not on a Scryfall card: mass land denial and extra turns.
 *
 * `banned` is deliberately NOT here. WotC's own text puts the banned list UNDER all five
 * brackets as a legality floor rather than inside the bracket system — a banned card does not
 * move a deck's bracket, it makes the deck illegal — and `cards.commander_legal` already
 * answers that completely and locally, where this table's upstream knows about a quarter of the
 * catalog.
 */
export const cardBracketFlags = pgTable("card_bracket_flags", {
  oracleId: uuid("oracle_id").primaryKey().references(() => cards.oracleId),
  massLandDenial: boolean("mass_land_denial").notNull().default(false),
  /** 'spellbook_sweep' | 'oracle_rule' — per flag, because a card can be one by each. */
  massLandDenialSources: text("mass_land_denial_sources").array().notNull().default(sql`'{}'`),
  extraTurn: boolean("extra_turn").notNull().default(false),
  extraTurnSources: text("extra_turn_sources").array().notNull().default(sql`'{}'`),
  /**
   * A tutor: a library search that can find something other than a land (`isTutor`, ruled
   * 2026-09-22). STORED rather than classified at each read because `/collection`, the largest
   * payload in the app, selects no oracle text, and shipping every owned card's text to decide
   * one boolean costs more than the column. The oracle rule is its only source today; the array
   * exists so the table has one shape for every flag and the same check holds for all three.
   */
  tutor: boolean("tutor").notNull().default(false),
  tutorSources: text("tutor_sources").array().notNull().default(sql`'{}'`),
  computedAt: timestamp("computed_at").notNull().defaultNow(),
}, (t) => [
  // A flag and its provenance cannot disagree: true iff at least one source claims it. The
  // verdict owes a reader WHICH classifier made the claim, and that promise is unkeepable the
  // moment a row can say "true, sources: {}" — which is exactly the row a partial publish or a
  // half-written union would leave behind.
  check("card_bracket_flags_mld_sources_check",
    sql`${t.massLandDenial} = (cardinality(${t.massLandDenialSources}) > 0)`),
  check("card_bracket_flags_et_sources_check",
    sql`${t.extraTurn} = (cardinality(${t.extraTurnSources}) > 0)`),
  check("card_bracket_flags_source_values_check",
    sql`${t.massLandDenialSources} <@ array['spellbook_sweep', 'oracle_rule']::text[]
        and ${t.extraTurnSources} <@ array['spellbook_sweep', 'oracle_rule']::text[]`),
  check("card_bracket_flags_tutor_sources_check",
    sql`${t.tutor} = (cardinality(${t.tutorSources}) > 0)
        and ${t.tutorSources} <@ array['oracle_rule']::text[]`),
]);

/**
 * The last analysis computed for a deck, so it survives a reload.
 *
 * WHY A TABLE AND NOT THE CACHE. `cachedDeckProfile` sits in `unstable_cache`, which computes on
 * a miss — there is no way to ask it "do you already have one?" without paying for the answer —
 * expires within an hour, and is retired by any collection write through the user-list tag. The
 * Analysis tab is on a press (Round 4, ruling 7: no auto-run on tab open), so a reader who
 * refreshed lost the verdict and had to press again. A row read on tab open is a head read and a
 * primary-key lookup; nothing is computed.
 *
 * A reading does not lapse (Hugh, 2026-09-23). It is FRESH when `fingerprint` — the list alone,
 * `listFingerprint` — still matches the deck and `dirty` is clear, and STALE otherwise, and a stale
 * reading is still shown, as stale. The `catalog` generation is kept for the change-notices
 * feature and read by nothing today. See `src/lib/profile/stored.ts`.
 *
 * `permits` is the verdict's permitted range at the time — `slotDeck(profile).permits` — stored
 * beside the document for the header and tile bracket chip, which HOLD the last analyzed bracket
 * over an edit (ruling 4). Sorted ascending, 1–5.
 *
 * One row per deck, replaced on every analysis. Cascades with the deck.
 */
export const deckProfiles = pgTable("deck_profiles", {
  deckId: uuid("deck_id").primaryKey().references(() => decks.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  fingerprint: text("fingerprint").notNull(),
  catalog: text("catalog").notNull(),
  profile: jsonb("profile").$type<DeckProfile>().notNull(),
  permits: integer("permits").array().notNull(),
  computedAt: timestamp("computed_at").notNull().defaultNow(),
  /** The `PROFILE_VERSION` the document was built under. A mismatch is not an edit: the next read
   *  recomputes quietly rather than showing the reading as stale. 0 marks a row written before
   *  the column existed, which every version mismatches. */
  profileVersion: integer("profile_version").notNull().default(0),
  /** Set by `touchDeck`, in the edit's own transaction, and cleared by every analysis. */
  dirty: boolean("dirty").notNull().default(false),
  /** The version a commit pinned this analysis to. Null when the reading came from a press. */
  versionId: uuid("version_id").references(() => deckVersions.id, { onDelete: "set null" }),
  /**
   * The deck notices marks (plan D3). `seen_seq` is the change log's head read BEFORE this
   * reading was computed, so an entry published during the compute is still reported.
   * `rules_version` is the bracket-rules version it was computed under. `analyzed_oracle_ids` is
   * the list it analyzed, commanders included: an entry is tested against the cards the reading
   * describes, not the draft (a card added since is `dirty`'s to report). A quiet rebuild keeps
   * all three, and `computed_at`, so it never swallows a notice (brief §6, readiness F4).
   *
   * An EMPTY `analyzed_oracle_ids` marks a legacy row, since every deck holds at least its
   * commander: a pre-0058 deployment still serving during the cutover writes readings with these
   * columns' defaults after the backfill has run. A rebuild fills it rather than carrying it, and
   * the notices read (plan PR 4) takes the deck's current list in its place.
   *
   * `notices_read_seq` is the last entry the player opened the notices at. Reading quiets data
   * notices (the handoff's §3). A re-analysis that RECOMPUTES moves `seen_seq` past them; a press
   * on an unchanged list answers from the store (ruling 5) and moves nothing, until the plan's
   * PR 4 makes such a press recompute when an entry touches the deck (Hugh's H1).
   */
  seenSeq: bigint("seen_seq", { mode: "number" }).notNull().default(0),
  noticesReadSeq: bigint("notices_read_seq", { mode: "number" }).notNull().default(0),
  rulesVersion: integer("rules_version").notNull().default(0),
  analyzedOracleIds: uuid("analyzed_oracle_ids").array().notNull().default(sql`'{}'::uuid[]`),
}, (t) => [
  index("deck_profiles_user_idx").on(t.userId),
  check("deck_profiles_permits_check",
    sql`cardinality(${t.permits}) between 1 and 2 and ${t.permits} <@ array[1,2,3,4,5]`),
]);

/**
 * WHERE A RULES BUMP MOVED EACH DECK (rules history R2, P4: "N of your decks moved"). One row per deck that held a
 * reading when bracket-rules version 2 shipped (Wizards' Dec 14, 2026 post): `from_permits` is the range it read under
 * the old rules, snapshotted by the bracket_rules_dec26 migration from `deck_profiles` before any reading was rebuilt under the new ones;
 * `to_permits` is the range the one-time re-read (`pnpm db:backfill:rules-moves`) found, null until it has run for that
 * deck or when the deck could not be re-read (an illegal or edited list keeps its old reading). The rules page lists the
 * rows whose two ranges differ. Written once, never by a player's press; gone with the deck.
 */
export const bracketRulesMoves = pgTable("bracket_rules_moves", {
  deckId: uuid("deck_id").primaryKey().references(() => decks.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  rulesVersion: integer("rules_version").notNull(),
  fromPermits: integer("from_permits").array().notNull(),
  /** The list the old range was a reading of (`deck_profiles.fingerprint` at the snapshot). The re-read records a new
   *  range only over this same list, clean: a deck edited and re-analyzed since moved by its edit, not by the rules. */
  fromFingerprint: text("from_fingerprint").notNull(),
  toPermits: integer("to_permits").array(),
  recordedAt: timestamp("recorded_at").notNull().defaultNow(),
}, (t) => [
  index("bracket_rules_moves_user_idx").on(t.userId),
]);

/**
 * WHICH ACCOUNT A STRIPE CUSTOMER IS (payments K1, scope §4). One row per account, written when the
 * account first starts a Checkout (K1b). It is the AUTHORITY for who a payment belongs to: the webhook
 * maps a Session's customer through this table, and a Session whose own `client_reference_id` or
 * metadata names someone else is refused, never "fixed" (§5.5). Purged with the account.
 */
export const stripeCustomers = pgTable("stripe_customers", {
  userId: text("user_id").primaryKey(),
  stripeCustomerId: text("stripe_customer_id").notNull().unique(),
  // PURCHASE BLOCK (K2): set when a dispute opens against this account's payment. Only buying is refused
  // (`buyPackAction`); credits already held keep spending. Cleared only by an admin, from the Payments tab
  // (`clearPurchaseBlock`, admin plan A3), which records a `purchase_block_cleared` event.
  purchaseBlockedAt: timestamp("purchase_blocked_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/**
 * Every Stripe event the webhook acted on, by Stripe's own id (scope §5.5). Inserted FIRST, inside the
 * grant's transaction, so a replayed or duplicated delivery conflicts on the key and grants nothing.
 * Holds no account and no payload: the id, the type and when it arrived.
 */
export const stripeEvents = pgTable("stripe_events", {
  eventId: text("event_id").primaryKey(),
  type: text("type").notNull(),
  receivedAt: timestamp("received_at").notNull().defaultNow(),
});

/**
 * The minimum kept of a payment, with NO account id (Hugh, Q6, 2026-10-13): tax and dispute records
 * outlive an account, so this table is kept through the purge on purpose. Stripe's ids, the amounts,
 * the currency, the billing country and the outcome. `unattributed` is a paid Session whose customer
 * maps to no account (deleted between paying and the webhook, §5.5): Hugh refunds it by hand.
 */
export const paymentRecords = pgTable("payment_records", {
  paymentIntentId: text("payment_intent_id").primaryKey(),
  // The Stripe object that paid for the lot: a Checkout Session id for a pack, the INVOICE id for a plan month
  // (the same value as that lot's `credit_grants.external_id`, which is how a refund finds its lot).
  checkoutSessionId: text("checkout_session_id").notNull().unique(),
  amountCents: integer("amount_cents").notNull(),
  taxCents: integer("tax_cents").notNull(),
  currency: text("currency").notNull(),
  country: text("country"),
  status: text("status").notNull(),
  // The charge's cumulative refund (`greatest` on every refund and dispute event), kept with NO account so it
  // survives the purge and covers a payment with no lot. Admin revenue nets it off `amount_cents`.
  refundedCents: integer("refunded_cents").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  check("payment_records_status_check", sql`${t.status} in ('granted', 'unattributed')`),
  check("payment_records_amounts_check", sql`${t.amountCents} >= 0 and ${t.taxCents} >= 0`),
  check("payment_records_refunded_check", sql`${t.refundedCents} >= 0`),
]);

/**
 * One row per dispute on a payment of ours (K2), with NO account id, for the same reason as `payment_records`:
 * dispute records outlive an account, so this table is kept through the purge on purpose. `units_revoked` is
 * what THIS dispute took from the lot, so a win gives back exactly that and no more.
 */
export const paymentDisputes = pgTable("payment_disputes", {
  disputeId: text("dispute_id").primaryKey(),
  paymentIntentId: text("payment_intent_id").notNull(),
  unitsRevoked: integer("units_revoked").notNull(),
  status: text("status").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  closedAt: timestamp("closed_at"),
}, (t) => [
  check("payment_disputes_status_check", sql`${t.status} in ('open', 'won', 'lost')`),
  check("payment_disputes_units_check", sql`${t.unitsRevoked} >= 0`),
  index("payment_disputes_intent_idx").on(t.paymentIntentId),
]);

/**
 * THE PLAN SUBSCRIPTIONS (payments, the subscription PR). One row per Stripe subscription the app created,
 * written by the signed webhook from the subscription AS RETRIEVED from Stripe (`src/lib/payments/subscribe.ts`),
 * never from an event's own copy. It exists so Checkout can refuse a second live subscription and so the
 * billing page can read the plan without a Stripe call. `status` is Stripe's own word; `ended` subscriptions
 * (`canceled`, `incomplete_expired`) are terminal for their id: a resubscribe is a NEW subscription. Per-user,
 * so the account purge deletes it (`PURGE_ORDER`).
 */
export const subscriptions = pgTable("subscriptions", {
  stripeSubscriptionId: text("stripe_subscription_id").primaryKey(),
  userId: text("user_id").notNull(),
  status: text("status").notNull(),
  currentPeriodEnd: timestamp("current_period_end"),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("subscriptions_user_idx").on(t.userId),
]);

/**
 * PAID CREDITS, one row per lot (payments plan, PR L, 2026-10-13). A `plan` lot is a subscription
 * period's credits and a `pack` lot a one-time purchase. A lot is spent by the `model_calls` rows that
 * name it (`credit_grant_id`), counted by the same rule as the allowance minus its 24-hour window
 * (`src/lib/model/credit-rule.ts`), so a refunded run, or a reservation past its TTL, gives its credit
 * back to the lot that funded it with no second refund path. `src/lib/model/allowance.ts` spends it.
 *
 * Plan credits roll over with no cap while the player is subscribed, so a plan lot's `expires_at` is
 * null until the subscription is cancelled, when it becomes the end of the paid period. Pack credits
 * never expire (Hugh, Q8), which the check holds. `revoked_units` is what a refund or a chargeback took
 * back, never more than the lot. `external_id` is the Stripe object that paid for the lot, unique so a
 * replayed webhook cannot grant twice. Purged with the account; unspent credits are forfeited (Q7).
 */
export const creditGrants = pgTable("credit_grants", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  source: text("source").notNull(),
  units: integer("units").notNull(),
  revokedUnits: integer("revoked_units").notNull().default(0),
  // What a refund or dispute wanted back but could not take because it was already spent (K2): the
  // shortfall, set (not added) by each event, for the admin view.
  unrecoveredUnits: integer("unrecovered_units").notNull().default(0),
  // The largest `amount_refunded` (cents) any event has reported for this lot's charge, written as
  // greatest(existing, fetched) under the player's lock (K2). Every refund figure reads THIS, never a raw
  // Stripe snapshot, so an older snapshot delivered late cannot lower a revocation.
  refundedCents: integer("refunded_cents").notNull().default(0),
  expiresAt: timestamp("expires_at"),
  externalId: text("external_id").unique(),
  // Stripe's `billing_reason` on the invoice that paid for a plan lot, stored at fulfilment (`subscription_create`
  // for a subscription's first invoice, `subscription_cycle` for a renewal): history labels "first month" by it
  // and never by a later guess. Null for a pack and a welcome lot.
  billingReason: text("billing_reason"),
  // The Stripe subscription a plan lot belongs to (null for a pack and a welcome lot). Every expiry the webhook writes
  // is scoped to it, so a late event of an old subscription never moves a newer subscription's lots.
  subscriptionId: text("subscription_id"),
  // When an earned lot's message was handed to its player (`src/lib/rewards/read.ts`): one update claims every lot not
  // announced yet, so each is named once, on whichever page is open. Null on every other source.
  announcedAt: timestamp("announced_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  check("credit_grants_source_check", sql`${t.source} in ('plan', 'pack', 'welcome', 'gift', 'earned')`),
  check("credit_grants_units_check", sql`${t.units} > 0`),
  check("credit_grants_revoked_check", sql`${t.revokedUnits} between 0 and ${t.units}`),
  check("credit_grants_unrecovered_check", sql`${t.unrecoveredUnits} between 0 and ${t.units}`),
  check("credit_grants_refunded_check", sql`${t.refundedCents} >= 0`),
  // A pack, an admin's gift and an earned credit never expire, a welcome lot always does, a plan lot may (while subscribed it does not).
  check("credit_grants_pack_never_expires_check", sql`${t.source} = 'plan' or (${t.source} in ('pack', 'gift', 'earned') and ${t.expiresAt} is null) or (${t.source} = 'welcome' and ${t.expiresAt} is not null)`),
  index("credit_grants_user_idx").on(t.userId),
  index("credit_grants_subscription_idx").on(t.subscriptionId),
  // One welcome lot per account, ever (D1): the write is `on conflict do nothing`, so every path is idempotent.
  uniqueIndex("credit_grants_welcome_once").on(t.userId).where(sql`${t.source} = 'welcome'`),
]);

/**
 * The per-player model allowance's ledger, shared by every model feature (deck tuning, the
 * deck synopsis). One row per model RUN, never per HTTP attempt.
 *
 * A row is `reserved` when a run starts, `spent` when it ends with an answer the player sees,
 * and `refunded` on any failure (or, before Stop was removed on 2026-10-12, a Stop) (Hugh, 2026-09-23: only a successful answer spends a
 * unit). `reserved` and `spent` count against the allowance over a rolling 24 hours; a
 * `reserved` row counts because it is a run in flight, which is how two concurrent presses are
 * kept from both taking the last unit. Rows are kept, never deleted: the ledger is also the
 * record of what was spent. `src/lib/model/allowance.ts` is the only reader and writer.
 */
export const modelCalls = pgTable("model_calls", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  feature: text("feature").notNull(),
  // WHO STARTED THE CALL (migration 0082). `player` is a press in the app and the only origin
  // the allowance and the owner's monthly share read; `system` is a batch job (card labels, commander prose)
  // writing ONE summary row per batch so dollars by origin and feature come from one table.
  // Every writer states it; the default only covers a build still serving during a deploy.
  origin: text("origin").notNull().default("player"),
  status: text("status").notNull().default("reserved"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  // THE LEDGER'S METERS (migration 0057). `model` is written at reserve, so a reservation in
  // flight can be priced at its worst case; the rest by `recordModelUsage` whenever the call
  // returned usage, spent or refunded, including an outcome landing after the reaper.
  // Null on every row from before the cap, and on a call that got no response. `cost_micro_usd`
  // is integer micro-dollars from `src/lib/model/prices.ts`; every recorded cost counts toward the
  // month's spend, refunded or not (credits count successes; dollars count everything billed).
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  cacheReadTokens: integer("cache_read_tokens"),
  cacheWriteTokens: integer("cache_write_tokens"),
  model: text("model"),
  costMicroUsd: bigint("cost_micro_usd", { mode: "number" }),
  refundReason: text("refund_reason"),
  // THE PAID LOT THAT FUNDED THE RUN (payments plan, PR L). Null for a run the free allowance funded,
  // which is every row from before it. Set at reserve, never moved: the row's status alone decides
  // whether it still counts against its lot. No `on delete`: the purge deletes calls before lots.
  creditGrantId: uuid("credit_grant_id").references(() => creditGrants.id),
  // THE CREDITS THE RUN COSTS (migration 0205). 1 for every feature but a Suggested changes v2 run,
  // which costs 2 (`RUN_UNITS`, `tuning/v2/charge.ts`), as do Upgrade this precon and a guided v1
  // run (`UPGRADE_UNITS`, `GUIDED_UNITS`), and 0 for the Overview an
  // upgraded precon deck is started with, which its run's 2 credits already paid for (migration 0234,
  // `reserveModelCall`: a player call whose dollars count toward the month and whose credits do not). A guided build v2
  // run costs 3 (`GUIDED_V2_UNITS`, migration 0317). Written at reserve, and lowered
  // only by a settle that charges less (`FEW_UNITS`); every counter over this table sums it, never counts rows. One source funds the whole run.
  units: smallint("units").notNull().default(1),
}, (t) => [
  check("model_calls_units_check", sql`${t.units} between 0 and 3`),
  check("model_calls_feature_check", sql`${t.feature} in ('tuning', 'synopsis', 'intake', 'proposed_cuts', 'fits_read', 'labels', 'prose', 'precon_overview', 'suggested_changes_v2', 'precon_upgrade', 'guided_build')`),
  check("model_calls_origin_check", sql`${t.origin} in ('player', 'system')`),
  check("model_calls_status_check", sql`${t.status} in ('reserved', 'spent', 'refunded')`),
  // WHY a call was refunded, and only a refunded call has a reason. Written by `settleModelCall`; null
  // on every row from before it, and on a refund whose caller did not name one.
  check("model_calls_refund_reason_check", sql`${t.refundReason} is null or ${t.refundReason} in ('failed', 'nothing_valid', 'late_success', 'reaped')`),
  check("model_calls_refund_reason_status_check", sql`${t.refundReason} is null or ${t.status} = 'refunded'`),
  // The allowance's only query: this player's calls inside the window.
  index("model_calls_user_created_idx").on(t.userId, t.createdAt),
  // The admin's month reads, which filter on the month alone.
  index("model_calls_created_idx").on(t.createdAt),
  // A lot's spend, read under the player's lock at every paid reserve.
  index("model_calls_credit_grant_idx").on(t.creditGrantId).where(sql`${t.creditGrantId} is not null`),
]);

/**
 * One provider call under a `model_calls` row (admin brief, locked rule 13): its step, model,
 * effort, meters and cost. A run that calls twice (Look deeper's shortlist and judgement, an
 * overview and its repair) records two parts, each on its own model's rates, while the parent row
 * keeps its role as the allowance's reservation and the month's billed total. Written by
 * `recordModelUsage` in the same statement window that records the parent's meters, and only when
 * those were first recorded, so a retried or late write never adds a second set. Rows from before
 * this table have no parts: readers show them by feature, never split by guesswork. A part is
 * detail of its call and goes with it: deleting a `model_calls` row (every probe cleanup does)
 * deletes its parts.
 */
export const modelCallParts = pgTable("model_call_parts", {
  id: uuid("id").primaryKey().defaultRandom(),
  callId: uuid("call_id").notNull().references(() => modelCalls.id, { onDelete: "cascade" }),
  // Which call in the run: `write`, `repair`, `shortlist`, `judgement`, ... `call` when a
  // single-call feature names none.
  step: text("step").notNull(),
  model: text("model").notNull(),
  // Null when the call set none (the request carried no `effort`): drawn as `not recorded`.
  effort: text("effort"),
  inputTokens: integer("input_tokens").notNull(),
  outputTokens: integer("output_tokens").notNull(),
  cacheReadTokens: integer("cache_read_tokens").notNull(),
  cacheWriteTokens: integer("cache_write_tokens").notNull(),
  costMicroUsd: bigint("cost_micro_usd", { mode: "number" }).notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  check("model_call_parts_effort_check", sql`${t.effort} is null or ${t.effort} in ('low', 'medium', 'high')`),
  index("model_call_parts_call_idx").on(t.callId),
]);

/**
 * The admin's own figures (brief, locked rule 11): the caps that live outside the code.
 * `account_cap_usd` is The 99 workspace cap, set in Anthropic's console (the key keeps its old
 * name; the page reads the workspace's spend from Anthropic's cost report). `org_cap_usd` is the
 * Anthropic org cap, also set in the console (Spend Limits cannot be read). The system ceiling is a
 * ruling. `elsewhere_usd` is RETIRED (the admin cost-report plan, 2026-10-17): it was what this
 * environment's ledger could not see, entered by hand, and nothing reads or writes it now; its rows
 * and their audit are kept, and the key stays in the check so they stay valid. One row per key and UTC
 * month (see `month`); every change is also an `admin_events` `setting_set` row naming that month.
 * `free_credit_alert_usd` is no setting: it is the highest mark the owner was mailed about that month, written by
 * `src/lib/admin/free-credit-alert.ts` alone, with no audit row.
 */
export const adminSettings = pgTable("admin_settings", {
  key: text("key").notNull(),
  // The UTC month (`YYYY-MM`) the value belongs to. A cap or a ceiling holds from its month until a
  // later month's row; a retired `elsewhere` row was that month's figure alone. Keyed by month so a change never
  // rewrites what an earlier month shows, and a ceiling set for a later month leaves this one's.
  month: text("month").notNull(),
  valueMicroUsd: bigint("value_micro_usd", { mode: "number" }).notNull(),
  // The write's own day (a ceiling's, its month's first day); a retired `elsewhere` row's, the day it was read.
  asOf: date("as_of", { mode: "string" }).notNull(),
  note: text("note"),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  check("admin_settings_key_check", sql`${t.key} in ('account_cap_usd', 'system_ceiling_usd', 'elsewhere_usd', 'org_cap_usd', 'free_credit_alert_usd')`),
  check("admin_settings_value_check", sql`${t.valueMicroUsd} >= 0`),
  check("admin_settings_month_check", sql`${t.month} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
  primaryKey({ columns: [t.key, t.month] }),
]);

/**
 * The admin's audit trail (brief, locked rule 5, with the audit's finding 7): append-only, never
 * updated or deleted. Every admin write inserts one row in its own transaction. Each kind's
 * required fields are tied to it by a check constraint, so a membership change and a setting are
 * as representable as an override. `group_id` carries no foreign key: a group can be deleted from
 * a later PR's tables while its history stays.
 */
export const adminEvents = pgTable("admin_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  at: timestamp("at").notNull().defaultNow(),
  actorId: text("actor_id").notNull(),
  kind: text("kind").notNull(),
  switchName: text("switch"),
  scope: text("scope"),
  groupId: uuid("group_id"),
  userId: text("user_id"),
  settingKey: text("setting_key"),
  // The month a `setting_set` wrote (`admin_settings` is keyed by key and month), so an event names
  // the row it changed even after a later write to that row.
  settingMonth: text("setting_month"),
  oldValue: text("old_value"),
  newValue: text("new_value"),
  note: text("note"),
}, (t) => [
  check("admin_events_kind_check", sql`${t.kind} in ('override_set', 'override_cleared', 'group_created', 'group_renamed', 'group_described', 'member_added', 'member_removed', 'setting_set', 'group_allowance_set', 'invites_set', 'invites_topped_up', 'invite_revoked', 'account_revealed', 'group_paid_limit_set', 'credits_granted', 'purchase_block_cleared', 'flyer_code_made', 'flyer_code_revoked', 'launch_date_set', 'launch_list_exported', 'group_deleted', 'lore_piece_saved', 'lore_piece_scheduled', 'lore_piece_unscheduled', 'lore_piece_deleted', 'story_post_matched')`),
  check("admin_events_scope_check", sql`${t.scope} is null or ${t.scope} in ('app', 'group', 'user')`),
  // Each kind names what it changed. A `group_allowance_set` names its group and a change: either
  // side may be null (null is the default daily credits), never both. `group_paid_limit_set` is
  // the same shape for the paid limit (null is `PAID_DAILY_LIMIT`).
  // A `credits_granted` (an admin's gift, admin plan A-R5) names the account, the units (`new_value`) and why (`note`).
  // A `purchase_block_cleared` (A3) names the account and when its block was set (`old_value`, ISO).
  // A `flyer_code_made` (flyer trial 4b) names the sender whose invites the code draws (`user_id`) and the code (`new_value`); its
  // `group_id` is the group the sign-ups join and `note` the store label. A `flyer_code_revoked` names the sender and the code (`old_value`).
  // A `launch_date_set` (flyer admin PR B) names the date before and after (`YYYY-MM-DD`; either side null is "none", never both).
  // A `launch_list_exported` (the CSV PR) is the admin downloading the launch list's addresses; the actor is the whole record.
  // A `group_deleted` (small items 9, A7) names the group and its name (`old_value`), so History can still name it.
  // The Lore kinds (Admin › Lore addendum, clarification 11) name the piece's id in `note` and its title in `new_value`
  // (`old_value` for an unschedule or delete); a `story_post_matched` names the post's URL in `note` and the set code or
  // `none` in `new_value`.
  check("admin_events_fields_check", sql`case ${t.kind}
    when 'override_set' then ${t.switchName} is not null and ${t.scope} is not null and ${t.newValue} is not null
    when 'override_cleared' then ${t.switchName} is not null and ${t.scope} is not null and ${t.oldValue} is not null
    when 'group_created' then ${t.groupId} is not null and ${t.newValue} is not null
    when 'group_renamed' then ${t.groupId} is not null and ${t.oldValue} is not null and ${t.newValue} is not null
    when 'group_described' then ${t.groupId} is not null and (${t.oldValue} is not null or ${t.newValue} is not null)
    when 'member_added' then ${t.groupId} is not null and ${t.userId} is not null
    when 'member_removed' then ${t.groupId} is not null and ${t.userId} is not null
    when 'setting_set' then ${t.settingKey} is not null and ${t.settingMonth} is not null and ${t.newValue} is not null
    when 'group_allowance_set' then ${t.groupId} is not null and (${t.oldValue} is not null or ${t.newValue} is not null)
    when 'invites_set' then ${t.userId} is not null and ${t.oldValue} is not null and ${t.newValue} is not null
    when 'invites_topped_up' then ${t.groupId} is not null and ${t.newValue} is not null and ${t.note} is not null
    when 'invite_revoked' then ${t.userId} is not null
    when 'account_revealed' then ${t.userId} is not null
    when 'group_paid_limit_set' then ${t.groupId} is not null and (${t.oldValue} is not null or ${t.newValue} is not null)
    when 'credits_granted' then ${t.userId} is not null and ${t.newValue} is not null and ${t.note} is not null
    when 'purchase_block_cleared' then ${t.userId} is not null and ${t.oldValue} is not null
    when 'flyer_code_made' then ${t.userId} is not null and ${t.newValue} is not null
    when 'flyer_code_revoked' then ${t.userId} is not null and ${t.oldValue} is not null
    when 'launch_date_set' then ${t.oldValue} is not null or ${t.newValue} is not null
    when 'launch_list_exported' then true
    when 'group_deleted' then ${t.groupId} is not null and ${t.oldValue} is not null
    when 'lore_piece_saved' then ${t.note} is not null and ${t.newValue} is not null
    when 'lore_piece_scheduled' then ${t.note} is not null and ${t.newValue} is not null
    when 'lore_piece_unscheduled' then ${t.note} is not null and ${t.oldValue} is not null
    when 'lore_piece_deleted' then ${t.note} is not null and ${t.oldValue} is not null
    when 'story_post_matched' then ${t.note} is not null and ${t.newValue} is not null
  end`),
  // A group-scoped override names its group, a user-scoped one its user, and app-wide neither.
  check("admin_events_scope_target_check", sql`${t.scope} is null
    or (${t.scope} = 'app' and ${t.groupId} is null and ${t.userId} is null)
    or (${t.scope} = 'group' and ${t.groupId} is not null and ${t.userId} is null)
    or (${t.scope} = 'user' and ${t.userId} is not null and ${t.groupId} is null)`),
  index("admin_events_at_idx").on(t.at),
  // The switch page names a deleted group from its delete event: a small partial index, so that lookup never scans the log.
  index("admin_events_group_deleted_idx").on(t.groupId).where(sql`${t.kind} = 'group_deleted'`),
]);

/**
 * The admin's named groups of accounts (`friends`, `testers`; brief, locked rule 4). A group
 * override in `flag_overrides` applies to every member. Deleting a group takes its members and its
 * overrides with it; its history stays in `admin_events`, which carries no foreign key to it.
 */
export const flagGroups = pgTable("flag_groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  description: text("description"),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  // The group's rolling-24-hour model credits (payments scope Q16). Null: its members take the
  // owner's or the app-wide default (`dailyLimit` in `lib/model/allowance-rule.ts`).
  dailyAllowance: integer("daily_allowance"),
  // The group's paid runs per rolling 24 hours (admin plan A-R1). Null: `PAID_DAILY_LIMIT`
  // (`paidLimit` in `lib/model/allowance-rule.ts`).
  paidDailyLimit: integer("paid_daily_limit"),
}, (t) => [
  check("flag_groups_daily_allowance_check", sql`${t.dailyAllowance} is null or ${t.dailyAllowance} between 1 and 1000`),
  check("flag_groups_paid_daily_limit_check", sql`${t.paidDailyLimit} is null or ${t.paidDailyLimit} between 1 and 1000`),
]);

/**
 * Which group an account is in: at most ONE, by the primary key on `user_id` (admin plan), so a
 * reader's resolution never has two groups to weigh. A move between groups is a remove then an add.
 */
export const flagGroupMembers = pgTable("flag_group_members", {
  userId: text("user_id").primaryKey(),
  groupId: uuid("group_id").notNull().references(() => flagGroups.id, { onDelete: "cascade" }),
  addedBy: text("added_by").notNull(),
  addedAt: timestamp("added_at").notNull().defaultNow(),
}, (t) => [index("flag_group_members_group_idx").on(t.groupId)]);

/**
 * An override of one switch on top of its environment variable (brief, rulings 1 and 2, locked
 * rule 4): app-wide, for a group, or for one account. A row is `on` or `off`; there is no inherit
 * value, because absence is inheritance, and clearing an override deletes its row. Each target holds
 * at most one override per switch (unique with nulls not distinct), so resolution is deterministic.
 * The switch names are the closed set in `src/lib/flags/registry.ts`, plus the deleted switches the
 * CHECK still accepts until their follow-up migration (`PENDING_DROP_SWITCHES`, `pending-drop.ts`).
 *
 * Not a `user_data_touch` table, though it carries `user_id`: an app-wide or group row changes many
 * readers, and a per-row trigger moves one stamp. The cached pages put the reader's RESOLVED switches
 * in their key instead (locked rules 6 and 8), and `check:list-cache` knows the category.
 */
export const flagOverrides = pgTable("flag_overrides", {
  id: uuid("id").primaryKey().defaultRandom(),
  switchName: text("switch").notNull(),
  scope: text("scope").notNull(),
  groupId: uuid("group_id").references(() => flagGroups.id, { onDelete: "cascade" }),
  userId: text("user_id"),
  value: text("value").notNull(),
  note: text("note"),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  check("flag_overrides_switch_check", sql`${t.switchName} in (${sql.raw([...withPendingDrops(SWITCH_NAMES), ALL_FEATURES].map((n) => `'${n}'`).join(", "))})`),
  check("flag_overrides_scope_check", sql`${t.scope} in ('app', 'group', 'user')`),
  // `killed` is the kill switch in the database: off for everyone, beating every other row (`resolve.ts`, `isKilled`).
  check("flag_overrides_value_check", sql`${t.value} in ('on', 'off', 'killed')`),
  check("flag_overrides_killed_scope_check", sql`${t.value} <> 'killed' or ${t.scope} = 'app'`),
  check("flag_overrides_target_check", sql`(${t.scope} = 'app' and ${t.groupId} is null and ${t.userId} is null)
    or (${t.scope} = 'group' and ${t.groupId} is not null and ${t.userId} is null)
    or (${t.scope} = 'user' and ${t.userId} is not null and ${t.groupId} is null)`),
  unique("flag_overrides_target_key").on(t.switchName, t.scope, t.groupId, t.userId).nullsNotDistinct(),
]);

/**
 * One Look deeper read in Help me choose (sub-project 8). It happens before any deck exists, so it
 * cannot hang off a deck's row the way tuning's run and the overview do, and it needs a row of its
 * own because a read that fails must refund (F4): written `pending` with its allowance unit BEFORE
 * the model is called, and settled with that unit in one transaction. A late answer finds it no
 * longer pending and writes nothing. `cancelled` is a read a Stop settled before Stop was removed
 * (2026-10-12); nothing writes it now. `words_hash` is what it was asked: the
 * ask's fingerprint (`readFingerprint`, `lib/intake/the-read.ts`), which covers the words, every
 * filter, the prompt version, the commander list's generation, the player's pool, collection and
 * decks. A repeat of an
 * ask already read gets that read back uncharged, so a read is offered once per ask. `chips` is the
 * retired one-call read's answer: rows written before the two-step read keep it, nothing writes it
 * now, and such a row reads as no read (`loadTheRead`).
 */
export const intakeReads = pgTable("intake_reads", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  wordsHash: text("words_hash").notNull(),
  model: text("model").notNull(),
  /**
   * The model call this read reserved. Null for a free-list run (History): a wordless press that
   * made no call, no reservation and no charge, kept only so History can list it (`recordFreeRun`).
   * Every row a model read wrote has one.
   */
  modelCallId: uuid("model_call_id").references(() => modelCalls.id),
  status: text("status").notNull().default("pending"),
  errorClass: text("error_class"),
  chips: jsonb("chips"),
  /**
   * The read (rework plan, F2): which of its two steps a pending read is in, so the waiting panel
   * can move from the shortlist to the judgement. Null before the first step starts and once the read
   * is settled, however it settled: an outcome or the reaper (or, before 2026-10-12, a Stop).
   */
  phase: text("phase"),
  /** When the read stopped being pending, by any path (an outcome, or the reaper). Null while pending and
   *  on a row from before it. Its difference from `created_at` is how long the read ran. */
  settledAt: timestamp("settled_at"),
  /** The read's settled answer (F9e): the picks and their reasons. Null on a row from the retired
   *  one-call read, whose answer is `chips`. */
  result: jsonb("result"),
  /**
   * The ask this read was made from (History): the results address's query, without its `?` and
   * without the read's id, built on the server from the press's parsed, tag-resolved and capped
   * params (`askOf`). It lets a past run be named and reopened, which the one-way `words_hash`
   * cannot. Player-typed words live in it, so it is read back only to draw: it reaches no prompt.
   * Null on every row from before it, and on a retired-engine row; such a row is never listed.
   */
  ask: text("ask"),
}, (t) => [
  check("intake_reads_status_check", sql`${t.status} in ('pending', 'ok', 'failed', 'cancelled')`),
  check("intake_reads_phase_check", sql`${t.phase} is null or ${t.phase} in ('shortlist', 'judge')`),
  check(
    "intake_reads_error_class_check",
    sql`${t.errorClass} is null or ${t.errorClass} in ('upstream_busy', 'timeout', 'malformed', 'nothing_valid', 'interrupted')`,
  ),
  // One read in flight per player: a second press while one is pending is refused, not queued.
  uniqueIndex("intake_reads_one_pending_idx").on(t.userId).where(sql`${t.status} = 'pending'`),
  index("intake_reads_user_created_idx").on(t.userId, t.createdAt),
]);

/**
 * NOTHING READS OR WRITES THIS TABLE since Stop was removed from Help me choose (2026-10-12); it is
 * kept, empty of new rows, until a later migration drops it. What it was for:
 *
 * A Stop that reached the database before the read it names existed (PR 6, the early Stop). The
 * panel chooses a read's id before its press, so a Stop can name a read whose start has not yet
 * committed; `cancelRead` then finds no row to cancel and leaves this instead, and `startRead`,
 * under the same per-player lock, refuses an id found here before it reserves anything. So a Stop
 * the player pressed never ends in a spent unit, whichever of the two reaches the database first.
 *
 * Keyed by PLAYER and id, never by id alone: the id is chosen by the client, so a key on it alone
 * would let one player's stop stand in for another's, and a Stop told it took would leave the
 * other player's start free to reserve.
 */
export const intakeReadStops = pgTable("intake_read_stops", {
  readId: uuid("read_id").notNull(),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.readId] }),
  index("intake_read_stops_user_created_idx").on(t.userId, t.createdAt),
]);

/**
 * One generation of deck-tuning suggestions (#10). Written `pending` in its own transaction
 * BEFORE the model is called, so a run exists as a fact the moment it starts and survives the
 * player navigating away. Runs are kept, never replaced: the history is the record.
 */
export const deckSuggestionRuns = pgTable("deck_suggestion_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  /** The player's own inputs (list, games, notes, intent, collection). No version inside. */
  inputFingerprint: text("input_fingerprint").notNull(),
  /** Which tool wrote this run: the one shared run record for every Tuning tool (roadmap ruling 3).
   *  Every run from before the column is Suggested changes, which the default says. */
  tool: text("tool").notNull().default("suggested_changes"),
  model: text("model").notNull(),
  // Both versions are STORED, never hashed: a bump reopens the gate as its own reason and
  // never reads as the player having changed their deck.
  promptVersion: integer("prompt_version").notNull(),
  profileVersion: integer("profile_version").notNull(),
  /** The allowance unit this run holds; its outcome write settles it. */
  modelCallId: uuid("model_call_id").notNull().references(() => modelCalls.id),
  status: text("status").notNull(),
  errorClass: text("error_class"),
  droppedCount: integer("dropped_count").notNull().default(0),
  /** The deck's newest version number when the run READ the deck, taken in the same snapshot as
   *  the list it read; null for a deck with no version then, and for runs from before the column.
   *  A later version retires the set. Numbers rather than clocks: a commit's `committed_at` is its
   *  transaction's start, so no timestamp can say whether the run saw it. */
  readVersion: integer("read_version"),
  /** "Kept for this deck"'s own measurement (H35, PR 4a): asked/survived/kept counts, and which
   *  hard filter or structural drop caused an empty result, with the card name a refusal
   *  sentence needs. Null for every run from before this column, and additive — nothing reads it
   *  as a status. */
  validationReport: jsonb("validation_report").$type<ValidationReport>(),
  // Suggested changes v2 (spec 2026-10-27 §8). Null on every v10 run and every Proposed cuts run: a run with a count is v2.
  /** N, the cards in (and out) the player asked for, 1 to 15 (5 to 15 on 2026-12-26 alone, 1 to 20 before that). */
  requestedCount: smallint("requested_count"),
  /** The player's typed request, the same text that went to the model (Hugh, §12 Q5). Purged with the account. */
  requestText: text("request_text"),
  /**
   * Every set id (`actionId`) ever applied from this v2 run, kept after its Undo: a retried or delayed press of an
   * applied-then-undone set finds its id here and writes nothing, while a fresh press can apply the same picks again.
   */
  spentSets: uuid("spent_sets").array().notNull().default(sql`'{}'::uuid[]`),
  /** The bracket choice beside the request (Hugh, §12 Q7; the handoff's Keep / Down / Up), and the bracket it aims at. */
  bracketChoice: text("bracket_choice"),
  bracketTarget: smallint("bracket_target"),
  /** Keep on a deck read as a range: the range's bottom (`BracketAim.low`), so You asked can say "keep 1 or 2". Null otherwise. */
  bracketLow: smallint("bracket_low"),
  /**
   * The list a v2 run read: its own `listFingerprint` (the cards and commanders alone, where `input_fingerprint` hashes
   * games, notes and limits too), and every card id in it, one per copy (`readListCardIds`). Together they let a later
   * read say how many cards the deck has changed by since (`changedCardCount`). Null on v10 runs and on runs from before.
   */
  readListFingerprint: text("read_list_fingerprint"),
  readListCardIds: uuid("read_list_card_ids").array(),
}, (t) => [
  check("deck_suggestion_runs_requested_count_check", sql`${t.requestedCount} is null or ${t.requestedCount} between 1 and 20`),
  check("deck_suggestion_runs_request_text_check", sql`${t.requestText} is null or char_length(${t.requestText}) <= 500`),
  check(
    "deck_suggestion_runs_bracket_check",
    // Both or neither, written out: a CHECK that evaluates to NULL passes, so `in` and `between` alone would let one half in.
    sql`(${t.bracketChoice} is null and ${t.bracketTarget} is null) or (${t.bracketChoice} is not null and ${t.bracketTarget} is not null and ${t.bracketChoice} in ('keep', 'down', 'up') and ${t.bracketTarget} between 1 and 5)`,
  ),
  check(
    "deck_suggestion_runs_bracket_low_check",
    // Spelled out for the same NULL reason: only a Keep, and never above its top.
    sql`${t.bracketLow} is null or (${t.bracketChoice} is not null and ${t.bracketTarget} is not null and ${t.bracketChoice} = 'keep' and ${t.bracketLow} between 1 and ${t.bracketTarget})`,
  ),
  check("deck_suggestion_runs_tool_check", sql`${t.tool} in ('suggested_changes', 'proposed_cuts')`),
  check(
    "deck_suggestion_runs_status_check",
    sql`${t.status} in ('pending', 'ok', 'failed', 'cancelled')`,
  ),
  check(
    "deck_suggestion_runs_error_class_check",
    // `locked_only` (Locked, F10): every suggestion cut a card the player locked, so the empty
    // result says that rather than `ungrounded`'s three causes. Refunded like every failure.
    sql`${t.errorClass} is null or ${t.errorClass} in ('upstream_busy', 'timeout', 'malformed', 'ungrounded', 'interrupted', 'locked_only')`,
  ),
  // The constraint that makes a second concurrent run on one deck impossible: the loser of the
  // race gets a unique violation, not a second run. Partial, so a deck accumulates any number
  // of finished runs. Same predicate form as printings_flavor_name_idx.
  uniqueIndex("deck_suggestion_runs_one_pending_tool_idx")
    .on(t.deckId, t.tool)
    .where(sql`${t.status} = 'pending'`),
  index("deck_suggestion_runs_deck_created_idx").on(t.deckId, t.createdAt),
  index("deck_suggestion_runs_user_created_idx").on(t.userId, t.createdAt),
]);

/** `decks.precon_upgrade_undo`: one deck-page Upgrade precon Apply, as its Undo needs it (`src/lib/precons/upgrade/deck-apply.ts`). */
export type PreconUpgradeUndo = {
  runId: string;
  /** When Apply ran (ISO): a reservation another deck took on a cut card after it means Undo would take that copy back. */
  appliedAt: string;
  /** The deck's newest version when Apply ran (null: none, a linked brew). A different one at Undo means a commit since. */
  versionId: string | null;
  /** `built_from_upgrade_id` before Apply set it. */
  priorUpgradeId: string | null;
  before: { commanderOracleId: string; partnerOracleId: string | null; cards: { oracleId: string; quantity: number; auto: boolean }[] };
  after: { commanderOracleId: string; partnerOracleId: string | null; cards: { oracleId: string; quantity: number }[] };
  /** The cards Apply took out of the 99, with what the deck said about each. */
  proxies: string[];
  printings: { oracleId: string; setCode: string; collectorNumber: string; createdAt: string; updatedAt: string }[];
  assignments: { userId: string; oracleId: string; copies: number; createdAt: string }[];
};

/** What an apply changed, so undo can put back exactly that — not an approximation of it. */
export type ApplySnapshot = {
  /** The cut's row before the apply; null when the suggestion had no cut. */
  cut: { quantity: number; auto: boolean; proxied: boolean } | null;
  /** The add's row before the apply; quantity 0 when the deck did not hold it. Null for a CUT
   *  line (two lists), which adds nothing. */
  add: { quantity: number; auto: boolean } | null;
  /** Suggested changes v2 (Small items 4, item 2): the addition's copy was pulled out of another deck in the same apply.
   *  The source's draft row as the pull found it (null when that draft had already cut the card), so Undo all can put it
   *  back and give the release up (`apply-set.ts`). Absent on every other apply. */
  pull?: {
    sourceDeckId: string; draft: { quantity: number; auto: boolean } | null;
    /** The source's newest version when the pull was made: a newer one at undo means the source committed since. */
    versionId?: string;
    /** The release row's `createdAt` as the pull left it (ISO): a different one at undo is a later pull's release under
     *  the same key, which this undo must not give back. */
    release?: string | null;
    /** The source's printing pick for the card, when the pull took its last copy and the prune dropped the pick. */
    printing?: { setCode: string; collectorNumber: string } | null;
  };
  /** Suggested changes v2: the addition's row on the deck's Maybeboard before the apply (its date as ISO). Entering the deck
   *  deletes that row (`deck_cards_forget_maybe`), so Undo all writes it back. Absent for a card that was not on it. */
  maybe?: { source: string; addedAt: string };
};

export type TuningCitation = {
  // "notes" (H35, PR 4b): the player's free-text "Additional notes" for that run, distinct from
  // a per-game "note" and from the deck's standing "intent" (description).
  // "focus" (strategy focus): how far an addition moves the deck's focus, written by the app after validation, never
  // by the model (`strategyChips`).
  // "request" (Suggested changes v2): the run's typed request, the v2 name for "notes". A v10 run keeps "notes".
  kind: "games" | "note" | "decklist" | "intent" | "mix" | "notes" | "request" | "focus";
  /** Rendered by the card. Never a percentage, never a net figure. */
  value: string;
};

export const deckSuggestionItems = pgTable("deck_suggestion_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id").notNull().references(() => deckSuggestionRuns.id, { onDelete: "cascade" }),
  // uuid, matching cards.oracleId: a suggestion for a card the catalog does not hold cannot
  // be stored at all.
  // Nullable since the two lists (sub-project 8, migration 0089): an ADDITION carries only its add,
  // a CUT only its cut, each with its own rationale. A row from before it carries both, the
  // swap the earlier contract asked for; `deck_suggestion_items_one_card_check` holds that at least
  // one is set.
  addOracleId: uuid("add_oracle_id").references(() => cards.oracleId),
  cutOracleId: uuid("cut_oracle_id").references(() => cards.oracleId),
  rationale: text("rationale").notNull(),
  rationaleShort: text("rationale_short").notNull(),
  evidence: jsonb("evidence").$type<TuningCitation[]>().notNull(),
  position: integer("position").notNull(),
  verdict: text("verdict").notNull().default("pending"),
  verdictAt: timestamp("verdict_at"),
  // The deck's permitted brackets with this swap applied, when that differs from its permits
  // without it; null when the swap moves nothing. Computed by the app through slotDeck, never
  // by the model. A suggestion that moves the bracket is shown, flagged (Hugh, 2026-09-23).
  bracketAfter: integer("bracket_after").array(),
  // Written by the apply, read and cleared by the undo. Null until applied.
  undoSnapshot: jsonb("undo_snapshot").$type<ApplySnapshot>(),
  // Suggested changes v2. The player's pick, kept across leaving the page and an Undo (the handoff: "picks kept").
  picked: boolean("picked").notNull().default(false),
  // The one apply this item was written by (spec §7a): one id per applied set, which its one Undo reverts.
  applySet: uuid("apply_set"),
}, (t) => [
  check(
    "deck_suggestion_items_verdict_check",
    sql`${t.verdict} in ('pending', 'accepted', 'dismissed')`,
  ),
  check(
    "deck_suggestion_items_one_card_check",
    sql`${t.addOracleId} is not null or ${t.cutOracleId} is not null`,
  ),
  index("deck_suggestion_items_run_position_idx").on(t.runId, t.position),
  index("deck_suggestion_items_run_apply_set_idx").on(t.runId, t.applySet).where(sql`${t.applySet} is not null`),
]);

/**
 * One proposed cut (Proposed cuts, model tier): a card the model says the deck can spare, with its
 * reason and the validated cites that reason rests on. Written by the run that produced it, in the
 * same transaction that marks the run `ok`. A cut has no add, so it does not share
 * `deck_suggestion_items`, whose `add_oracle_id` is not null.
 */
export const deckCutItems = pgTable("deck_cut_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id").notNull().references(() => deckSuggestionRuns.id, { onDelete: "cascade" }),
  cutOracleId: uuid("cut_oracle_id").notNull().references(() => cards.oracleId),
  reason: text("reason").notNull(),
  /** The cites the validator checked against the facts, as the model stated them. */
  evidence: jsonb("evidence").$type<CutCite[]>().notNull(),
  position: integer("position").notNull(),
  verdict: text("verdict").notNull().default("pending"),
  verdictAt: timestamp("verdict_at"),
  /** The card's row as the cut found it (migration 0087), so Undo puts back exactly that and refuses
   *  over a deck that has moved since. Null until the cut is pressed, and again after an Undo. */
  undoSnapshot: jsonb("undo_snapshot").$type<ApplySnapshot>(),
}, (t) => [
  check(
    "deck_cut_items_verdict_check",
    sql`${t.verdict} in ('pending', 'accepted', 'dismissed')`,
  ),
  index("deck_cut_items_run_position_idx").on(t.runId, t.position),
]);

/**
 * One applied Improve my mana trade: a basic cut for a staple, written by the apply and deleted by its
 * Undo, or by the player's next apply once a day old (`TRADE_SNAPSHOT_RETENTION`): its Undo lives only in
 * the deck visit. It exists only to hold the undo snapshot, as `deck_cut_items` and `deck_suggestion_items` hold
 * theirs; a trade is free and has no run, and both of those tables need one (a run carries a paid
 * `model_call_id`), so neither can hold it. No `user_data_touch` trigger: neither Home nor `/decks`
 * reads it (`check:list-cache`); the deck's own change is stamped by `touchDeck`.
 */
export const manaTradeApplies = pgTable("mana_trade_applies", {
  id: uuid("id").primaryKey().defaultRandom(),
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  cutOracleId: uuid("cut_oracle_id").notNull().references(() => cards.oracleId),
  addOracleId: uuid("add_oracle_id").notNull().references(() => cards.oracleId),
  /** The two rows as the apply found them, so Undo puts back exactly that. */
  undoSnapshot: jsonb("undo_snapshot").$type<ApplySnapshot>().notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  index("mana_trade_applies_deck_idx").on(t.deckId),
  // The retention delete each apply makes (`mana-trade.ts`): the player's rows older than a day.
  index("mana_trade_applies_user_created_idx").on(t.userId, t.createdAt),
]);

/**
 * One FREE Tuning tool pass (tuning hub PR 2, History): what a tool counted for one version of the
 * list, recorded the first time that count is read for that list. Paid runs are already one row
 * each in `deck_suggestion_runs`, whose `model_call_id` is not null and settles an allowance, so a
 * free pass does not belong there. ONE ROW PER TOOL PER LIST VERSION (`list_fingerprint`): a
 * re-read of the same list writes nothing (`on conflict do nothing`), so History draws one free
 * row per list the reader counted, not one per visit. No `user_data_touch` trigger: neither Home
 * nor `/decks` reads it (`check:list-cache`).
 */
export const deckToolCounts = pgTable("deck_tool_counts", {
  id: uuid("id").primaryKey().defaultRandom(),
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  tool: text("tool").notNull(),
  /** The tool's own input fingerprint for the list it counted. */
  listFingerprint: text("list_fingerprint").notNull(),
  /** The deck's newest version number when the count read the list; null for a deck with none. */
  readVersion: integer("read_version"),
  /** What the count found, in the tool's own shape (`ToolCountSummary`). */
  summary: jsonb("summary").$type<ToolCountSummary>().notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  // `mana_help`: one Improve-my-mana help read (a color's trades and staples), so History can reopen it.
  check("deck_tool_counts_tool_check", sql`${t.tool} in ('proposed_cuts', 'mana_balance', 'mana_help')`),
  unique("deck_tool_counts_deck_tool_fingerprint_key").on(t.deckId, t.tool, t.listFingerprint),
  index("deck_tool_counts_deck_created_idx").on(t.deckId, t.createdAt),
]);

/**
 * One stand-in taken in the Shopping view (swap tools, sub-project 4), so it can be undone.
 *
 * Tuning keeps its undo on the suggestion row it applied, and a Shopping take has no such row, so a
 * take writes one here. It is the same act as tuning's Apply (ruling 7), through the same body
 * (`src/lib/swaps/draft-swap.ts`): cut one copy, add one, and the snapshot of the two rows as they
 * were, which Undo swap restores only over the deck the take left.
 *
 * `add_was_free` is the TAKE's own read of whether the added copy was spare, not the list's: the
 * receipt says "your free copy" about the copy the take actually used.
 */
export const deckSwaps = pgTable("deck_swaps", {
  id: uuid("id").primaryKey().defaultRandom(),
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  cutOracleId: uuid("cut_oracle_id").notNull().references(() => cards.oracleId),
  addOracleId: uuid("add_oracle_id").notNull().references(() => cards.oracleId),
  addWasFree: boolean("add_was_free").notNull(),
  snapshot: jsonb("snapshot").$type<ApplySnapshot>().notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  /** Set by Undo swap. A swap undone once cannot be undone again. */
  undoneAt: timestamp("undone_at"),
}, (t) => [
  index("deck_swaps_deck_idx").on(t.deckId),
]);

/**
 * One generation of a deck's synopsis (sub-project 6). Kept, never replaced: the history is the
 * record, and the eval harness counts outcomes from it. The draft's synopsis is the newest `done`
 * run whose content has at least one section that passed checking.
 *
 * Written `pending` in the same transaction that reserves the player's allowance unit
 * (`model_call_id`), BEFORE the model is called, and settled to `done` in the transaction that
 * settles the unit. A pending run older than `SYNOPSIS_REAPER_CUTOFF_MS` was abandoned; the
 * read-time reaper writes it `done` with outcome `interrupted` and refunds its unit, so a crash
 * never locks the deck out.
 *
 * `fingerprint` is `listFingerprint`, the list alone, and REUSE IS KEYED ON IT ALONE (Hugh,
 * ruling B, 2026-09-23): a synopsis written under an older `contract_version` keeps showing until
 * the list changes. The contract version is stored so outcomes under two contracts can be told
 * apart, never to stale a row.
 *
 * `input_tokens` / `output_tokens` are NULLABLE: the model client reports usage only for a reply
 * it returns, so a failed run records none, and after the client's one retry it reports the
 * second attempt alone, so a retried success understates its cost by the first.
 */
export const deckSynopses = pgTable("deck_synopses", {
  id: uuid("id").primaryKey().defaultRandom(),
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  fingerprint: text("fingerprint").notNull(),
  contractVersion: integer("contract_version").notNull(),
  model: text("model").notNull(),
  /**
   * The allowance unit this run holds; its outcome write settles it. NULL only on an overview a precon
   * start CARRIED OVER (`precon_file` set): no model was called for this deck, so there is no unit, and
   * every reader that counts calls (the allowance, `freeRunsFor`, admin costs) reads `model_calls` and
   * so never counts it.
   */
  modelCallId: uuid("model_call_id").references(() => modelCalls.id),
  /**
   * The plain precon whose pre-written overview (`precon_synopses`) this row copies, set only on that
   * carry-over. No FK: the precon ingest replaces `precons` whole, as `decks.built_from_precon` notes.
   */
  preconFile: text("precon_file"),
  status: text("status").notNull().default("pending"),
  /** Null while pending. */
  outcome: text("outcome"),
  /** Every section's verdict and the content of those that passed. Null unless the reply parsed. */
  content: jsonb("content").$type<CheckedSynopsis>(),
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  /** The run a section retry built on: its passing sections are carried over byte for byte. */
  retryOf: uuid("retry_of").references((): AnyPgColumn => deckSynopses.id, { onDelete: "set null" }),
  /**
   * The change log head the analysis this overview was written from had seen (plan D11). A
   * notice-driven re-analysis (Hugh's H1, the plan's PR 4) keeps the list and moves only the data,
   * so the overview is marked
   * possibly out of date when this is below the reading's `seen_seq`. 0 for every overview
   * written before the log existed, which the log's first entry therefore dates correctly.
   */
  seenSeq: bigint("seen_seq", { mode: "number" }).notNull().default(0),
  /**
   * The HTTP status the model call's last attempt failed with, when it failed with one: what tells
   * an overloaded upstream (429, 5xx) from a request it refused (401, 404) on the row itself,
   * without a log. Null for every other outcome and for a failure that carried no status.
   */
  errorStatus: integer("error_status"),
  /**
   * What was wrong with the run's first answer. The repair, a second call about as dear as the first, follows unless too
   * little of the deadline is left; the run's repair part in `model_call_parts` says whether it did. Null is not a pass by
   * itself: it is also a section's Try again, a run with no first answer, a carried-over row and any run before 2026-12-25.
   * Beside `content`, not in it: `content` is what a reader is sent.
   */
  firstDraft: jsonb("first_draft").$type<FirstDraftFaults>(),
  /** The player's note (`decks.win_note`) the run was written from, so a note saved since offers a rewrite (`noteMoved`). Null when there was
   *  none, on a carried-over row and on every run before 2026-12-25. Beside `content`, not in it: `content` is what a reader is sent. */
  winNote: text("win_note"),
}, (t) => [
  check("deck_synopses_status_check", sql`${t.status} in ('pending', 'done')`),
  // A run without an allowance unit is a carried-over precon overview, and nothing else is.
  check("deck_synopses_call_or_precon_check", sql`(${t.modelCallId} is null) = (${t.preconFile} is not null)`),
  check(
    "deck_synopses_outcome_check",
    sql`(${t.status} = 'pending') = (${t.outcome} is null)
        and (${t.outcome} is null or ${t.outcome} in ('survived', 'refused', 'malformed', 'upstream_busy', 'upstream_rejected', 'timeout', 'interrupted'))`,
  ),
  // One run in flight per deck: the loser of a double press gets a unique violation, not a
  // second run and a second charge. Same partial form as deck_suggestion_runs.
  uniqueIndex("deck_synopses_one_pending_idx").on(t.deckId).where(sql`${t.status} = 'pending'`),
  index("deck_synopses_deck_created_idx").on(t.deckId, t.createdAt),
]);

/**
 * A version's synopsis: the one written for exactly the list that version froze, copied at the
 * commit and never after (Hugh, 2026-09-23; `SYNOPSIS-modal.md` §4.4, "written for version 3 when
 * it was committed"). Inserted once, if absent, and never updated, so it never goes stale and a
 * later rewrite of the draft cannot reach it.
 */
export const deckVersionSynopses = pgTable("deck_version_synopses", {
  versionId: uuid("version_id").primaryKey().references(() => deckVersions.id, { onDelete: "cascade" }),
  synopsisId: uuid("synopsis_id").notNull().references(() => deckSynopses.id, { onDelete: "cascade" }),
});

/**
 * Where a label run accumulates before it is allowed to publish.
 *
 * **The staging table is what makes REFUSING possible.** A run must leave the previous
 * labels standing and exit non-zero when its returned-card count falls below the floor —
 * and that is unachievable if each batch upserts into `card_labels` as it lands, because a
 * floor failure at batch 2,600 would have already published 2,599 batches while the plan
 * claims the previous set is untouched. This is the shape #704 arrived at for the printings
 * denominators, after a refused run there blanked every set's `base_set_size` behind a
 * green job.
 *
 * The publish is then `delete` + `insert ... select` in ONE transaction rather than a
 * per-row upsert, so a reader never sees a mixture of two runs.
 *
 * Rows are scoped by `run_id` and are not a cache: a finished run's rows are the evidence
 * of what it published, and the next run clears its own id before staging into it.
 */
export const cardLabelsStaging = pgTable("card_labels_staging", {
  runId: text("run_id").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId, { onDelete: "cascade" }),
  labels: jsonb("labels").$type<Job[]>().notNull(),
  model: text("model").notNull(),
  promptVersion: text("prompt_version").notNull(),
  inputHash: text("input_hash").notNull(),
  labelledAt: timestamp("labelled_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.runId, t.oracleId] }),
  index("card_labels_staging_run_idx").on(t.runId),
]);

/**
 * One INTENT to submit a chunk of cards, written before `batches.create` is called.
 *
 * **Keyed on a key we choose, not on the provider's `batch_id`, and that is the whole
 * point.** Anthropic assigns `batch_id` only when `create` RETURNS, so a row keyed on it
 * cannot be written first — and a process that dies between a successful `create` and the
 * insert leaves no durable trace at all. The next dispatch sees nothing in flight,
 * re-submits the same work and PAYS TWICE, which is the exact failure this table exists to
 * prevent. The plan says so in Task 2: reconcile INTENTS, not only reservations.
 *
 * **One provider batch holds MANY chunks.** `batches.create({ requests })` takes every
 * chunk for a model at once and returns a single `batch_id` for all of them, so the id is
 * SHARED down the rows of that model's run and cannot be globally unique. `custom_id`
 * carries that role instead: it identifies one request, across every batch AND every run.
 * An earlier version of this table put a global `unique` on `batch_id`, which would have
 * rejected every chunk row after the first and made this table unusable by the submitter it
 * exists for.
 *
 * The row stays per CHUNK rather than per provider batch, because reconciliation is per
 * request: a returned `custom_id` has to map back to the card names that request asked
 * about, and a batch can have some requests succeed while others fail.
 *
 * `intent_key` is `{run_id}:{model}:{chunk}`, deterministic from the run's own plan, so a
 * resumed run computes the same key for the same work and finds its own intent rather than
 * creating a second one.
 *
 * **An intent with a null `batch_id` is AMBIGUOUS, not empty.** The `create` may have
 * succeeded with the id lost, so a resumed run must not simply re-submit: it lists the
 * provider's recent batches and matches on the `custom_id`s it chose, which are recorded
 * here and are globally unique precisely so that match cannot be ambiguous. Only a chunk with no matching provider request is re-submitted; one that cannot be
 * resolved either way is marked `abandoned` and reported, because a silent re-submission is
 * how the double charge happens.
 *
 * In the database rather than a file, because `out/batches.json` does not survive the CI
 * runner that wrote it.
 */
export const cardLabelBatches = pgTable("card_label_batches", {
  intentKey: text("intent_key").primaryKey(),
  runId: text("run_id").notNull(),
  model: text("model").notNull(),
  /**
  * This request's id, as SENT — what a returned result is matched on.
  *
  * **Globally unique, which means it must embed a run token.** The sample sends
  * `${modelKey}-${chunk}` (`sonnet-0`, `sonnet-1`), reused by every run — so a recovery
  * that lists the provider's batches looking for `sonnet-0` finds it in as many batches as
  * there have been runs, and may adopt an older run's result as this run's or re-submit a
  * chunk already paid for. That defeats the double-charge protection this table exists for,
  * so the uniqueness is declared here and 3b must generate ids that satisfy it.
  *
  * Kept SHORT — a run token rather than the full run id, which is a 29-character timestamp
  * — because the provider caps this field's length.
  */
  customId: text("custom_id").notNull().unique(),
  /** The card names this chunk asked about, so a resumed run can reconcile by face. */
  asked: jsonb("asked").$type<string[]>().notNull(),
  /** Null until `batches.create` returns, then SHARED by every chunk in that batch. */
  batchId: text("batch_id"),
  status: text("status").notNull().default("intended"),
  /**
   * The `LABEL_PROMPT_VERSION` the request was built under, written with the intent.
   *
   * Two rules read it. The spend cap sums a whole budget family's batches (`familySpend`), and a
   * row's cost is only comparable within one prompt version; and a run may collect, and plan
   * around, another run's open batch only when it was asked under the prompt this run would ask,
   * or it would stage one prompt's answer under another's hash. Nullable because every row written
   * before it has no record, and such a row counts for nothing in either rule rather than being
   * guessed into one.
   */
  promptVersion: text("prompt_version"),
  /**
   * Each asked card's `labelInputHash` AT REQUEST TIME, by name, written with the intent.
   *
   * A batch can stay pending across a daily catalog refresh, so a card's text may move between
   * the request and its collection. The collect stages a card only while its current hash still
   * equals this one; a card that moved is left for the next plan, because its answer describes
   * text the catalog no longer holds. Null on every row written before it, which the collect
   * reads as "no record" and stages as it always did.
   */
  askedHashes: jsonb("asked_hashes").$type<Record<string, string>>(),
  /**
   * MEASURED token usage, written when the batch collects. Null until then.
   *
   * These exist so the wave sizing can read what a run has ACTUALLY spent rather than what
   * its committed requests could have cost. The difference decides whether the run can
   * finish at all: over 2,653 requests, sizing waves against committed worst case exhausts
   * the budget after the first wave (it books ~$25 against a real ~$6) and leaves 2,253
   * requests unsent, while sizing against measured spend converges in seven waves on the
   * $41 the sample projected.
   *
   * Deriving this from staged card counts at the sample's per-card rate was the alternative
   * and is refused: the whole point of measuring between waves is to catch a run costing MORE
   * than the sample predicted, and an estimate computed from the sample's own rate cannot
   * disagree with the sample by construction.
   */
  inTokens: integer("in_tokens"),
  outTokens: integer("out_tokens"),
  cacheWriteTokens: integer("cache_write_tokens"),
  cacheReadTokens: integer("cache_read_tokens"),
  intendedAt: timestamp("intended_at", { withTimezone: true }).notNull().defaultNow(),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  collectedAt: timestamp("collected_at", { withTimezone: true }),
}, (t) => [
  index("card_label_batches_run_idx").on(t.runId),
  check(
    "card_label_batches_status_check",
    sql`${t.status} in ('intended', 'submitted', 'in_progress', 'collected', 'expired', 'failed', 'abandoned')`,
  ),
  // A status past `intended` asserts the provider accepted the batch, so it MUST carry the
  // id — otherwise a row could claim to be collected with nothing identifying what was
  // collected. `abandoned` is exempt: it is precisely the case where the id was never
  // learned.
  check(
    "card_label_batches_id_with_status_check",
    sql`${t.status} in ('intended', 'abandoned') or ${t.batchId} is not null`,
  ),
]);

/**
 * What a card DOES, and the limits on each job.
 *
 * NOTHING writes or reads this yet. The build that fills it is Task 2 of
 * `docs/superpowers/plans/2026-09-25-card-labels-run.md` and the stand-in matcher that
 * consumes it is Task 5; the table lands first so the storage can be reviewed alone,
 * and an unused table costs nothing.
 *
 * Keyed on ORACLE ID, not `scryfall_id`: a label is a fact about the card, not the
 * printing, so a reprint must not need relabelling. `on delete cascade` rather than
 * `set null`, so a card leaving the catalog takes its label with it — safe because
 * `src/lib/scryfall/seed.ts` upserts on `cards.oracle_id` and has no deletion path,
 * so a refresh cannot cascade labels away.
 *
 * `input_hash` is `labelInputHash` in `src/lib/labels/prompt.ts`: sha256 over the oracle id,
 * the card AS RENDERED FOR THE MODEL, the prompt version, the model and the SYSTEM prompt's
 * hash for that version (`PROMPT_SYSTEM_SHA256`). Derived from
 * `renderCard` rather than listed beside it, so no field the model is sent can be left out
 * of the freshness check. The name and type line are in it because a
 * card errata'd under its existing oracle id leaves a stored label describing something
 * else. A row is judged under its OWN `prompt_version` and `model` (`labelIsFresh`, Hugh
 * 2026-10-04), so a prompt bump or a model switch stales nothing by itself; only a `list:`
 * build redoes such rows deliberately. A row whose hash still matches its inputs is skipped, so
 * a re-run costs nothing for a card nothing has moved.
 */
export const cardLabels = pgTable("card_labels", {
  oracleId: uuid("oracle_id").primaryKey().references(() => cards.oracleId, { onDelete: "cascade" }),
  labels: jsonb("labels").$type<Job[]>().notNull(),
  model: text("model").notNull(),
  promptVersion: text("prompt_version").notNull(),
  inputHash: text("input_hash").notNull(),
  labelledAt: timestamp("labelled_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * The four JUDGEMENT themes a card serves (`src/lib/labels/judged.ts`): group hug, pillow fort, big
 * mana, politics. A separate table from `card_labels` so the card-label prompt and its append-only
 * SYSTEM registry stay untouched. The app reads only `verified_themes`, while fresh
 * (`src/lib/labels/judged-read.ts`). Keyed on oracle id like `card_labels`, and cascades
 * with the card. `themes` is empty for a card judged to serve none, which is an answer, not a gap.
 * `input_hash` is `judgedInputHash`: the card as rendered, the model, the version and the SYSTEM hash.
 */
export const judgedLabels = pgTable("judged_labels", {
  oracleId: uuid("oracle_id").primaryKey().references(() => cards.oracleId, { onDelete: "cascade" }),
  themes: jsonb("themes").$type<string[]>().notNull(),
  model: text("model").notNull(),
  promptVersion: text("prompt_version").notNull(),
  inputHash: text("input_hash").notNull(),
  labelledAt: timestamp("labelled_at", { withTimezone: true }).notNull().defaultNow(),
  /**
   * The themes that SURVIVED the verifier: `themes` minus every claim the strict second look answered "no" to. The only
   * column the app reads. Null until the verifier has answered every claim (and for a row pass 1 gave no theme, which
   * has nothing to check: written as `[]` with it), so an unverified row serves no theme rather than a loose one. A new
   * pass-1 answer for the card sets it back to null, because the verdicts described the old claims.
   */
  verifiedThemes: jsonb("verified_themes").$type<string[]>(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
});

/**
 * The cheaper cards a model found for an expensive one, best first and in every color (docs/agents/stand-ins-read.md).
 * Read once per card on staging, copied to production, and filtered per deck when the sheet opens (`src/lib/swaps/saved.ts`).
 * `picks` is empty for a card with no real replacement, which is an answer, not a gap. `input_hash` is `savedInputHash`: the
 * card's own text and nothing else, so a new prompt or model leaves a stored list standing and only the card's own text
 * stales it.
 */
export const cardStandIns = pgTable("card_stand_ins", {
  oracleId: uuid("oracle_id").primaryKey().references(() => cards.oracleId, { onDelete: "cascade" }),
  picks: jsonb("picks").$type<{ id: string; fit: "close" | "fair" }[]>().notNull(),
  model: text("model").notNull(),
  promptVersion: text("prompt_version").notNull(),
  inputHash: text("input_hash").notNull(),
  readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * One counter per reader that moves whenever a table Home or `/decks` reads changes for them.
 * Those two pages cache their whole payload keyed on it (`src/lib/cache/user-data-stamp.ts`),
 * so a write invalidates them by construction rather than by remembering to call something.
 *
 * WRITTEN ONLY BY THE DATABASE. Every per-user table the two pages read carries the
 * `user_data_touch` trigger (the migration that adds this table), which bumps the row at COMMIT
 * rather than per statement. That is what keeps it deadlock-free: a transaction takes the stamp
 * after every other lock it will ever hold, so a transaction waiting on a stamp row is always
 * waiting on one that is already committing. `pnpm check:list-cache` fails when a table the
 * pages read lacks the trigger; `pnpm probe:list-stamp` proves each one moves the stamp.
 *
 * No row means no write since the trigger shipped, which reads as stamp 0.
 *
 * `collectionStamp` moves with it, but only for the tables that say what a reader OWNS (`COLLECTION_STAMP_TABLES` in
 * `scripts/lib/list-cache-tables.mjs`; the function names the same set): the collection's lists turn on those alone, and
 * a deck edit must not retire them. One row and one lock for both counters, so neither adds a lock a write must wait on.
 */
export const userDataStamps = pgTable("user_data_stamps", {
  userId: text("user_id").primaryKey(),
  stamp: bigint("stamp", { mode: "number" }).notNull().default(0),
  collectionStamp: bigint("collection_stamp", { mode: "number" }).notNull().default(0),
});

/**
 * MTGJSON's Commander precons (`type === "Commander Deck"`), one row per deck file, replaced whole
 * by `db:seed:precons` from the `Catalog refresh` artifact (plan `2026-10-11-commander-precons.md`).
 * Catalog data: no reader owns a row, so it carries no stamp trigger and a cached page keys on the
 * catalog generation the ingest stamps. `file_name` is the key because names repeat across sets.
 *
 * `twin_of` names the deck whose list this one repeats exactly (a Collector's Edition beside its
 * plain edition), so a reader shows one row for both. `unmapped_count` is the copies the feed lists
 * that the catalog could not hold (brief lock 3): dropped from `precon_cards`, never hidden.
 */
export const precons = pgTable("precons", {
  fileName: text("file_name").primaryKey(),
  name: text("name").notNull(),
  setCode: text("set_code").notNull(),
  releaseDate: date("release_date").notNull(),
  twinOf: text("twin_of"),
  unmappedCount: integer("unmapped_count").notNull().default(0),
}, (t) => [
  check("precons_twin_check", sql`${t.twinOf} is null or ${t.twinOf} <> ${t.fileName}`),
  check("precons_unmapped_check", sql`${t.unmappedCount} >= 0`),
]);

/**
 * A precon's cards, exactly as the feed lists them: one row per (card, printing, commander) with
 * its count, so a deck started from it holds the feed's 100 and never an assumed 99. `scryfall_id`
 * is the precon's own printing, shown read-only; null when the catalog lacks that printing but has
 * the card. `foil_quantity` is how many of those copies the box holds in foil (MTGJSON's `isFoil`),
 * the rest non-foil: kept for adding the precon to a collection at each copy's own finish (the add
 * action is the next change; nothing reads it yet).
 */
export const preconCards = pgTable("precon_cards", {
  fileName: text("file_name").notNull().references(() => precons.fileName, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  scryfallId: uuid("scryfall_id").references(() => printings.scryfallId, { onDelete: "set null" }),
  quantity: integer("quantity").notNull(),
  isCommander: boolean("is_commander").notNull(),
  foilQuantity: integer("foil_quantity").notNull().default(0),
}, (t) => [
  primaryKey({ columns: [t.fileName, t.position] }),
  check("precon_cards_quantity_check", sql`${t.quantity} > 0`),
  check("precon_cards_foil_check", sql`${t.foilQuantity} >= 0 and ${t.foilQuantity} <= ${t.quantity}`),
  index("precon_cards_oracle_idx").on(t.oracleId),
]);

/**
 * The tokens a precon's box holds, from MTGJSON's `tokens[]`, at the box's own token printing.
 * A token the token catalog lacks (MTGJSON lists markers such as The Monarch there too) is dropped
 * and counted in the ingest report. Replaced with `precon_cards`, in the same transaction.
 */
export const preconTokens = pgTable("precon_tokens", {
  fileName: text("file_name").notNull().references(() => precons.fileName, { onDelete: "cascade" }),
  tokenPrintingId: uuid("token_printing_id").notNull().references(() => tokenPrintings.scryfallId),
  quantity: integer("quantity").notNull(),
}, (t) => [
  primaryKey({ columns: [t.fileName, t.tokenPrintingId] }),
  check("precon_tokens_quantity_check", sql`${t.quantity} > 0`),
]);

/**
 * A precon's pre-written Overview (Hugh, 2026-10-27): the synopsis a deck started from that precon
 * would get on its first Analyze, to be written ONCE on staging and copied to production (the builder
 * and the copy are Precon Overviews PRs 2 and 3; nothing writes this table yet). Catalog data: nothing in it is anyone's, because the
 * synopsis reads only the list and the catalog (`synopsis/generate.ts`, `factsWithSource`).
 *
 * One row per PLAIN precon, contract and role basis: a Collector's Edition twin repeats its plain edition's list
 * (`precons.twin_of`), so it resolves to the plain one. No FK to `precons`: the ingest replaces that
 * table whole every day, and a cascade would empty this one with it.
 *
 * `list_fingerprint` is `listFingerprint` over the deck a start writes (`preconDeckCards`), so a
 * started deck carries this over only while its own list still is that list. `input_hash` is the
 * hash of the exact model request (`synopsisRequestHash`), which is built from the catalog: it moves
 * when any card text, combo, label or index row the request reads moves. `current` says the hash
 * still matches THIS database's own inputs, which the copy is to re-check; only a current row is carried
 * over (`carryOverDecision`).
 */
export const preconSynopses = pgTable("precon_synopses", {
  preconFile: text("precon_file").notNull(),
  contractVersion: integer("contract_version").notNull(),
  /**
   * The role basis the reading was built at (`RoleBasis`: `labels` or `classifier`, the
   * `LABEL_ROLE_COUNTS_ENABLED` switch). The reading's roles feed the prompt, so an Overview fits only
   * a reader on its basis: the carry-over attaches it only when the owner's basis is this one.
   */
  roleBasis: text("role_basis").notNull().default("classifier"),
  listFingerprint: text("list_fingerprint").notNull(),
  inputHash: text("input_hash").notNull(),
  model: text("model").notNull(),
  content: jsonb("content").$type<CheckedSynopsis>().notNull(),
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  costMicroUsd: bigint("cost_micro_usd", { mode: "number" }),
  current: boolean("current").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  checkedAt: timestamp("checked_at").notNull().defaultNow(),
  /**
   * The deck data log's head as of that check (`checked_at`), a LOWER BOUND: read before the check's inputs, and under
   * the `catalog-ingest` lock where the writer takes it (the build; every ingest holds that lock for its whole run, so
   * no entry is uncommitted beside a higher one: the
   * deploy's rules entry takes the same lock for its insert; the copy reads its head under the target's lock, before it builds its requests). A start reads it as the deck's `seen_seq` instead of comparing `published_at` to `checked_at`,
   * which counts an entry whose ingest began before the check but committed after it as seen. Null for a row written
   * before this column, or when the head was unreadable: readers fall back to the time comparison.
   */
  checkedSeenSeq: bigint("checked_seen_seq", { mode: "number" }),
  /**
   * THE PRECON'S BRACKET READING (small items 5, PR 6a): exactly the `deck_profiles` row an Analyze press
   * would write for a deck holding this precon's list, computed from THIS database's catalog at the row's
   * role basis (no model), for a start to copy instead of computing it in the arrival render (that copy is
   * PR 6; this column has no reader in the app until it lands). Null until
   * a build or copy writes one. `reading` is the profile with a placeholder `deckId` (the copy sets the
   * deck's), and the rest are the profile row's own fields.
   *
   * IT IS JUDGED FRESH BY ITS OWN RULE, never by `current` (which is the Overview's): the list it was built
   * for (`reading_list`), the profile and bracket-rules versions (`preconReadingCurrent`), and no change log
   * entry touching its cards since the log head read before it was computed (`readingMoved`). NEVER the
   * catalog generation: `reading_catalog` is kept only as `deck_profiles.catalog` keeps it, because every
   * ingest and copy stamps the generation and a reading keyed on it would go stale as it was written.
   * The build rewrites it whenever that rule says it moved, and the copy writes the TARGET's own.
   */
  reading: jsonb("reading").$type<DeckProfile>(),
  readingPermits: integer("reading_permits").array(),
  readingList: text("reading_list"),
  readingCatalog: text("reading_catalog"),
  readingProfileVersion: integer("reading_profile_version"),
  readingRulesVersion: integer("reading_rules_version"),
  readingAnalyzedOracleIds: uuid("reading_analyzed_oracle_ids").array(),
  readingSeenSeq: bigint("reading_seen_seq", { mode: "number" }),
  readingAt: timestamp("reading_at"),
}, (t) => [
  primaryKey({ columns: [t.preconFile, t.contractVersion, t.roleBasis] }),
  check("precon_synopses_role_basis_check", sql`${t.roleBasis} in ('labels', 'classifier')`),
]);

/**
 * Find a deck read (brief `2026-10-11-find-a-deck-read.md`, locks 4 to 6): one row per press, for
 * one reader and one card. The newest settled row is the card's stored read. It is shown again,
 * free, only while every candidate deck's input hash still matches `candidate_hashes` and the set of
 * candidates is the same set; otherwise it is out of date (lock 6, handoff §6). A no fit is stored
 * like any read (handoff R2 3); a failure is stored too, refunded, and never shown as a result.
 *
 * `pending` is a run in flight, and the partial unique index makes a second one for the same reader
 * and card impossible (lock 5): a double press is shown the run in flight and never charged twice.
 * Every write is guarded on `status = 'pending'`, and the unit settles in the outcome's own
 * transaction, as the Tuning runs do (`tuning/run-store.ts`).
 */
export const fitsReads = pgTable("fits_reads", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  finishedAt: timestamp("finished_at"),
  status: text("status").notNull(),
  /** `picks` or `noFit` on a `done` row; null while pending and on a failure. */
  outcome: text("outcome"),
  errorClass: text("error_class"),
  /** Whether the unit came back: a failure, a no fit, or a thin read (lock 4). */
  refunded: boolean("refunded").notNull().default(false),
  modelCallId: uuid("model_call_id").notNull().references(() => modelCalls.id),
  model: text("model").notNull(),
  promptVersion: integer("prompt_version").notNull(),
  /** Every candidate deck the read was run over, to its input hash. Its keys are the candidate set. */
  candidateHashes: jsonb("candidate_hashes").$type<Record<string, string>>().notNull(),
  /** The decks that held up, in the read's order, each with the plan source it was read from.
   *  Empty on a no fit. */
  picks: jsonb("picks").$type<StoredFitsPick[]>().notNull().default(sql`'[]'::jsonb`),
  /** How many decks the model named, and each drop by reason. */
  returned: integer("returned"),
  drops: jsonb("drops").$type<Partial<Record<FitsDropReason, number>>>(),
  /** The one cut the read includes, for the deck the player picked (`swaps/fits-cut-store.ts`); null until they ask for it. */
  includedCut: jsonb("included_cut").$type<IncludedCut>(),
}, (t) => [
  check("fits_reads_status_check", sql`${t.status} in ('pending', 'done', 'failed')`),
  check("fits_reads_outcome_check", sql`${t.outcome} is null or ${t.outcome} in ('picks', 'noFit')`),
  uniqueIndex("fits_reads_one_pending_idx").on(t.userId, t.oracleId).where(sql`${t.status} = 'pending'`),
  index("fits_reads_user_card_idx").on(t.userId, t.oracleId, t.createdAt),
]);

/**
 * Upgrade this precon (brief `2026-11-10-upgrade-this-precon.md`; research 2026-11-10): one row per run, for one reader,
 * one catalog precon and the strategy they picked. A run costs 2 credits, reserved with the pending row and settled in the
 * outcome's own transaction, as `fits_reads` does (`precons/upgrade/store.ts`). The newest `done` row for a precon and
 * strategy is what the page shows again, free, so a refresh keeps the result. A failure is stored too, refunded, and never
 * shown as a result. `pairs` are the swaps that passed the code's checks; the bracket figures are computed in code from the
 * post-swap list, never read off the model. The partial unique index keeps a double press to one run in flight.
 */
export const preconUpgrades = pgTable("precon_upgrades", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  /** A catalog precon's `file_name`, with NO foreign key: `ingestPrecons` deletes and re-inserts every `precons` row on each publish, and a cascade would wipe every reader's results and orphan a pending run's unit. */
  preconFile: text("precon_file").notNull(),
  /** The picked strategy's key (`detect.ts`), with its label as the player saw it. */
  strategyKey: text("strategy_key").notNull(),
  strategyLabel: text("strategy_label").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  finishedAt: timestamp("finished_at"),
  status: text("status").notNull(),
  errorClass: text("error_class"),
  /** Whether the 2 credits came back: a failure, or fewer than the minimum swaps held up. */
  refunded: boolean("refunded").notNull().default(false),
  modelCallId: uuid("model_call_id").notNull().references(() => modelCalls.id),
  model: text("model").notNull(),
  pairs: jsonb("pairs").$type<StoredPair[]>().notNull().default(sql`'[]'::jsonb`),
  drops: jsonb("drops").$type<UpgradeDrop[]>(),
  /** What the added cards cost to buy at the catalog's cheapest printings, summed in code. */
  buyTotalCents: integer("buy_total_cents"),
  /** The lowest bracket the list satisfies, before and after the swaps, from the app's own read. */
  bracketBefore: smallint("bracket_before"),
  bracketAfter: smallint("bracket_after"),
  /** Model calls made: 1, or 2 with the repair. */
  calls: smallint("calls"),
  /** The bracket the player chose (2, 3 or 4), which the run was held to. Null on a run made before the choice existed. */
  bracketTarget: smallint("bracket_target"),
  /** A fingerprint of the box's list the run was made over (`boxFingerprint`), so a Start can tell the precon changed since. */
  listFp: text("list_fp"),
  /** When this run's Overview was claimed (migration 0234). No longer written (Hugh, 2026-11-21): neither run writes an Overview. Kept so the column and its history stay. */
  overviewAt: timestamp("overview_at"),
  /** When the player was first shown this run's result (migration 0246): null = landed, not yet shown. */
  seenAt: timestamp("seen_at"),
  /** Line ids the player unpicked (`a-<addOracleId>` / `c-<cutOracleId>`); `[]` = every card picked. Written only by `setPick`. */
  unpicked: jsonb("unpicked").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
}, (t) => [
  check("precon_upgrades_status_check", sql`${t.status} in ('pending', 'done', 'failed')`),
  uniqueIndex("precon_upgrades_one_pending_idx").on(t.userId, t.preconFile).where(sql`${t.status} = 'pending'`),
  index("precon_upgrades_user_precon_idx").on(t.userId, t.preconFile, t.createdAt),
]);

/**
 * Guided build (handoff `design/design_handoff_the99_guided_build`, plan 2026-11-21): one row per sharpening run on ONE DECK,
 * over Upgrade this precon's engine. It is its own table, not `precon_upgrades`: that one is keyed on a catalog precon file and
 * its `decks.built_from_upgrade_id` gates the Upgrade-precon Apply/Undo, neither of which a guided deck has. The run state a
 * deck shows (running, short, failed, done) is DERIVED from the newest row (`readGuidedState`), never a column on `decks`.
 * Credits reserve with the pending row and settle in the outcome's own transaction, exactly as `precon_upgrades`. The partial
 * unique index keeps a double press to one run in flight per deck; the deck's delete cascades the run (the `model_calls` row it
 * points at stays, as for every ledger row, and leaves with the account's own purge).
 */
export const guidedBuilds = pgTable("guided_builds", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  /** The picked strategy's key and label (`precons/upgrade/detect.ts`), as the player saw it. */
  strategyKey: text("strategy_key").notNull(),
  strategyLabel: text("strategy_label").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  finishedAt: timestamp("finished_at"),
  status: text("status").notNull(),
  errorClass: text("error_class"),
  /** Whether the 2 credits came back: a failure, or fewer than the minimum swaps held up. */
  refunded: boolean("refunded").notNull().default(false),
  modelCallId: uuid("model_call_id").notNull().references(() => modelCalls.id),
  model: text("model").notNull(),
  pairs: jsonb("pairs").$type<StoredPair[]>().notNull().default(sql`'[]'::jsonb`),
  drops: jsonb("drops").$type<UpgradeDrop[]>(),
  buyTotalCents: integer("buy_total_cents"),
  bracketBefore: smallint("bracket_before"),
  bracketAfter: smallint("bracket_after"),
  /** Model calls made: 1, or 2 with the repair. */
  calls: smallint("calls"),
  /** The bracket the run was held to: the player's (2, 3 or 4), or the one a strategy needs, up to 5 (built like 4 plus its own cards). */
  bracketTarget: smallint("bracket_target").notNull(),
  /** Which cards the run could add from: what they own, anything up to the per-card cap, or anything within a total budget. */
  poolMode: text("pool_mode").notNull(),
  poolCapCents: integer("pool_cap_cents"),
  budgetCents: integer("budget_cents"),
  /** Oracle ids of the picks the player kept: a swap that cuts one is dropped (rule `kept`). */
  kept: jsonb("kept").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  /** What the player typed about the deck they want (migration 0294), tags as `[[id|name]]`; null when none. */
  direction: text("direction"),
  /** When this run's Overview was claimed (migration 0234). No longer written (Hugh, 2026-11-21): neither run writes an Overview. Kept so the column and its history stay. */
  overviewAt: timestamp("overview_at"),
  /** How the deck plays, the run's own reply (migration 0311, guided polish B5): early, mid, close, cards as `[[Name]]`. Null when the reply had none. */
  plan: jsonb("plan").$type<string[]>(),
  /** Guided build v2 (migration 0312): 'swaps', today's cut/add pairs over the fill, or 'draft', a run that drafts the deck. */
  kind: text("kind").notNull().default("swaps"),
  /** A draft run's view of the deck at its start (`guided/draft.ts`): what its apply may replace is judged against it. */
  startDeck: jsonb("start_deck").$type<StartRow[]>(),
  /** A draft run's whole body as it drafted it, with each card's role and reason. Null on a swaps run and on a failed one. */
  draft: jsonb("draft").$type<DraftCard[]>(),
  /** What the draft did to the deck at the finish (copies added and cut, cards trimmed for room or held back). */
  draftApplied: jsonb("draft_applied").$type<DraftApplied>(),
  /** Guided v2's wait (migration 0315): the step a draft run is on, written as each starts. Null on a swaps run and before the first step. */
  stage: text("stage"),
  /** What a draft run's finished steps found (`StageFacts`), written as each finishes: the wait says it back. */
  stageFacts: jsonb("stage_facts").$type<StageFacts>(),
  /** The themes a draft run built toward, lead first (Ready's Themes fact). Null on a swaps run. */
  themes: jsonb("themes").$type<ReadyTheme[]>(),
  /** The commander strategies a draft run follows, as it was given them (migration 0328): a whole deck, an addition, or both. Null when none. */
  strategies: jsonb("strategies").$type<RunStrategy[]>(),
  /** What code checked on the finished draft (Ready's What we weighed). Null on a swaps run, a failed one, or while it runs. */
  facts: jsonb("facts").$type<GuidedFacts>(),
  /** Guided v2 (addendum-guided-wait G3, migration 0316): when the player first opened a draft run's result. Until then the run owns the
   *  deck's page (`GuidedGate`); set, the deck opens on the deck and its ⋯ menu offers How it was built. Null on a swaps run. */
  readySeenAt: timestamp("ready_seen_at", { withTimezone: true }),
}, (t) => [
  check("guided_builds_status_check", sql`${t.status} in ('pending', 'done', 'failed')`),
  check("guided_builds_kind_check", sql`${t.kind} in ('swaps', 'draft')`),
  check("guided_builds_pool_mode_check", sql`${t.poolMode} in ('owned', 'cap', 'budget')`),
  uniqueIndex("guided_builds_one_pending_idx").on(t.deckId).where(sql`${t.status} = 'pending'`),
  index("guided_builds_deck_idx").on(t.deckId, t.createdAt),
]);

/**
 * Guided v2's commander read, cached (migration 0315): what a commander's text says a deck around it must carry, the same for
 * every player offered the same strategies. Keyed on the commanders, the offered strategy keys (the prompt shows them) and the
 * read's prompt version (`commanderReadKey`), so a new prompt reads afresh. Written once per key; a race keeps the first.
 */
export const commanderReads = pgTable("commander_reads", {
  key: text("key").primaryKey(),
  read: jsonb("read").$type<CommanderRead>().notNull(),
  model: text("model").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ── Social foundation (plan `boards/plan-social-foundation-2026-10-12.md`, scope
// `scope-social-2026-10-12.md` and Hugh's rulings of 2026-10-12). Every row keys on the Clerk user
// id, as `decks.user_id` does. Every cross-user read lives in `src/lib/social/`, and
// `check:social-reads` keeps it there.

/** The name a friend sees, and the id a client payload carries in place of a Clerk id. */
export const socialProfiles = pgTable("social_profiles", {
  userId: text("user_id").primaryKey(),
  publicId: uuid("public_id").notNull().unique().defaultRandom(),
  /** Player-typed: 1 to 30 code points, validated by `rules.ts` before every write. */
  displayName: text("display_name").notNull(),
  /**
   * The card a player shows as their face (Social R1, G11): null draws initials. ANY catalog card, not only one
   * that can lead a deck. Written only by `setCommander`. A card leaving the catalog clears it.
   */
  commanderOracleId: uuid("commander_oracle_id").references(() => cards.oracleId, { onDelete: "set null" }),
  /**
   * The printing of that card the player chose for the face, or null for the card's default art. Written by
   * `setCommander` alone, which refuses a printing that is not of `commander_oracle_id`; a printing leaving the
   * catalog clears it. Every read joins it on BOTH ids, so a pick that no longer matches its card draws the default.
   */
  commanderPrintingId: uuid("commander_printing_id").references(() => printings.scryfallId, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  check("social_profiles_display_name_check", sql`char_length(${t.displayName}) between 1 and 30`),
]);

/**
 * One friendship is TWO rows, one per direction, always written and deleted together by
 * `befriend`/`unfriend` in one transaction. Directed rows let `user_data_touch` keep its one owner
 * column, and make "my friends" a primary-key prefix.
 */
export const friendLinks = pgTable("friend_links", {
  userId: text("user_id").notNull(),
  friendUserId: text("friend_user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.friendUserId] }),
  check("friend_links_not_self_check", sql`${t.userId} <> ${t.friendUserId}`),
]);

/**
 * A single-use invite: a link or its QR code (Hugh, Q1/Q2). 128 random bits, seven days, at most one
 * of redeemed, declined or revoked. There is no search and no short code: the token is the only way
 * to reach another account.
 */
export const friendInvites = pgTable("friend_invites", {
  token: text("token").primaryKey(),
  inviterUserId: text("inviter_user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  expiresAt: timestamp("expires_at").notNull(),
  redeemedBy: text("redeemed_by"),
  redeemedAt: timestamp("redeemed_at"),
  declinedAt: timestamp("declined_at"),
  revokedAt: timestamp("revoked_at"),
}, (t) => [
  check(
    "friend_invites_one_end_check",
    sql`(case when ${t.redeemedAt} is null then 0 else 1 end) + (case when ${t.declinedAt} is null then 0 else 1 end) + (case when ${t.revokedAt} is null then 0 else 1 end) <= 1`,
  ),
  check("friend_invites_redeemer_check", sql`(${t.redeemedAt} is null) = (${t.redeemedBy} is null)`),
  index("friend_invites_inviter_idx").on(t.inviterUserId, t.createdAt),
]);

/**
 * A player's reusable friend link and its short code (friend links R1, `design_handoff_the99_friends_link`, Hugh's
 * H1 and H3). One LIVE row per player; Reset retires it and mints the next. Neither secret is stored: the 128-bit
 * link token and the six-character code are both derived from the row's id with `INVITE_CODE_SECRET`
 * (`friend-link-keys.ts`), so the owner's sheet can show them again, while the table holds only a keyed HMAC of each,
 * which a presented token or code is looked up by. A retired row is kept, so its code is not issued again under the
 * same key; the account purge unlinks it (`user_id` null) rather than deleting it. Rotating `INVITE_CODE_SECRET` ends
 * every live link and code.
 */
export const friendLinkKeys = pgTable("friend_link_keys", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id"),
  tokenHash: text("token_hash").notNull().unique(),
  codeHmac: text("code_hmac").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  retiredAt: timestamp("retired_at", { withTimezone: true }),
}, (t) => [
  uniqueIndex("friend_link_keys_one_live").on(t.userId).where(sql`${t.retiredAt} is null`),
  // An unlinked row (a purged account's) is always retired.
  check("friend_link_keys_unlinked_check", sql`${t.userId} is not null or ${t.retiredAt} is not null`),
]);

/**
 * A friend request (friend links R1): the requester opened the owner's link or typed their code, and the owner
 * accepts or declines. ONE row per ordered pair, walked through its states: `waiting`, then `accepted`,
 * `declined` (permanent for the pair, H2, and the requester is never told) or `withdrawn` (the requester took it
 * back; Send it again makes it `waiting` once more). `noticed_at` is when the request last lit the owner's unseen
 * diamond, at most once per pair in 30 days, so a withdraw and resend cannot nag. Read and written only under
 * `src/lib/social/` (`check:social-reads`). Purged on both sides with either account.
 */
export const friendRequests = pgTable("friend_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  requesterUserId: text("requester_user_id").notNull(),
  ownerUserId: text("owner_user_id").notNull(),
  via: text("via").notNull(),
  state: text("state").notNull().default("waiting"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  noticedAt: timestamp("noticed_at", { withTimezone: true }).notNull().defaultNow(),
  answeredAt: timestamp("answered_at", { withTimezone: true }),
}, (t) => [
  unique("friend_requests_pair_key").on(t.requesterUserId, t.ownerUserId),
  index("friend_requests_owner_idx").on(t.ownerUserId, t.state),
  check("friend_requests_not_self_check", sql`${t.requesterUserId} <> ${t.ownerUserId}`),
  check("friend_requests_via_check", sql`${t.via} in ('link', 'code')`),
  check("friend_requests_state_check", sql`${t.state} in ('waiting', 'accepted', 'declined', 'withdrawn')`),
  check("friend_requests_answered_check", sql`(${t.state} in ('accepted', 'declined')) = (${t.answeredAt} is not null)`),
]);

/** A named group: an owner adds members only from their own friends (Hugh, Q4). The owner is always a member too. */
export const pods = pgTable("pods", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerUserId: text("owner_user_id").notNull(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  check("pods_name_check", sql`char_length(${t.name}) between 1 and 40`),
  index("pods_owner_idx").on(t.ownerUserId),
]);

export const podMembers = pgTable("pod_members", {
  podId: uuid("pod_id").notNull().references(() => pods.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.podId, t.userId] }),
  index("pod_members_user_idx").on(t.userId),
]);

/**
 * Spares are shared PER POD (Hugh, Q3): a row says this account lets that pod's members see its spare
 * copies. View-only (no asks, no cart change). A grant counts only while its owner is still a member of
 * the pod, and a reader sees it only as a friend who is a member too: `loadFriendSpares` joins all of
 * that on the viewer in one statement.
 */
export const podSpareShares = pgTable("pod_spare_shares", {
  userId: text("user_id").notNull(),
  podId: uuid("pod_id").notNull().references(() => pods.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.podId] }),
  index("pod_spare_shares_pod_idx").on(t.podId),
]);

/**
 * Spares shared with one friend directly (Social R3 addendum, T4): a row says `user_id` lets `friend_user_id`
 * see its spare copies, ask for them and trade for them, exactly what a shared pod opens. It belongs to the
 * friendship: the foreign key on the pair's own `friend_links` row cascades, so unfriending (either side, or
 * an account purge) deletes it, and the insert takes that row's key-share lock, so a share can never be
 * written past a racing unfriend. Read for the friend only through `src/lib/social/` (`spareGrantorsQuery`);
 * carries the `user_data_touch` trigger like `pod_spare_shares`, so a share moves the friend's `friendGeneration`.
 */
export const friendSpareShares = pgTable("friend_spare_shares", {
  userId: text("user_id").notNull(),
  friendUserId: text("friend_user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.friendUserId] }),
  foreignKey({
    name: "friend_spare_shares_friend_links_fk",
    columns: [t.userId, t.friendUserId],
    foreignColumns: [friendLinks.userId, friendLinks.friendUserId],
  }).onDelete("cascade"),
  index("friend_spare_shares_friend_idx").on(t.friendUserId),
]);

/**
 * "Ask {name} to share" (Social R3 addendum, A2): `asker_user_id` asked `sharer_user_id` to share their spares
 * directly. ONE row per pair: a re-ask, allowed once the last ask is 14 days old (`SPARE_SHARE_ASK_DAYS`), rewrites
 * it in place with a fresh `ask_id`, which names the sharer's feed item for that ask (its dedupe key), so a stored
 * item is never rewritten and an old ask's item stops standing. `closed_at` is set when the sharer shares with the
 * asker while the ask is open; only then is the asker told. The foreign key on the asker's own `friend_links` row
 * cascades, so an unfriend (either side) or an account purge deletes the ask. Written and read only in
 * `src/lib/social/` (`spares.ts`, the feed's stand rule in `feed-items.ts`; `check:social-reads`). No stamp trigger: nothing here is in a cached payload.
 */
export const spareShareAsks = pgTable("spare_share_asks", {
  askerUserId: text("asker_user_id").notNull(),
  sharerUserId: text("sharer_user_id").notNull(),
  askId: uuid("ask_id").notNull().defaultRandom(),
  askedAt: timestamp("asked_at", { withTimezone: true }).notNull().defaultNow(),
  closedAt: timestamp("closed_at", { withTimezone: true }),
}, (t) => [
  primaryKey({ columns: [t.askerUserId, t.sharerUserId] }),
  foreignKey({
    name: "spare_share_asks_friend_links_fk",
    columns: [t.askerUserId, t.sharerUserId],
    foreignColumns: [friendLinks.userId, friendLinks.friendUserId],
  }).onDelete("cascade"),
  index("spare_share_asks_sharer_idx").on(t.sharerUserId),
]);

/**
 * Cards an account keeps back from its spares (menu and Home G3, Settings' Kept back): never offered to a
 * friend, however many spare copies it holds. One row per card. Read for a friend only through
 * `src/lib/social/` (`loadFriendSpares`); carries the `user_data_touch` trigger, so keeping a card back
 * moves the owner's stamp and with it every friend's `friendGeneration`. Purged with the account.
 */
export const spareKeep = pgTable("spare_keep", {
  userId: text("user_id").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.oracleId] }),
]);

/**
 * Rule 0 table check (plan `docs/superpowers/plans/2026-10-16-rule-zero.md`): one player sets a table for a pod's
 * night and every seated member sees the others' chosen decks until it closes the next morning (`tableClosesAt`).
 * A friends table (life tracker entry, C6) has no pod (`pod_id` null): its setter seats only their accepted friends, and
 * its circle is the setter and the players seated at it, where a pod table's is the pod's members (`inTableCircle`).
 * Keyed by its own id, never by pod (G7): "one open table per pod" is one check in `setTable`, under the pod row's lock, because "open" is
 * not closed by its setter AND `expires_at > now()` and no index predicate can read the clock. Ended rows are not swept
 * by a job: every read applies the shared open predicate (`rule-zero-open.ts`), the pod's next setup deletes its
 * tables a week past their morning (an ended one is kept that week, so its seated players keep Log this game), and the
 * account purge takes the rest. An idle pod's last table outlives the week, inert: reads filter their own window.
 * No owner column and no `user_data_touch` trigger: Home reads its card per request (`PER_REQUEST_READS`).
 */
export const ruleZeroTables = pgTable("rule_zero_tables", {
  id: uuid("id").primaryKey().defaultRandom(),
  podId: uuid("pod_id").references(() => pods.id, { onDelete: "cascade" }),
  setBy: text("set_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  // Closed by its setter before the morning end (`closeTable`); null while it runs to `expires_at`. `closed_by` is a user id.
  closedAt: timestamp("closed_at", { withTimezone: true }),
  closedBy: text("closed_by"),
}, (t) => [
  index("rule_zero_tables_pod_idx").on(t.podId, t.expiresAt),
  index("rule_zero_tables_set_by_idx").on(t.setBy),
]);

/**
 * A seat at a table, addressed by its own (table, user) key: no other player's deck id reaches a client. A deck
 * deleted while seated leaves the seat waiting (`set null`, decision 2) rather than removing its player.
 */
export const ruleZeroSeats = pgTable("rule_zero_seats", {
  tableId: uuid("table_id").notNull().references(() => ruleZeroTables.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  seat: smallint("seat").notNull(),
  deckId: uuid("deck_id").references(() => decks.id, { onDelete: "set null" }),
  // Millisecond precision, the precision a JavaScript Date carries: a revision handed to a client and back to
  // `markSeen` must compare equal to the stamp it came from, and a reseat re-writes a staying seat's stamp exactly.
  changedAt: timestamp("changed_at", { withTimezone: true, precision: 3 }).notNull().defaultNow(),
  // When this player saw "<host> seated you at <pod>'s table": null until they open the table (or dismiss the toast).
  // The setter's own seat is written seen. Server-side, so the push and the toast agree; a reseat carries a staying seat's stamp.
  noticeSeenAt: timestamp("notice_seen_at", { withTimezone: true }),
}, (t) => [
  primaryKey({ columns: [t.tableId, t.userId] }),
  unique("rule_zero_seats_seat_unique").on(t.tableId, t.seat),
  check("rule_zero_seats_seat_check", sql`${t.seat} between 1 and 8`),
  index("rule_zero_seats_user_idx").on(t.userId),
  // For the `set null` a deck delete runs, which would otherwise scan every seat.
  index("rule_zero_seats_deck_idx").on(t.deckId).where(sql`${t.deckId} is not null`),
]);

/**
 * The result of a table's latest tracked game (life tracker PR1; handoff `design_handoff_the99_life_tracker`): one row
 * per seat of the game's START roster (sealed at Start, `rule-zero-roster.ts`), so a seated player's Log this game
 * finds the game filled in. Keyed by (table, user) with the seat and deck the player held at Start; a later reseat
 * renumbers `rule_zero_seats` and leaves these alone, and the log's prefill draws these seats, not the table's new ones. `place` is 1 for a winner; two seats at 1 is a draw.
 * A new game on the same table replaces every row (`saveTableResult`). The table row's delete cascades these away,
 * and the account purge clears the player's own.
 */
export const ruleZeroResultSeats = pgTable("rule_zero_result_seats", {
  tableId: uuid("table_id").notNull().references(() => ruleZeroTables.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  seat: smallint("seat").notNull(),
  place: smallint("place").notNull(),
  /** The deck the seat held at the game's Start (the sealed roster), so the log fills from the seats played, not the table's new ones. */
  deckId: uuid("deck_id").references(() => decks.id, { onDelete: "set null" }),
  /** When the tracker page issued the roster this result was saved from: the game's id within its table, and an older game's roster cannot be saved after a newer one. Backfilled from `saved_at` for rows saved before rosters. */
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  savedAt: timestamp("saved_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.tableId, t.startedAt, t.userId] }),
  unique("rule_zero_result_seats_seat_unique").on(t.tableId, t.startedAt, t.seat),
  check("rule_zero_result_seats_seat_check", sql`${t.seat} between 1 and 8`),
  check("rule_zero_result_seats_place_check", sql`${t.place} between 1 and 8`),
  index("rule_zero_result_seats_user_idx").on(t.userId),
  index("rule_zero_result_seats_deck_idx").on(t.deckId),
]);

/** A seated player's own last draw of a table: a seat changed after it carries a dot. Home never reads it. */
export const ruleZeroSeen = pgTable("rule_zero_seen", {
  tableId: uuid("table_id").notNull().references(() => ruleZeroTables.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  seenAt: timestamp("seen_at", { withTimezone: true, precision: 3 }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.tableId, t.userId] }),
  index("rule_zero_seen_user_idx").on(t.userId),
]);

/**
 * A player's hidden reminder to log one game (log reminder, Home card's ✕): one row per (player, game), the game named
 * as the URL names it (`game_ms`, whole milliseconds of the result's `started_at`). Hides the Home card's row (and, from PR 3, a push
 * still waiting for that game), for that player only; Undo deletes the row. The table's own deletion (a week past its
 * morning) cascades it, so no sweep is needed.
 */
export const ruleZeroLogHidden = pgTable("rule_zero_log_hidden", {
  userId: text("user_id").notNull(),
  tableId: uuid("table_id").notNull().references(() => ruleZeroTables.id, { onDelete: "cascade" }),
  gameMs: bigint("game_ms", { mode: "number" }).notNull(),
  hiddenAt: timestamp("hidden_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.tableId, t.gameMs] }),
  index("rule_zero_log_hidden_table_idx").on(t.tableId),
]);

/**
 * A finished tracker game that has no friends table (game start, 4.6 PR 1): the viewer's own record of it, one row per
 * (player, game), so Game to log can list a game started with no friend picked or with guests only. It holds the
 * viewer's seat count, place and deck, never a guest's name (guest names stay on the device). `started_at` is the
 * game's id (the tracker's start time, whole milliseconds). The row is the player's alone: nobody else reads it, so it
 * needs no grant. `hidden_at` is the Home card's ✕ for this game. A row is kept a week past `saved_at`, swept by the
 * next save; Undo deletes it unless a log already drew it.
 */
export const trackerGames = pgTable("tracker_games", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  savedAt: timestamp("saved_at", { withTimezone: true }).notNull().defaultNow(),
  /** The viewer's deck at Start. `set null`: a deck's delete must not delete the record. A game with no deck is kept and listed on Home with no Log link. */
  deckId: uuid("deck_id").references(() => decks.id, { onDelete: "set null" }),
  seatCount: integer("seat_count").notNull(),
  place: integer("place").notNull(),
  hiddenAt: timestamp("hidden_at", { withTimezone: true }),
}, (t) => [
  check("tracker_games_seat_count_check", sql`${t.seatCount} between 2 and 8`),
  check("tracker_games_place_check", sql`${t.place} between 1 and ${t.seatCount}`),
  uniqueIndex("tracker_games_user_started_idx").on(t.userId, t.startedAt),
  index("tracker_games_user_saved_idx").on(t.userId, t.savedAt.desc()),
]);

/**
 * A player's wishlist (scope §2, Hugh's ruling Q7, 2026-10-12): cards wanted outside any deck, at CARD level
 * (any printing will do). `quantity` is how many copies the player wants to own in all. Once the collection
 * holds that many the card is COLLECTED and leaves the list (Social R2 G5, Hugh, 2026-10-15, reversing Q9's
 * "stays until cleared"): the collection write that reaches the want deletes the line in its own transaction
 * and records it in `wishlist_collected`. Visible to friends (Q7), read for them only through `src/lib/social/`.
 */
export const wishlistItems = pgTable("wishlist_items", {
  userId: text("user_id").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  quantity: integer("quantity").notNull().default(1),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  /**
   * The card's cheapest price when the line was first written (menu and Home G2, the price-drop baseline): the
   * figure every buy tag draws (`loadPrices`, `priceOf`). Null when the card had no live price then, or for a line
   * older than the column, until the price job's next run fills it (`backfillPriceAtAdd`). A quantity change keeps it.
   */
  priceAtAddCents: integer("price_at_add_cents"),
  /** When the price job last told the reader this card got cheaper (G2: at most once a week per card). */
  priceNoticedAt: timestamp("price_noticed_at", { withTimezone: true }),
  /**
   * The store `price_at_add_cents` was read from (store preference, design #3200). Null is Mana Pool, which every
   * baseline written before the column is, so it needs no backfill. When it is not the reader's store, the price job
   * (store preference PR 3b) re-baselines the line at that store's figure and clears `price_noticed_at` before it
   * judges a drop, so changing store never reads as a price drop.
   */
  priceStore: text("price_store"),
  /**
   * The one printing the player wants, when they named one (wishlist printing, Hugh, 2026-11-22). Null is "any
   * printing", the card-level want every older line is. Named, only THAT printing collects the line (another
   * printing of the card leaves it on the list), its price is the tile's and the price-drop baseline's, and its
   * set and number name it in the feed and the push. A printing the catalog later drops sets this null (any
   * printing again), never deletes the line.
   */
  scryfallId: uuid("scryfall_id").references(() => printings.scryfallId, { onDelete: "set null" }),
}, (t) => [
  primaryKey({ columns: [t.userId, t.oracleId] }),
  check("wishlist_items_quantity_check", sql`${t.quantity} between 1 and 99`),
  check("wishlist_items_price_store_check", sql`${t.priceStore} in ('manapool', 'tcgplayer', 'cardkingdom')`),
  // The foreign key's own index: a catalog refresh that deletes a printing finds the lines naming it without a scan.
  index("wishlist_items_scryfall_id_idx").on(t.scryfallId),
]);

/**
 * Wishlist lines that left because the collection reached their want (Social R2 G5), kept for the wishlist tab's
 * one-time strip ("Collected since you last looked: …"). Written only beside the delete of the line, in the same
 * transaction (`sweepCollectedIn`); dismissing the strip deletes them. `quantity` is the want the collection
 * reached. One row per card: a card collected again re-dates its row. Purged with the account.
 */
export const wishlistCollected = pgTable("wishlist_collected", {
  userId: text("user_id").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  quantity: integer("quantity").notNull(),
  collectedAt: timestamp("collected_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.oracleId] }),
]);

/**
 * The wishlist lines the player's decks put there (cart on your wishlist, G1), apart from `wishlist_items` so a line the
 * player added by hand is never touched by the sync. Written only by the sync (`lib/wishlist/sync.ts`), diff-only, while
 * `user_prefs.wishlist_sync` is on. `quantity` is the copies held (any printing) plus what every included deck still
 * needs (`loadDeckBuyRows`' deficits), so the collected sweep removes the line at the collection write that reaches it.
 * No price columns: a synced line never gets a price baseline (Q4), so the price-drop job, which reads `wishlist_items`
 * alone, never notices one. Read through `lib/wishlist/lines.ts` (the owner) and `lib/social/wishlist.ts` (a friend).
 */
export const wishlistSynced = pgTable("wishlist_synced", {
  userId: text("user_id").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  quantity: integer("quantity").notNull(),
  /**
   * The copies held (any printing) when the sync wrote `quantity`. A friend's view rebuilds the want from it and the
   * visible decks' deficits (`held + visible deficits`, capped at 99), never by subtracting hidden decks from a capped
   * `quantity`.
   */
  held: integer("held").notNull(),
  /** Added in a pass that added many lines at once (switching on, a large deck import): its trade matches never push (Q2). */
  quiet: boolean("quiet").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.oracleId] }),
  check("wishlist_synced_quantity_check", sql`${t.quantity} between 1 and 99`),
  check("wishlist_synced_held_check", sql`${t.held} >= 0`),
]);

/**
 * Which decks put a synced line there, and how many copies each still needs (its Shopping deficit): the owner tab's one
 * box per deck, and the friend read's filter (H1: a friend never sees a line whose only decks they cannot see).
 * `unfinished` is the deck's pill class (New, Draft, Building: `unfinishedPill`) when the sync last wrote the row, so
 * the friend read applies `friendCanSeeDeck` in one statement. Leaves with its line, and with its deck.
 */
export const wishlistSyncedDecks = pgTable("wishlist_synced_decks", {
  userId: text("user_id").notNull(),
  oracleId: uuid("oracle_id").notNull(),
  deckId: uuid("deck_id").notNull().references(() => decks.id, { onDelete: "cascade" }),
  quantity: integer("quantity").notNull(),
  unfinished: boolean("unfinished").notNull(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.oracleId, t.deckId] }),
  foreignKey({ name: "wishlist_synced_decks_line_fk", columns: [t.userId, t.oracleId], foreignColumns: [wishlistSynced.userId, wishlistSynced.oracleId] })
    .onDelete("cascade"),
  check("wishlist_synced_decks_quantity_check", sql`${t.quantity} >= 1`),
  index("wishlist_synced_decks_deck_id_idx").on(t.deckId),
]);

/**
 * Cards the player took off the synced set (call 5): Remove on a deck line, or changing its want, which makes it a line
 * of their own. The sync never puts one back; only adding the card again from an add control clears the row. Changes
 * nothing a page draws until the sync acts on it, so it carries no stamp trigger.
 */
export const wishlistSyncSkips = pgTable("wishlist_sync_skips", {
  userId: text("user_id").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.oracleId] }),
]);

/**
 * The sync's ledger: the data stamp (`user_data_stamps`) it last brought the synced lines up to. A player is due when
 * their stamp has moved past it. No stamp trigger: writing it must not make the player due again.
 */
export const wishlistSyncState = pgTable("wishlist_sync_state", {
  userId: text("user_id").primaryKey(),
  syncedStamp: bigint("synced_stamp", { mode: "number" }).notNull(),
  syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * The news feed's STORED items (menu and Home, G1; `lib/feed/`): one row per event a job noticed for this reader, of a
 * kind that was ON for them when it was written (`recordFeedItem`, which writes nothing for a kind that is off). The
 * catalog kinds (new set, new precon) are never stored: they are read from `catalog_first_seen`.
 *
 * `dedupe_key` is the writer's own name for the event (a variant id, a card and a week), unique per reader and kind, so
 * a job re-run writes nothing twice. `friend_user_id` names the friend a trade match is about: the row alone never proves
 * the friendship, so every read re-joins the live grant (`lib/social/feed-items.ts`), and the purge deletes the rows
 * that name a deleted account on either side (`purgeSocialIn`). Read per request, never in a cached payload, so it
 * carries no stamp trigger.
 */
export const feedItems = pgTable("feed_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  kind: text("kind").notNull(),
  dedupeKey: text("dedupe_key").notNull(),
  /** The card the item is about: a price drop's, a trade match's, a combo's first card. */
  oracleId: uuid("oracle_id"),
  /** A combo's Spellbook variant. No foreign key: `spellbook_variants` is replaced by every combo ingest. */
  variantId: text("variant_id"),
  friendUserId: text("friend_user_id"),
  /** What the row draws beyond its ids (a price drop's two prices). Written by the job, never by a player. */
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  unique("feed_items_dedupe_unique").on(t.userId, t.kind, t.dedupeKey),
  index("feed_items_user_created_idx").on(t.userId, t.createdAt),
  index("feed_items_friend_idx").on(t.friendUserId).where(sql`${t.friendUserId} is not null`),
  check("feed_items_kind_check", sql`${t.kind} in (${sql.raw(STORED_KINDS.map((k) => `'${k}'`).join(", "))})`),
  check("feed_items_not_self_check", sql`${t.friendUserId} is null or ${t.friendUserId} <> ${t.userId}`),
]);

/**
 * What a reader pressed ✕ on (Hugh's ruling 2026-10-27, the menu-home plan's product call 6): Home's What's new, its
 * lead story and /friends' Waiting on you leave it out, for good. `key` is Home's own opaque key (`FeedView.key`):
 * `item:<feed_items id>` for a stored item, `set:<code>`, `precon:<file>` or `post:<contentful id>` for a catalog one, and `ask:<request id>`
 * for an incoming ask hidden from Waiting on you (with its holder's feed item for it too, when there is one: a holder
 * who turned the kind off has none). Never a writer's dedupe key, which for a trade match names another account. A
 * stored item is never written twice (its dedupe key holds it, `feed_items_dedupe_unique`) and only the purge deletes
 * one, so a dismissed key cannot come back under another (`dismissQuery`, `src/lib/social/feed-dismiss.ts`). Hiding
 * never answers an ask: it stays open for the asker until answered or expired.
 */
export const feedDismissals = pgTable("feed_dismissals", {
  userId: text("user_id").notNull(),
  key: text("key").notNull(),
  dismissedAt: timestamp("dismissed_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.key] }),
  check("feed_dismissals_key_check", sql`${t.key} ~ '^((item|ask):[0-9a-f-]{36}|set:.+|precon:.+|post:.+|drop:.+|lore:.+|release:.+)$'`),
]);

/**
 * A spare request (G5, `boards/me-page-workshop-2026-10-21.md` rounds 4 and 8): the asker pressed Ask on a friend's
 * spare of one card, and the holder answers Yes or No. A Yes changes nothing else in the app: the handover happens
 * outside it. Written and read only from `src/lib/social/spare-requests.ts`, which re-joins the live friendship on
 * every read and write (`check:social-reads`).
 *
 * EXPIRY IS DERIVED: an `open` row older than `SPARE_REQUEST_DAYS` reads as expired everywhere (`requestState`), so no
 * job sweeps. The asker's next ask for the card first writes `expired` over such a row (a real state change), which
 * frees the partial unique index: at most ONE open ask per asker and card, across every friend (round 8, Q6). No
 * stamp trigger: nothing here is in a cached payload. Purged on both sides with the account (`purgeSocialIn`).
 */
export const spareRequests = pgTable("spare_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  askerUserId: text("asker_user_id").notNull(),
  holderUserId: text("holder_user_id").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  status: text("status").notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  answeredAt: timestamp("answered_at", { withTimezone: true }),
  /** How many copies the asker wants (G2), capped at the friend's spare count when asked. Display only. */
  copies: integer("copies").notNull().default(1),
  /**
   * The asker's deck the card is for (G2), or null (asked from the cart, or the deck since deleted). Stored only when
   * it is the asker's own deck at the ask; display only, never a reason to refuse.
   */
  deckId: uuid("deck_id").references(() => decks.id, { onDelete: "set null" }),
  /**
   * When the asker pressed ✕ on an answered or expired ask (G1): it leaves their list. NEVER a delete, because a
   * cleared No still holds the holder back for the cooldown (`askRefusal`).
   */
  askerClearedAt: timestamp("asker_cleared_at", { withTimezone: true }),
  /**
   * When the asker opened this answer (small items item 3: the answer sheet over Home). An answer is unseen while it
   * is newer than BOTH this and the asker's Friends cursor (`friends_seen_at`), so opening one answer leaves another's
   * diamond and takes one off the badge. Written only by `markAnswerSeen`, and only on a change.
   */
  askerSeenAt: timestamp("asker_seen_at", { withTimezone: true }),
  /**
   * Asked for no list (a friend's Spares tab, signature card call 8): Your requests never reads it as no longer needed,
   * since no deck's Shopping list held it to begin with. Shopping's and the cart's asks are false.
   */
  standalone: boolean("standalone").notNull().default(false),
  /**
   * When the asker withdrew an open ask (request history, G2): the date the history page shows. Written by both withdraw
   * paths (`withdrawQuery`, `withdrawForInsteadQuery`) in the same statement that sets the status. Null for any other
   * status, and for an ask withdrawn before this column existed (no date is claimed for those).
   */
  withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
  /**
   * Who started it (You have it, G1). `asker` is an ask: the asker wants the holder's spare. `holder` is an OFFER: the
   * holder, who has a spare of a card the asker (the friend whose wishlist it is on) wants, sent it first. An offer
   * keeps the ask's columns (the wanter is `asker_user_id`, the one with the copy `holder_user_id`), so expiry, one
   * open row per card and the purge stay one path; the ANSWER is the asker's. Every ask read and write filters
   * `initiated_by = 'asker'`; the offer reads filter `'holder'`.
   */
  initiatedBy: text("initiated_by").notNull().default("asker"),
}, (t) => [
  check("spare_requests_initiated_by_check", sql`${t.initiatedBy} in ('asker', 'holder')`),
  uniqueIndex("spare_requests_one_open").on(t.askerUserId, t.oracleId).where(sql`${t.status} = 'open'`),
  index("spare_requests_holder_idx").on(t.holderUserId, t.status),
  index("spare_requests_asker_idx").on(t.askerUserId, t.createdAt),
  // `withdrawn`: the asker withdrew an OPEN ask (✕, or Ask instead). Nobody is told and it holds nothing (G1).
  check("spare_requests_status_check", sql`${t.status} in ('open', 'yes', 'no', 'expired', 'withdrawn')`),
  check("spare_requests_copies_check", sql`${t.copies} between 1 and 99`),
  check("spare_requests_answered_check", sql`(${t.status} in ('yes', 'no')) = (${t.answeredAt} is not null)`),
  check("spare_requests_not_self_check", sql`${t.askerUserId} <> ${t.holderUserId}`),
]);

/**
 * A trade between two friends (plan `2026-11-27-friend-trades.md`, brief D1 to D7): spares from each side, one copy each
 * (D3). The proposer sent the first offer; the current offer is `offered_by_user_id`'s, in round `round`, and the other
 * person answers Yes, No or Counter (D2). A counter is a new round by the other person and keeps `created_at`, the
 * trade's one clock (D6). After a Yes both people mark it traded (D5); nothing in either collection moves.
 *
 * EXPIRY IS DERIVED, as for spare requests: an `open` trade older than 14 days reads as expired everywhere
 * (`trade-rules.ts`), so no job sweeps. An accepted trade does not expire. Needs a look (a card no longer spare) is
 * derived on read too, never stored. To be written and read only from `src/lib/social/trades.ts` (plan PR 3), which
 * re-joins the live friendship on every statement; `check:social-reads` already holds every read to `src/lib/social/`. No stamp trigger: nothing here is in a cached payload. Purged on
 * both sides with the account (`purgeSocialIn`).
 */
export const trades = pgTable("trades", {
  id: uuid("id").primaryKey().defaultRandom(),
  proposerUserId: text("proposer_user_id").notNull(),
  recipientUserId: text("recipient_user_id").notNull(),
  status: text("status").notNull().default("open"),
  /**
   * Who sent the current offer (round `round`): the other person answers it. Rounds alternate (the proposer's are odd),
   * so this always follows from `round`; it is stored so the cap (one unanswered offer per friend) reads one column.
   * A revise (the author's own offer needs a look) rewrites the current round's cards in place and keeps the round.
   */
  offeredByUserId: text("offered_by_user_id").notNull(),
  round: integer("round").notNull().default(1),
  /** The first offer: the trade's whole clock (D6), never reset by a counter. */
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  /** The Yes or No. */
  answeredAt: timestamp("answered_at", { withTimezone: true }),
  /** When it ended by a press (declined, withdrawn, rescinded), and by whom: both set exactly then. */
  endedAt: timestamp("ended_at", { withTimezone: true }),
  endedByUserId: text("ended_by_user_id"),
  proposerMarkedAt: timestamp("proposer_marked_at", { withTimezone: true }),
  recipientMarkedAt: timestamp("recipient_marked_at", { withTimezone: true }),
  // Trade confirm (plan `2026-12-04-trade-confirm`): each side's own collection update from this trade. `*_confirm_history_id`
  // is the `trade` entry that wrote it, so Undo (a revert of that entry) finds it; no foreign key, the entry ages out.
  proposerConfirmedAt: timestamp("proposer_confirmed_at", { withTimezone: true }),
  recipientConfirmedAt: timestamp("recipient_confirmed_at", { withTimezone: true }),
  proposerConfirmHistoryId: uuid("proposer_confirm_history_id"),
  recipientConfirmHistoryId: uuid("recipient_confirm_history_id"),
  /** Each side's ✕ on an ended trade: it leaves that side's lists. Never a delete. */
  proposerClearedAt: timestamp("proposer_cleared_at", { withTimezone: true }),
  recipientClearedAt: timestamp("recipient_cleared_at", { withTimezone: true }),
  /**
   * Make it a trade (D1, Ask back): the spare request the proposer said Yes to as holder, whose card rides on the
   * proposer's side. The yes stands whatever the trade's answer. Null for a trade proposed from the Spares tab.
   */
  fromRequestId: uuid("from_request_id").references(() => spareRequests.id, { onDelete: "set null" }),
}, (t) => [
  check("trades_status_check", sql`${t.status} in ('open', 'accepted', 'traded', 'declined', 'withdrawn', 'rescinded', 'expired')`),
  check("trades_not_self_check", sql`${t.proposerUserId} <> ${t.recipientUserId}`),
  // Rounds alternate: the proposer sends the odd ones, the recipient the even ones (a revise rewrites its own round).
  check("trades_offered_by_check", sql`${t.offeredByUserId} = case when ${t.round} % 2 = 1 then ${t.proposerUserId} else ${t.recipientUserId} end`),
  check("trades_round_check", sql`${t.round} >= 1`),
  check("trades_ended_by_check", sql`${t.endedByUserId} is null or ${t.endedByUserId} in (${t.proposerUserId}, ${t.recipientUserId})`),
  check("trades_ended_check", sql`(${t.status} in ('declined', 'withdrawn', 'rescinded')) = (${t.endedAt} is not null) and (${t.endedAt} is null) = (${t.endedByUserId} is null)`),
  check("trades_traded_check", sql`(${t.status} = 'traded') = (${t.proposerMarkedAt} is not null and ${t.recipientMarkedAt} is not null)`),
  check("trades_confirmed_check", sql`(${t.proposerConfirmedAt} is null or (${t.proposerMarkedAt} is not null and ${t.status} in ('accepted', 'traded', 'rescinded'))) and (${t.recipientConfirmedAt} is null or (${t.recipientMarkedAt} is not null and ${t.status} in ('accepted', 'traded', 'rescinded')))`),
  check("trades_answered_check", sql`${t.status} not in ('accepted', 'traded', 'declined') or ${t.answeredAt} is not null`),
  // A mark is a promise kept: only an accepted trade takes one, and a rescinded one keeps whichever was set.
  check("trades_marks_check", sql`(${t.proposerMarkedAt} is null and ${t.recipientMarkedAt} is null) or ${t.status} in ('accepted', 'traded', 'rescinded')`),
  // One Yes seeds at most one trade (Make it a trade).
  uniqueIndex("trades_from_request_once").on(t.fromRequestId).where(sql`${t.fromRequestId} is not null`),
  index("trades_proposer_idx").on(t.proposerUserId, t.status),
  index("trades_recipient_idx").on(t.recipientUserId, t.status),
]);

/**
 * A trade's offers, one row per round, every round kept: a counter reads against the round it replaces (Added, Taken
 * out, `was`, "Replaces your offer of Nov 24"). `offered_at` is when the round was sent, or last revised by its author.
 * Its author follows from the round's parity (`trades_offered_by_check`), so it is not stored here. No account column:
 * the account purge reaches rounds and their cards by cascade from `trades`. The trade's current `round` must always
 * have a row: the writes (`trades.ts`, plan PR 3) insert both in one transaction, since a circular foreign key would need
 * a deferred constraint.
 */
export const tradeRounds = pgTable("trade_rounds", {
  tradeId: uuid("trade_id").notNull().references(() => trades.id, { onDelete: "cascade" }),
  round: integer("round").notNull(),
  offeredAt: timestamp("offered_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.tradeId, t.round] }),
  check("trade_rounds_round_check", sql`${t.round} >= 1`),
]);

/**
 * A round's cards. `side` is whose spare the card is, as a party to the trade (never a third account), so the holder
 * follows from the trade row. One copy of each card (D3), so a row is a card and there is no count to store.
 */
export const tradeCards = pgTable("trade_cards", {
  tradeId: uuid("trade_id").notNull(),
  round: integer("round").notNull(),
  side: text("side").notNull(),
  oracleId: uuid("oracle_id").notNull().references(() => cards.oracleId),
  // The giver's spare holding this card came from, read at the Yes (trade confirm): the printing and finish the other side
  // adds. Null on a trade answered before it existed, and on a card the giver held nowhere; the confirm then adds the
  // default printing.
  setCode: text("set_code"),
  collectorNumber: text("collector_number"),
  finish: text("finish", { enum: FINISHES }),
  scryfallId: uuid("scryfall_id"),
}, (t) => [
  primaryKey({ columns: [t.tradeId, t.round, t.side, t.oracleId] }),
  foreignKey({ name: "trade_cards_round_fk", columns: [t.tradeId, t.round], foreignColumns: [tradeRounds.tradeId, tradeRounds.round] }).onDelete("cascade"),
  check("trade_cards_side_check", sql`${t.side} in ('proposer', 'recipient')`),
]);

/**
 * One row per device that turned push on (`lib/push/`, plan `2026-10-22-push.md`): the push service's endpoint and the
 * keys it encrypts to, the browser's own time zone (the overnight hold is judged in it), a short label of the browser
 * for the reader's own list, and when a push last reached it. `endpoint` is unique: a re-subscribe of the same device
 * replaces its row. A 404 or 410 from the push service, or a sign-out on the device, deletes the row. No stamp trigger:
 * nothing here is in a cached payload. Purged with the account.
 */
export const pushSubscriptions = pgTable("push_subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  endpoint: text("endpoint").notNull(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  userAgent: text("user_agent").notNull().default(""),
  timeZone: text("time_zone").notNull().default("UTC"),
  /** When this ACCOUNT's subscription on this browser began: kept across a refresh, reset by a takeover. An event from before it is not this device's news (`planDevice`). */
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  /** When the device last subscribed or refreshed: the recency the trim to 10 devices orders by, so the row just saved is never the one it deletes. */
  refreshedAt: timestamp("refreshed_at", { withTimezone: true }).notNull().defaultNow(),
  lastOkAt: timestamp("last_ok_at", { withTimezone: true }),
}, (t) => [
  uniqueIndex("push_subscriptions_endpoint_idx").on(t.endpoint),
  index("push_subscriptions_user_idx").on(t.userId),
  check("push_subscriptions_endpoint_check", sql`length(${t.endpoint}) between 1 and 2048 and ${t.endpoint} like 'https://%'`),
  check("push_subscriptions_user_agent_check", sql`length(${t.userAgent}) <= 200`),
]);

/**
 * The pushes waiting to go: one row per event per reader, written in the SAME transaction as the feed item it announces
 * (so a rolled-back event sends nothing) when the reader has a subscription and the kind's push on. `batch_key` names
 * the job run that wrote it, so several of one kind from one job are one push. The overnight hold is judged at flush time,
 * in each device's own zone, so a row carries no send time. The row holds no words: the flush resolves (kind, item_key)
 * through the feed's own read (`lib/push/resolve.ts`), so a push says what Home says. `payload` is reserved and always
 * `{}`. Pruned a week after it is sent or abandoned. Purged with the account.
 */
export const pushOutbox = pgTable("push_outbox", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  kind: text("kind").notNull(),
  itemKey: text("item_key").notNull(),
  batchKey: text("batch_key").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
}, (t) => [
  uniqueIndex("push_outbox_item_idx").on(t.userId, t.kind, t.itemKey),
  index("push_outbox_due_idx").on(t.userId, t.createdAt).where(sql`${t.sentAt} is null`),
  check("push_outbox_kind_check", sql`${t.kind} in (${sql.raw(PUSH_OUTBOX_ALL_KINDS.map((k) => `'${k}'`).join(", "))})`),
]);

/**
 * Request counts for the rate rules (`src/lib/rate/`, payments scope PR S): one row per player,
 * bucket and window. Written by `recordHit` alone, which also deletes the player's earlier windows
 * for the bucket, so a player holds at most a few rows. The enforced buckets (`rules.ts`) refuse a request on
 * the count; the rest only log it. Purged with the account.
 *
 * `user_id` also holds ANONYMOUS visitors' keys for the public pages (`anon:` plus a hash of the network address and the
 * UTC day, `src/lib/rate/anon.ts`). Those rows belong to no account, so `purgeAccount`'s `where user_id = <account>` never
 * matches one, and `RETAIN_MS` is what bounds them.
 */
export const rateHits = pgTable("rate_hits", {
  userId: text("user_id").notNull(),
  bucket: text("bucket").notNull(),
  windowStart: timestamp("window_start").notNull(),
  hits: integer("hits").notNull().default(0),
}, (t) => [
  primaryKey({ columns: [t.userId, t.bucket, t.windowStart] }),
  check("rate_hits_hits_check", sql`${t.hits} >= 0`),
  // The retention sweep in `recordHit` deletes by age alone, across every player.
  index("rate_hits_window_idx").on(t.windowStart),
]);

/**
 * One row per deleted account (Hugh's ruling via the orchestrator, 2026-10-14): `recordDeletion` writes it,
 * called by the Clerk webhook in its own commit BEFORE the purge (`purgeAccount` writes none), and the account sweep (`src/lib/account/sweep.ts`, a Vercel cron every thirty minutes)
 * runs the purge AGAIN for every tombstone younger than a day, so a write that landed after the first purge
 * (a request already past its auth when the purge committed, or a late webhook) is erased. Clerk revokes the
 * account's sessions on delete and a session token lives about a minute, so nothing new arrives long after.
 *
 * `id_hash` is the SHA-256 of the Clerk id, hex: a Clerk id is random and never reissued, so the hash cannot be
 * walked back to it and needs no key. `clerk_id` is the raw id, which the re-purge needs, held for the day
 * only: the first sweep after `deleted_at` + 24h purges once more and sets it null, and from then on only the
 * hash and the time remain.
 */
export const accountTombstones = pgTable("account_tombstones", {
  idHash: text("id_hash").primaryKey(),
  clerkId: text("clerk_id"),
  deletedAt: timestamp("deleted_at").notNull().defaultNow(),
}, (t) => [
  // The sweep reads only the rows still holding a raw id (a day's worth), oldest first; the retired ones pile up
  // for good and must not be scanned every thirty minutes.
  index("account_tombstones_held_idx").on(t.deletedAt).where(sql`${t.clerkId} is not null`),
]);

/**
 * Who has already been given a welcome lot, by keyed hash of the CANONICAL address (`canonical-email.ts`). One row per
 * mailbox ever: the unique key is what stops a second sign-up under an alias (or after a delete) collecting another lot.
 * It carries no account column and is NOT purged with the account, on purpose: it must outlive the account to do its job,
 * and a keyed hash names nobody without the key. Written inside `grantWelcome`'s transaction, with the lot.
 */
export const welcomeEmailClaims = pgTable("welcome_email_claims", {
  emailHash: text("email_hash").primaryKey(),
  claimedAt: timestamp("claimed_at").notNull().defaultNow(),
});

/**
 * The mailboxes an account answers to, by keyed hash of the FOLDED address (`email/fold.ts`, `payments/canonical-email.ts`
 * `mailboxHash`): one row per verified Clerk address, written on `user.created` and `user.updated`, removed for an address
 * the user drops. The invite and flyer hand-overs refuse a new account whose address folds to a row here, so an alias
 * (`a+x@gmail.com`, `a.b@gmail.com`) of a person who already has an account cannot redeem as a second person. A hash, never
 * the address; the unique mailbox is the guard, the pair key lets one account hold several. Purged with the account.
 */
export const accountMailboxes = pgTable("account_mailboxes", {
  userId: text("user_id").notNull(),
  mailboxHash: text("mailbox_hash").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.mailboxHash] }),
  unique("account_mailboxes_mailbox_hash_unique").on(t.mailboxHash),
]);

/** Raw bytes. Only the card-scan lab's kept frames use it. */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/**
 * One tap on the card-scan lab (`/lab/scan`, behind the plumbing switch `SCAN_LAB_ENABLED`, staging
 * only): what the pipeline guessed, whether the player said it was right, and how long it took. It
 * measures the scanning spike's pipeline on real phone photos. The frame itself is kept ONLY when the
 * player presses "keep this frame" (`frame`, a JPEG of the warped card); otherwise no pixel leaves the
 * device. `guess_oracle_id` is null when the player marked a frame with no guess (nothing detected).
 * Purged with the account.
 */
export const scanLabResults = pgTable("scan_lab_results", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  guessOracleId: uuid("guess_oracle_id"),
  correct: boolean("correct").notNull(),
  score: real("score"),
  margin: real("margin"),
  latencyMs: integer("latency_ms").notNull(),
  detectorMs: integer("detector_ms"),
  embedMs: integer("embed_ms"),
  matchMs: integer("match_ms"),
  agreedFrames: smallint("agreed_frames").notNull().default(0),
  indexVersion: text("index_version").notNull(),
  frame: bytea("frame"),
  /**
   * The card it really was, named by the player after a ✗ tap ("What card was it?"). Null on a ✓
   * tap (the guess is the card), on a ✗ the player skipped, and on every row from before it existed.
   */
  trueOracleId: uuid("true_oracle_id"),
  /**
   * How long before the press the guess on screen last changed, and the guess on screen at the press. A change under
   * `CHANGE_GRACE_MS` (700ms) came too soon for the player to react to, so `guess_oracle_id` is the guess shown BEFORE
   * it. The lab re-score (outside this repo) counts such a row apart as flagged. Null on every row from before they existed.
   */
  changedMsBeforeTap: integer("changed_ms_before_tap"),
  shownOracleId: uuid("shown_oracle_id"),
}, (t) => [
  index("scan_lab_results_user_idx").on(t.userId, t.createdAt),
  check("scan_lab_results_latency_check", sql`${t.latencyMs} >= 0`),
]);

/**
 * The scan lab's cadence log: one row per 30-second run with "Log every frame" on, holding what each frame read
 * (its top 3 and margin) and what the screen showed, with no tap and no image (`src/lib/scan-lab/cadence.ts`).
 * It measures low-light flicker and the dwell over time. Purged with the account.
 */
export const scanLabCadence = pgTable("scan_lab_cadence", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  indexVersion: text("index_version").notNull(),
  frameCount: smallint("frame_count").notNull(),
  frames: jsonb("frames").notNull(),
}, (t) => [
  index("scan_lab_cadence_user_idx").on(t.userId, t.createdAt),
]);

/**
 * The scan lab's WebGPU spike (lane 58, round 2): with "Compare WebGPU" on, the lab's backend timings, its per-frame
 * WebGPU-against-WASM timings and parity, and each tapped card's first-frame answer (`src/lib/scan-lab/spike.ts`).
 * `kind` names the row's shape; `result_id` ties a `run` row to its tap. Readings only, no image. Purged with the
 * account.
 */
export const scanLabSpike = pgTable("scan_lab_spike", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  kind: text("kind").notNull(),
  resultId: uuid("result_id").references(() => scanLabResults.id, { onDelete: "cascade" }),
  data: jsonb("data").notNull(),
}, (t) => [
  index("scan_lab_spike_user_idx").on(t.userId, t.createdAt),
]);

/** pgvector's half-precision vector, `dimensions` values wide. Written as pgvector's text form (`[a,b,...]`). */
const halfvec = customType<{ data: string; driverData: string; config: { dimensions: number } }>({
  dataType: (config) => `halfvec(${config?.dimensions ?? 256})`,
});

/**
 * Card scanning's index (plan `2026-10-16-card-scan.md`): one row per image of the every-printing gallery (a paper
 * printing's front, and a double-faced card's back), embedded offline by the same model build the phone runs.
 * `POST /api/card-scan/match` finds the rows nearest a phone's fingerprint and pools them by card. Replaced whole by
 * `pnpm db:seed:scan-index` in one transaction with `scan_index_meta`. Holds no account data. `halfvec` because
 * pgvector has no int8 vector, and fp16 keeps a cosine to about 1e-3, far inside the margins the scanner reads.
 */
export const scanIndex = pgTable("scan_index", {
  scryfallId: uuid("scryfall_id").notNull(),
  face: text("face").notNull(),
  oracleId: uuid("oracle_id").notNull(),
  embedding: halfvec("embedding", { dimensions: 256 }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.scryfallId, t.face] }),
  check("scan_index_face_check", sql`${t.face} in ('front', 'back')`),
  index("scan_index_embedding_idx").using("hnsw", t.embedding.op("halfvec_cosine_ops")),
  // A guess's printings are read by card (`lookupGuesses`): a few hundred rows at most, where a filtered HNSW walk
  // could scan thousands.
  index("scan_index_oracle_idx").on(t.oracleId),
]);

/**
 * The one row naming the index `scan_index` holds: its version (`all-20261014`), the model build its rows were made
 * by (a request naming another is refused), and how many rows it published. Written in the ingest's transaction.
 */
export const scanIndexMeta = pgTable("scan_index_meta", {
  id: smallint("id").primaryKey().default(1),
  version: text("version").notNull(),
  model: text("model").notNull(),
  rows: integer("rows").notNull(),
  publishedAt: timestamp("published_at").notNull().defaultNow(),
}, () => [
  check("scan_index_meta_single", sql`id = 1`),
]);

// ── Invites: the invite-only launch (plan `2026-10-16-invites.md`, brief `2026-10-16-invite-only-launch.md`).
// Rules live in `src/lib/invites/rules.ts`; every write takes the sender's `invites:` advisory lock.

/**
 * An account's stock of invites (lock 2): what it has LEFT plus what is HOLDING (a live QR, a waiting
 * reservation), so `held` is never below the rows holding and a spend can never take it under zero. Only an admin
 * write raises or sets it; only a new account's sign-up lowers it, by one. No row reads as 0.
 */
export const inviteBalances = pgTable("invite_balances", {
  userId: text("user_id").primaryKey(),
  held: integer("held").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  check("invite_balances_held_check", sql`${t.held} >= 0`),
]);

/**
 * One invite a sender put in motion: by email (`reserved` at once) or at the table (`qr_open`, then `claimed` when
 * the newcomer types an email). `spent`, `returned` and `revoked` are final. A row HOLDS one invite while it is open
 * and its time has not passed (`holdsInvite`); expiry is derived from time, and the sweep only writes it down. The
 * QR token is derived from the id and a server secret, never stored: only its hash is. `user_id` is the SENDER,
 * named so because the account purge deletes by that column. The address is erased on every final state.
 */
export const inviteReservations = pgTable("invite_reservations", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  kind: text("kind").notNull(),
  state: text("state").notNull(),
  qrTokenHash: text("qr_token_hash").unique(),
  qrExpiresAt: timestamp("qr_expires_at"),
  holdsUntil: timestamp("holds_until"),
  email: text("email"),
  clerkInvitationId: text("clerk_invitation_id"),
  claimSecretHash: text("claim_secret_hash"),
  codeHmac: text("code_hmac"),
  codeExpiresAt: timestamp("code_expires_at"),
  codeSentAt: timestamp("code_sent_at"),
  codeTries: integer("code_tries").notNull().default(0),
  provenAt: timestamp("proven_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at"),
  /** The email send's own id, minted by the press and kept for its Try again: one per sender holds one row. */
  requestId: uuid("request_id"),
  /**
   * The friend link key a newcomer joined from (friend links R1, Q1), or null for an invite QR or email. Such a row holds
   * its invite only briefly (`linkHoldUntil`: the code's ten minutes, an hour once proven), at most two per link at once,
   * and its spend writes a friend request to the owner instead of a friendship.
   */
  linkKeyId: uuid("link_key_id").references(() => friendLinkKeys.id, { onDelete: "set null" }),
}, (t) => [
  check("invite_reservations_kind_check", sql`${t.kind} in ('email', 'qr')`),
  check("invite_reservations_state_check", sql`${t.state} in ('qr_open', 'claimed', 'reserved', 'spent', 'returned', 'revoked')`),
  // Each kind walks its own states: a QR is open, then claimed; an email is reserved at once.
  check("invite_reservations_kind_state_check", sql`(${t.kind} = 'qr' and ${t.state} <> 'reserved') or (${t.kind} = 'email' and ${t.state} not in ('qr_open', 'claimed'))`),
  // A QR carries its token's hash and its 15 minutes; an email row carries neither.
  check("invite_reservations_qr_check", sql`(${t.kind} = 'qr' and ${t.qrTokenHash} is not null and ${t.qrExpiresAt} is not null) or (${t.kind} = 'email' and ${t.qrTokenHash} is null and ${t.qrExpiresAt} is null)`),
  // Holding a claimed or reserved row needs its own 7-day clock and the address it went to.
  check("invite_reservations_waiting_check", sql`${t.state} not in ('claimed', 'reserved') or (${t.holdsUntil} is not null and ${t.email} is not null)`),
  // Final states keep no address, and say when they ended.
  check("invite_reservations_final_check", sql`${t.state} not in ('spent', 'returned', 'revoked') or (${t.email} is null and ${t.resolvedAt} is not null)`),
  check("invite_reservations_tries_check", sql`${t.codeTries} between 0 and 5`),
  index("invite_reservations_user_state_idx").on(t.userId, t.state),
  index("invite_reservations_link_key_idx").on(t.linkKeyId).where(sql`${t.linkKeyId} is not null`),
  // A repeated send (a Try again after a give-up) finds the first's row and never reserves, asks Clerk or mails again.
  uniqueIndex("invite_reservations_user_request_idx").on(t.userId, t.requestId),
]);

/**
 * The tree (lock 3): who invited whom, one row per account an invite created. A founder is an account with no row as
 * invitee. A deleted account's side is set null (`INVITES_UNLINKED`), so the other side's record survives and /admin
 * draws a deleted account there. `receipt_shown_at` is whether the newcomer has seen the receipt band, kept apart
 * from the spend so the webhook and the first `/friends` draw it once in either order.
 */
export const inviteEdges = pgTable("invite_edges", {
  id: uuid("id").primaryKey().defaultRandom(),
  inviterUserId: text("inviter_user_id"),
  inviteeUserId: text("invitee_user_id"),
  kind: text("kind").notNull(),
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
  receiptShownAt: timestamp("receipt_shown_at"),
}, (t) => [
  check("invite_edges_kind_check", sql`${t.kind} in ('email', 'qr', 'link')`),
  uniqueIndex("invite_edges_invitee_idx").on(t.inviteeUserId).where(sql`${t.inviteeUserId} is not null`),
  index("invite_edges_inviter_idx").on(t.inviterUserId).where(sql`${t.inviterUserId} is not null`),
]);

// ── Flyer trial (handoff `design/design_handoff_the99_flyer_trial/`): store flyers carry a short code on `/join/<CODE>`.

/**
 * One printed flyer code (six characters from an unambiguous alphabet, upper case). `label` is the store's name for
 * Hugh and never reaches a player. A code draws on Hugh's invite count, never makes a friend link to him, and stops
 * at public launch. `capacity` is the sign-ups it may hold (50); `revoked_at` ends it early. `created_by` is the
 * admin who made it (kept by the purge, like `flag_groups.created_by`).
 */
export const flyerCodes = pgTable("flyer_codes", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  label: text("label").notNull(),
  groupId: uuid("group_id").references(() => flagGroups.id, { onDelete: "set null" }),
  capacity: integer("capacity").notNull().default(50),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  revokedAt: timestamp("revoked_at"),
}, (t) => [
  check("flyer_codes_capacity_check", sql`${t.capacity} between 1 and 50`),
  check("flyer_codes_code_check", sql`${t.code} ~ '^[A-HJ-NP-Z2-9]{6}$'`),
]);

/**
 * One person's way through a flyer code: `open` (email typed, code sent, holding one of the code's places for ten
 * minutes), `proven` (the emailed code was right), `spent` (the account was created: `user_id` names it) or
 * `released` (never proven, or the hold ran out). A claim HOLDS a place while `open` or `proven` and `holds_until`
 * has not passed; expiry is derived from time and the sweep writes it down. The address is erased on every final
 * state. `user_id` is the NEW account, so the purge deletes the row with it (which frees its place on the code).
 */
export const flyerClaims = pgTable("flyer_claims", {
  id: uuid("id").primaryKey().defaultRandom(),
  codeId: uuid("code_id").notNull().references(() => flyerCodes.id, { onDelete: "cascade" }),
  state: text("state").notNull(),
  holdsUntil: timestamp("holds_until").notNull(),
  email: text("email"),
  clerkInvitationId: text("clerk_invitation_id"),
  claimSecretHash: text("claim_secret_hash").notNull(),
  codeHmac: text("code_hmac"),
  codeExpiresAt: timestamp("code_expires_at"),
  codeSentAt: timestamp("code_sent_at"),
  codeTries: integer("code_tries").notNull().default(0),
  provenAt: timestamp("proven_at"),
  userId: text("user_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at"),
}, (t) => [
  check("flyer_claims_state_check", sql`${t.state} in ('open', 'proven', 'spent', 'released')`),
  check("flyer_claims_tries_check", sql`${t.codeTries} between 0 and 5`),
  // Final states keep no address and say when they ended; a spent claim names its account.
  check("flyer_claims_final_check", sql`${t.state} not in ('spent', 'released') or (${t.email} is null and ${t.resolvedAt} is not null)`),
  check("flyer_claims_spent_check", sql`(${t.state} = 'spent') = (${t.userId} is not null)`),
  index("flyer_claims_code_state_idx").on(t.codeId, t.state),
  uniqueIndex("flyer_claims_user_idx").on(t.userId).where(sql`${t.userId} is not null`),
]);

/**
 * An address left on the launch list by a reader a used-up, revoked or ended flyer turned away: one row per address
 * (case-folded in `email`), the code it came through (`set null` if the code is ever deleted). Emailed once at
 * launch, then purged (launch + 30 days). Holds no account column: a stranger's address, not a player's.
 */
export const launchList = pgTable("launch_list", {
  email: text("email").primaryKey(),
  codeId: uuid("code_id").references(() => flyerCodes.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  /** When the launch email claimed this address (`sendLaunchBatch`, `src/lib/flyer/launch-send.ts`): set before the send, so a rerun never mails it twice. */
  sentAt: timestamp("sent_at"),
  /**
   * SHA-256 of the address's unsubscribe token (`launch-unsubscribe.ts`), written with the claim: a press deletes by it in one
   * indexed statement, and the table never holds the token itself. Null until the address is claimed (no link exists before).
   */
  unsubscribeHash: text("unsubscribe_hash").unique(),
});

/**
 * Admin-set values for the flyer trial, one row per key (flyer admin PR B). The only key today is `launch_date`: a
 * `YYYY-MM-DD` day (UTC), absent when unset. `purgeLaunchList` reads it before the `FLYER_LAUNCH_DATE` env value. Holds
 * no account column, so the account purge has nothing to delete here; every change is an `admin_events` `launch_date_set`.
 */
export const flyerSettings = pgTable("flyer_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/**
 * Feedback a player sent from inside the app: a problem report (`problem`) or a check-in (`check_in`). `answers` is
 * the form as typed; `page`, `device`, `digest` and `sentry_event_id` are the context a problem report attaches;
 * `source` is the entry it came from (`error`, `about`, or `report` for the public page, filed signed out with no user). Read in /admin by name, never by email;
 * `read_at` is when an admin first opened it. The purge deletes a player's rows with the account.
 */
export const playerFeedback = pgTable("feedback", {
  id: uuid("id").primaryKey().defaultRandom(),
  // Null for a report filed signed out (`source` `report`): an unowned row, which no account purge touches.
  userId: text("user_id"),
  kind: text("kind").notNull(),
  answers: jsonb("answers").$type<Record<string, unknown>>().notNull(),
  page: text("page"),
  device: text("device"),
  digest: text("digest"),
  sentryEventId: text("sentry_event_id"),
  source: text("source"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  readAt: timestamp("read_at"),
  // Admin redesign A6: when the owner marked the row handled (Feedback's Done pill); null while it is open. Reopen clears it.
  doneAt: timestamp("done_at"),
}, (t) => [
  check("feedback_kind_check", sql`${t.kind} in ('problem', 'check_in')`),
  index("feedback_created_idx").on(t.createdAt),
  index("feedback_user_idx").on(t.userId),
]);

/**
 * A link that remembers where a sign-up came from (open sign-up, board Links): `/from/<slug>` opens the home page and its
 * cookie carries the slug for 30 days. `slug` never changes once made, because the link may already be posted. `visits`
 * counts signed-out browsers that opened it and ran the page, so a link preview counts nothing. It is a close count, not an exact one. No account's rows: made by an admin.
 */
export const sourceLinks = pgTable("source_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  visits: integer("visits").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("source_links_slug_check", sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(${t.slug}) <= 40`),
  check("source_links_visits_check", sql`${t.visits} >= 0`),
]);

/**
 * One row per account made since source links shipped, written by the sign-up webhook (or by the claim, whichever is first),
 * with the link its browser remembered. `link_id` null is every other sign-up; which kind is worked out when it is read
 * (`lib/admin/source-links.ts`). Goes with the account.
 */
export const accountSources = pgTable("account_sources", {
  userId: text("user_id").primaryKey(),
  linkId: uuid("link_id").references(() => sourceLinks.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("account_sources_link_idx").on(t.linkId)]);

/**
 * Where a player stands with the check-in on Home (flyer trial PR 6): one row per account, made the first time Home
 * asks. `first_seen_at` is the first Home load, `visit_days` the distinct UTC days with a Home load (`last_visit_day`
 * is the latest, so a day counts once; it counts on after the check-in ends, for the testers' launch bonus), `snoozes`
 * the Not nows so far (`snoozed_until` is when the last one lapses),
 * `ended_at` when the check-in was answered or closed with the ✕ (asked once ever), `shown_at` when it first opened.
 * The purge deletes the row with the account.
 */
export const checkInState = pgTable("check_in_state", {
  userId: text("user_id").primaryKey(),
  firstSeenAt: timestamp("first_seen_at").notNull().defaultNow(),
  visitDays: integer("visit_days").notNull().default(0),
  lastVisitDay: date("last_visit_day", { mode: "string" }),
  snoozes: integer("snoozes").notNull().default(0),
  snoozedUntil: timestamp("snoozed_until"),
  endedAt: timestamp("ended_at"),
  shownAt: timestamp("shown_at"),
});

/**
 * Posts in the magic.wizards.com Announcements category (`src/lib/announcements/`), one row per post, keyed on its
 * Contentful entry id (a slug can change; the id does not). Catalog family: no per-account rows. `lastmod` is the
 * sitemap's value as last fetched, compared as text: a change means "fetch again", never "posted then". `baseline`
 * marks a post published before the ingest's first run (the earliest stored `first_seen_at`), whichever run
 * saves it, so nothing downstream treats the back catalogue as new. `parse_status` is
 * `ok`, or for a Commander decklists post `empty` (no lists yet) or `incomplete` (fewer than `promised_decks`).
 */
export const wizardsAnnouncements = pgTable("wizards_announcements", {
  id: uuid("id").primaryKey().defaultRandom(),
  contentfulId: text("contentful_id").notNull().unique(),
  url: text("url").notNull(),
  slug: text("slug"),
  title: text("title").notNull(),
  excerpt: text("excerpt"),
  heroImageUrl: text("hero_image_url"),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
  kind: text("kind").notNull(),
  lastmod: text("lastmod"),
  firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
  lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true }).notNull(),
  promisedDecks: integer("promised_decks"),
  parseStatus: text("parse_status").notNull(),
  baseline: boolean("baseline").notNull().default(false),
  /** A Secret Lair post's sale, read from its words (`on-sale.ts`): the day, the start as an instant, the zone the clock time was written in, and when the pre-queue opens. All null when the post says none. */
  onSaleDate: date("on_sale_date", { mode: "string" }),
  onSaleAt: timestamp("on_sale_at", { withTimezone: true }),
  onSaleZone: text("on_sale_zone"),
  preQueueAt: timestamp("pre_queue_at", { withTimezone: true }),
}, (t) => [
  check("wizards_announcements_on_sale_check", sql`(${t.onSaleAt} is null) = (${t.onSaleZone} is null) and (${t.onSaleAt} is null or ${t.onSaleDate} is not null) and (${t.preQueueAt} is null or ${t.onSaleAt} is not null)`),
  check("wizards_announcements_kind_check", sql`${t.kind} in (${sql.raw(ANNOUNCEMENT_KINDS.map((k) => `'${k}'`).join(", "))})`),
  check("wizards_announcements_parse_status_check", sql`${t.parseStatus} in ('ok', 'empty', 'incomplete')`),
  check("wizards_announcements_promised_check", sql`${t.promisedDecks} is null or ${t.promisedDecks} > 0`),
  index("wizards_announcements_url_idx").on(t.url),
  index("wizards_announcements_published_idx").on(t.publishedAt),
]);

/** One stored card line of an announced deck list: the post's name and count, and the catalog card when one matched. */
export type AnnouncedDeckCard = { name: string; count: number; cardId: string | null };

/**
 * The deck lists in a `wizards_announcements` post, in post order, replaced whole on each re-read. The commander is a
 * list's first line (`decklists.ts`); `partner_*` is its second line when that card is a commander too:
 * `co-commander` when the two can legally pair, `alternate` otherwise. `unmatched` holds the names the catalog could
 * not resolve, as the post wrote them: reported, never dropped from `cards`.
 */
export const wizardsAnnouncementDecklists = pgTable("wizards_announcement_decklists", {
  announcementId: uuid("announcement_id").notNull(),
  position: integer("position").notNull(),
  title: text("title"),
  commanderCardId: uuid("commander_card_id"),
  commanderName: text("commander_name"),
  partnerCardId: uuid("partner_card_id"),
  partnerName: text("partner_name"),
  partnerRole: text("partner_role"),
  /** The list's second line when the parser offered it as a possible partner: kept so a re-match decides it again. */
  commanderCandidate: text("commander_candidate"),
  cardCount: integer("card_count").notNull(),
  cards: jsonb("cards").$type<AnnouncedDeckCard[]>().notNull(),
  unmatched: text("unmatched").array().notNull().default(sql`'{}'::text[]`),
}, (t) => [
  primaryKey({ columns: [t.announcementId, t.position] }),
  // Named: the generated names run past Postgres's 63 bytes.
  foreignKey({ name: "wizards_announcement_decklists_post_fk", columns: [t.announcementId], foreignColumns: [wizardsAnnouncements.id] })
    .onDelete("cascade"),
  foreignKey({ name: "wizards_announcement_decklists_commander_fk", columns: [t.commanderCardId], foreignColumns: [cards.oracleId] })
    .onDelete("set null"),
  foreignKey({ name: "wizards_announcement_decklists_partner_fk", columns: [t.partnerCardId], foreignColumns: [cards.oracleId] })
    .onDelete("set null"),
  check("wizards_announcement_decklists_partner_role_check", sql`(${t.partnerRole} is null and ${t.partnerName} is null) or (${t.partnerRole} in ('co-commander', 'alternate') and ${t.partnerName} is not null)`),
  check("wizards_announcement_decklists_position_check", sql`${t.position} >= 0`),
]);

/**
 * A "Collecting <set>" feature post (`magic.wizards.com/en/news/feature/collecting-*`), kept only for the deck NAMES it
 * lists under its Commander Decks heading (`collecting.ts`). Catalog family, one row per post, nothing per account. Only
 * posts about a set still upcoming are fetched; a post with no such section is stored with no names so its `lastmod` stops
 * it being fetched again. Matched to a set by slug at read time (`collectingMatchesSet`): there is no FK, as no set row
 * need exist for a post to.
 */
export const wizardsCollectingPosts = pgTable("wizards_collecting_posts", {
  url: text("url").primaryKey(),
  slug: text("slug").notNull(),
  title: text("title").notNull(),
  lastmod: text("lastmod"),
  deckNames: text("deck_names").array().notNull().default(sql`'{}'::text[]`),
  lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true }).notNull(),
});

/**
 * A Magic Story post on Wizards' site (`/en/news/magic-story/<slug>`), as the Announcements ingest's story pass reads it
 * (Lore handoff C2, readiness clarification 3): its title, link and date, never its words. An admin matches it to a set in
 * Admin › Lore (`match` = `set` with the set's code), or marks it not a set's story (`none`), so it leaves the list.
 */
export const magicStoryPosts = pgTable("magic_story_posts", {
  url: text("url").primaryKey(),
  slug: text("slug").notNull(),
  title: text("title").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
  lastmod: text("lastmod"),
  firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
  lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true }).notNull(),
  match: text("match").notNull().default("pending"),
  setCode: text("set_code"),
  matchedAt: timestamp("matched_at", { withTimezone: true }),
}, (t) => [
  check("magic_story_posts_match_check", sql`${t.match} in ('pending', 'set', 'none') and (${t.match} = 'set') = (${t.setCode} is not null)`),
  index("magic_story_posts_set_idx").on(t.setCode).where(sql`${t.match} = 'set'`),
  index("magic_story_posts_pending_idx").on(t.publishedAt).where(sql`${t.match} = 'pending'`),
]);

/** One Wizards source on a Card of the week piece (handoff A4): what the reader's Read or Listen row links to. */
export type LoreSource = { title: string; by: string; url: string; kind: "read" | "listen" };

/**
 * One Card of the week piece (Lore handoff P5, addendum M4–M8). A person writes it; an admin pastes, schedules and edits it
 * in Admin › Lore. Its arc is an id in `lib/lore/arcs.ts` (reviewed data, not a table: addendum readiness A1); its Monday
 * follows from the arc and week, and `publish_at` stores that instant (08:00 Chicago). A piece is out once `state` is
 * `scheduled` and `publish_at` has passed (`lib/lore/schedule.ts` `isOut`): nothing runs at the hour. `scryfall_id` is the
 * printing whose art leads; the card's name, image, art crop, artist and flavor text are read from the catalog, never
 * stored. `slug` is the public address, taken from the title at schedule and cleared by an unschedule (a piece goes back to
 * draft only before it is out, so an address readers have seen never changes).
 */
export const lorePieces = pgTable("lore_pieces", {
  id: uuid("id").primaryKey().defaultRandom(),
  arcId: text("arc_id").notNull(),
  week: smallint("week").notNull(),
  publishAt: timestamp("publish_at", { withTimezone: true }).notNull(),
  state: text("state").notNull().default("draft"),
  slug: text("slug"),
  scryfallId: uuid("scryfall_id"),
  title: text("title").notNull().default(""),
  hook: text("hook").notNull().default(""),
  writer: text("writer").notNull().default(""),
  /** Plain paragraphs, a blank line between them. Rendered as text: no links, no markup. */
  body: text("body").notNull().default(""),
  artNote: text("art_note").notNull().default(""),
  sources: jsonb("sources").$type<LoreSource[]>().notNull().default(sql`'[]'::jsonb`),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("lore_pieces_state_check", sql`${t.state} in ('draft', 'scheduled')`),
  check("lore_pieces_week_check", sql`${t.week} between 1 and 12`),
  check("lore_pieces_title_check", sql`char_length(${t.title}) <= 70`),
  check("lore_pieces_scheduled_check", sql`${t.state} = 'draft' or (${t.slug} is not null and ${t.scryfallId} is not null)`),
  unique("lore_pieces_arc_week_unique").on(t.arcId, t.week),
  uniqueIndex("lore_pieces_slug_idx").on(t.slug),
  index("lore_pieces_publish_idx").on(t.publishAt).where(sql`${t.state} = 'scheduled'`),
]);

/**
 * One row per refused reservation at the daily limit (`reserveModelCall` returning `refused: "allowance"`), so a refused
 * player no longer looks like one who never pressed. Written by `recordRefusedCall` on its own connection, outside the
 * caller's rolled-back transaction, at most one per player, feature and five minutes. `source` is the lot the player held
 * at the time (`plan`, `pack`, `welcome`, `gift`, or `free` with none); `cause` is `free` (no lot, free allowance spent),
 * `credits` (lots, none holding the run's whole cost) or `paid-limit`; `limit_applied` is the daily limit that applied.
 * No amounts, no prompt text, no names. The purge deletes the rows with the account (`PURGE_ORDER`).
 */
export const refusedModelCalls = pgTable("refused_model_calls", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  feature: text("feature").notNull(),
  source: text("source").notNull(),
  cause: text("cause").notNull(),
  limitApplied: integer("limit_applied").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  index("refused_model_calls_user_feature_idx").on(t.userId, t.feature, t.createdAt),
  index("refused_model_calls_created_at_idx").on(t.createdAt),
]);

/**
 * The less obvious strategies written for a commander (`design/design_handoff_the99_commander_strategies/`), at most three each. Catalog
 * data, the same for every reader: loaded once on staging (`pnpm db:load:strategies`) and copied to production
 * (`pnpm db:copy:strategies`). Every text is the one its check corrected; a strategy the check called unsound is never stored.
 *
 * A pair is stored smaller id first, as `commander_pair_support` is. `cards` holds ids, never names: a builder keeps them. A
 * run that takes a strategy stores its own copy of it, so a rewrite here never changes a deck already built.
 */
export const commanderStrategies = pgTable("commander_strategies", {
  id: text("id").primaryKey(),
  commanderOracleId: uuid("commander_oracle_id").notNull().references(() => cards.oracleId),
  partnerOracleId: uuid("partner_oracle_id").references(() => cards.oracleId),
  position: integer("position").notNull(),
  kind: text("kind", { enum: STRATEGY_KINDS }).notNull(),
  role: text("role", { enum: STRATEGY_ROLES }).notNull(),
  name: text("name").notNull(),
  pitch: text("pitch").notNull(),
  why: text("why").notNull(),
  turns: text("turns").notNull(),
  early: text("early").notNull(),
  wins: text("wins").notNull(),
  catch: text("catch").notNull(),
  /** The one card besides the commander the strategy stops without, or null. */
  hingeOracleId: uuid("hinge_oracle_id").references(() => cards.oracleId),
  cards: jsonb("cards").$type<StrategyCard[]>().notNull(),
  loadedAt: timestamp("loaded_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("commander_strategies_order_check", sql`${t.commanderOracleId} < ${t.partnerOracleId}`),
  check("commander_strategies_position_check", sql`${t.position} between 1 and 3`),
  check("commander_strategies_kind_check", sql`${t.kind} in ('build', 'add')`),
  check("commander_strategies_role_check", sql`${t.role} in ('strategy', 'win', 'layer', 'flex', 'defense')`),
  unique("commander_strategies_place_unique").on(t.commanderOracleId, t.partnerOracleId, t.position).nullsNotDistinct(),
]);
