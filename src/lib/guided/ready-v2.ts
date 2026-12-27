/**
 * Guided build v2's Ready read (handoff addendum-ready-trust, R1b): the themes a draft run built toward, the facts code checked on
 * the finished draft ("What we weighed"), and the draft's cards by role with their one-line reasons ("What's in the 99").
 * CLIENT-SAFE types and pure helpers only: the run stores the facts (guided build v2 wiring), never a model's say-so.
 */
import type { PriceFact } from "../cards/price-fact";
import type { StrategyOut } from "../commander-strategies/kept";
import type { StrategyKind } from "../commander-strategies/types";

/** A theme the run built toward, lead first. `key` names an offered strategy (its icon), or null for the plain chip. */
export type ReadyTheme = { label: string; key: string | null };

/** What code checked on the finished draft (R2). Every figure comes from the checked draft and the run's report. */
export type GuidedFacts = {
  lands: { count: number; avg: number; reveals: number; basics: number };
  /** Game Changers the deck holds, by name, and the bracket's ceiling. */
  gameChangers: string[];
  gcMax: number;
  /** The deck holds a two-card combo (only ever at bracket 4). */
  combos: boolean;
  /** Cards that came from the player's spare copies, at no cost. */
  spares: number;
  /** The cards the deck wins with: code never trims them. */
  winCons: string[];
  /** The hard word chips the build held (D9), by label. */
  wordsHeld: string[];
  /** Swaps the second look made after the draft. */
  criticSwaps: number;
  /** The commander read's notes: up to three sentences on how the commander plays. */
  notes: string[];
  /** Each note in ten words or fewer, lined up with `notes`; null where the read gave none. Absent on a run stored before it. */
  notesShort?: (string | null)[];
  /** Whether the deck reached the picked bracket (Clash and High-Power), and the player's limit that held it back; absent before
   *  2026-12-22 and below Clash. `heldBy` null on a miss is code's own (logged). */
  reach?: ReadyReach;
  /** The decks selected under Take cards from your decks?: their copies count free, so Ready's To buy leaves them out
   *  (Hugh, 2026-12-22). Absent on a run stored before it, or with none selected. */
  pullDecks?: string[];
  /** Why a picked strategy's card is not in the deck, by oracle id; a card with no known reason is absent. */
  strategyOut?: Readonly<Record<string, StrategyOut>>;
};

export type ReadyReach = {
  target: 1 | 2 | 3 | 4 | 5;
  reached: boolean;
  heldBy: "owned" | "cap" | "budget" | "words" | null;
  /** The bracket the finished deck reads as on a miss, by the analysis's arithmetic. Absent on a run stored before it, which draws no note. */
  plays?: 2 | 3 | 4 | 5;
  /** What the deck holds that the bracket rules count, by card name (commanders included); a combo by its cards. */
  gameChangers?: string[];
  extraTurns?: string[];
  fastMana?: string[];
  comboCards?: string[][];
  /** Only on a build a strategy takes past High-Power. */
  landDenial?: string[];
};

/**
 * The draft's roles in tile order: `DRAFT_ROLES` (v2/prompt.ts, server-side: it carries the prompt), copied so the client bundle
 * stays free of it. `ready-v2.test.ts` holds the two lists equal.
 */
export const READY_ROLE_ORDER = ["ramp", "draw", "removal", "wipe", "protection", "engine", "payoff", "wincon", "theme", "reveal", "utility"] as const;
export type DraftRole = (typeof READY_ROLE_ORDER)[number];
/** A card on Ready (Ready cards round, 2026-12-21). Read when Ready is, from the run's stored draft, so every run carries every field. */
export type ReadyCard = {
  oracleId: string;
  name: string;
  /** The player's own printing where they own one, else the catalog's. */
  imageUri: string | null;
  /** Capped at `READY_REASON_WORDS` (25). A win con, payoff, engine, theme or reveal card has its sentence, a free top-up its own
   *  line; null for a land, a card of any other role (the draft writes it none, though a critic swap-in keeps the critic's
   *  sentence), and a run stored before reasons. A run stored before key sentences has a short reason on every card. */
  reason: string | null;
  kept: boolean;
  buy: boolean;
  /** The card's price at the reader's store, read when Ready is: null when the store has none, `soldOut` when it is no longer live. */
  price: PriceFact | null;
  /** Copies, set only when more than one (a stack of basics). */
  quantity?: number;
};
/** A picked strategy on Ready: which of its cards the deck holds, and the one reason the others are out (`limits` for several, null when unknown). */
export type ReadyStrategy = { id: string; kind: StrategyKind; name: string; early: string; catch: string; of: number; cards: ReadyCard[]; out: StrategyOut | "limits" | null };
/** A role's cards. `lands` is the mana base's entry (last), with the land cards themselves. */
export type ReadyRole = { role: string; cards: ReadyCard[] };

