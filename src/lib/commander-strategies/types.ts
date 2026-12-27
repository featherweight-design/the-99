import type { Availability } from "../decks/availability";
import type { PriceFact } from "../cards/price-fact";

/** `build` is a whole deck to build around, in place of the read's themes. `add` is a handful of cards beside the main strategy. */
export const STRATEGY_KINDS = ["build", "add"] as const;
export type StrategyKind = (typeof STRATEGY_KINDS)[number];

/** What the strategy is to the deck, which the card says in a few words. */
export const STRATEGY_ROLES = ["strategy", "win", "layer", "flex", "defense"] as const;
export type StrategyRole = (typeof STRATEGY_ROLES)[number];

/** A card the strategy brings, and what it does there. Kept by the builders, so a card is an id and never a name. */
export type StrategyCard = { oracleId: string; job: string };

/** A strategy's card as a reader sees it: the art they would open, whether they own it, and a price where they don't. */
export type StrategyCardView = {
  oracleId: string; name: string; imageUri: string | null; owned: boolean;
  availability: Availability | null; price: PriceFact | null;
};
export type IdeaView = {
  id: string; kind: StrategyKind; role: StrategyRole;
  name: string; pitch: string; why: string; early: string; catch: string;
  /** The card the strategy stops without, by name, or null. */
  hinge: string | null;
  hingeOracleId: string | null;
  needs?: StrategyNeeds | null;
  cards: (StrategyCardView & { job: string })[];
};
/** The lowest bracket that keeps what a strategy is built on, when the lowest ones don't. `why` is what the bracket below mostly leaves cards out
 *  for: `out` of its `of` cards are that. `past` is every card the bracket below leaves out, whatever for. */
export type StrategyNeeds = { bracket: 3 | 4 | 5; out: number; past: number; of: number; why: "lands" | "turns" | "changers" };
/** How the commander is usually played: what EDHREC counts, with our stored sentence. No model is asked. */
export type TypicalView = {
  name: string | null; decks: number; line: string | null;
  themes: { label: string; count: number }[];
  cards: (StrategyCardView & { inclusionPct: number | null })[];
};
/** A deck of the reader's with this commander, and which of the strategies' cards it runs. */
export type DeckHolding = { id: string; name: string; cardIds: string[] };
export type CommanderStrategiesView = { typical: TypicalView | null; ideas: IdeaView[] };
/** A strategy as a run stores it, so a retry sends the one it was given and an old result still draws after the strategies are rewritten. */
export type RunStrategy = {
  id: string; kind: StrategyKind;
  name: string; pitch: string; wins: string; turns: string; early: string; catch: string;
  hingeOracleId: string | null; cards: StrategyCard[];
};
/** A strategy carried into New deck: its cards are the deck's kept cards. */
export type StrategyToBuild = { id: string; name: string; cardIds: string[] };
