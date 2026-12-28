/**
 * Which cards can stand in for an expensive one, and in what order (swap tools, sub-project 4).
 * Pure: the gather in `gather.ts` hands it rows it has already read, so every rule here is
 * unit-tested without a database.
 *
 * What the sheet DRAWS is always a fact (brief §5): a price, a mana cost, what is kept and what is lost. The order
 * behind it is a score (`fitOf`), and `isPick` decides which cards are close enough to stand behind; neither figure
 * is ever drawn.
 */
import { isLandFace } from "../cards/facet";
import { priceOf, priceState, type PriceFact } from "../decks/price";
import { frontFaceOracle } from "../recs/faces";
import { classifyRoles, type Role } from "../recs/roles";
import { type Theme } from "../recs/themes";
import { hasLabelledJob, labelledKeys, matchLabels, type JobRef } from "../labels/match";
import type { Job as LabelJob, LabelKey, Method } from "../labels/types";
import { likeness, rulesTerms } from "./likeness";
import { guards, guardsOnlyItself, sameUse } from "./same-use";
import { honestJobs, type DeckLens, type SwapRole } from "./honest";
import type { SavedPick } from "./saved";
import {
  colorSource, drawbacks, fetchFinds, givesUp, landCatch, landColors, landColorsOnce, type BasicType, type Color, type Drawback, type Finds, type GivenUp,
} from "./land";

/** How many picks the sheet leads with (three-picks round, Dec 27, 2026). */
export const STAND_IN_PICKS = 3;
/** How many more it keeps behind `See {n} more`. */
export const STAND_INS_MORE = 10;

/** How much more mana a spell's stand-in may cost: the budget version of a card is often the slower one. */
export const MANA_OVER = 2;
/** The likeness from which a spell can be a pick (`isPick`). */
export const CLOSE_LIKENESS = 0.22;

export type SpellRole = Exclude<Role, "land">;

export type CardRow = {
  oracleId: string;
  name: string;
  typeLine: string;
  oracleText: string | null;
  keywords: string[];
  cmc: number;
  imageUri: string | null;
};

/** What the original's job is, which decides who can stand in for it (rulings 5, 5a, 6). */
export type Job =
  | { kind: "land"; colors: Color[] }
  | { kind: "fetch"; types: BasicType[]; basicOnly: boolean }
  | { kind: "spell"; roles: SpellRole[]; mv: number }
  /** No role we can name, or a land that neither makes a color nor fetches: no stand-in, no guess. */
  | { kind: "none" };

const ORDER: readonly Color[] = ["W", "U", "B", "R", "G"];

/** The front face's roles only: a spell whose back face is a land (Agadeem's Awakening) is not ramp. */
function spellRoles(card: CardRow): SpellRole[] {
  return classifyRoles({ ...card, oracleText: frontFaceOracle(card.oracleText) })
    .filter((r): r is SpellRole => r !== "land");
}

export function jobOf(card: CardRow): Job {
  if (isLandFace(card.typeLine)) {
    const finds = fetchFinds(card);
    if (finds) return { kind: "fetch", types: [...finds.types], basicOnly: finds.basicOnly };
    const colors = landColors(card);
    if (colors.size > 0) return { kind: "land", colors: ORDER.filter((c) => colors.has(c)) };
    return { kind: "none" };
  }
  const roles = spellRoles(card);
  return roles.length > 0 ? { kind: "spell", roles, mv: card.cmc } : { kind: "none" };
}

/**
 * Does this card do the original's job? A land makes every color the original makes; a fetch finds
 * every type it finds; a spell shares at least one role at up to `MANA_OVER` more mana.
 * Returns the roles shared, for a spell's facts line, or null when it does not.
 */
export function sameJob(job: Job, card: CardRow): { shared: SpellRole[] } | null {
  switch (job.kind) {
    case "none":
      return null;
    case "land": {
      if (!isLandFace(card.typeLine)) return null;
      // A color the land makes only by sacrificing itself still answers the job, once: the addendum shows
      // those lands on the ladder's last rung (`colorSource` reads that color as utility), so never as a pick.
      const colors = new Set([...landColors(card), ...landColorsOnce(card)]);
      return job.colors.every((c) => colors.has(c)) ? { shared: [] } : null;
    }
    case "fetch": {
      if (!isLandFace(card.typeLine)) return null;
      const finds: Finds | null = fetchFinds(card);
      return finds && job.types.every((t) => finds.types.has(t)) ? { shared: [] } : null;
    }
    case "spell": {
      if (isLandFace(card.typeLine) || card.cmc > job.mv + MANA_OVER) return null;
      const shared = spellRoles(card).filter((r) => job.roles.includes(r));
      return shared.length > 0 ? { shared } : null;
    }
  }
}

