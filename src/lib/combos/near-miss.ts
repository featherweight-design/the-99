import { sql, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { spellbookVariantCards, spellbookVariants } from "../../db/schema";
import { isInfiniteOrGameEnding } from "../spellbook/combo-features";

/**
 * SERVER-ONLY. The near-miss reads — a two-card combo with exactly one piece missing.
 *
 * `loadAssembledCombos` answers "what does this deck already do"; this answers "what is it one
 * card away from", which is the same index traversed the other way.
 *
 * `spellbook_variant_cards_oracle_idx` is what makes that affordable, and specifically the
 * `exists` prune inside each CTE: the primary key leads on `variant_id`, so finding the
 * variants that mention ANY of a set of cards is a card-first question the primary key cannot
 * answer. Without the prune every two-card variant in the index is grouped on every call and
 * then discarded, on a path that runs per page of the collection.
 *
 * ALL THREE §4.3b RULES APPLY UNCHANGED, and rule 2 is the one that matters most here. A piece
 * flagged `must_be_commander` only works from the command zone, so a card that would complete a
 * combo ONLY as a commander is not completed by adding it to the 99 — and a combo clause naming X
 * on that row would be a false positive on the one claim this design cannot survive.
 */

/** One partner, for one card. */
export type ComboPartner = {
  /**
   * How many OTHER partners this card has, for the marker's tooltip. Carried beside the chosen
   * one because the readers already have every row in hand — counting again downstream would
   * be a second traversal of the same join for a figure this one can hand over.
   */
  otherPartners?: number;
  /** The card the row is about — the one the reader is looking at. */
  oracleId: string;
  partnerOracleId: string;
  partnerName: string;
  /**
   * Deterministic ordering, never shown. `popularity` is nullable in the schema and was
   * verified null on a sampled bulk record, which is what the handoff's dependency 4 rests on
   * — but it is non-null on all 5,031 two-card variants in the shipped index. Nulls sort last
   * and `variantId` breaks the remaining ties, so the choice is stable across reloads whatever
   * upstream does later.
   */
  popularity: number | null;
  variantId: string;
};

/** The row shape every one of these queries returns before it is shaped. */
export type PairRow = {
  variant_id: string;
  produces: string[];
  popularity: number | null;
  present_id: string;
  /** The held piece's name, for a query that selects it (`ownOneQuery`); the other queries name only the other piece. */
  present_name?: string;
  missing_id: string;
  missing_name: string;
  missing_must_be_commander: boolean;
  /** `ownBothPairsInDecksQuery` only: the reader's deck that holds BOTH pieces (`held_deck_rule`), null when none does. */
  held_deck_id?: string | null;
  held_deck_name?: string | null;
};

/** An own-both row as the collection's saved list keeps it: what `choosePartners` reads, and nothing about a deck. */
export type OwnBothRow = Pick<PairRow, "variant_id" | "popularity" | "present_id" | "missing_id" | "missing_name">;

/** One combo as a PAIR of cards, whichever piece a row happened to call present. */
export type DistinctPair = {
  variantId: string;
  produces: string[];
  popularity: number | null;
  /** The card with the lower oracle id, so the same pair always draws in the same order. */
  a: { oracleId: string; name: string };
  b: { oracleId: string; name: string };
  /** Own-one only: which of the two cards the reader does not hold. Absent for an own-both pair. */
  missingId?: string;
  /** Own-both only, from `ownBothPairsInDecksQuery`: the reader's deck already holding both pieces. Absent when no deck does. */
  heldIn?: { id: string; name: string };
};

/**
 * Rows as DISTINCT PAIRS: the unit the collection's combos view draws and its chip counts.
 *
 * `bestPartnerPerCard` cannot be that unit. It keeps one partner per card and drops `variant_id`,
 * so it undercounts a card with two partners and cannot name a pair. The query returns each pair
 * twice (A+B and B+A) and a pair can be recorded in several variants, so this applies
 * `isInfiniteOrGameEnding` (what the product counts), folds unordered on the two card ids, and
 * keeps the most popular variant (`morePopular`, a total order, so the choice is stable). The count
 * and the view both read it, so the chip and the view cannot disagree.
 *
 * A name comes from whichever direction's row carries it (`missing_name` is the OTHER piece), so
 * a pair with only one direction in the rows still names both cards when `present_name` is given.
 * `oneSided` is for rows that run one way only (`ownOneQuery`): it records which card is missing.
 */
export function distinctPairs(rows: readonly PairRow[], opts: { oneSided?: boolean } = {}): DistinctPair[] {
  const names = new Map<string, string>();
  const best = new Map<string, DistinctPair>();
  for (const r of rows) {
    names.set(r.missing_id, r.missing_name);
    if (r.present_name) names.set(r.present_id, r.present_name);
    if (!isInfiniteOrGameEnding(r.produces)) continue;
    const [lo, hi] = r.present_id < r.missing_id ? [r.present_id, r.missing_id] : [r.missing_id, r.present_id];
    const key = `${lo}:${hi}`;
    const candidate: DistinctPair = {
      variantId: r.variant_id,
      produces: r.produces,
      popularity: r.popularity,
      a: { oracleId: lo, name: "" },
      b: { oracleId: hi, name: "" },
      // One-sided rows (`ownOneQuery`) name the card the reader does NOT hold as `missing_id`; an own-both
      // row has both held and its direction means nothing, so no field is set.
      ...(opts.oneSided ? { missingId: r.missing_id } : {}),
      ...(r.held_deck_id && r.held_deck_name ? { heldIn: { id: r.held_deck_id, name: r.held_deck_name } } : {}),
    };
    const held = best.get(key);
    if (!held || morePopular(candidate, held)) best.set(key, candidate);
  }
  const out: DistinctPair[] = [];
  for (const pair of best.values()) {
    pair.a.name = names.get(pair.a.oracleId) ?? "";
    pair.b.name = names.get(pair.b.oracleId) ?? "";
    out.push(pair);
  }
  // A stable draw order: most popular first, then by variant id.
  return out.sort((x, y) => (morePopular(x, y) ? -1 : morePopular(y, x) ? 1 : 0));
}

/**
 * The two-piece core of the DECK read. `loadCompletionPartners` is its only caller.
 *
 * `present` is the deck's cards plus its commanders; `missing` is the other piece, whatever it
 * turns out to be. `loadOwnBothPartners` deliberately does NOT go through here, and passing it
 * an empty `commanders` list would not produce the collection read: rule 2's `CASE` would then
 * reject every `must_be_commander` piece outright, where the collection read has to keep them.
 * The claim there is about owning two cards, not about assembling them, so a piece that works
 * only from the command zone is still a card the reader owns.
 *
 * The two queries therefore share their RULES and not their text. That is a real duplication
 * and it is the lesser one: the alternative is a parameter that silently changes which §4.3b
 * rules apply, which is how a reader ends up asserting a combo it never tested for.
 */
export function pairsWithOnePiece(args: {
  present: readonly string[];
  /** Cards that count as being in the COMMAND ZONE, for rule 2. Empty for a collection read. */
  commanders: readonly string[];
  /** When given, the missing piece must be one of these — the candidates on screen. */
  missingIn: readonly string[] | null;
}) {
  const present = sql.param([...args.present]);
  const commanders = sql.param([...args.commanders]);
  return sql`
    with pair as (
      select v.variant_id, v.produces, v.popularity
      from ${spellbookVariants} v
      join ${spellbookVariantCards} vc on vc.variant_id = v.variant_id
      -- RULE 1: a template-gated variant names a CATEGORY of card, not a card, so no decklist
      -- and no collection can be said to be one card away from it.
      where v.card_count = 2
        and cardinality(v.requires_template_ids) = 0
        -- PRUNE BEFORE THE GROUP, as the shipped reference does. A predicate on a non-grouping
        -- column cannot be pushed through the aggregate, so without this every two-card
        -- variant in the index — 5,031 of them — is grouped on every call and then thrown
        -- away. This runs per page of the collection.
        and exists (select 1 from ${spellbookVariantCards} vc2
                    where vc2.variant_id = v.variant_id
                      and vc2.oracle_id = any(${present}::uuid[]))
        ${
          // With the candidates named, a variant holding none of them yields no row below, so it is
          // pruned here too, before the group: a deck's ~100 cards touch thousands of variants and a
          // single candidate a handful (Find a deck asks about one card, ~160ms → the prune).
          args.missingIn
            ? sql`and exists (select 1 from ${spellbookVariantCards} vc3
                              where vc3.variant_id = v.variant_id
                                and vc3.oracle_id = any(${sql.param([...args.missingIn])}::uuid[]))`
            : sql``
        }
      group by v.variant_id
      -- TWO ROWS, not merely a card_count of 2 — that column keeps upstream's own uses
      -- length while this table is deduped by oracle id, so a variant naming one card twice
      -- would aggregate to a single piece and read as a combo a reader is one card from when
      -- they already hold all of it.
      having count(*) = 2
    )
    select p.variant_id, p.produces, p.popularity,
           held.oracle_id as present_id,
           want.oracle_id as missing_id,
           c.name as missing_name,
           want.must_be_commander as missing_must_be_commander
    from pair p
    join ${spellbookVariantCards} held
      on held.variant_id = p.variant_id
    join ${spellbookVariantCards} want
      on want.variant_id = p.variant_id and want.oracle_id <> held.oracle_id
    join cards c on c.oracle_id = want.oracle_id
    -- RULE 2 AND RULE 3, on the piece that IS present: a must_be_commander piece counts only
    -- when it is actually a commander, and the commanders count as held.
    where (case when held.must_be_commander
                then held.oracle_id = any(${commanders}::uuid[])
                else held.oracle_id = any(${present}::uuid[]) end)
      -- The other piece is NOT present. Checked against the same list rather than against the
      -- deck's rows alone, or a combo whose second piece is the commander reads as a near miss.
      and not (want.oracle_id = any(${present}::uuid[]))
      ${
        args.missingIn
          ? sql`and want.oracle_id = any(${sql.param([...args.missingIn])}::uuid[])`
          : sql``
      }
  `;
}

/**
 * Shapes rows into one partner per card, applying the two rules a query cannot.
 *
 * WHAT IT PRODUCES DECIDES, never the card count. A two-card variant producing "infinite
 * squirrels" is a two-card variant; `isInfiniteOrGameEnding` is what says whether this system
 * counts it, and 703 of 3,842 sampled two-card variants produce something it does not.
 *
 * ONE PARTNER PER CARD. The surfaces this feeds draw a single inline clause — the glyph and
 * one partner's name — and naming one partner is true whether or not there are others, which is why no
 * count may ever appear beside it. The one chosen is the most popular, with `variantId` as the
 * tail so the choice cannot move between two reads of an unchanged collection.
 */
export function bestPartnerPerCard(rows: PairRow[]): Map<string, ComboPartner> {
  return choosePartners(rows.filter((r) => isInfiniteOrGameEnding(r.produces)));
}

/** `bestPartnerPerCard` over rows already held to `isInfiniteOrGameEnding`, which carry no `produces` (`loadOwnBothPairs`). */
function choosePartners(rows: readonly OwnBothRow[]): Map<string, ComboPartner> {
  const best = new Map<string, ComboPartner>();
  const partnersSeen = new Map<string, Set<string>>();
  for (const r of rows) {
    const candidate: ComboPartner = {
      oracleId: r.present_id,
      partnerOracleId: r.missing_id,
      partnerName: r.missing_name,
      popularity: r.popularity,
      variantId: r.variant_id,
    };
    const held = best.get(r.present_id);
    if (!held || morePopular(candidate, held)) best.set(r.present_id, candidate);
    // Every DISTINCT partner seen for this card, so the marker can say how many the tooltip is
    // not naming. Counted on partner id rather than on rows: a pair recorded in two variants is
    // one partner, and counting rows would inflate it.
    const seen = partnersSeen.get(r.present_id) ?? new Set<string>();
    seen.add(r.missing_id);
    partnersSeen.set(r.present_id, seen);
  }
  for (const [id, chosen] of best) {
    chosen.otherPartners = Math.max(0, (partnersSeen.get(id)?.size ?? 1) - 1);
  }
  return best;
}

/**
 * Most popular first; nulls last; `variantId` breaks the rest. A TOTAL order, so the choice is
 * stable across reloads — which is Design's only stated requirement of the tiebreak.
 *
 * Structurally typed on the two fields it reads rather than on `ComboPartner`, because the
 * modal's own partner shape carries a `state` the clause readers have no use for and shares
 * only the ordering question.
 */
function morePopular(
  a: { popularity: number | null; variantId: string },
  b: { popularity: number | null; variantId: string },
): boolean {
  const ap = a.popularity ?? -1;
  const bp = b.popularity ?? -1;
  if (ap !== bp) return ap > bp;
  return a.variantId < b.variantId;
}

/**
 * RULE 2, ON THE CANDIDATE, AND IT MUST RUN BEFORE THE FLIP.
 *
 * In the query the reader HAS `present` and LACKS `want`, so `want.must_be_commander` says
 * whether the candidate completes this combo only from the command zone — in which case adding
 * it to the 99 completes nothing, and a clause naming X on that row is the false positive this
 * design cannot survive.
 *
 * `loadCompletionPartners` then FLIPS which piece is called "missing", because the row on
 * screen is the candidate and the card being named is the one already in the deck. A filter
 * applied after that flip reads the other card's flag: the first version did exactly that and
 * the rule silently did nothing.
 *
 * Its own function, and exported, because the version that lived inline was covered by no test
 * — the suite exercised a `requireCastable` flag on `bestPartnerPerCard` that no production
 * caller ever passed, so replacing the real filter with `rows` left every case green.
 */
export function castableCandidates(rows: readonly PairRow[]): PairRow[] {
  return rows.filter((r) => !r.missing_must_be_commander);
}

/**
 * States 2 and 3 — the candidate completes a combo whose other half is already in this deck.
 *
 * Keyed by the CANDIDATE's oracle id, which is the row the clause is drawn on. The two states
 * differ only by whether the reader owns that candidate, which every host already draws with
 * the shipped `OwnershipDot` and `BuyTag`; nothing here needs to know.
 *
 * `candidateOracleIds: null` asks for EVERY card that would complete something for this deck,
 * rather than the few on screen. The expensive half of the query is driven by `present` alone
 * — the `exists` prune and the `group by` walk the index from the deck's side — and the
 * candidate list is a post-filter on rows that have already been produced. So a caller that
 * cannot name its candidates up front, because they arrive a keystroke at a time, pays the
 * same read ONCE and answers each keystroke from the map instead of asking again.
 *
 * Measured on staging, the whole-deck map is 4 to 114 entries across 20 decks, median 26 —
 * counted before `isInfiniteOrGameEnding` and rule 2 cut it further, so that is an upper
 * bound. It is a map to hold in memory, not a list to page.
 */
export async function loadCompletionPartners(args: {
  deckOracleIds: readonly string[];
  commanderOracleIds: readonly string[];
  /** The candidates on screen, or `null` for every completion this deck has. */
  candidateOracleIds: readonly string[] | null;
  /**
   * Names the caller already holds for the deck's cards and commanders (Find a deck reads them with the
   * list), so naming the partner costs no round trip. Any id missing from it is still read.
   */
  knownNames?: ReadonlyMap<string, string>;
}): Promise<Map<string, ComboPartner>> {
  const present = [...new Set([...args.deckOracleIds, ...args.commanderOracleIds])];
  // A null candidate list is "every card", which is the opposite of an empty one. Spelled out
  // rather than folded into a truthiness check, because `[]` must still return nothing: a
  // caller that asked about no cards is owed no answers, and reading `[]` as "all" would have
  // the page-level path quietly widen to the whole deck the first time a list came back empty.
  if (present.length === 0) return new Map();
  if (args.candidateOracleIds !== null && args.candidateOracleIds.length === 0) return new Map();

  const rows = (await db.execute(
    pairsWithOnePiece({
      present,
      commanders: args.commanderOracleIds,
      missingIn: args.candidateOracleIds,  // null widens to every completion — see above.
    }),
  )).rows as PairRow[];

  // RULE 2, ON THE CANDIDATE, AND BEFORE THE FLIP BELOW. See `castableCandidates`.
  const castable = castableCandidates(rows);

  // NOW FLIP. The row on screen is the CANDIDATE and the card being NAMED is the one already
  // in the deck, which is the opposite of how the query reads: there, what the reader has is
  // `present` and what they lack is `want`.
  const known = args.knownNames ?? new Map<string, string>();
  const read = await nameMap(castable.map((r) => r.present_id).filter((id) => !known.has(id)));
  const names = new Map([...known, ...read]);
  const relabelled: PairRow[] = castable.map((r) => ({
    ...r,
    present_id: r.missing_id,
    missing_id: r.present_id,
    missing_name: names.get(r.present_id) ?? r.present_id,
    // Already answered above, for the card the flag belongs to. False here rather than carried
    // across, because after the flip this field describes the piece in the DECK and rule 2 was
    // applied to that piece by the query.
    missing_must_be_commander: false,
  }));
  return bestPartnerPerCard(relabelled);
}

async function nameMap(oracleIds: readonly string[]): Promise<Map<string, string>> {
  const unique = [...new Set(oracleIds)];
  if (unique.length === 0) return new Map();
  const rows = (await db.execute(
    sql`select oracle_id, name from cards where oracle_id = any(${sql.param(unique)}::uuid[])`,
  )).rows as { oracle_id: string; name: string }[];
  return new Map(rows.map((r) => [r.oracle_id, r.name]));
}

/**
 * STATE 1 — both halves owned, and no deck has put them together.
 *
 * Collection-scoped, so it needs none of the deck plumbing states 2 and 3 do: it can ship
 * alone, and does. The clause it feeds reads `with {partner}, you own both`.
 *
 * "UNASSEMBLED" IS ENFORCED HERE, and it is the half the design's own population figure did
 * not measure. The state is named *both halves owned, unassembled* while the 77 behind it was
 * counted on ownership alone; on the reference collection 10 of those 77 are combos a deck has
 * already built. Telling a reader they own both halves of a combo they finished last month is
 * the one way this clause can be uninteresting, so those are dropped and the figure is 67.
 *
 * Rule 2 is deliberately NOT applied to the missing piece here, because nothing is missing:
 * the claim is about owning two cards, not about assembling them. A piece that only works from
 * the command zone is still a card the reader owns, and the pair is still real for the deck
 * they would build around it.
 */
/**
 * STATE 1's query, extracted so its emitted SQL can be rendered without a database.
 *
 * Its sibling `pairsWithOnePiece` is pinned that way already, and the invariants here fail
 * the same silent way: a dropped `::uuid[]` is a runtime type error on one deployment, and a
 * prune that stops pruning still returns exactly the right rows, slowly.
 *
 * `oracleIds` null means the whole collection, which is what `/collection` asks for.
 */
export function ownBothQuery(userIdValue: string, oracleIds: readonly string[] | null) {
  const scoped = oracleIds != null;
  const ids = sql.param([...(oracleIds ?? [])]);
  const userId = sql.param(userIdValue);
  return sql`
    with owned as (
      select distinct oracle_id from collection_items where user_id = ${userId}
    ),
    pair as (
      select v.variant_id, v.produces, v.popularity
      from ${spellbookVariants} v
      join ${spellbookVariantCards} vc on vc.variant_id = v.variant_id
      where v.card_count = 2 and cardinality(v.requires_template_ids) = 0
        -- Pruned before the group for the same reason as the deck read: a predicate on a
        -- non-grouping column cannot reach through the aggregate. Against the COLLECTION
        -- rather than the id window, so the prune is the same set-based test whether or not
        -- a window was given.
        and exists (select 1 from ${spellbookVariantCards} vc2
                    where vc2.variant_id = v.variant_id
                      and vc2.oracle_id in (select oracle_id from owned))
      group by v.variant_id
      having count(*) = 2
    )
    select p.variant_id, p.produces, p.popularity,
           a.oracle_id as present_id,
           b.oracle_id as missing_id,
           c.name as missing_name,
           false as missing_must_be_commander
    from pair p
    join ${spellbookVariantCards} a on a.variant_id = p.variant_id
    join ${spellbookVariantCards} b
      on b.variant_id = p.variant_id and b.oracle_id <> a.oracle_id
    join cards c on c.oracle_id = b.oracle_id
    where a.oracle_id in (select oracle_id from owned)
      ${scoped ? sql`and a.oracle_id = any(${ids}::uuid[])` : sql``}
      and b.oracle_id in (select oracle_id from owned)
      -- UNASSEMBLED — no SINGLE deck of this player's holds both pieces.
      --
      -- Both halves, in the same deck, or the clause means nothing: a reader owning two cards
      -- that sit in two different decks has not built that combo, and that is exactly the
      -- state worth telling them about. The commanders count as held, because a combo led by
      -- one of its own halves is as assembled as any other — which is also why this cannot be
      -- a join on deck_cards alone.
      and not exists (
        select 1 from decks d
        where d.user_id = ${userId}
          and (exists (select 1 from deck_cards dc
                       where dc.deck_id = d.id and dc.oracle_id = a.oracle_id)
               or d.commander_oracle_id = a.oracle_id
               or d.partner_oracle_id = a.oracle_id)
          and (exists (select 1 from deck_cards dc
                       where dc.deck_id = d.id and dc.oracle_id = b.oracle_id)
               or d.commander_oracle_id = b.oracle_id
               or d.partner_oracle_id = b.oracle_id)
      )
  `;
}

/**
 * The collection VIEW's own-both read: every pair the reader owns both pieces of, ASSEMBLED ONES INCLUDED, with
 * the deck that holds them. `ownBothQuery` drops an assembled pair on purpose (it feeds the card-detail clause,
 * which tells a reader about a combo they have not built), and that rule is wrong for the combos view, which
 * draws "In no deck together" and "Both in <deck>" as the two states of one list. It is a sibling, not a
 * parameter, so the clause's query and its pins stay exactly as they were.
 *
 * `held_deck_*` is the holding deck, the same test `ownBothQuery` excludes on (a deck's draft list, its
 * commander or its partner, for both pieces). WHEN SEVERAL DECKS HOLD THE PAIR, the rule is alphabetical by deck
 * name, then id: stable between loads, and it names no deck the reader did not build with.
 */
export function ownBothPairsInDecksQuery(userIdValue: string) {
  const userId = sql.param(userIdValue);
  const holds = sql`
        d.user_id = ${userId}
        and (exists (select 1 from deck_cards dc
                     where dc.deck_id = d.id and dc.oracle_id = a.oracle_id)
             or d.commander_oracle_id = a.oracle_id
             or d.partner_oracle_id = a.oracle_id)
        and (exists (select 1 from deck_cards dc
                     where dc.deck_id = d.id and dc.oracle_id = b.oracle_id)
             or d.commander_oracle_id = b.oracle_id
             or d.partner_oracle_id = b.oracle_id)`;
  return ownBothSelect(userId, {
    columns: sql`, hd.id as held_deck_id, hd.name as held_deck_name`,
    join: sql`left join lateral (
      select d.id, d.name from decks d
      where ${holds}
      order by d.name, d.id
      limit 1
    ) hd on true`,
  });
}

/**
 * The LIST's form: the same pair set and nothing about any deck, because the collection's saved list keeps these rows
 * and a deck write must not be able to make them wrong. Which pairs a deck holds is read per request
 * (`loadUnassembledPartners`). A function of its own, so `check:list-cache` can see that it reads no deck.
 */
export function ownBothPairsQuery(userIdValue: string) {
  return ownBothSelect(sql.param(userIdValue), { columns: sql``, join: sql`` });
}

/** The one pair set both forms read, so the chip's count and the view cannot disagree. */
function ownBothSelect(userId: ReturnType<typeof sql.param>, held: { columns: SQL; join: SQL }) {
  return sql`
    with owned as (
      select distinct oracle_id from collection_items where user_id = ${userId}
    ),
    pair as (
      select v.variant_id, v.produces, v.popularity
      from ${spellbookVariants} v
      join ${spellbookVariantCards} vc on vc.variant_id = v.variant_id
      where v.card_count = 2 and cardinality(v.requires_template_ids) = 0
        and exists (select 1 from ${spellbookVariantCards} vc2
                    where vc2.variant_id = v.variant_id
                      and vc2.oracle_id in (select oracle_id from owned))
      group by v.variant_id
      having count(*) = 2
    )
    select p.variant_id, p.produces, p.popularity,
           a.oracle_id as present_id,
           ca.name as present_name,
           b.oracle_id as missing_id,
           c.name as missing_name,
           false as missing_must_be_commander
           ${held.columns}
    from pair p
    join ${spellbookVariantCards} a on a.variant_id = p.variant_id
    join ${spellbookVariantCards} b
      on b.variant_id = p.variant_id and b.oracle_id <> a.oracle_id
    join cards ca on ca.oracle_id = a.oracle_id
    join cards c on c.oracle_id = b.oracle_id
    ${held.join}
    where a.oracle_id in (select oracle_id from owned)
      and b.oracle_id in (select oracle_id from owned)
  `;
}

/**
 * The collection's OWN-ONE read: every two-card combo of which the reader holds exactly one piece, one row
 * per (held piece, missing piece). The sibling of `ownBothQuery`, for the combos view's second side.
 *
 * The same rules as `pairsWithOnePiece` (template-free, exactly two distinct pieces, pruned before the group
 * so the 5,031 two-card variants are not all grouped), against the WHOLE collection as a set: that read takes
 * the present cards as an array parameter, and the array form is the slower one (913ms against 492ms for the
 * same answers on a 2,805-card collection, see `loadOwnBothPartners`).
 *
 * `missing_must_be_commander` is SELECTED and not filtered, and that is the one place this differs from the deck
 * read. There the flag rejects a candidate, because a card that only works from the command zone completes
 * nothing when added to the 99. Here the claim is "you own one of the two", the same claim `ownBothQuery`
 * makes without rule 2, and a reader who would build around the commander is the reader worth telling.
 *
 * Nothing here reads a deck: a card is not "missing" because it sits in a deck, only because the reader holds
 * no copy of it.
 */
export function ownOneQuery(userIdValue: string) {
  const userId = sql.param(userIdValue);
  return sql`
    with owned as (
      select distinct oracle_id from collection_items where user_id = ${userId}
    ),
    pair as (
      select v.variant_id, v.produces, v.popularity
      from ${spellbookVariants} v
      join ${spellbookVariantCards} vc on vc.variant_id = v.variant_id
      where v.card_count = 2 and cardinality(v.requires_template_ids) = 0
        and exists (select 1 from ${spellbookVariantCards} vc2
                    where vc2.variant_id = v.variant_id
                      and vc2.oracle_id in (select oracle_id from owned))
      group by v.variant_id
      having count(*) = 2
    )
    select p.variant_id, p.produces, p.popularity,
           held.oracle_id as present_id,
           ch.name as present_name,
           want.oracle_id as missing_id,
           cw.name as missing_name,
           want.must_be_commander as missing_must_be_commander
    from pair p
    join ${spellbookVariantCards} held on held.variant_id = p.variant_id
    join ${spellbookVariantCards} want
      on want.variant_id = p.variant_id and want.oracle_id <> held.oracle_id
    join cards ch on ch.oracle_id = held.oracle_id
    join cards cw on cw.oracle_id = want.oracle_id
    where held.oracle_id in (select oracle_id from owned)
      and not exists (select 1 from owned o where o.oracle_id = want.oracle_id)
  `;
}

/**
 * The fields route's read: the per-card partners of the cards asked about. The pairing still takes the other piece
 * from the reader's WHOLE collection (`ownBothQuery`'s `owned`), so a card's partner is the one the list names.
 *
 * Never for the whole collection: the ids arrive as an array parameter every row is matched against (913ms on staging
 * over 2,805 cards, against 492ms for the set form `loadOwnBothPairs` reads, same 65 answers).
 */
export async function loadOwnBothPartners(args: { userId: string; oracleIds: readonly string[] }): Promise<Map<string, ComboPartner>> {
  if (args.oracleIds.length === 0) return new Map();
  return bestPartnerPerCard((await db.execute(ownBothQuery(args.userId, args.oracleIds))).rows as PairRow[]);
}

/**
 * Every pair the reader owns both pieces of, as the collection's saved list keeps it. NO DECK IS READ, so the entry
 * turns on the collection and the combo index alone. `pairCount` is the Two-card combos chip's figure (distinct pairs,
 * assembled ones included, the set the combos view draws); `rows` are what `loadUnassembledPartners` chooses from.
 */
export type OwnBothPairs = { rows: OwnBothRow[]; pairCount: number };

export async function loadOwnBothPairs(userId: string): Promise<OwnBothPairs> {
  const all = (await db.execute(ownBothPairsQuery(userId))).rows as PairRow[];
  return {
    rows: all
      .filter((r) => isInfiniteOrGameEnding(r.produces))
      .map(({ variant_id, popularity, present_id, missing_id, missing_name }) => ({ variant_id, popularity, present_id, missing_id, missing_name })),
    pairCount: distinctPairs(all).length,
  };
}

/**
 * Which of these cards each of the reader's decks holds: in its list, as its commander or as its partner. The same
 * three places `ownBothQuery` and `ownBothPairsInDecksQuery` test, so the list and the card-detail clause agree.
 */
export function deckHoldingsQuery(userIdValue: string, oracleIds: readonly string[]) {
  const userId = sql.param(userIdValue);
  const ids = sql.param([...oracleIds]);
  return sql`
    select dc.deck_id, dc.oracle_id
    from deck_cards dc join decks d on d.id = dc.deck_id
    where d.user_id = ${userId} and dc.oracle_id = any(${ids}::uuid[])
    union
    select d.id, d.commander_oracle_id from decks d
    where d.user_id = ${userId} and d.commander_oracle_id = any(${ids}::uuid[])
    union
    select d.id, d.partner_oracle_id from decks d
    where d.user_id = ${userId} and d.partner_oracle_id = any(${ids}::uuid[])
  `;
}

/**
 * The list's marks, from the saved pairs and the reader's decks AS THEY ARE NOW: a pair one deck holds both pieces of
 * is assembled and marks nothing (the card-detail clause's rule), and the rest choose a partner per card.
 */
export async function loadUnassembledPartners(userId: string, rows: readonly OwnBothRow[]): Promise<Map<string, ComboPartner>> {
  if (rows.length === 0) return new Map();
  const pieces = [...new Set(rows.flatMap((r) => [r.present_id, r.missing_id]))];
  const held = (await db.execute(deckHoldingsQuery(userId, pieces))).rows as { deck_id: string; oracle_id: string }[];
  const byDeck = new Map<string, Set<string>>();
  for (const { deck_id, oracle_id } of held) {
    const cards = byDeck.get(deck_id);
    if (cards) cards.add(oracle_id);
    else byDeck.set(deck_id, new Set([oracle_id]));
  }
  const decks = [...byDeck.values()];
  return choosePartners(rows.filter((r) => !decks.some((d) => d.has(r.present_id) && d.has(r.missing_id))));
}

/**
 * THE DECK ROW's query: every two-card combo this deck ASSEMBLES, one row per piece, so each
 * card in the deck can name the partner it combos with here.
 *
 * The same three §4.3b rules `assembledCombosQuery` applies, because the deck row's mark makes the
 * same claim the bracket's combo slot does — these two cards are both in this deck and they do
 * the thing. Rule 2 binds BOTH pieces: a `must_be_commander` piece held in the 99 assembles
 * nothing, so neither card's row may name the other. `present` carries the commanders too
 * (rule 3), so a commander is a partner like any card.
 *
 * Shaped as `PairRow` so `bestPartnerPerCard` chooses the one partner and counts the others.
 * Its `missing_*` columns are the PARTNER here, which is in the deck rather than missing; the
 * fold reads them as "the other piece" and nothing more.
 */
export function inDeckPairsQuery(args: {
  present: readonly string[];
  /** Cards that count as being in the COMMAND ZONE, for rule 2. */
  commanders: readonly string[];
}) {
  const present = sql.param([...args.present]);
  const commanders = sql.param([...args.commanders]);
  return sql`
    with pair as (
      select v.variant_id, v.produces, v.popularity
      from ${spellbookVariants} v
      join ${spellbookVariantCards} vc on vc.variant_id = v.variant_id
      where v.card_count = 2
        and cardinality(v.requires_template_ids) = 0
        -- Pruned before the group, as every read in this module is.
        and exists (select 1 from ${spellbookVariantCards} vc2
                    where vc2.variant_id = v.variant_id
                      and vc2.oracle_id = any(${present}::uuid[]))
      group by v.variant_id
      having count(*) = 2
        -- BOTH pieces held, each by rule 2: a command-zone piece counts only as a commander.
        and bool_and(case when vc.must_be_commander
                          then vc.oracle_id = any(${commanders}::uuid[])
                          else vc.oracle_id = any(${present}::uuid[]) end)
    )
    select p.variant_id, p.produces, p.popularity,
           a.oracle_id as present_id,
           b.oracle_id as missing_id,
           c.name as missing_name,
           false as missing_must_be_commander
    from pair p
    join ${spellbookVariantCards} a on a.variant_id = p.variant_id
    join ${spellbookVariantCards} b
      on b.variant_id = p.variant_id and b.oracle_id <> a.oracle_id
    join cards c on c.oracle_id = b.oracle_id
  `;
}

/**
 * Each card's two-card combo partner IN THIS DECK, for the deck row's combo mark: the most
 * popular partner, with how many others the tooltip is not naming. The commanders are passed
 * apart from the list for the reason `loadCompletionPartners` takes them apart (rule 3, and they
 * are columns on `decks`).
 */
export async function loadInDeckPartners(args: {
  deckOracleIds: readonly string[];
  commanderOracleIds: readonly string[];
  /**
   * Which rows may name a partner, applied BEFORE the fold so a card whose most popular partner
   * is filtered out is named with the next one. Upgrade this precon's swaps use it to read the
   * list as it would stand after the swaps (`precons/upgrade/swap-partners.ts`); the deck row
   * passes none.
   */
  keep?: (row: PairRow) => boolean;
}): Promise<Map<string, ComboPartner>> {
  const present = [...new Set([...args.deckOracleIds, ...args.commanderOracleIds])];
  if (present.length < 2) return new Map();
  const rows = (await db.execute(
    inDeckPairsQuery({ present, commanders: args.commanderOracleIds }),
  )).rows as PairRow[];
  return bestPartnerPerCard(args.keep ? rows.filter(args.keep) : rows);
}

/** One partner in the card modal's block, with the state the reader is shown. */
export type ModalComboPartner = {
  oracleId: string;
  name: string;
  state: "inDeck" | "owned" | "notOwned";
  popularity: number | null;
};

/**
 * EVERY two-card combo partner of ONE card, for the modal's block.
 *
 * The three clause readers above answer "is this card one away", which is a question about a
 * LIST. This answers "what does this card pair with", which is a question about a CARD — so it
 * keeps every partner rather than choosing the most popular one, and it is the only reader in
 * this module that enumerates.
 *
 * RULE 2 IS NOT APPLIED. The block is a receipt about pairs that exist, not a claim that
 * adding a card assembles one: a piece that works only from the command zone is still half of
 * a real combo, and the reader may be looking at it precisely because they are choosing a
 * commander. `completes` is the word that presupposes assembly, and the block never says it.
 *
 * `deckOracleIds` is OPTIONAL and is what makes `in this deck` sayable. Opened from
 * `/collection` there is no deck in scope, that state has no referent, and the block says so
 * by drawing the other two states only — which is why the scope line exists.
 */
export async function loadCardComboPartners(args: {
  userId: string;
  oracleId: string;
  /** The deck the modal was opened from, if any. Its commanders count as held (§4.3b rule 3). */
  deckOracleIds?: readonly string[];
}): Promise<ModalComboPartner[]> {
  const rows = (await db.execute(sql`
    with pair as (
      select v.variant_id, v.produces, v.popularity
      from ${spellbookVariants} v
      join ${spellbookVariantCards} vc on vc.variant_id = v.variant_id
      where v.card_count = 2
        and cardinality(v.requires_template_ids) = 0
        -- Pruned before the group, as every read in this module is: a predicate on a
        -- non-grouping column cannot reach through the aggregate.
        and exists (select 1 from ${spellbookVariantCards} vc2
                    where vc2.variant_id = v.variant_id
                      and vc2.oracle_id = ${sql.param(args.oracleId)}::uuid)
      group by v.variant_id
      having count(*) = 2
    )
    select p.variant_id, p.produces, p.popularity,
           other.oracle_id as partner_id,
           c.name as partner_name,
           -- EXISTS, not count(*). Only the boolean is read, and this scalar is evaluated
           -- once per qualifying VARIANT — before the map below collapses the several
           -- variants a pair can have — so a count scans every holding of that card again
           -- for each one, where an existence test stops at the first row.
           exists (select 1 from collection_items ci
                   where ci.user_id = ${sql.param(args.userId)}
                     and ci.oracle_id = other.oracle_id) as owned
    from pair p
    join ${spellbookVariantCards} self
      on self.variant_id = p.variant_id and self.oracle_id = ${sql.param(args.oracleId)}::uuid
    join ${spellbookVariantCards} other
      on other.variant_id = p.variant_id and other.oracle_id <> self.oracle_id
    join cards c on c.oracle_id = other.oracle_id
  `)).rows as {
    variant_id: string; produces: string[]; popularity: number | null;
    partner_id: string; partner_name: string; owned: boolean;
  }[];

  const inDeck = new Set(args.deckOracleIds ?? []);
  const best = new Map<string, ModalComboPartner & { variantId: string }>();
  for (const r of rows) {
    if (!isInfiniteOrGameEnding(r.produces)) continue;
    const candidate = {
      oracleId: r.partner_id,
      name: r.partner_name,
      state: inDeck.has(r.partner_id)
        ? ("inDeck" as const)
        : r.owned
          ? ("owned" as const)
          : ("notOwned" as const),
      popularity: r.popularity,
      variantId: r.variant_id,
    };
    // ONE LINE PER PARTNER, not per variant: two cards can pair in more than one recorded way,
    // and the block names a CARD rather than a combo. The most popular variant decides the
    // line's order, which is why the losing one is dropped rather than summed.
    const held = best.get(r.partner_id);
    if (!held || morePopular(candidate, held)) best.set(r.partner_id, candidate);
  }
  return [...best.values()].map(({ variantId: _v, ...p }) => p);
}
