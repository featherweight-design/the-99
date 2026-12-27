import { CARD_CAP_CENTS } from "../../precons/upgrade/constants";
import { GAME_CHANGER_LIMIT } from "../../bracket/rules";
import { classifyRoles, type Role } from "../../recs/roles";
import type { WordsChip } from "../../words/rules";
import type { PoolMode } from "../constants";
import { PROTECT_TARGET, protects } from "./commander-read";

/**
 * Guided build v2's pool (plan phase 2b): every card the draft may name, tagged with what it costs the player and what it does.
 * PURE: the loader (`pool-load.ts`) reads the rows; this decides which of them a draft may use. The model drafts from this list
 * and nothing else, and the validator checks the answer against the same list, so a card it shows is a card it accepts.
 *
 * Costs (H1/H7, `docs/agents/held-copies.md`): a spare copy is $0 in every mode; a held copy (another deck has it) is a buy at a
 * new copy's price, offered only at or under `CARD_CAP_CENTS`; an unowned card is a buy at its price.
 * Modes (decisions D1, D2, D8): Only cards I own takes spare copies alone. Buy some takes any card at or under the cap, no total.
 * A budget takes held copies under the cap and new cards at any price; its total is the validator's, over the whole deck.
 * Words (D5, D9): an Avoid chip takes the card out, a Keep chip forces it in whatever its cost, a Sets chip keeps only cards
 * printed in those sets (lands excepted: a deck needs its mana whatever the set says, and Ready names them).
 */

export type Source = "deck" | "spare" | "held" | "buy";

export type PoolInRow = {
  oracleId: string; name: string; manaCost: string | null; typeLine: string; oracleText: string | null; keywords: readonly string[];
  cmc: number; inclusion: number | null; gameChanger: boolean; fastMana: boolean; theme: boolean;
  /** In the deck now (the free fill, or the player's own list). */
  inDeck: boolean;
  /** The player owns a copy no other deck holds (or this deck holds it). */
  spare: boolean;
  /** The player owns copies, but every one is in another deck. */
  held: boolean;
  /** Cheapest printing at the reader's store, null when unpriced. */
  cents: number | null;
  /** Scryfall's `edhrec_rank` (1 the most played anywhere): ranks the cards this commander's index does not list. */
  edhrecRank?: number | null;
  /** Mass land denial (`card_bracket_flags`): out below Unlimited, so not offered there unless the player keeps it. */
  landDenial?: boolean;
  /** An extra-turn card (`card_bracket_flags`): not offered below High-Power unless the player keeps it. */
  extraTurn?: boolean;
};

export type DraftPoolCard = {
  oracleId: string; name: string; manaCost: string | null; typeLine: string; oracleText: string | null;
  cmc: number; roles: Role[]; inclusion: number | null; gameChanger: boolean; fastMana: boolean; theme: boolean;
  land: boolean; source: Source;
  /** Mass land denial: in only as a card the build keeps. */
  landDenial?: boolean;
  /** An extra-turn card: offered from High-Power up, where two or more of them are one way a deck reaches the bracket. */
  extraTurn?: boolean;
  /** In the deck now: always shown to the model, whatever its rank. */
  inDeck: boolean;
  /** What the card costs the player: 0 for a spare copy, else the price. */
  cents: number;
  /** A Keep chip names it: the draft must hold it. */
  keep: boolean;
  /** Kept for a strategy the player picked, not because they named the card (`strategyCards`). */
  strategy?: true;
  edhrecRank?: number | null;
  /** A Budget buy past the per-card cap (`budgetCardCap`), kept only as a bracket route (Hugh, 2026-12-22): shown to the draft marked
   *  ROUTE-ONLY and dropped by `checkDraft` if taken; only code's route (`overCapOk`) puts one in the deck. */
  overCap?: boolean;
};

/**
 * Budget's per-card cap (Hugh, 2026-12-22: "most players find it hard to justify spending over $20-25 for a single card unless it
 * really makes a difference"): $25, or 15% of the budget when that is more. A card past it reaches the deck only as code's route to
 * the picked bracket, when no cheaper route does (`run.ts`); Ready's bracket row then names it.
 */
export const BUDGET_CARD_CAP_MIN_CENTS = 2500;
export function budgetCardCap(budgetCents: number): number {
  return Math.max(BUDGET_CARD_CAP_MIN_CENTS, Math.round(budgetCents * 0.15));
}

/** Nonland cards shown to the model at most: past this the list costs more than it adds (plan cold review, ~50k input). */
export const DRAFT_POOL_MAX = 250;
/** Nonbasic lands kept beside them, for the draft's utility lands and the mana base. */
export const DRAFT_POOL_LANDS_MAX = 40;