/**
 * Taking a stand-in adds one copy to the deck's ask. From the deck's own vantage (`loadAvailability`
 * with this deck excluded), a card it does not hold has `free` copies spoken for by no one senior,
 * so after the take it is off Shopping exactly when at least one is free (brief §3.0: free means
 * taking it would not put it on Shopping). A basic is never on Shopping, so it is always free.
 */
export function freeAfterTake(card: { typeLine: string }, owned: number, free: number | null): boolean {
  if (/\bBasic\b/.test(card.typeLine)) return true;
  return owned > 0 && (free ?? owned) >= 1;
}

export type Candidate = CardRow & {
  /** This commander's inclusion figure, or the pair's. Null when the index does not list it. */
  inclusion: number | null;
  /**
   * EDHREC's synergy for this card under this commander (or pair): how much MORE its decks run it than
   * decks of its colors do, -1..1. Null when the index does not list it. Orders, never drawn (Q2).
   */
  synergy: number | null;
  /** Scryfall's `edhrec_rank`: 1 is the card most Commander decks play. Null when it has none. */
  rank?: number | null;
  owned: number;
  /** Copies free from this deck's vantage, from `loadAvailability`. Null when it owns none. */
  free: number | null;
  /** Copies a brew holds softly: the availability marker on a free row. */
  soft: number;
};

export type StandIn = {
  card: CardRow;
  free: boolean;
  soft: number;
  /** The price the row draws: a stocked figure, or null for a free copy of a card never stocked. */
  cents: number | null;
  foilOnly: boolean;
  inclusion: number | null;
  synergy: number | null;
  /** The roles it shares with the original, ramp read as its kind (`honestJobs`, E1). */
  shared: JobKey[];
  /** The themes it shares with the original (`honestJobs`): a spell's second match, beside its roles (Q6). */
  sharedThemes: JobKey[];
  /** A spell's jobs beyond the original's, roles then themes. Not drawn. */
  extra: JobKey[];
  /** The original's jobs this spell does not do, roles then themes: a pick's `Loses the …`. */
  missing: JobKey[];
  /**
   * What the shared jobs are worth in the sort: their count, except that two kept only through a labelled
   * stand-in's modal alternatives count once (the run plan's Task 5, rule 7).
   */
  credit: number;
  /** Advisory mismatches among the kept jobs, labelled pairs only (rules 5 and 6): ranks lower, never drops. */
  advisory: number;
  /** The permanent answers the original removes by that this stand-in does not (Q3): drawn among `loses`. */
  lostMethods: Method[];
  /** The job's colors this land makes only once, by sacrificing itself. Not drawn: such a land is never a pick. */
  once: Color[];
  /** A land's rung on the ladder (`landRung`); null for a spell. Orders the sheet, never drawn in B. */
  rung: 1 | 2 | 3 | 4 | null;
  drawbacks: Drawback[];
  givesUp: GivenUp[];
  /** A land that stays tapped on the reader's next turn after it is used (`landCatch`'s Rootwater Depths kind). */
  staysTapped: boolean;
  /** How alike its rules text is to the original's, 0 to 1 (`likeness`); 0 for a land. */
  likeness: number;
  /** What a spell is ordered by (`fitOf`), or how widely a land is played. Never drawn. */
  fit: number;
};

export type StandIns = {
  job: Job;
  /** The original's own price, when it is stocked now. Null means only free copies are offered (F5). */
  originalCents: number | null;
  /** Up to `STAND_IN_PICKS` cards that pass `isPick`, best first. Empty when nothing cheaper comes close. */
  picks: StandIn[];
  /** The next `STAND_INS_MORE` in order: cards that do part of the job, or a fourth pick and on. */
  more: StandIn[];
  /** A saved list decided the picks, so an empty sheet means nothing comes close, not that the card has no job. */
  judged?: true;
  /** The original's jobs as a stand-in must keep them (`honestJobs`, ramp by kind); empty for a land. */
  jobRoles: JobKey[];
};

