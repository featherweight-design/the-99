/**
 * The card-level half of the Spellbook ingest: a batched sweep of `POST /estimate-bracket`,
 * harvesting `massLandDenial` and `extraTurn` per card.
 *
 * WHY A SWEEP AND NOT THE BULK. `/templates/` returns `scryfallQuery: null` for
 * `Mass Land Denial` (id 89), so template membership is not downloadable, and inferring
 * card-level flags from variant membership is fragile. The endpoint returns the server-side
 * classification directly and it batches, so 54 requests of 600 cards cover the catalog in
 * about a minute — inside the documented 80 req/min, and only if the requests are SEQUENTIAL.
 * A `Promise.all` over 54 would not be.
 *
 * THE ANSWER SINCE SPELLBOOK 8.1.0 (2026-12-31) IS A LIST OF REASONS, not an entry per card:
 * `{ bracket, verdicts, reasons: [{ rule, cards, variants, … }] }`, where `cards` holds the NAMES
 * that trigger the rule. Three consequences:
 *
 *   **Names, so they are matched back through the catalog's own names**, full name first and then
 *   the front face. One that matches nothing is dropped and counted.
 *
 *   **Some rules speak only above a count.** `extra_turn_cards` stays silent for a single
 *   extra-turn card, and the Game Changer rules split by how many there are. Upstream counts
 *   COPIES, so every card is asked about at `SWEEP_COPIES`, which puts one card over every bar.
 *
 *   **A card upstream does not index is indistinguishable from one it cleared**: neither is named.
 *   `Back to Basics` was the live case, caught by the oracle rule and not by the sweep. The union
 *   of the two sources is not a hedge; it is load-bearing.
 */

export type SweptFlags = { massLandDenial: boolean; extraTurn: boolean; gameChanger: boolean };

export type SweepResult = {
  /** Keyed by oracle id, for the cards some rule named. A card absent here was named by none. */
  flags: Map<string, SweptFlags>;
  batches: number;
  /** Distinct names returned that this catalog does not hold. */
  unresolved: number;
  /** Cards named and matched. `resolved / (resolved + unresolved)` is the share the floor guards. */
  resolved: number;
  /** Cards where upstream's Game Changers disagree with `cards.game_changer`. Logged only. */
  gameChangerDisagreements: string[];
};

/** Upstream refuses a longer list (`MAX_DECKLIST_LINES`). */
export const SWEEP_BATCH_SIZE = 600;

/**
 * Copies of each card asked about. Seven is upstream's highest per-count bar
 * (`too_many_game_changers`), so one card alone clears every one of them.
 */
export const SWEEP_COPIES = 7;

/**
 * Which flag each rule sets. The `unlikely_*` pair is upstream's planeswalkers, whose effect is an
 * ultimate; before 8.1.0 the per-card flags included them, so they still count.
 */
const RULE_FLAGS: Record<string, keyof SweptFlags> = {
  mass_land_denial: "massLandDenial",
  unlikely_mass_land_denial: "massLandDenial",
  extra_turn_cards: "extraTurn",
  unlikely_extra_turns: "extraTurn",
  too_many_game_changers: "gameChanger",
};

export type SweepResponse = { reasons?: { rule?: unknown; cards?: unknown }[] };

export type SweepFetcher = (names: string[]) => Promise<SweepResponse>;

export type SweepCard = { oracleId: string; name: string; gameChanger: boolean };

const SWEEP_URL = "https://backend.commanderspellbook.com/estimate-bracket";

/** Asks upstream about one batch. The ingest and `check:spellbook` share it, so the daily check covers the ingest's own request. */
export function liveSweepFetcher(userAgent: string): SweepFetcher {
  return async (names) => {
    const res = await fetch(SWEEP_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": userAgent },
      body: JSON.stringify({ main: names.map((card) => ({ card, quantity: SWEEP_COPIES })) }),
    });
    if (!res.ok) throw new Error(`estimate-bracket ${res.status}`);
    return (await res.json()) as SweepResponse;
  };
}

/**
 * Sweeps every card in `cards`, in batches, sequentially.
 *
 * A failed batch THROWS rather than returning partial flags: the publish that consumes this
 * clears the table first, and `card_bracket_flags` defaults to false, so a partial sweep
 * would silently un-flag every card the missing batches covered. A batch answered without
 * `reasons` throws for the same reason: it is a changed contract, not a batch with no flags.
 */
