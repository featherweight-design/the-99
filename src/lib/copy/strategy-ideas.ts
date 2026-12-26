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
  /** The Strategy and Cards steps of Guided build. */
  guided: {
    sub: "Swap the typical strategy for one of these, add one beside it, or skip them. No extra cost.",
    press: { build: "Use this plan", add: "Add this", remove: "Remove" },
    pressAria: (what: "build" | "add" | "remove", name: string) => `${{ build: "Use", add: "Add", remove: "Remove" }[what]} ${name}`,
    head: "You’re building toward",
    plan: "Your plan",
    also: "Also adding",
    planLine: (themes: string | null) => (themes === null ? "This plan leads the build. Remove it to go back." : `This plan leads the build in place of ${themes}. Remove it to go back.`),
    confirm: "Build this plan",
    /** Under Only cards I own, before and after it is selected. Absent when the player owns them all. */
    ownLine: (own: number, of: number) => own === 0
      ? `You own none of your strategy’s ${of} cards, so the deck will follow it loosely.`
      : `You own ${own} of your strategy’s ${of} cards. The other ${of - own} ${of - own === 1 ? "stays" : "stay"} out.`,
    /** What the build keeps of a strategy, under the card choice picked now. */
    keeps: (n: number, of: number, name: string) => (n === 0 ? `None of the cards from ${name}` : n === of ? `${of} cards from ${name}` : `${n} of the ${of} cards from ${name}`),
  },
};