/**
 * Every job a row can name: the text reader's roles (ramp by kind) and themes, and a label's, which add
 * kinds the text never reads (`tutor`, `fog`…). `swapToolsCopy.sheet.job` is checked against this, so a
 * label kind with no words is a compile error rather than an `undefined` on a row.
 */
export type JobKey = SwapRole | Theme | LabelKey;

type Priced = { prices: Map<string, PriceFact>; newestAsOf: Date | null };

function stocked(id: string, priced: Priced): { cents: number; foilOnly: boolean } | null {
  const fact = priced.prices.get(id);
  const state = priceState(fact, priced.newestAsOf);
  if (!fact || (state !== "priced" && state !== "foilOnly")) return null;
  const cents = priceOf(fact, state);
  return cents === null ? null : { cents, foilOnly: state === "foilOnly" };
}

/**
 * Where a land sits on the quality ladder (v2 item 2, Hugh's Q1), read from the drawbacks the row
 * already parses and never from a name list: 1 untapped with no cost; 2 untapped with a condition or a
 * price in life (check, fast, slow, shock, pain, pay life); 3 enters tapped; 4 utility, a land that
 * makes the colors only by paying for them, only for a narrow use, or only once (`makesFreely`),
 * or one that leaves or stays tapped after it does (`landCatch`).
 * `basicOnly` is a limit on what a fetch finds rather than a cost of playing it, so it moves nothing.
 */
export function landRung(
  list: readonly Drawback[],
  source: "free" | "conditional" | "utility" = "free",
  catchOf: "condition" | "utility" | null = null,
): 1 | 2 | 3 | 4 {
  if (source === "utility" || catchOf === "utility") return 4;
  if (list.some((d) => d.kind === "entersTapped")) return 3;
  if (source === "conditional" || catchOf === "condition" || list.some((d) => d.kind !== "basicOnly")) return 2;
  return 1;
}

/** The worst of the colors a land is asked for: one utility color makes the land utility for this job. */
function sourceFor(card: CardRow, job: Job): "free" | "conditional" | "utility" {
  if (job.kind !== "land") return "free";
  const each = job.colors.map((color) => colorSource(card, color));
  return each.includes("utility") ? "utility" : each.includes("conditional") ? "conditional" : "free";
}

const byName = (a: StandIn, b: StandIn) => a.card.name.localeCompare(b.card.name);
/** Price with a free copy counted as 0 (the addendum's ruling 2): free wins a tie, and only a tie. */
const byPrice = (a: StandIn, b: StandIn) =>
  (a.free ? 0 : a.cents ?? Infinity) - (b.free ? 0 : b.cents ?? Infinity) || byName(a, b);
/** The land this commander's decks play most first, then the ones the index does not list, by how widely each is played. */
const byInclusion = (a: StandIn, b: StandIn) => (b.inclusion ?? -1) - (a.inclusion ?? -1) || b.fit - a.fit || byPrice(a, b);
/** 0 for a card no deck plays, about 0.7 for the most played: each step down the ranking counts for less than the last. */
const popularity = (rank: number | null | undefined) =>
  Math.max(0, 1 - Math.log((rank ?? UNRANKED) + 20) / Math.log(UNRANKED + 20));
const UNRANKED = 40_000;
/**
 * How good a spell stand-in is, for ordering only: how alike its rules text is to the original's first, then how
 * widely it is played, the share of the original's jobs it keeps, whether this commander's decks play it, and a
 * little off for each mana it costs over the original and each answer it does not give (Q3). Weighed on 400 graded swaps (Dec 27, 2026).
 */