export async function sweepCardFlags(
  cards: readonly SweepCard[],
  fetcher: SweepFetcher,
): Promise<SweepResult> {
  const byName = new Map(cards.map((c) => [c.name.toLowerCase(), c]));
  for (const c of cards) {
    const front = c.name.split(" // ")[0].toLowerCase();
    if (!byName.has(front)) byName.set(front, c);
  }
  const flags = new Map<string, SweptFlags>();
  const strangers = new Set<string>();
  let batches = 0;

  for (let i = 0; i < cards.length; i += SWEEP_BATCH_SIZE) {
    const res = await fetcher(cards.slice(i, i + SWEEP_BATCH_SIZE).map((c) => c.name));
    batches++;
    if (!Array.isArray(res.reasons)) {
      throw new Error("estimate-bracket answered without `reasons`: its contract changed");
    }
    for (const reason of res.reasons) {
      const flag = typeof reason?.rule === "string" ? RULE_FLAGS[reason.rule] : undefined;
      if (!flag || !Array.isArray(reason.cards)) continue;
      for (const name of reason.cards) {
        const card = typeof name === "string" ? byName.get(name.toLowerCase()) : undefined;
        if (!card) {
          strangers.add(String(name));
          continue;
        }
        const held = flags.get(card.oracleId) ?? { massLandDenial: false, extraTurn: false, gameChanger: false };
        flags.set(card.oracleId, { ...held, [flag]: true });
      }
    }
  }

  return {
    flags,
    batches,
    unresolved: strangers.size,
    resolved: flags.size,
    // Scryfall is authoritative for Game Changers (§4.1), so a disagreement is LOGGED and
    // never written. It is a free cross-check on two independent copies of one WotC list.
    gameChangerDisagreements: cards
      .filter((c) => (flags.get(c.oracleId)?.gameChanger ?? false) !== c.gameChanger)
      .map((c) => c.name),
  };
}

export type FlagSource = "spellbook_sweep" | "oracle_rule";

export type FlagRow = {
  oracleId: string;
  massLandDenial: boolean;
  massLandDenialSources: FlagSource[];
  extraTurn: boolean;
  extraTurnSources: FlagSource[];
  /** The oracle rule is the only source: Spellbook's sweep does not classify tutors. */
  tutor: boolean;
  tutorSources: FlagSource[];
};

/**
 * Unions the sweep with the oracle rules, PER FLAG.
 *
 * A card can be mass land denial by the oracle rule and extra-turn by the sweep, so one
 * shared `source` string could not describe that row honestly — and the table's check
 * constraint refuses a flag set true with no source, so the two halves cannot drift.
 *
 * A card NEITHER source claims gets NO ROW. Absence is the honest answer: a row of all
 * falses would be indistinguishable from a card the ingest has classified and cleared,
 * where in fact the sweep may never have seen it.
 */
export function unionFlagRows(
  swept: Map<string, SweptFlags>,
  ruled: Map<string, { massLandDenial: boolean; extraTurn: boolean; tutor: boolean }>,
): FlagRow[] {
  const rows: FlagRow[] = [];
  for (const oracleId of new Set([...swept.keys(), ...ruled.keys()])) {
    const s = swept.get(oracleId);
    const r = ruled.get(oracleId);
    const mldSources: FlagSource[] = [];
    if (s?.massLandDenial) mldSources.push("spellbook_sweep");
    if (r?.massLandDenial) mldSources.push("oracle_rule");
    const etSources: FlagSource[] = [];
    if (s?.extraTurn) etSources.push("spellbook_sweep");
    if (r?.extraTurn) etSources.push("oracle_rule");
    const tutorSources: FlagSource[] = r?.tutor ? ["oracle_rule"] : [];
    if (mldSources.length === 0 && etSources.length === 0 && tutorSources.length === 0) continue;
    rows.push({
      oracleId,
      massLandDenial: mldSources.length > 0,
      massLandDenialSources: mldSources,
      extraTurn: etSources.length > 0,
      extraTurnSources: etSources,
      tutor: tutorSources.length > 0,
      tutorSources,
    });
  }
  return rows;
}
