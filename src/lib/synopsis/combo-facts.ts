import { sql } from "drizzle-orm";
import { db } from "../../db";
import { spellbookVariantCards, spellbookVariants } from "../../db/schema";
import { GAME_ENDING_FEATURES } from "../spellbook/produces-kinds.generated";
import { DRAW_THE_GAME, isInfiniteOrGameEnding, isMandatoryLoop } from "../spellbook/combo-features";
import type { DeckProfile } from "../profile/types";
import { fitsIdentity, MAX_COMBO_FACTS, MAX_NEAR_COMBO_FACTS, type ComboFact, type ComboPieceState, type NearComboFact } from "./facts-extra";
import { reportSurvived } from "../sentry/survived";

/** Largest variant the facts consider. Spellbook stores 6 to 10 pieces for only 37 variants in all; seven or more are left out. */
export const MAX_COMBO_PIECES = 6;

/** One piece of a stored variant, with whether the deck holds it. */
export type ComboPieceRow = {
  variant_id: string;
  produces: string[];
  card_count: number;
  mana_value_needed: number | null;
  /** Read for the benchmarks' win-speed ledger, which draws each line's plates; the facts ignore them. */
  mana_needed?: string | null;
  steps?: string | null;
  notable_prerequisites?: string | null;
  oracle_id: string;
  name: string;
  must_be_commander: boolean;
  held: boolean;
  commander_legal: boolean;
  color_identity: string[];
};

export type ComboFacts = {
  combos: ComboFact[];
  nearCombos: NearComboFact[];
  /**
   * Every held piece of every counted combo, by oracle id, read BEFORE the two lists are capped:
   * a card in a combo the cap left out is still a piece. Assembled wins over one short, and a
   * mandatory loop is a risk, never the plan, so its pieces are absent.
   */
  pieces: Map<string, ComboPieceState>;
};

/**
 * The SQL test for "produces a counted outcome" on a variant aliased `v`: an infinite, a game-ending
 * feature, or a mandatory loop ("Draw the game"). The Overview's facts and both near-combos reads filter with this one.
 */
export function countedOutcomeSql() {
  const gameEnding = sql.param([...GAME_ENDING_FEATURES]);
  return sql`exists (select 1 from unnest(v.produces) f where f ~* '^infinite ' or f = any(${gameEnding}::text[]) or f = ${DRAW_THE_GAME})`;
}

/**
 * Every infinite, game-ending or mandatory-loop ("Draw the game"), template-free variant of 2 to 6 pieces the deck assembles
 * (gap 0) or is exactly one piece short of (gap 1). The commander counts as a piece, and a piece
 * that must be a commander counts only when it is one. Card count is never the test: what the
 * variant PRODUCES is. `count(*) = card_count` guards the table's deduped rows against a variant
 * naming one card twice, as the Add panel's query does.
 *
 * `maxPieces` bounds the size in the query. At 2 (the deck page's near combos) the test is written as the literal predicate of
 * `spellbook_variants_pair_idx`, so the read touches the 4,000 pairs and not the 120,000 variants (`spellbook-pair-index.test.ts`).
 */
export function anySizeComboQuery(present: readonly string[], commanders: readonly string[], maxPieces: number = MAX_COMBO_PIECES) {
  const size = maxPieces === 2 ? sql`v.card_count = 2` : sql`v.card_count between 2 and ${Math.min(maxPieces, MAX_COMBO_PIECES)}`;
  const presentP = sql.param([...present]);
  const commandersP = sql.param([...commanders]);
  return sql`
    with cand as (
      select v.variant_id
      from ${spellbookVariants} v
      where ${size} and cardinality(v.requires_template_ids) = 0
        and ${countedOutcomeSql()}
        and exists (select 1 from ${spellbookVariantCards} vc0
                    where vc0.variant_id = v.variant_id and vc0.oracle_id = any(${presentP}::uuid[]))
    ), pieces as (
      select vc.variant_id, vc.oracle_id, vc.must_be_commander,
             (case when vc.must_be_commander then vc.oracle_id = any(${commandersP}::uuid[])
                   else vc.oracle_id = any(${presentP}::uuid[]) end) as held
      from ${spellbookVariantCards} vc
      join cand on cand.variant_id = vc.variant_id
    ), keep as (
      select p.variant_id
      from pieces p
      join ${spellbookVariants} v2 on v2.variant_id = p.variant_id
      group by p.variant_id, v2.card_count
      having count(*) = v2.card_count and count(*) filter (where not p.held) <= 1
    )
    select v.variant_id, v.produces, v.card_count, v.mana_value_needed,
           v.mana_needed, v.steps, v.notable_prerequisites,
           p.oracle_id, c.name, p.must_be_commander, p.held, c.commander_legal, c.color_identity
    from keep k
    join ${spellbookVariants} v on v.variant_id = k.variant_id
    join pieces p on p.variant_id = k.variant_id
    join cards c on c.oracle_id = p.oracle_id
  `;
}