function fitOf(row: Pick<StandIn, "lostMethods" | "credit" | "missing" | "shared" | "sharedThemes" | "inclusion" | "synergy">, alike: number, rank: number | null | undefined, over: number): number {
  const jobs = row.shared.length + row.sharedThemes.length + row.missing.length;
  return alike + 0.25 * popularity(rank) + 0.08 * (jobs > 0 ? row.credit / jobs : 0)
    + (row.inclusion !== null ? 0.05 : 0) + 0.1 * Math.max(0, row.synergy ?? 0) - 0.03 * Math.max(0, over) - 0.05 * row.lostMethods.length;
}
/** Spells: the best fit first, then the cheapest. */
const byFit = (a: StandIn, b: StandIn) => b.fit - a.fit || byPrice(a, b);
/** Lands on the ladder (item 2): the rung first, then what this commander's decks play, then price. */
const byLadder = (a: StandIn, b: StandIn) => (a.rung ?? 1) - (b.rung ?? 1) || byInclusion(a, b);

/**
 * The jobs a deck counts on: a stand-in without one of these leaves a hole, however alike the rest reads. One exception:
 * a protection only the label named, which the original's own text never does (`isClose`).
 */
const NEEDED = new Set<JobKey>([
  "removal", "draw", "wipes", "counterspell", "tutor", "protection", "tapsForMana", "fetchesLand", "makesTreasure", "burstMana",
]);
/**
 * Whether a stand-in is close enough to lead the sheet: free, or half the original's price or less; and for a spell,
 * alike in its rules text, used the same way (`sameUse`), and keeping every job the deck counts on (`NEEDED`) and at
 * least half of all the original's. A land on the
 * ladder's last rung (it makes the colors at a cost, or stays tapped) never is.
 */
export function isPick(row: StandIn, original: CardRow, originalCents: number | null): boolean {
  return isHalfPrice(row, originalCents) && isClose(row, original);
}

/** Free, or half the original's price or less. */
export const isHalfPrice = (row: Pick<StandIn, "free" | "cents">, originalCents: number | null): boolean =>
  row.free || (row.cents !== null && originalCents !== null && row.cents * 2 <= originalCents);

/** `isPick` without the price. A land with a catch its lines don't name (`landCatch`) is not close either. */
function isClose(row: StandIn, original: CardRow): boolean {
  if (row.rung !== null) return row.rung < 4 && landCatch(row.card) === null;
  const kept = row.shared.length + row.sharedThemes.length;
  // Delighted Halfling keeps spells from being countered, so Sylvan Caryatid's own hexproof is no loss of a guard: it says
  // it loses the protection, and still makes the mana.
  const spare = guardsOnlyItself(row.card) && !guards(original);
  return row.likeness >= CLOSE_LIKENESS && kept >= row.missing.length && !row.missing.some((j) => NEEDED.has(j) && !(j === "protection" && spare))
    && sameUse(original, row.card);
}

const NO_LABELS: ReadonlyMap<string, readonly LabelJob[]> = new Map();

const asRolesThenThemes = (keys: readonly JobRef[]) =>
  [...keys.filter((k) => k.space === "role"), ...keys.filter((k) => k.space === "theme")].map((k) => k.key);

/** The text comparison's half of a row: what `honestJobs` says both cards do for this deck. */
function textSharing(
  shared: JobKey[], roles: SwapRole[], themes: Theme[], originalRoles: SwapRole[], originalThemes: Theme[], isLand: boolean,
): Pick<StandIn, "sharedThemes" | "extra" | "missing" | "credit" | "advisory" | "lostMethods"> {
  const sharedThemes = themes.filter((t) => originalThemes.includes(t));
  return {
    sharedThemes,
    extra: [...roles.filter((r) => !originalRoles.includes(r)), ...themes.filter((t) => !originalThemes.includes(t))],
    missing: isLand ? [] : [...originalRoles.filter((r) => !roles.includes(r)), ...originalThemes.filter((t) => !themes.includes(t))],
    credit: shared.length + sharedThemes.length,
    advisory: 0,
    lostMethods: [],
  };
}

/**
 * The labelled comparison's half of a row (the run plan's Task 5), or null when the stand-in keeps none of
 * the original's jobs for this deck, or costs over `MANA_OVER` more mana.
 */
