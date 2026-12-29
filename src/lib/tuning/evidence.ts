import type { DeckCombos } from "./combo-line";
import { heldPlan, wordsWithPlan, type HeldPlan, type WrittenPlan } from "./plan-line";
import { deckNameIndex, normalizeName } from "../synopsis/facts";
import { currentYear } from "./note-date";
import { recommendedMix, ROLE_ORDER, type MixRole } from "../decks/mix";
import type { ProfilePlay } from "../profile/play";
import type { DeckProfile } from "../profile/types";

/**
 * What a tuning run hands the model, assembled FROM the Deck Profile — never gathered a second
 * time. Pure and client-safe: it takes an already-loaded profile, its composed play group, the
 * intent and the reader's owned ids, and does no database or network work.
 *
 * THREE RULES DO THE WORK HERE, each a way the model could otherwise say something the app
 * cannot stand behind:
 *  - No proportion travels. A staple's breadth goes as `commanders of commanderTotal`; its
 *    `avgInclusion` and `weightedRank` stay behind, because a 0.62 is a 62% waiting to be
 *    written. The play group has already dropped `net`.
 *  - The commanders are marked, so a cut can be refused for naming one.
 *  - Role counts are measured against the targets they were derived for, as `fitSkeleton`
 *    decides it: the 99 alone against a measured target, the whole deck against the flat one.
 *
 * No bracket figure is in the pack: the app flags a swap that moves the bracket itself.
 */