/**
 * Fewest pieces first, then free (mana 0), then the commander's own combos, then the cheaper,
 * then a stable tail. Free is a bucket and not just the low end of mana: a cheap line that skips
 * the commander must not outrank a dearer one that uses it.
 */
export function byRank(a: Ranked, b: Ranked): number {
  const free = (r: Ranked) => (r.mana === 0 ? 0 : 1);
  // A mandatory loop leads whatever its size: the cap must never cost the overview the one risk
  // that ends the game, and a deck rarely holds more than one or two.
  return Number(b.mandatory) - Number(a.mandatory) || a.pieces - b.pieces || free(a) - free(b) || Number(b.commander) - Number(a.commander) || (a.mana ?? 99) - (b.mana ?? 99) || a.id.localeCompare(b.id);
}

export type Ranked = { pieces: number; mana: number | null; commander: boolean; id: string; sig: string; mandatory?: boolean };

/**
 * The top `cap` of a ranked list, one per distinct outcome first. Variants differing by one
 * interchangeable piece (twenty ways to loop the same engine) would otherwise fill the cap and
 * push a different win line out of it: on Counter Intelligence the commander's own infinite
 * turns and the +1/+1 loop were both cut by variants of the draw loop.
 */
export function pickTop<T>(
  items: readonly T[],
  rank: (t: T) => Ranked,
  cap: number,
  /** Orders ahead of `byRank` when given: the near-combos read leads with where the missing piece is. */
  first?: (a: T, b: T) => number,
): T[] {
  const sorted = [...items].sort((a, b) => (first ? first(a, b) : 0) || byRank(rank(a), rank(b)));
  const firstOfSig = new Set<string>();
  const lead = sorted.filter((t) => {
    const sig = rank(t).sig;
    if (firstOfSig.has(sig)) return false;
    firstOfSig.add(sig);
    return true;
  });
  const rest = sorted.filter((t) => !lead.includes(t));
  return [...lead, ...rest].slice(0, cap);
}

/**
 * The one piece a variant's rows lack, when that variant is a combo the deck could finish by adding
 * it; null otherwise. The ONE rule for "one piece away": the Overview's facts and the near-combos
 * read both call it, so they cannot disagree. All rows of a stored variant must be present, it must
 * produce a counted outcome, a loop that draws the game is never one to want, and the missing piece
 * must be a card this deck could add: not command-zone-only, legal, inside the deck's identity.
 */
export function addableMissingPiece(pieces: readonly ComboPieceRow[], identity: readonly string[]): ComboPieceRow | null {
  const first = pieces[0];
  if (!first || pieces.length !== first.card_count || !isInfiniteOrGameEnding(first.produces) || isMandatoryLoop(first.produces)) return null;
  const missing = pieces.filter((p) => !p.held);
  if (missing.length !== 1) return null;
  const m = missing[0];
  return m.must_be_commander || !m.commander_legal || !fitsIdentity(identity, m.color_identity) ? null : m;
}

/** The query's rows grouped by variant, in the order they arrived. */
export function byVariantId(rows: readonly ComboPieceRow[]): Map<string, ComboPieceRow[]> {
  const out = new Map<string, ComboPieceRow[]>();
  for (const r of rows) out.set(r.variant_id, [...(out.get(r.variant_id) ?? []), r]);
  return out;
}

