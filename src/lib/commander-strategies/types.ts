/** `build` is a whole deck to build around, in place of the read's themes. `add` is a handful of cards beside the main strategy. */
export const STRATEGY_KINDS = ["build", "add"] as const;
export type StrategyKind = (typeof STRATEGY_KINDS)[number];

/** What the strategy is to the deck, which the card says in a few words. */
export const STRATEGY_ROLES = ["strategy", "win", "layer", "flex", "defense"] as const;
export type StrategyRole = (typeof STRATEGY_ROLES)[number];

/** A card the strategy brings, and what it does there. Kept by the builders, so a card is an id and never a name. */
export type StrategyCard = { oracleId: string; job: string };