export type EvidencePack = {
  commanders: { oracleId: string; name: string }[];
  colorIdentity: string[];
  cards: {
    oracleId: string;
    name: string;
    typeLine: string;
    roles: string[];
    quantity: number;
    owned: boolean;
    commander: boolean;
    /** The player locked it (Locked, never cut): the prompt tags it and the validator drops any cut
     *  of it. Absent, like false, for every card of a deck with no locks, so its prompt is today's. */
    locked?: boolean;
    /** Suggested changes v2 only (`v2/card-facts-read.ts`, prompt v17): its rules text, brief, and whether it is a Game Changer. */
    text?: string;
    gameChanger?: boolean;
    /** Its mana value, read with them: what `revealHits` counts. Not in the prompt. */
    mv?: number;
  }[];
  /** Suggested changes v2 only: the legal Game Changers in the deck's colors it does not hold, when the request asks about them. */
  gameChangers?: { name: string; typeLine: string; text?: string }[];
  targets: {
    /**
     * The five mix cells, land included. `advisory` marks a range rather than a finish line.
     * `measured` is PER CELL, because `recommendedMix` resolves the four roles and the land count
     * independently: a commander indexed before the role pass has a measured land target beside
     * four asserted ones, and one flag for all five would misdescribe some of them.
     */
    roles: { role: MixRole; have: number; target: number; advisory: boolean; measured: boolean }[];
    /** The skeleton's own honesty flag: targets taken over too few decks. */
    thin: boolean;
  };
  /** Staples for these commanders that the deck does not hold, in the skeleton's rank order. */
  staples: { oracleId: string; name: string; commanders: number; commanderTotal: number; owned: boolean; typeLine?: string; text?: string; gameChanger?: boolean }[];
  play: ProfilePlay;
  intent: string | null;
  /** "Additional notes" (H35, PR 4b): the player's free text for THIS run alone, never saved.
   *  Null for a run with none, the same shape as `intent`. */
  notes: string | null;
  /** The year note dates are judged against (`noteDate`), taken ONCE, when the pack is built, so
   *  the prompt and the validator format a date alike even if the model call crosses a New Year. */
  year: number;
  /** The reader's zone the note dates are drawn in (`noteDate`), or null for UTC: stored with the year so prompt and validator agree. */
  zone?: string | null;
  /**
   * How the deck plays, from its own stored overview (tuning v2, Hugh's ruling 2026-09-24): its
   * strategy steps with their card marks unwrapped, and its Key cards, which are never cut. Only
   * Key cards still in this deck are kept, since the overview may have been written for an older
   * list. Null or absent when the deck has no overview, and the prompt then says nothing about one.
   */
  strategy?: { steps: string[]; keyCards: { oracleId: string; name: string }[] } | null;
  /** How the deck wins, written with its Overview, with the cards it still holds (`heldPlan`). With one, `intent` is the player's
   *  note and leaves the tagline out (`wordsWithPlan`). */
  wins?: HeldPlan | null;
  /**
   * The deck's strategy focus, set by the run after the pack is built (`focusPack`): its name,
   * how many of the deck's nonland cards count toward it and which, the top strategies' names, and the nonland cards on
   * none of them nor the focus. Absent with no focus, and the prompt then says nothing about one.
   */
  focus?: FocusPack | null;
  /**
   * New cards for your decks (G1, G2): a set out after the model's training that the player's request asks about, with
   * the cards this deck could take from it and their rules text (`readNewSetPack`), set by a v2 run after the pack is
   * built. Catalog words only. Absent otherwise, and the prompt then says nothing about one.
   */
  newSet?: { name: string; cards: { name: string; typeLine: string; text?: string }[] } | null;
  /**
   * The infinite and game-ending combos the deck assembles (Suggested changes v2 only, prompt v19), read as Proposed cuts
   * reads them (`readDeckCombos`): `list` the leading ones, `pieces` the state of EVERY held piece, by oracle id. Null or
   * absent when the read failed or was not made, and the prompt then says nothing about combos.
   */
  combos?: DeckCombos | null;
  /** The assembled pieces no cut may take on this run, by oracle id (`protectedCombo`): set by `runV2`, which knows the request. */
  comboKept?: readonly string[];
  /** The strategy a run is aimed at (`runV2`): the cut stage makes room for it, and takes none of `kept`, its cards already in the deck. */
  toward?: { name: string; line: string | null; kept: readonly string[] };
  /** The plan's cards no cut may take on this run, by oracle id (`protectedPlan`): set by `runV2`, as `comboKept` is. */
  planKept?: readonly string[];
  /** The names of the expensive cards among them that the commander reveals for their mana value (`revealHits`), for the rule the cut stage is told. */
  hitsKept?: readonly string[];
  /** The deck's low-cost spells that do something significant (`prizedSpells`), by oracle id, as read; `prizedKept` names those this run holds. */
  prized?: readonly string[];
  prizedKept?: readonly string[];
  /** Every universal staple (`src/lib/staples/universal.ts`), one per oracle card, sorted by name
   *  as round 4 of the eval named them. None is cut just to fix a role count. Absent is none. */
  universal?: { oracleId: string; name: string }[];
  /** "Kept for this deck" (H35, PR 4a): hard filters, told to the model up front AND enforced by
   *  the validator against the model's own resolved cards. Null/empty/false until the player sets
   *  them, same shape as `TuningFacts["limits"]`. */
  limits: { capCents: number | null; sets: readonly string[]; ownedOnly: boolean; otherDecks?: boolean };
  /**
   * The cards the player owns that this deck could take, most played with this commander first
   * (`loadOwnedCandidates`). Present only for a run whose "owned only" limit is set, and then the
   * adds must come from it. Absent otherwise: with the limit off ownership reaches the model
   * nowhere (`suggestionRules.ownershipNotRanking`).
   */
  ownedCandidates?: { oracleId: string; name: string; typeLine: string; text?: string }[];
  /** `ownedCandidates` holds every owned card that qualifies: no tier of it (the shortlist, a focus run's candidates)
   *  stopped at its cap or its page limit. Set only by a v2 run, the one reader (`v2/engine.ts` `poolExhausted`). */
  ownedCandidatesComplete?: boolean;
  /**
   * The owned-only pool's second tier (Suggested changes v2, prompt v12; `loadOwnedOffIndex`): owned cards that fit the
   * deck's colors but sit on none of this commander's index rows, ranked by the commanders whose lists overlap the deck
   * most. Listed after `ownedCandidates` and preferred less; absent or empty when there are none.
   */
  ownedOffIndex?: { oracleId: string; name: string; typeLine: string; text?: string }[];
  /** `ownedOffIndex` holds every owned off-index card that scores: the tier ran out of ranked cards below its room
   *  (`readOwnedOffIndex`). Set only by a v2 run, for `poolExhausted`. */
  ownedOffIndexComplete?: boolean;
  /**
   * Owned cards found by what they do (Suggested changes v2, prompt v20; `readOwnedByJob`): each does something
   * the request names (`does`), or counts toward the focus or at least `TOP_JOBS_MIN` of the deck's top strategies, and is on neither other owned list. Absent or
   * empty when there are none.
   */
  ownedByJob?: { oracleId: string; name: string; typeLine: string; text?: string; does: string[] }[];
  /** `ownedByJob` stopped at its cap, so the owned pool is the top of a longer list and never spent. */
  ownedByJobCut?: boolean;
  /**
   * The deck's Maybeboard cards it could take (Suggested changes v2, prompt v22; `readMaybeEvidence`), newest first. The
   * additions weigh them on every run. Absent when the box is empty or holds none that qualify.
   */
  maybe?: { oracleId: string; name: string; typeLine: string; text?: string }[];
  /** "Owned only" was set and nothing the player owns fits: the run falls back to cards to buy, and
   *  `limits.ownedOnly` is false for it. The panel says so (`ValidationReport.ownedNone`). */
  ownedNone?: boolean;
};