/** The roles that carry the plan, in the order Key cards draws from them. Win conditions have their own section above it. */
const KEY_ROLES = ["payoff", "engine", "theme", "reveal"] as const;
/** The roles whose sheet draws a sentence a card. Every other role's opens as an image grid, on a run that stored reasons for it too. */
export const TOLD_ROLES: ReadonlySet<string> = new Set(KEY_ROLES);
/** Win conditions drawn as cards; the rest are named under them. */
export const WIN_CARD_COUNT = 4;

/**
 * The cards the deck wins with: the ones the build gave that job, then any other it named as a win condition (`GuidedFacts.winCons`,
 * by name). Cards with a sentence come first, so the drawn ones say how they win.
 */
export function winCards(roles: readonly ReadyRole[], named: readonly string[]): ReadyCard[] {
  const names = new Set(named);
  const job = roles.find((r) => r.role === "wincon")?.cards ?? [];
  const others = roles.filter((r) => r.role !== "wincon").flatMap((r) => r.cards.filter((c) => names.has(c.name)));
  const all = [...job, ...others];
  return [...all.filter((c) => c.reason), ...all.filter((c) => !c.reason)];
}
export const KEY_CARD_COUNT = 6;
/** A card Key cards can draw: it has its image and a reason. */
export type KeyCard = ReadyCard & { imageUri: string; reason: string };

/**
 * Key cards: up to six cards the build added, one role at a time so no role takes the section. A card the player kept, one the game
 * plan or Win conditions above already shows, and one with no reason or no image are passed over.
 */
export function keyCards(roles: readonly ReadyRole[], shown: ReadonlySet<string>): { role: string; card: KeyCard }[] {
  const qualifies = (c: ReadyCard): c is KeyCard => !c.kept && !!c.reason && !!c.imageUri && !shown.has(c.oracleId);
  const lists = KEY_ROLES.map((role) => ({ role, cards: (roles.find((r) => r.role === role)?.cards ?? []).filter(qualifies) }));
  const out: { role: string; card: KeyCard }[] = [];
  for (let i = 0; out.length < KEY_CARD_COUNT && lists.some((l) => l.cards.length > i); i++) {
    for (const l of lists) if (l.cards[i] && out.length < KEY_CARD_COUNT) out.push({ role: l.role, card: l.cards[i]! });
  }
  return out;
}

/** The role tiles in draw order (R3): Lands first, then the draft's roles in `READY_ROLE_ORDER`, empty roles left out, a role this list does not know drawn last. Win conditions have their own section (`winCards`), so no tile repeats them. */
export function roleTiles(roles: readonly ReadyRole[], lands: number): { role: string; n: number }[] {
  const by = new Map(roles.map((r) => [r.role, r.cards.length]));
  const out: { role: string; n: number }[] = lands > 0 ? [{ role: "lands", n: lands }] : [];
  for (const r of READY_ROLE_ORDER) { if (r === "wincon") continue; const n = by.get(r) ?? 0; if (n > 0) out.push({ role: r, n }); }
  // A role the draft names that this list does not know still counts: drawn last, under its own name.
  const known = new Set<string>(READY_ROLE_ORDER);
  for (const r of roles) if (!known.has(r.role) && r.role !== "lands" && r.cards.length > 0) out.push({ role: r.role, n: r.cards.length });
  return out;
}

/** The weighed rows' average mana value, one decimal. */
export const avgText = (avg: number) => avg.toFixed(1);