function labelRow(
  original: readonly LabelJob[], candidate: readonly LabelJob[], card: CardRow, job: Job, deck: DeckLens | null,
  isCreatureType: (w: string) => boolean,
): (Pick<StandIn, "shared" | "sharedThemes" | "extra" | "missing" | "credit" | "advisory" | "lostMethods">) | null {
  if (job.kind !== "spell" || isLandFace(card.typeLine) || card.cmc > job.mv + MANA_OVER) return null;
  const m = matchLabels(original, candidate, deck, isCreatureType);
  if (m.shared.length === 0) return null;
  return {
    shared: m.shared.filter((k) => k.space === "role").map((k) => k.key),
    sharedThemes: m.shared.filter((k) => k.space === "theme").map((k) => k.key),
    extra: asRolesThenThemes(m.extra),
    missing: asRolesThenThemes(m.missing),
    credit: m.credit,
    advisory: m.advisory,
    lostMethods: m.lostMethods,
  };
}

/**
 * The stand-ins for one original: the picks the sheet leads with, then the next few.
 *
 * - A free copy is offered whatever it costs (brief §5); ownership is drawn on the row, not as a group.
 * - A buy must be STOCKED NOW and cost less than the original (F6). A price that is absent is never
 *   free, and a sold-out original has no price to beat, so it gets free copies only (F5).
 * - A land or fetch is offered lands, on the ladder (`landRung`), then what this commander's decks play, then
 *   price. A spell is offered every type of card, by fit (`fitOf`), then price.
 */
