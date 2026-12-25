/**
 * The owned-only pool's third read (Suggested changes v2, prompt v20): cards the player owns that DO what the deck, its
 * focus or the request is about, whether or not any commander's list holds them.
 *
 * WHY. The other two tiers find an owned card by OTHER decks' lists: this commander's (`readOwnedCandidates`), or a
 * neighbour's (`readOwnedOffIndex`). An owned card on no such list was never offered, however well it did the job asked
 * for: a player asking a red deck for burn was never shown the Sulfurous Blast in their box.
 *
 * WHAT A CARD MUST DO (`jobsDone`): count toward a strategy the request names, or the deck's focus, or at least
 * `TOP_JOBS_MIN` of the deck's own top strategies (one alone is no evidence: most creatures carry one). Read by the
 * ring's own test (`onStrategy`), so a card listed for Drain is one the ring would count for Drain; a request for burn
 * alone reads a little wider (`SWEEPING_BURN`).
 *
 * ORDER. Requested strategies matched, then the focus, then top strategies matched, then how much the identity's
 * commanders play it, then the name. A tie goes to a spare copy (`spareBeforeHeld`). Ownership orders nothing else.
 */
import { and, eq, sql } from "drizzle-orm";

import { db } from "../../db";
import { cardLabels, cards, collectionItems, commanderSupportCards, judgedLabels } from "../../db/schema";
import { creatureTypePlural, strategyName } from "../copy/strategy-focus";
import { loadAvailability } from "../decks/availability-query";
import { priceOf, priceState } from "../decks/price";
import { loadPrices } from "../decks/price-query";
import { frontFaceOracle } from "../recs/faces";
import { printedIn } from "../sets/printed-in-sql";
import type { Store } from "../stores/rows";
import { CREATURE_TYPES } from "../strategy/creature-types.generated";
import { cardColumns, toStrategyCard } from "../strategy/load";
import { onStrategy, type StrategyCard, type StrategyKey } from "../strategy/score";
import { listedText } from "./card-facts";
import type { OwnedCandidate } from "./owned-candidates";
import { OWNED_BY_JOB_MAX, ownedCopyOffered, spareBeforeHeld } from "./limits";

type Reader = Pick<typeof db, "select">;

/** One card of the list: `does` names the strategies it was listed for, as the ring writes them. */
export type OwnedByJob = OwnedCandidate & { does: string[] };

/** How many of the deck's own top strategies a card must count toward when neither the request nor the focus wants it. */
export const TOP_JOBS_MIN = 2;

/** The words a player uses for a strategy. A strategy absent here is one no plain word names safely ("draw", "haste"
 *  and "protection" are asked for as roles or keywords, which the other lists and the deck's needs already carry). */