export type PoolRules = {
  mode: PoolMode;
  bracket: 1 | 2 | 3 | 4 | 5;
  chips: readonly WordsChip[];
  /** Oracle ids printed in the Sets chip's sets, read by the loader; null when there is no Sets chip. */
  inSets: ReadonlySet<string> | null;
  /** Deck cards that stay whatever the draft says (the player's own cards, and the ones they kept): held like a Keep chip. */
  pinned?: ReadonlySet<string>;
  /** The picked strategies' cards that fit the player's limits (`keptStrategyCards`): kept like the pinned, but the app's choice, so a combo below
   *  bracket 4 may still take one out. */
  strategyCards?: ReadonlySet<string>;
  /** The nonland cap; `DRAFT_POOL_MAX` when absent (the cost-trim arm tries a leaner pool). */
  poolMax?: number;
  /** Budget's per-card cap (`budgetCardCap`); absent outside Budget. */
  cardCapCents?: number;
};

export const isLand = (typeLine: string) => /\bLand\b/.test(typeLine.split("//")[0]);

function sourceOf(r: PoolInRow): Source {
  if (r.inDeck && r.spare) return "deck";
  if (r.spare) return "spare";
  return r.held ? "held" : "buy";
}

/** Whether a mode may offer the card at all, by what it costs the player. */
function offered(mode: PoolMode, source: Source, cents: number | null): boolean {
  if (source === "deck" || source === "spare") return true;
  if (mode === "owned") return false;
  if (cents === null) return false;
  if (source === "held") return cents <= CARD_CAP_CENTS;
  return mode === "budget" ? true : cents <= CARD_CAP_CENTS;
}

/** Cards that reach a bracket shown in the pool whatever their rank: enough for any route, few enough to leave the plan room. */
export const REACH_SHOWN_MAX = 16;
/** The most a protection card the pool always shows may cost: `PROTECT_BUY_MAX_CENTS` in `run.ts`, the price of a cheap staple. */
export const PROTECT_SHOWN_MAX_CENTS = 500;

const shown0 = (c: DraftPoolCard) => c.keep || c.inDeck;

/** A card that takes a deck into the bracket: a game changer at Clash (never fast mana, which Clash forbids) and High-Power, an extra-turn card at
 *  High-Power (two of them leave Clash). Combo pieces are shown to the draft as combos (`prompt.ts`). */
export function reachCard(c: Pick<DraftPoolCard, "gameChanger" | "fastMana" | "extraTurn">, bracket: 1 | 2 | 3 | 4 | 5): boolean {
  if (bracket === 3) return c.gameChanger && !c.fastMana;
  if (bracket === 4) return c.gameChanger || c.extraTurn === true;
  return false;
}

const byRank = (a: DraftPoolCard, b: DraftPoolCard) =>
  Number(b.keep) - Number(a.keep) || Number(b.theme) - Number(a.theme) || (b.inclusion ?? -1) - (a.inclusion ?? -1)
  // Past the commander's index, the cards played most anywhere first; only cards EDHREC has not ranked at all fall back to name.
  || (a.edhrecRank ?? Number.MAX_SAFE_INTEGER) - (b.edhrecRank ?? Number.MAX_SAFE_INTEGER) || a.name.localeCompare(b.name);

/**
 * The draft's pool: every offered card, Keep cards first, then the theme's, then by how often decks of this commander play it.
 * Game changers past the bracket's ceiling are left out; the cards that reach the bracket are always shown (`reachCard`). Lands are kept apart from the cap
 * (`DRAFT_POOL_LANDS_MAX` of their own): the mana base is code's (`mana.ts`), and the model sees the utility lands it may want.
 */