/** Pure shaping of the query's rows into the prompt's two lists. */
export function shapeComboFacts(
  rows: readonly ComboPieceRow[],
  identity: readonly string[],
  commanderIds: readonly string[],
): ComboFacts {
  const byVariant = byVariantId(rows);
  const assembled: (ComboFact & { pieceCount: number; id: string })[] = [];
  const near: (NearComboFact & { pieceCount: number; mana: number | null; usesCommander: boolean; id: string })[] = [];
  /** Each held piece's state, read before either list is capped. A mandatory loop marks none. */
  const held = new Map<string, ComboPieceState>();
  const mark = (pieces: readonly ComboPieceRow[], state: ComboPieceState) => {
    if (isMandatoryLoop(pieces[0].produces)) return;
    for (const p of pieces) if (p.held && held.get(p.oracle_id) !== "assembled") held.set(p.oracle_id, state);
  };
  for (const [id, pieces] of byVariant) {
    const first = pieces[0];
    // A loop whose only feature is "Draw the game" (Pariah + Stuffy Doll) counts here: the verdict
    // does not count it, but the overview must be able to name the risk.
    if (pieces.length !== first.card_count || !(isInfiniteOrGameEnding(first.produces) || isMandatoryLoop(first.produces))) continue;
    const names = [...pieces].sort((a, b) => a.name.localeCompare(b.name));
    const missing = names.filter((p) => !p.held);
    if (missing.length === 0) {
      mark(pieces, "assembled");
      assembled.push({
        id,
        pieceCount: pieces.length,
        pieces: names.map((p) => p.name),
        produces: first.produces,
        usesCommander: pieces.some((p) => commanderIds.includes(p.oracle_id)),
        manaNeeded: first.mana_value_needed,
      });
    } else {
      const m = addableMissingPiece(pieces, identity);
      if (!m) continue;
      mark(pieces, "oneShort");
      near.push({
        id,
        pieceCount: pieces.length,
        mana: first.mana_value_needed,
        usesCommander: pieces.some((p) => p.held && commanderIds.includes(p.oracle_id)),
        have: names.filter((p) => p.held).map((p) => p.name).join(" + "),
        missing: m.name,
        produces: first.produces,
      });
    }
  }
  const sig = (produces: readonly string[]) => [...produces].sort().join("|");
  return {
    pieces: held,
    combos: pickTop(assembled, (c) => ({ pieces: c.pieceCount, mana: c.manaNeeded, commander: c.usesCommander, id: c.id, sig: sig(c.produces), mandatory: isMandatoryLoop(c.produces) }), MAX_COMBO_FACTS)
      .map(({ pieceCount: _p, id: _i, ...c }) => c),
    nearCombos: pickTop(near, (n) => ({ pieces: n.pieceCount, mana: n.mana, commander: n.usesCommander, id: n.id, sig: sig(n.produces) }), MAX_NEAR_COMBO_FACTS)
      .map(({ pieceCount: _p, mana: _m, usesCommander: _u, id: _i, ...n }) => n),
  };
}

/**
 * The combos for the v2 Overview facts, of any size. Null when the read fails: the caller then
 * keeps the profile's two-card list and writes the Overview without the near-combo section.
 */
export async function loadComboFacts(
  profile: Pick<DeckProfile, "cards" | "commanderOracleIds" | "colours">,
): Promise<ComboFacts | null> {
  const present = [...new Set([...profile.cards.map((c) => c.oracleId), ...profile.commanderOracleIds])];
  if (present.length === 0) return { combos: [], nearCombos: [], pieces: new Map() };
  try {
    const rows = (await db.execute(anySizeComboQuery(present, profile.commanderOracleIds))).rows as ComboPieceRow[];
    return shapeComboFacts(rows, profile.colours.identity, profile.commanderOracleIds);
  } catch (error) {
    reportSurvived("synopsis.combo-facts", error);
    console.error("combo facts read failed", error);
    return null;
  }
}
