// Strategies for this commander (`design/design_handoff_the99_commander_strategies/`): the commander page's section.
import type { StrategyKind, StrategyRole } from "../commander-strategies/types";

export const strategyIdeasCopy = {
  heading: "Strategies for this commander",
  typical: "Typical strategy",
  less: "Less obvious strategies",
  decks: (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "deck" : "decks"}`,
  kind: { build: "Whole deck", add: "Addition" } satisfies Record<StrategyKind, string>,
  role: {
    strategy: "A plan to build around",
    win: "Another way to win",
    layer: "Works beside your main plan",
    flex: "Fills a few open slots",
    defense: "Keeps you alive",
  } satisfies Record<StrategyRole, string>,
  own: (n: number, of: number) => `You own ${n} of its ${of} cards`,
  ownTypical: (n: number, of: number) => `You own ${n} of its ${of} key cards`,
  how: "How it works",
  shut: "Show less",
  /** Spoken in place of the words above, which say the same thing on every card. */
  howAria: (name: string) => `How ${name} works`,
  shutAria: (name: string) => `Show less of ${name}`,
  themes: "What its decks build around",
  inclusion: (pct: number) => `In ${pct}% of its decks`,
  why: "Why it works",
  cards: "Key cards",
  early: "Before it gets going",
  stops: "What stops it",
  hinge: (card: string) => `It leans on one card, ${card}.`,
  showAll: (n: number) => `Show all ${n} cards`,
  showFewer: "Show fewer",
  owned: "owned",
  noPrice: "—",
  noPriceAria: "not owned, no price",
  build: "Build with this →",
  buildAria: (name: string) => `Build with ${name}`,
  buildNote: "Starts a new deck with that strategy. Free, or 3 credits with Guided build.",
};