export function shapePool(rows: readonly PoolInRow[], rules: PoolRules): DraftPoolCard[] {
  const live = rules.chips;
  const avoid = new Set(live.flatMap((c) => (c.rule.kind === "avoid" ? [c.rule.oracleId] : [])));
  const keep = new Set([...live.flatMap((c) => (c.rule.kind === "keep" ? [c.rule.oracleId] : [])), ...(rules.pinned ?? [])]);
  const planned = rules.strategyCards;
  const gcAllowed = rules.bracket >= 5 ? Infinity : GAME_CHANGER_LIMIT[rules.bracket as 1 | 2 | 3 | 4];
  const seen = new Set<string>();
  const out: DraftPoolCard[] = [];
  for (const r of rows) {
    if (seen.has(r.oracleId) || avoid.has(r.oracleId)) continue;
    seen.add(r.oracleId);
    const land = isLand(r.typeLine);
    // Basics are the mana base's, which code builds: never a draft card.
    if (land && /\bBasic\b/.test(r.typeLine)) continue;
    const kept = keep.has(r.oracleId) || planned?.has(r.oracleId) === true;
    if (!kept && rules.inSets && !land && !rules.inSets.has(r.oracleId)) continue;
    if (!kept && r.gameChanger && gcAllowed === 0) continue;
    // Mass land denial is out below Unlimited (`MASS_LAND_DENIAL_LIMIT`): a drafted Harbinger of the Seas read a Clash deck as
    // High-Power. Extra turns allow one card below High-Power (`EXTRA_TURN_LIMIT`), but the commander can be that card and
    // code's top-up adds pool cards after the draft, so the pool offers none there rather than counting them.
    if (!kept && r.landDenial && rules.bracket < 5) continue;
    if (!kept && r.extraTurn && rules.bracket < 4) continue;
    const source = sourceOf(r);
    // A Keep card is the player's call: it stays at its price, past the per-card cap. Two limits still hold: an unpriced buy cannot
    // be costed, and Only cards I own never takes a card the player has no free copy of.
    const keepOk = source === "deck" || source === "spare" || (rules.mode !== "owned" && r.cents !== null);
    if (!(kept ? keepOk : offered(rules.mode, source, r.cents))) continue;
    // Past Budget's per-card cap a buy stays in the pool only as a bracket route (`reachCard`); any other is left out.
    const overCap = !kept && rules.cardCapCents !== undefined && (source === "buy" || source === "held") && (r.cents ?? 0) > rules.cardCapCents;
    // Fast mana is High-Power's last-resort route (`reachRoutes`), so it stays too.
    if (overCap && !reachCard({ gameChanger: r.gameChanger, fastMana: r.fastMana, extraTurn: r.extraTurn }, rules.bracket) && !(r.fastMana && rules.bracket === 4)) continue;
    out.push({
      oracleId: r.oracleId, name: r.name, manaCost: r.manaCost, typeLine: r.typeLine, oracleText: r.oracleText, cmc: r.cmc,
      roles: classifyRoles({ typeLine: r.typeLine, oracleText: r.oracleText, keywords: [...r.keywords] }),
      inclusion: r.inclusion, gameChanger: r.gameChanger, fastMana: r.fastMana, theme: r.theme, land, source, inDeck: r.inDeck,
      cents: source === "deck" || source === "spare" ? 0 : (r.cents ?? 0), keep: kept, edhrecRank: r.edhrecRank ?? null,
      ...(planned?.has(r.oracleId) && !keep.has(r.oracleId) ? { strategy: true } : {}),
      ...(r.extraTurn ? { extraTurn: true } : {}),
      ...(r.landDenial ? { landDenial: true } : {}),
      ...(overCap ? { overCap: true } : {}),
    });
  }
  const ranked = out.sort(byRank);
  // The deck's own cards are always shown (at most the body), in rank order with the rest: the model drafts from what the deck
  // holds as well as what it could add, and the others fill what is left of the cap.
  const spells = ranked.filter((c) => !c.land);
  const lands = ranked.filter((c) => c.land);
  // The bracket is a target as well as a ceiling (Hugh, 2026-12-22: "if I pick Bracket 4, I expect bracket 4"): the cards that
  // reach it are always shown, the best-ranked `REACH_SHOWN_MAX` of them, so a commander whose index plays few never hides them.
  // Cards within Budget's per-card cap fill the quota first: the route tries them before any past it.
  const reachable = spells.filter((c) => !shown0(c) && reachCard(c, rules.bracket));
  const reach = new Set([...reachable.filter((c) => !c.overCap), ...reachable.filter((c) => c.overCap)].slice(0, REACH_SHOWN_MAX).map((c) => c.oracleId));
  // Protection the player has for free, or can buy cheaply, is always shown too, the best-ranked `PROTECT_TARGET` of it: code adds
  // it when the read asks (`protectionAdds`), and on Hugh's Thranduil rebuild (2026-12-22) 148 theme Elves ranked his spare Lightning
  // Greaves out of the 250-card pool, so there was none to add.
  const protection = new Set(spells.filter((c) => !shown0(c) && !reach.has(c.oracleId) && !c.gameChanger && !c.fastMana && !c.overCap
    && (c.cents === 0 || c.cents <= PROTECT_SHOWN_MAX_CENTS) && protects({ oracleText: c.oracleText })).slice(0, PROTECT_TARGET).map((c) => c.oracleId));
  const shown = (c: DraftPoolCard) => shown0(c) || reach.has(c.oracleId) || protection.has(c.oracleId);
  let room = (rules.poolMax ?? DRAFT_POOL_MAX) - spells.filter(shown).length;
  const listed = spells.filter((c) => shown(c) || room-- > 0);
  return [
    ...listed,
    ...lands.slice(0, Math.max(DRAFT_POOL_LANDS_MAX, lands.filter((c) => c.keep).length)),
  ];
}