const REQUEST_WORDS: readonly [StrategyKey, RegExp][] = [
  ["burn", /\bburn(?:s|ing)?\b|\bdamage to (?:each|every|all) (?:player|opponent)s?/],
  ["drain", /\bdrain(?:s|ing)?\b|\baristocrats?\b/],
  ["lifegain", /\blife ?-?gain(?:ing)?\b|\bgain(?:s|ing)? life\b/],
  ["tokens", /\btokens?\b|\bgo(?:ing)? wide\b/],
  ["counters", /\+1\/\+1 counters?/],
  ["minusCounters", /-1\/-1 counters?/],
  ["treasure", /\btreasures?\b/],
  ["recursion", /\brecursion\b|\breanimat\w*/],
  ["blink", /\bblink(?:s|ing)?\b|\bflicker(?:s|ing)?\b/],
  ["mill", /\bmill(?:s|ing)?\b/],
  ["sacOutlet", /\bsac(?:rifice)?s? outlets?\b|\baristocrats?\b/],
  ["deathTrigger", /\bdeath triggers?\b|\baristocrats?\b/],
  ["spellslinger", /\bspell ?-?sling\w*|\bspells matter\b/],
  ["landfall", /\blandfall\b/],
  ["graveyardHate", /\bgraveyard hate\b/],
  ["discard", /\bdiscard(?:s|ing)?\b/],
  ["stax", /\bstax\b/],
  ["clones", /\bclones?\b/],
  ["theft", /\btheft\b|\bsteal(?:s|ing)?\b/],
  ["poison", /\bpoison\b|\binfect\b|\btoxic\b/],
  ["goad", /\bgoad(?:s|ed|ing)?\b/],
  ["doublers", /\bdoublers?\b/],
  ["groupHug", /\bgroup ?-?hug\b/],
  ["pillowFort", /\bpillow ?-?fort\b/],
  ["artifacts", /\bartifacts?\b/],
  ["enchantments", /\benchantments?\b|\benchantress\b/],
  ["voltron", /\bvoltron\b|\bequipments?\b|\bauras?\b/],
  ["vehicles", /\bvehicles?\b/],
  ["planeswalkers", /\bplaneswalkers?\b/],
  ["sagas", /\bsagas?\b/],
  ["proliferate", /\bproliferat\w*/],
  ["storm", /\bstorm\b/],
  ["monarch", /\bmonarch\b/],
  ["extraTurns", /\bextra turns?\b/],
  ["extraCombats", /\b(?:extra|additional) combats?\b/],
];

/** Words before a strategy that ask for less of it, or name it as the other side's. The words between carry the ask along
 *  ("no combos or extra turns or stax"), and a word that starts a new thought ends it ("cut lands for burn"). */