export function buildEvidencePack(input: {
  profile: DeckProfile;
  play: ProfilePlay;
  intent: string | null;
  /** Whether `intent` is the player's note, not the deck's tagline. */
  intentIsNote?: boolean;
  /** "Additional notes" (H35, PR 4b). Optional: absent/null for every caller that does not
   *  carry one — the eval harness, and older tests — the same shape as `intent`. */
  notes?: string | null;
  owned: ReadonlySet<string>;
  /** The deck's live locks (D5): an INPUT, like `owned`, read in the run's own request and never
   *  stored in the analysis, so toggling a lock never marks a reading stale. */
  locked?: ReadonlySet<string>;
  now?: Date;
  /** The reader's zone (`resolveZone`), read in the request: the run finishes after it, where no cookie can be read. */
  zone?: string | null;
  /** The deck's shown overview: its strategy steps and its Key cards' names, as written. */
  overview?: { strategy: string[]; keyCards: string[]; wins?: WrittenPlan } | null;
  /** The universal staples, resolved to names. */
  universal?: readonly { oracleId: string; name: string }[];
  /** "Kept for this deck" (H35, PR 4a). Optional: a neutral default (no filter) for every
   *  caller that does not carry limits — the eval harness, and older tests. */
  limits?: { capCents: number | null; sets: readonly string[]; ownedOnly: boolean; otherDecks?: boolean };
  /** The owned shortlist for an owned-only run, or null/absent. See `EvidencePack.ownedCandidates`. */
  ownedCandidates?: EvidencePack["ownedCandidates"];
  ownedCandidatesComplete?: boolean;
  /** The owned pool's second tier, or absent. See `EvidencePack.ownedOffIndex`. */
  ownedOffIndex?: EvidencePack["ownedOffIndex"];
  ownedOffIndexComplete?: boolean;
  ownedNone?: boolean;
}): EvidencePack {
  const { profile, play, owned } = input;
  const commanderIds = new Set(profile.commanderOracleIds);

  const rolesOf = new Map<string, string[]>();
  for (const [role, cards] of Object.entries(profile.roles.cards)) {
    for (const card of cards) rolesOf.set(card.oracleId, [...(rolesOf.get(card.oracleId) ?? []), role]);
  }

  const mix = recommendedMix(profile.skeleton, profile.commanderOracleIds.length > 1, profile.skeleton.roleBasis ?? "classifier");
  // Whether the four ROLE cells are measured — the predicate `recommendedMix` applies before it
  // falls back to its flat figures (`rolesUsable`, src/lib/decks/mix.ts). Restated rather than
  // imported because mix.ts does not export it; if the two ever disagree, a cell would be
  // counted against a population its target was not derived for.
  const roleTargets = profile.skeleton.roleTargets;
  const roleTargetsFinite = Object.values(roleTargets.targets)
    .every((v) => typeof v === "number" && Number.isFinite(v));
  const rolesMeasured = roleTargets.of !== "flat" && roleTargetsFinite;
  // And the land figure's own guards, from `landTarget` (src/lib/decks/deck-size.ts): it falls
  // back to the flat 36/37 without a composition, with a non-finite land average, AND when any
  // role target is non-finite, since those set its cap. Any of the three means the land target
  // the model is handed is asserted, not measured.
  const composition = profile.skeleton.composition;
  const landMeasured = composition != null && Number.isFinite(composition.targets.land) && roleTargetsFinite;
  // WHICH POPULATION DEPENDS ON WHICH TARGET — the rule `fitSkeleton` applies. A measured target
  // came from EDHREC support lists, which never contain the commander, so the 99 alone is the
  // comparable count; full counts against it read a phantom surplus on a role-bearing commander.
  // The asserted baseline is a design figure for a whole deck, so it takes the full count.
  const have = rolesMeasured ? profile.roles.excludingCommanders : profile.roles.counts;

  const inDeck = new Set(profile.cards.map((c) => c.oracleId));
  const wins = heldPlan(input.overview?.wins, inDeck, input.intentIsNote ? input.intent : null);

  return {
    commanders: profile.cards
      .filter((c) => commanderIds.has(c.oracleId))
      .map(({ oracleId, name }) => ({ oracleId, name })),
    colorIdentity: [...profile.colours.identity],
    cards: profile.cards.map((c) => ({
      oracleId: c.oracleId,
      name: c.name,
      typeLine: c.typeLine,
      roles: rolesOf.get(c.oracleId) ?? [],
      quantity: c.quantity,
      owned: owned.has(c.oracleId),
      commander: commanderIds.has(c.oracleId),
      // Only when set: a pack for a deck with no locks is the object it was before locks existed.
      ...(input.locked?.has(c.oracleId) && !commanderIds.has(c.oracleId) ? { locked: true } : {}),
    })),
    targets: {
      roles: ROLE_ORDER.map((role) => ({
        role,
        have: role === "land" ? profile.roles.counts.land : have[role],
        target: mix.cells[role].target,
        advisory: mix.cells[role].advisory,
        measured: role === "land" ? landMeasured : rolesMeasured,
      })),
      thin: profile.skeleton.thinCondition,
    },
    staples: profile.skeleton.staples
      .filter((s) => !inDeck.has(s.oracleId))
      .map((s) => ({
        oracleId: s.oracleId,
        name: s.name,
        commanders: s.commanders,
        commanderTotal: s.commanderTotal,
        owned: owned.has(s.oracleId),
      })),
    play,
    intent: wordsWithPlan(input.intent, input.intentIsNote ?? false, wins),
    notes: input.notes ?? null,
    year: currentYear(input.now, input.zone ?? null),
    zone: input.zone ?? null,
    // An overview can hold a plan and neither of these: it says nothing then.
    strategy: input.overview && (input.overview.strategy.length > 0 || input.overview.keyCards.length > 0) ? strategyOf(input.overview, profile.cards) : null,
    ...(wins ? { wins } : {}),
    universal: universalOf(input.universal ?? []),
    limits: input.limits ?? { capCents: null, sets: [], ownedOnly: false },
    // Only when set: a pack without them is the object it was before they existed.
    ...(input.ownedCandidates ? { ownedCandidates: input.ownedCandidates } : {}),
    ...(input.ownedCandidates && input.ownedCandidatesComplete ? { ownedCandidatesComplete: true } : {}),
    ...(input.ownedOffIndex && input.ownedOffIndex.length > 0 ? { ownedOffIndex: input.ownedOffIndex } : {}),
    ...(input.ownedOffIndexComplete ? { ownedOffIndexComplete: true } : {}),
    ...(input.ownedNone ? { ownedNone: true } : {}),
  };
}