export function rankStandIns(
  original: CardRow,
  candidates: readonly Candidate[],
  priced: Priced,
  /** The catalog's creature subtypes, for the tribal theme (`cardThemes`). */
  isCreatureType: (word: string) => boolean,
  /**
   * What the deck plays (`DeckLens`), or null for no deck. A spell's ability limited to a creature type or
   * subtype the deck does not play does no job for it (E1), so it neither matches nor counts as kept,
   * gained or given up.
   */
  deck: DeckLens | null,
  /**
   * Fresh card labels by oracle id (`readLabels`); empty leaves every row exactly as the text comparison
   * draws it. A pair is compared by its labels only when BOTH cards
   * carry one (Q1); every other pair by text.
   */
  labels: ReadonlyMap<string, readonly LabelJob[]> = NO_LABELS,
  /**
   * The original's saved list (`saved.ts`), best first, or null when no model has read it. Read, it alone decides the picks:
   * the cards on it that this deck can run at half the price or less, in its order. None left means nothing comes close,
   * and the rules' own rows wait behind the press.
   */
  saved: readonly SavedPick[] | null = null,
): StandIns {
  const place = new Map(saved?.map((p, i) => [p.id, i]));
  const originalLabels = labels.get(original.oracleId);
  const textJob = jobOf(original);
  // A labelled spell whose text names no job is a spell job from its label: only a labelled stand-in can match it.
  // So is one with a saved list.
  const job: Job = textJob.kind === "none" && !isLandFace(original.typeLine)
    && (saved !== null || (originalLabels && hasLabelledJob(originalLabels, deck, isCreatureType)))
    ? { kind: "spell", roles: [], mv: original.cmc }
    : textJob;
  // E1: a spell is matched on what it does for THIS deck, ramp read as its kind (`honestJobs`).
  const originalJobs = job.kind === "spell" ? honestJobs(original, isCreatureType, deck) : { roles: [], themes: [] };
  const originalThemes = originalJobs.themes;
  const originalRoles = originalJobs.roles;
  const originalPrice = stocked(original.oracleId, priced);
  // A labelled original's header names what its text AND its label say it does here, roles first (ramp by
  // its kind). Both, because an unlabelled pair is still compared by text (Q1), so the text's roles are
  // still jobs the sheet is offering stand-ins for. A label whose every job is a theme names its themes,
  // since an empty list is the sheet's "no job here".
  const labelledRefs = originalLabels && job.kind === "spell" ? labelledKeys(originalLabels, deck, isCreatureType) : [];
  const labelledRoles = labelledRefs.filter((k) => k.space === "role").map((k) => k.key);
  const unionRoles = [...new Set([...originalRoles, ...labelledRoles])];
  const jobRoles = unionRoles.length > 0 || labelledRefs.length === 0
    ? unionRoles
    : [...new Set(labelledRefs.map((k) => k.key))];
  const read: StandIns = { job, originalCents: originalPrice?.cents ?? null, picks: [], more: [], jobRoles };
  if (job.kind === "none") return read;

  const isLand = job.kind !== "spell";
  const originalTerms = isLand ? null : rulesTerms(original);
  // A card that guards only itself does not keep the protection of one that guards your others.
  const guardsOthers = !isLand && !guardsOnlyItself(original);
  const selfish = (card: CardRow) => guardsOthers && guardsOnlyItself(card);
  const rows: StandIn[] = [];
  for (const c of candidates) {
    if (c.oracleId === original.oracleId) continue;
    const candLabels = isLand ? undefined : labels.get(c.oracleId);
    const labelled = originalLabels && candLabels
      ? labelRow(originalLabels, selfish(c) ? candLabels.filter((j) => j.kind !== "protection") : candLabels, c, job, deck, isCreatureType)
      : null;
    const kept = place.has(c.oracleId);
    if (!kept && originalLabels && candLabels && !labelled) continue;
    if (!kept && !labelled && !sameJob(job, c)) continue;
    const jobs = isLand ? { roles: [], themes: [] } : honestJobs(c, isCreatureType, deck);
    // Sharing a coarse role is not enough: a stand-in keeps a job only when it does it for this deck,
    // and a ramp only in the same kind. One that keeps no role is not offered (E1 ruling d: Warg).
    const shared: JobKey[] = labelled ? labelled.shared : isLand ? [] : jobs.roles.filter((r) => originalRoles.includes(r));
    if (!kept && !isLand && !labelled && shared.length === 0) continue;
    const price = stocked(c.oracleId, priced);
    const free = freeAfterTake(c, c.owned, c.free);
    if (!free && !(price && originalPrice && price.cents < originalPrice.cents)) continue;
    const roles = jobs.roles;
    const themes = selfish(c) ? jobs.themes.filter((t) => t !== "protection") : jobs.themes;
    const alike = originalTerms ? likeness(originalTerms, rulesTerms(c)) : 0;
    const row: StandIn = {
      card: c,
      free,
      soft: c.soft,
      cents: price?.cents ?? null,
      foilOnly: price?.foilOnly ?? false,
      inclusion: c.inclusion,
      synergy: c.synergy,
      shared,
      ...(labelled ?? textSharing(shared, roles, themes, originalRoles, originalThemes, isLand)),
      drawbacks: isLand ? drawbacks(c) : [],
      once: job.kind === "land" ? job.colors.filter((color) => landColorsOnce(c).has(color)) : [],
      // A fetch finds its types rather than making colors, so only a land's colors are read for freeness.
      rung: isLand ? landRung(drawbacks(c), sourceFor(c, job), landCatch(c)) : null,
      givesUp: isLand ? givesUp(original, c) : [],
      staysTapped: isLand && /doesn't untap during your (?:next )?untap step/i.test(c.oracleText ?? ""),
      likeness: alike,
      fit: 0,
    };
    // The labels and the wording see no shared job, and the model that read both cards does: they cannot say what is lost.
    if (kept && row.shared.length + row.sharedThemes.length === 0) row.missing = [];
    row.fit = isLand ? popularity(c.rank) : fitOf(row, alike, c.rank, c.cmc - original.cmc);
    rows.push(row);
  }

  rows.sort(isLand ? byLadder : byFit);
  if (saved && !isLand) {
    read.judged = true;
    const onList = rows.filter((row) => place.has(row.card.oracleId)).sort((a, b) => place.get(a.card.oracleId)! - place.get(b.card.oracleId)!);
    read.picks = onList.filter((row) => isHalfPrice(row, read.originalCents)).slice(0, STAND_IN_PICKS);
    read.more = [...new Set([...onList, ...rows])].filter((row) => !read.picks.includes(row)).slice(0, STAND_INS_MORE);
    return read;
  }
  const picks = rows.filter((row) => isPick(row, original, read.originalCents));
  // No land at half the price: a close one that still costs less leads, rather than `Nothing cheaper comes close`.
  // Lands only, whose match is exact: for a spell it led Treachery with Palinchron.
  read.picks = (picks.length > 0 || !isLand ? picks : rows.filter((row) => isClose(row, original))).slice(0, STAND_IN_PICKS);
  read.more = rows.filter((row) => !read.picks.includes(row)).slice(0, STAND_INS_MORE);
  return read;
}