const UNWANTED = /(?:\b(?:no|not|less|fewer|without|don't|avoid|cut(?:ting)?|remov(?:e|ing)|drop(?:ping)?|stop|get(?:ting)? rid of|too (?:many|much)|instead of|i hate|against|enough|beat|(?:protect|defend)\w* (?:\w+ ){1,2}from|deal(?:ing)? with|friends?)\b|(?<!\b(?:make|making|let|have|force|forcing) (?:my |your |the |all |each )?)\bopponents?\b)(?:(?!\b(?:for|to|more|with|but|than|like)\b|(?:,|\band) (?:add|i want)\b)[^.;!?\n]){0,40}$/;
/** The strategy itself refused or on its way out, whatever word stands between: "no more tokens", "I don't want to play tokens",
 *  "replace tokens with burn". */
const REFUSED = /(?:\bno more|\bno need for|\bno need to \w+|(?:\bnot|n't|\bstop)(?: \w+){0,2} (?:more|to \w+)|\breplac(?:e|ing)|\bswap(?:ping)? out|\baway from|n't (?:really )?like|\bdislike)\s+(?:(?:any|my|the|these|those|all) )*$/;
/** A lack, which asks for more: "not enough burn", "I don't have enough tokens", "I have no lifegain". */
const LACKING = /(?:(?:\bnot|n't)(?: have| got)?(?: nearly| quite)? enough|n't have (?:any|many|much)|\b(?:have|has) (?:no|few|little)|\bshort on|\black(?:s|ing)?)\s+(?:\w+\s+){0,2}$/;
/** The strategy as something to answer: "artifact removal", "token hate". */
const ANSWERED = /^\s*(?:removal|hate|destruction)\b/;

/** Creature types whose plural is an everyday word: only "Mount cards" or "a Mount deck" asks for them. */
const EVERYDAY_TYPES: ReadonlySet<string> = new Set([
  "Ally", "Army", "Balloon", "Citizen", "Coward", "Drone", "Egg", "Employee", "Eye", "Guest", "Head", "Hero", "Mount", "Noble", "Orb", "Performer",
  "Pest", "Q", "Reflection", "Sand", "Scout", "Shade", "Spike", "Survivor", "Toy", "Villain", "Wall", "Weird",
]);

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A type asked for: its plural, or its name before a word for a group of cards ("Goblin staples", "an elf deck"). Never
 *  Missing, which "add the missing cards" would name. */
const TYPE_WORDS: readonly [StrategyKey, RegExp][] = CREATURE_TYPES.filter((type) => type !== "Missing").map((type) => {
  const [one, many] = [type, creatureTypePlural(type)].map((w) => escapeRegExp(w.toLowerCase()));
  const named = `\\b${one}s? (?:cards?|decks?|typal|tribal|creatures?|synergy|synergies|staples?|lords?|theme|support|payoffs?|tokens?)\\b`;
  return [`typal:${type}`, new RegExp(EVERYDAY_TYPES.has(type) || many === one ? named : `${named}|\\b${many}\\b`)];
});

/** The strategies a request asks for by name, in the vocabulary's order. One asked for less of is not asked for. Pure. */
export function requestedStrategies(request: string): StrategyKey[] {
  const text = request.replace(/[\u2018\u2019]/g, "'").replace(/\u2212/g, "-").toLowerCase();
  const wanted = (re: RegExp) => [...text.matchAll(new RegExp(re.source, "g"))].some((m) => {
    const before = text.slice(0, m.index);
    return !ANSWERED.test(text.slice(m.index + m[0].length)) && (LACKING.test(before) || !(UNWANTED.test(before) || REFUSED.test(before)));
  });
  return [...REQUEST_WORDS, ...TYPE_WORDS].filter(([, re]) => wanted(re)).map(([key]) => key);
}

/**
 * Damage every player takes along with the creatures ("2 damage to each creature and each player"). The ring's Burn
 * leaves it out, and its count must not move for this list; a player ASKING for burn means these cards too. Read for the
 * request alone: a strategy that is only the focus takes the cards the ring counts, and one asked for as well takes both.
 */
const SWEEPING_BURN = /deals? (?:\d+|x|that much) damage to each creature[^.]* and each (?:player|opponent)/;

const answers = (card: StrategyCard, key: StrategyKey): boolean => onStrategy(card, key)
  || (key === "burn" && SWEEPING_BURN.test(frontFaceOracle(card.oracleText ?? null).toLowerCase()));

export type JobKeys = { requested: readonly StrategyKey[]; focuses: readonly StrategyKey[]; top: readonly StrategyKey[] };

/** What one card does of what is wanted, or null when that is not enough to list it. Pure, and nothing about owning. */
export function jobsDone(card: StrategyCard, keys: JobKeys): { requested: number; focuses: number; top: number; does: StrategyKey[] } | null {
  const on = (k: StrategyKey) => onStrategy(card, k);
  const [requested, focuses, top] = [keys.requested.filter((k) => answers(card, k)), keys.focuses.filter(on), keys.top.filter(on)];
  if (requested.length === 0 && focuses.length === 0 && top.length < TOP_JOBS_MIN) return null;
  return { requested: requested.length, focuses: focuses.length, top: top.length, does: [...new Set([...requested, ...focuses, ...top])] };
}

export type OwnedByJobArgs = {
  userId: string;
  deckId: string;
  commanderOracleIds: readonly string[];
  colorIdentity: readonly string[];
  inDeck: ReadonlySet<string>;
  limits: { capCents: number | null; sets: readonly string[]; otherDecks?: boolean };
  store: Store;
  keys: JobKeys;
  /** Cards an earlier list offers already. */
  exclude: ReadonlySet<string>;
};

/** Every owned card the deck could legally take, with its strategy facts; apart so a test can render its SQL. */
export function ownedByJobQuery(q: Reader, args: Pick<OwnedByJobArgs, "userId" | "commanderOracleIds" | "colorIdentity" | "inDeck" | "limits">) {
  const identity = sql.param([...args.colorIdentity]);
  return q
    .select({
      ...cardColumns,
      quantity: sql<number>`1`,
      identityInclusion: sql<number | null>`(select sum(csc.inclusion)::float8 from ${commanderSupportCards} csc join ${cards} cc on cc.oracle_id = csc.commander_oracle_id where csc.oracle_id = ${cards}.oracle_id and cc.color_identity <@ ${identity}::text[])`,
    })
    .from(cards)
    .leftJoin(cardLabels, eq(cardLabels.oracleId, cards.oracleId))
    .leftJoin(judgedLabels, eq(judgedLabels.oracleId, cards.oracleId))
    .where(and(
      sql`${cards}.commander_legal = true`,
      sql`${cards}.color_identity <@ ${identity}::text[]`,
      ...(args.inDeck.size > 0 ? [sql`${cards}.oracle_id <> all(${sql.param([...args.inDeck])}::uuid[])`] : []),
      sql`${cards}.oracle_id <> all(${sql.param([...args.commanderOracleIds])}::uuid[])`,
      sql`${printedIn(sql`${cards}.oracle_id`, args.limits.sets)}`,
      // The model answers by name, so a name two cards share is never listed (the owned shortlist's twin rule).
      sql`not exists (select 1 from ${cards} twin where twin.name = ${cards}.name and twin.oracle_id <> ${cards}.oracle_id)`,
      sql`exists (select 1 from ${collectionItems} ci where ci.user_id = ${args.userId} and ci.oracle_id = ${cards}.oracle_id)`,
    ));
}

/**
 * The list, and whether it holds every owned card that qualifies: one that stopped at `OWNED_BY_JOB_MAX` is the top of a
 * longer list, so the pool it belongs to is never called spent.
 */
export async function readOwnedByJob(args: OwnedByJobArgs, read: Reader = db): Promise<{ cards: OwnedByJob[]; complete: boolean }> {
  const { keys } = args;
  if (keys.requested.length === 0 && keys.focuses.length === 0 && keys.top.length < TOP_JOBS_MIN) return { cards: [], complete: true };
  const fits = (await ownedByJobQuery(read, args)).flatMap((r) => {
    if (args.exclude.has(r.oracleId)) return [];
    // Lands are out here (`toStrategyCard`): no land is a strategy card.
    const card = toStrategyCard(r);
    const done = card && jobsDone(card, keys);
    return done ? [{ r, done, inclusion: Number(r.identityInclusion ?? 0) || 0 }] : [];
  });
  if (fits.length === 0) return { cards: [], complete: true };

  const { capCents } = args.limits;
  const ids = fits.map((f) => f.r.oracleId);
  const [availability, priced] = await Promise.all([
    loadAvailability(args.userId, { oracleIds: ids, excludeDeckId: args.deckId }),
    capCents === null ? null : loadPrices(ids, [], [], args.store),
  ]);
  const free = (id: string) => availability.get(id)?.free;
  const passing = fits.filter(({ r }) => {
    if (!ownedCopyOffered(free(r.oracleId), args.limits)) return false;
    const fact = priced?.prices.get(r.oracleId);
    const cents = priced && fact ? priceOf(fact, priceState(fact, priced.newestAsOf)) : null;
    return cents === null || capCents === null || cents <= capCents;
  });
  type Fit = (typeof passing)[number];
  const byRank = (a: Fit, b: Fit) => b.done.requested - a.done.requested || b.done.focuses - a.done.focuses
    || b.done.top - a.done.top || b.inclusion - a.inclusion;
  passing.sort((a, b) => byRank(a, b) || (a.r.name < b.r.name ? -1 : a.r.name > b.r.name ? 1 : 0));
  const ranked = spareBeforeHeld(passing, (a, b) => byRank(a, b) === 0, ({ r }) => (free(r.oracleId) ?? 1) <= 0);
  return {
    cards: ranked.slice(0, OWNED_BY_JOB_MAX).map(({ r, done }) => ({
      oracleId: r.oracleId, name: r.name, typeLine: r.typeLine, ...listedText(r.oracleText), does: done.does.map(strategyName),
    })),
    complete: ranked.length <= OWNED_BY_JOB_MAX,
  };
}