/** A `[[Name]]` mark unwrapped to its name, as the prompt shows cards unmarked. */
const unmark = (text: string) => text.replace(/\[\[([^\]]+)\]\]/g, "$1");

/**
 * The overview's strategy and the Key cards it names that this deck still holds, resolved as the
 * overview's own validator resolves them (`deckNameIndex`, `normalizeName`): curly quotes, spacing
 * and case folded, and a face answering for its card unless two deck cards share it.
 */
function strategyOf(overview: { strategy: string[]; keyCards: string[] }, cards: DeckProfile["cards"]) {
  const byName = deckNameIndex(cards);
  const keyCards = new Map<string, { oracleId: string; name: string }>();
  for (const written of overview.keyCards) {
    const card = byName.get(normalizeName(unmark(written)));
    if (card) keyCards.set(card.oracleId, card);
  }
  return { steps: overview.strategy.map(unmark), keyCards: [...keyCards.values()] };
}

/**
 * Every universal staple, one entry per ORACLE card, sorted by name as JavaScript sorts strings
 * (the eval harness's order), then by id. Catalog names are not unique (`resolve-names.ts`), so
 * nothing is merged by name here: the validator checks a cut by id, and a deck holding the second
 * card of a shared name must still be refused. The prompt deduplicates the names it prints.
 */
function universalOf(rows: readonly { oracleId: string; name: string }[]) {
  const byId = new Map<string, { oracleId: string; name: string }>();
  for (const r of rows) if (!byId.has(r.oracleId)) byId.set(r.oracleId, r);
  return [...byId.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.oracleId < b.oracleId ? -1 : 1));
}

/** The focus as the prompt states it. Names are app copy and catalog names, never player text. */
export type FocusPack = {
  name: string; copies: number; nonland: number; on: string[]; top: string[]; offTop: string[];
  /** The second strategy, on a deck whose player picked two. */
  also?: { name: string; copies: number; on: string[] };
  /** Cards not in the deck that count toward the focus, in `loadFocusCandidates`' order (plan 4c); empty for none. */
  candidates: { name: string; typeLine: string; roles: string[]; text?: string; /** Which of the two picks it counts toward; absent with one. */ toward?: string[] }[];
};
